import AppKit
import CarryletCore

/// The menu bar item, and the hidden menu that makes copy and paste keys work.
@MainActor
final class MenuBar: NSObject {
  private let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
  var onPanel: () -> Void = {}
  var onTool: (Tool) -> Void = { _ in }
  var onSettings: () -> Void = {}
  var onShelf: () -> Void = {}
  var onCollect: () -> Void = {}
  var onCapture: () -> Void = {}
  var onFiles: () -> Void = {}
  var onSetup: () -> Void = {}
  var onUpdate: () -> Void = {}

  override init() {
    super.init()
    item.button?.image = Self.mark()
    item.button?.setAccessibilityLabel("Carrylet")
    let menu = NSMenu()
    menu.addItem(entry("Open panel", #selector(panel)))
    menu.addItem(entry("Start or finish a set", #selector(collect)))
    menu.addItem(entry("Capture an area", #selector(capture)))
    menu.addItem(entry("Screenshot Shelf", #selector(shelf)))
    menu.addItem(entry("File Tools", #selector(files)))
    menu.addItem(.separator())
    for tool in Tool.allCases {
      let entry = entry(tool.name, #selector(tool(_:)))
      entry.representedObject = tool.rawValue
      menu.addItem(entry)
    }
    menu.addItem(.separator())
    menu.addItem(entry("Settings…", #selector(settings)))
    menu.addItem(entry("Set up again…", #selector(setup)))
    menu.addItem(entry("Report a problem…", #selector(report)))
    menu.addItem(
      NSMenuItem(
        title: "Quit Carrylet", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
    item.menu = menu
  }

  /// Added only when this build can be updated.
  func offerUpdates() {
    guard let index = item.menu?.items.firstIndex(where: { $0.action == #selector(settings) }) else {
      return
    }
    item.menu?.insertItem(entry("Check for updates…", #selector(update)), at: index + 1)
  }

  private func entry(_ title: String, _ action: Selector) -> NSMenuItem {
    let entry = NSMenuItem(title: title, action: action, keyEquivalent: "")
    entry.target = self
    return entry
  }

  /// Opens a filled-in issue the person reads before sending. It never holds content.
  @objc private func report() {
    let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
    guard let address = ProblemReport.address(version: version ?? "unknown") else { return }
    NSWorkspace.shared.open(address)
  }

  @objc private func panel() { onPanel() }
  @objc private func settings() { onSettings() }
  @objc private func shelf() { onShelf() }
  @objc private func files() { onFiles() }
  @objc private func setup() { onSetup() }
  @objc private func update() { onUpdate() }
  @objc private func collect() { onCollect() }
  @objc private func capture() { onCapture() }
  @objc private func tool(_ sender: NSMenuItem) {
    if let name = sender.representedObject as? String, let tool = Tool(rawValue: name) {
      onTool(tool)
    }
  }

  /// The logo, drawn as a template so it follows the menu bar's colour.
  private static func mark() -> NSImage {
    let image = NSImage(size: NSSize(width: 18, height: 18), flipped: true) { _ in
      let unit = 18.0 / 32
      NSColor.black.set()
      NSBezierPath(
        roundedRect: NSRect(x: 9 * unit, y: 4 * unit, width: 14 * unit, height: 13 * unit),
        xRadius: 4.5 * unit, yRadius: 4.5 * unit
      ).fill()
      let cup = NSBezierPath()
      cup.move(to: NSPoint(x: 4 * unit, y: 15.5 * unit))
      cup.curve(
        to: NSPoint(x: 16 * unit, y: 28 * unit),
        controlPoint1: NSPoint(x: 4 * unit, y: 23.5 * unit),
        controlPoint2: NSPoint(x: 8 * unit, y: 28 * unit))
      cup.curve(
        to: NSPoint(x: 28 * unit, y: 15.5 * unit),
        controlPoint1: NSPoint(x: 24 * unit, y: 28 * unit),
        controlPoint2: NSPoint(x: 28 * unit, y: 23.5 * unit))
      cup.lineWidth = 3.4 * unit
      cup.lineCapStyle = .round
      cup.stroke()
      return true
    }
    image.isTemplate = true
    return image
  }

  static func editMenu() -> NSMenu {
    let main = NSMenu()
    let holder = NSMenuItem()
    let edit = NSMenu(title: "Edit")
    for (title, action, key) in [
      ("Undo", Selector(("undo:")), "z"), ("Redo", Selector(("redo:")), "Z"),
      ("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"),
      ("Paste", #selector(NSText.paste(_:)), "v"),
      ("Select All", #selector(NSText.selectAll(_:)), "a"),
      ("Close", #selector(NSWindow.performClose(_:)), "w"),
    ] {
      edit.addItem(NSMenuItem(title: title, action: action, keyEquivalent: key))
    }
    holder.submenu = edit
    main.addItem(holder)
    return main
  }
}
