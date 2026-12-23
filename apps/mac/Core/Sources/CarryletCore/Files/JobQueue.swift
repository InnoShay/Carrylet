import Foundation
import Observation

/// Two jobs at a time; the rest wait their turn. Closing a window stops nothing.
@MainActor
@Observable
public final class JobQueue {
  public enum State: Equatable, Sendable {
    case waiting
    case running(Double)
    case done(JobOutput)
    case failed(String)
    case cancelled
  }

  public struct Job: Identifiable, Equatable, Sendable {
    public let id: UUID
    public let title: String
    public var state: State

    public var isFinished: Bool {
      switch state {
      case .waiting, .running: false
      case .done, .failed, .cancelled: true
      }
    }
  }

  public typealias Work = @MainActor (_ progress: @escaping @Sendable (Double) -> Void) async throws
    -> JobOutput

  public static let atOnce = 2
  public private(set) var jobs: [Job] = [] {
    didSet { onChange() }
  }
  /// Told of every change, for the places that are not SwiftUI views.
  @ObservationIgnored public var onChange: () -> Void = {}
  private var waiting: [(UUID, Work)] = []
  private var running: [UUID: Task<Void, Never>] = [:]

  public init() {}

  @discardableResult
  public func add(_ title: String, work: @escaping Work) -> UUID {
    let id = UUID()
    jobs.insert(Job(id: id, title: title, state: .waiting), at: 0)
    waiting.append((id, work))
    startNext()
    return id
  }

  public func cancel(_ id: UUID) {
    if let index = waiting.firstIndex(where: { $0.0 == id }) {
      waiting.remove(at: index)
      set(id, .cancelled)
    }
    running[id]?.cancel()
  }

  public func clearFinished() {
    jobs.removeAll(where: \.isFinished)
  }

  public var isBusy: Bool { jobs.contains { !$0.isFinished } }

  /// What is still to be done, oldest first, so the one under way leads.
  public var active: [Job] { jobs.filter { !$0.isFinished }.reversed() }

  private func set(_ id: UUID, _ state: State) {
    guard let index = jobs.firstIndex(where: { $0.id == id }) else { return }
    jobs[index].state = state
  }

  private func progressed(_ id: UUID, _ done: Double) {
    guard let job = jobs.first(where: { $0.id == id }), !job.isFinished else { return }
    set(id, .running(min(max(done, 0), 1)))
  }

  private func startNext() {
    while running.count < Self.atOnce, !waiting.isEmpty {
      let (id, work) = waiting.removeFirst()
      set(id, .running(0))
      running[id] = Task {
        let state: State
        do {
          let output = try await work { done in
            Task { @MainActor [weak self] in self?.progressed(id, done) }
          }
          if Task.isCancelled { output.discard() }
          state = Task.isCancelled ? .cancelled : .done(output)
        } catch is CancellationError {
          state = .cancelled
        } catch {
          state =
            Task.isCancelled
            ? .cancelled : .failed((error as? FileFailure)?.description ?? "This could not be done.")
        }
        set(id, state)
        running[id] = nil
        startNext()
      }
    }
  }
}
