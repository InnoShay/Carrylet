import Foundation

public struct AppSettings: Codable, Equatable, Sendable {
  public static let currentVersion = 1
  public static let delays = 0.1...1.5

  public var version = AppSettings.currentVersion
  public var hoverOpens = true
  public var hoverDelay = 0.25
  public var showDockIcon = false
  public var openShortcut = Shortcut.openPanel

  public init() {}

  /// A missing or unusable value falls back to its default, so old files keep working.
  public init(from decoder: any Decoder) throws {
    let values = try decoder.container(keyedBy: CodingKeys.self)
    hoverOpens = (try? values.decode(Bool.self, forKey: .hoverOpens)) ?? hoverOpens
    showDockIcon = (try? values.decode(Bool.self, forKey: .showDockIcon)) ?? showDockIcon
    let delay = (try? values.decode(Double.self, forKey: .hoverDelay)) ?? hoverDelay
    hoverDelay = min(max(delay, Self.delays.lowerBound), Self.delays.upperBound)
    if let shortcut = try? values.decode(Shortcut.self, forKey: .openShortcut), shortcut.isUsable {
      openShortcut = shortcut
    }
  }
}

public struct SettingsStore: Sendable {
  public let file: URL

  public init(file: URL) {
    self.file = file
  }

  public static var standard: SettingsStore {
    let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)
    let folder = (support.first ?? FileManager.default.temporaryDirectory)
      .appendingPathComponent("Carrylet")
    return SettingsStore(file: folder.appendingPathComponent("settings.json"))
  }

  public func load() -> AppSettings {
    (try? Self.read(file)) ?? AppSettings()
  }

  public static func read(_ file: URL) throws -> AppSettings {
    try JSONDecoder().decode(AppSettings.self, from: Data(contentsOf: file))
  }

  public func save(_ settings: AppSettings) throws {
    try FileManager.default.createDirectory(
      at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    try write(settings, to: file)
  }

  public func write(_ settings: AppSettings, to destination: URL) throws {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
    // Written beside and then renamed, so a crash cannot leave half a file.
    try encoder.encode(settings).write(to: destination, options: .atomic)
  }
}
