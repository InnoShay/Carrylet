import AppKit
import CarryletCore

/// A window that takes typing while the app the person was in stays active.
final class KeyPanel: NSPanel {
  override var canBecomeKey: Bool { true }
}

@MainActor
final class ToolWindow {
  private let host: WebHost
  private let window: KeyPanel

  init(host: WebHost) {
    self.host = host
    window = KeyPanel(
      contentRect: NSRect(x: 0, y: 0, width: 1000, height: 700),
      styleMask: [.titled, .closable, .resizable, .nonactivatingPanel], backing: .buffered,
      defer: false)
    window.level = .floating
    window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    window.hidesOnDeactivate = false
    window.isReleasedWhenClosed = false
    window.minSize = NSSize(width: 380, height: 420)
    window.contentView = host.view
  }

  func show(_ tool: Tool, text: String? = nil, on screen: NSScreen?) {
    host.open(tool, text: text)
    window.title = tool.name
    if !window.isVisible, let area = (screen ?? NSScreen.main)?.visibleFrame {
      let size = NSSize(
        width: min(window.frame.width, area.width), height: min(window.frame.height, area.height))
      window.setFrame(
        NSRect(
          x: area.midX - size.width / 2, y: area.maxY - size.height, width: size.width,
          height: size.height), display: true)
    }
    window.makeKeyAndOrderFront(nil)
  }
}
