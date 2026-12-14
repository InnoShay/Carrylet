import Foundation

/// Anonymous totals only: which tool, what was done, how often. No content, names or identifiers.
public struct CountEvent: Codable, Equatable, Sendable {
  public enum Action: String, Codable, Sendable {
    case run, error, new, returned
  }

  public let surface: String
  public let tool: String
  public let action: Action

  public init(_ tool: String, _ action: Action) {
    surface = "mac"
    self.tool = tool
    self.action = action
  }
}

public extension Tool {
  /// The name the counting service knows.
  var countedName: String { self == .tableMover ? "tableMove" : rawValue }
}

/// Kept on disk so "new" is sent once per install and "returned" once.
public struct FirstUse: Codable, Equatable, Sendable {
  public var day: Int
  public var returned = false

  /// What to count on this launch, and what to remember for the next.
  public static func visit(_ saved: FirstUse?, now: Date) -> (FirstUse, CountEvent.Action?) {
    let today = Int(now.timeIntervalSince1970 / 86_400)
    guard var saved else { return (FirstUse(day: today), .new) }
    let days = today - saved.day
    if !saved.returned, (1...7).contains(days) {
      saved.returned = true
      return (saved, .returned)
    }
    return (saved, nil)
  }
}

/// Holds counts and sends them in batches. A batch that cannot be sent is dropped.
public struct CountQueue: Sendable {
  public static let most = 50
  public private(set) var events: [CountEvent] = []

  public init() {}

  public mutating func add(_ event: CountEvent) {
    events.append(event)
    if events.count > Self.most { events.removeFirst(events.count - Self.most) }
  }

  public mutating func drain() -> Data? {
    guard !events.isEmpty else { return nil }
    defer { events = [] }
    return try? JSONEncoder().encode(["events": events])
  }
}
