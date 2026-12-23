import Foundation

/// Which display the panel hangs from.
public enum PanelScreen: String, Codable, CaseIterable, Sendable {
  case pointer, main
}

public struct AppSettings: Codable, Equatable, Sendable {
  public static let currentVersion = 1
  public static let delays = 0.1...1.5

  public var version = AppSettings.currentVersion
  public var hoverOpens = true
  public var hoverDelay = 0.25
  public var showDockIcon = false
  public var panelScreen = PanelScreen.pointer
  /// For Macs where something else already lives at the very top.
  public var panelBelowMenuBar = false
  /// Needs the Accessibility permission, so it starts off.
  public var pasteForMe = false
  public var openShortcut = Shortcut.openPanel
  public var collectShortcut = Shortcut.collect
  /// Nothing is watched until the person has chosen the folder.
  public var screenshotFolder: String?
  public var copyScreenshots = true
  public var numberStamps = false
  public var copyOnFinish = true
  public var recentCount = 10
  public var exportFormat = ExportFormat.files
  public var captureShortcut = Shortcut.capture
  public var filesShortcut = Shortcut.files
  public var compression = Level.balanced
  public var lockKind = "mac-lock-dmg"
  /// Results go beside the original unless a folder is chosen.
  public var saveFolder: String?
  public var jobOrder = FileJob.allCases
  public var switchedOff: Set<String> = []
  public var countsEnabled = true
  /// Nothing is counted until setup, which shows the switch, has been passed.
  public var setupDone = false

  public init() {}

  /// A missing or unusable value falls back to its default, so old files keep working.
  public init(from decoder: any Decoder) throws {
    let values = try decoder.container(keyedBy: CodingKeys.self)
    hoverOpens = (try? values.decode(Bool.self, forKey: .hoverOpens)) ?? hoverOpens
    showDockIcon = (try? values.decode(Bool.self, forKey: .showDockIcon)) ?? showDockIcon
    panelScreen = (try? values.decode(PanelScreen.self, forKey: .panelScreen)) ?? panelScreen
    panelBelowMenuBar = (try? values.decode(Bool.self, forKey: .panelBelowMenuBar)) ?? panelBelowMenuBar
    pasteForMe = (try? values.decode(Bool.self, forKey: .pasteForMe)) ?? pasteForMe
    let delay = (try? values.decode(Double.self, forKey: .hoverDelay)) ?? hoverDelay
    hoverDelay = min(max(delay, Self.delays.lowerBound), Self.delays.upperBound)
    if let shortcut = try? values.decode(Shortcut.self, forKey: .openShortcut), shortcut.isUsable {
      openShortcut = shortcut
    }
    if let shortcut = try? values.decode(Shortcut.self, forKey: .collectShortcut), shortcut.isUsable {
      collectShortcut = shortcut
    }
    screenshotFolder = try? values.decode(String.self, forKey: .screenshotFolder)
    copyScreenshots = (try? values.decode(Bool.self, forKey: .copyScreenshots)) ?? copyScreenshots
    numberStamps = (try? values.decode(Bool.self, forKey: .numberStamps)) ?? numberStamps
    copyOnFinish = (try? values.decode(Bool.self, forKey: .copyOnFinish)) ?? copyOnFinish
    if let count = try? values.decode(Int.self, forKey: .recentCount) {
      recentCount = min(max(count, 1), 100)
    }
    exportFormat = (try? values.decode(ExportFormat.self, forKey: .exportFormat)) ?? exportFormat
    if let shortcut = try? values.decode(Shortcut.self, forKey: .captureShortcut), shortcut.isUsable {
      captureShortcut = shortcut
    }
    if let shortcut = try? values.decode(Shortcut.self, forKey: .filesShortcut), shortcut.isUsable {
      filesShortcut = shortcut
    }
    compression = (try? values.decode(Level.self, forKey: .compression)) ?? compression
    if let kind = try? values.decode(String.self, forKey: .lockKind),
      ["mac-lock-dmg", "lock-zip"].contains(kind)
    {
      lockKind = kind
    }
    saveFolder = try? values.decode(String.self, forKey: .saveFolder)
    if let order = try? values.decode([FileJob].self, forKey: .jobOrder), Set(order).count == FileJob.allCases.count {
      jobOrder = order
    }
    switchedOff = (try? values.decode(Set<String>.self, forKey: .switchedOff)) ?? switchedOff
    countsEnabled = (try? values.decode(Bool.self, forKey: .countsEnabled)) ?? countsEnabled
    setupDone = (try? values.decode(Bool.self, forKey: .setupDone)) ?? setupDone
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
