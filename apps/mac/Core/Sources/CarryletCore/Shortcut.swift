/// A key with its modifiers, as the person chose it.
public struct Shortcut: Codable, Equatable, Sendable {
  public var keyCode: UInt32
  public var key: String
  public var control: Bool
  public var option: Bool
  public var command: Bool
  public var shift: Bool

  public init(
    keyCode: UInt32, key: String, control: Bool = false, option: Bool = false,
    command: Bool = false, shift: Bool = false
  ) {
    self.keyCode = keyCode
    self.key = key
    self.control = control
    self.option = option
    self.command = command
    self.shift = shift
  }

  /// Control Option V.
  public static let openPanel = Shortcut(keyCode: 9, key: "V", control: true, option: true)

  /// Control Option S.
  public static let collect = Shortcut(keyCode: 1, key: "S", control: true, option: true)

  /// Control Option C.
  public static let files = Shortcut(keyCode: 8, key: "C", control: true, option: true)

  /// Control Option A.
  public static let capture = Shortcut(keyCode: 0, key: "A", control: true, option: true)

  /// Shift alone would take a letter away from typing everywhere.
  public var isUsable: Bool { (control || option || command) && !key.isEmpty }

  public var label: String {
    (control ? "⌃" : "") + (option ? "⌥" : "") + (shift ? "⇧" : "") + (command ? "⌘" : "") + key
  }
}
