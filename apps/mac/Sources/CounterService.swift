import CarryletCore
import Foundation

/// Sends the anonymous totals now and then, if the switch is on.
@MainActor
final class CounterService {
  private var queue = CountQueue()
  private var enabled = false
  private var timer: Timer?
  private let address: URL?
  private let firstUse: URL

  init(site: String?, folder: URL) {
    address = site.flatMap { URL(string: $0 + "/api/v1/count") }
    firstUse = folder.appending(path: "first-use.json")
    timer = Timer.scheduledTimer(withTimeInterval: 180, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated { self?.send() }
    }
  }

  func apply(_ settings: AppSettings) {
    let wanted = settings.countsEnabled && settings.setupDone
    let started = wanted && !enabled
    enabled = wanted
    if !enabled { queue = CountQueue() }
    if started { visit() }
  }

  func count(_ tool: String, _ action: CountEvent.Action = .run) {
    if enabled { queue.add(CountEvent(tool, action)) }
  }

  private func visit() {
    let saved = (try? Data(contentsOf: firstUse)).flatMap { try? JSONDecoder().decode(FirstUse.self, from: $0) }
    let (next, action) = FirstUse.visit(saved, now: Date())
    do {
      try FileManager.default.createDirectory(
        at: firstUse.deletingLastPathComponent(), withIntermediateDirectories: true)
      try JSONEncoder().encode(next).write(to: firstUse, options: .atomic)
    } catch {
      // Without somewhere to remember it, "new" would be counted on every launch.
      return
    }
    if let action { count("safePaste", action) }
  }

  func send() {
    guard enabled, let address, let body = queue.drain() else { return }
    var request = URLRequest(url: address)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = body
    // Nothing waits for it and a failure is dropped.
    URLSession(configuration: .ephemeral).dataTask(with: request).resume()
  }
}
