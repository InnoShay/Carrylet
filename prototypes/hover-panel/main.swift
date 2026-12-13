// Throwaway: a top-centre panel that never takes focus and opens for a file drag.
import AppKit

@MainActor
final class Hotspot: NSView {
  var onEnter: () -> Void = {}
  var onExit: () -> Void = {}
  var onDrop: ([URL]) -> Void = { _ in }

  override init(frame: NSRect) {
    super.init(frame: frame)
    registerForDraggedTypes([.fileURL])
  }

  required init?(coder: NSCoder) { nil }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    trackingAreas.forEach(removeTrackingArea)
    addTrackingArea(
      NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeAlways], owner: self))
  }

  override func mouseEntered(with event: NSEvent) { onEnter() }
  override func mouseExited(with event: NSEvent) { onExit() }

  override func draggingEntered(_ sender: any NSDraggingInfo) -> NSDragOperation {
    onEnter()
    return .copy
  }

  override func performDragOperation(_ sender: any NSDraggingInfo) -> Bool {
    let urls = sender.draggingPasteboard.readObjects(forClasses: [NSURL.self]) as? [URL] ?? []
    onDrop(urls)
    return !urls.isEmpty
  }
}

final class Panel: NSPanel {
  // Typing must work in the panel while the other app stays active.
  override var canBecomeKey: Bool { true }
}

@MainActor
final class Controller {
  private let closed = NSSize(width: 220, height: 32)
  private let opened = NSSize(width: 640, height: 184)
  private let panel: Panel
  private let label = NSTextField(labelWithString: "")
  private let field = NSTextField(string: "")
  private var pending: DispatchWorkItem?

  init() {
    panel = Panel(
      contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered,
      defer: false)
    panel.level = .statusBar
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
    panel.backgroundColor = .black
    panel.hidesOnDeactivate = false

    let hotspot = Hotspot(frame: NSRect(origin: .zero, size: opened))
    label.textColor = .white
    label.frame = NSRect(x: 20, y: 90, width: 600, height: 24)
    field.placeholderString = "Type here while the other app stays active"
    field.frame = NSRect(x: 20, y: 40, width: 600, height: 24)
    hotspot.addSubview(label)
    hotspot.addSubview(field)
    hotspot.onEnter = { [weak self] in self?.schedule(open: true, after: 0.25) }
    hotspot.onExit = { [weak self] in self?.schedule(open: false, after: 0.42) }
    hotspot.onDrop = { [weak self] urls in
      let names = urls.map(\.lastPathComponent).joined(separator: ", ")
      self?.label.stringValue = "Got \(names)"
      print("Dropped: \(names)")
    }
    panel.contentView = hotspot
    show(open: false)
    panel.orderFrontRegardless()
  }

  private func schedule(open: Bool, after delay: TimeInterval) {
    pending?.cancel()
    let work = DispatchWorkItem { [weak self] in
      MainActor.assumeIsolated { self?.show(open: open) }
    }
    pending = work
    DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
  }

  private func show(open: Bool) {
    let pointer = NSEvent.mouseLocation
    let screens = NSScreen.screens
    guard let screen = screens.first(where: { $0.frame.contains(pointer) }) ?? screens.first
    else { return }
    let size = open ? opened : closed
    // The content is pinned to the top of the panel as it grows.
    panel.contentView?.setBoundsOrigin(NSPoint(x: 0, y: opened.height - size.height))
    panel.setFrame(
      NSRect(
        x: screen.frame.midX - size.width / 2, y: screen.frame.maxY - size.height,
        width: size.width, height: size.height),
      display: true)
    let front = NSWorkspace.shared.frontmostApplication?.localizedName ?? "unknown"
    label.stringValue = "Active app: \(front)"
    print(
      "\(open ? "Open" : "Closed"). Active app: \(front). Notch height: \(screen.safeAreaInsets.top)")
  }
}

setvbuf(stdout, nil, _IOLBF, 0)
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let controller = Controller()
app.run()
