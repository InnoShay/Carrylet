import AppKit
import CarryletCore
import SwiftUI

/// Catches the pointer and dragged files at the top of the screen.
final class HotspotView: NSView {
  var onPointer: (Bool) -> Void = { _ in }
  var onDrag: (URL?, CGFloat) -> Void = { _, _ in }
  var onDragOut: () -> Void = {}
  var onDrop: (URL, CGFloat) -> Bool = { _, _ in false }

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

  override func mouseEntered(with event: NSEvent) { onPointer(true) }
  override func mouseExited(with event: NSEvent) { onPointer(false) }

  private func file(_ info: any NSDraggingInfo) -> URL? {
    info.draggingPasteboard.readObjects(forClasses: [NSURL.self])?.first as? URL
  }

  override func draggingEntered(_ sender: any NSDraggingInfo) -> NSDragOperation {
    onDrag(file(sender), sender.draggingLocation.x)
    return .copy
  }

  override func draggingUpdated(_ sender: any NSDraggingInfo) -> NSDragOperation {
    onDrag(file(sender), sender.draggingLocation.x)
    return .copy
  }

  override func draggingExited(_ sender: (any NSDraggingInfo)?) { onDragOut() }

  override func performDragOperation(_ sender: any NSDraggingInfo) -> Bool {
    file(sender).map { onDrop($0, sender.draggingLocation.x) } ?? false
  }
}

@MainActor
final class PanelController {
  let model = PanelModel()
  private var hover = Hover()
  private let clipboard: ClipboardService
  private let window: KeyPanel
  private let hotspot = HotspotView(frame: .zero)
  private var timer: Task<Void, Never>?
  private var monitors: [Any] = []
  private var dragging = false
  /// The padding either side of the tiles.
  private let inset: CGFloat = 24

  var onOpenTool: (Tool, String?, NSScreen?) -> Void = { _, _, _ in }
  var onSettings: () -> Void = {}
  var onCollect: () -> Void = {}
  var onShelf: () -> Void = {}
  var onAddPicture: (URL) -> Void = { _ in }

  init(clipboard: ClipboardService) {
    self.clipboard = clipboard
    window = KeyPanel(
      contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered,
      defer: false)
    window.level = .statusBar
    window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
    window.backgroundColor = .clear
    window.isOpaque = false
    window.hasShadow = false
    window.hidesOnDeactivate = false

    let view = NSHostingView(rootView: PanelView(model: model))
    view.sizingOptions = []
    view.autoresizingMask = [.width, .height]
    hotspot.addSubview(view)
    window.contentView = hotspot
    connect()
  }

  private func connect() {
    model.onRead = { [weak self] in self?.read() }
    model.onOpen = { [weak self] tool in self?.open(tool) }
    model.onPin = { [weak self] in
      guard let self else { return }
      model.pinned.toggle()
      hover.held = model.pinned
    }
    model.onCollect = { [weak self] in self?.onCollect() }
    model.onShelf = { [weak self] in
      self?.send(.dismiss)
      self?.onShelf()
    }
    model.onSettings = { [weak self] in
      self?.send(.dismiss)
      self?.onSettings()
    }
    hotspot.onPointer = { [weak self] inside in
      self?.send(inside ? .pointerIn : .pointerOut)
    }
    hotspot.onDrag = { [weak self] file, x in self?.drag(file, x) }
    hotspot.onDragOut = { [weak self] in
      self?.dragging = false
      self?.send(.dragOut)
    }
    hotspot.onDrop = { [weak self] file, x in self?.drop(file, x) ?? false }
  }

  func start(_ settings: AppSettings) {
    apply(settings)
    position()
    window.orderFrontRegardless()
    let outside = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) {
      [weak self] _ in
      MainActor.assumeIsolated {
        if self?.model.pinned == false { self?.send(.dismiss) }
      }
    }
    let keys = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
      let code = event.keyCode
      let command = event.modifierFlags.contains(.command)
      let characters = event.charactersIgnoringModifiers ?? ""
      let mine = MainActor.assumeIsolated {
        guard let self, self.window.isKeyWindow else { return false }
        return self.key(code, command: command, characters: characters)
      }
      return mine ? nil : event
    }
    monitors = [outside, keys].compactMap { $0 }
    NotificationCenter.default.addObserver(
      forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main
    ) { [weak self] _ in
      MainActor.assumeIsolated { self?.position() }
    }
  }

  func apply(_ settings: AppSettings) {
    hover.delay = settings.hoverDelay
    hover.hoverOpens = settings.hoverOpens
  }

  /// Keeps the panel's view of the shelf up to date.
  func show(recent: [Shot], collected: Int?) {
    model.recent = recent
    model.collected = collected
    position()
  }

  func toggle() {
    send(.shortcut)
    if model.state != .closed { window.makeKey() }
  }

  private func key(_ code: UInt16, command: Bool, characters: String) -> Bool {
    guard model.state == .open else { return false }
    let tools = model.tools
    switch code {
    case 53: send(.dismiss)
    case 123: model.selected = (model.selected + tools.count - 1) % tools.count
    case 124: model.selected = (model.selected + 1) % tools.count
    case 36: open(tools[min(model.selected, tools.count - 1)])
    default:
      guard command else { return false }
      if characters == "v" {
        read()
      } else if let number = Int(characters), (1...tools.count).contains(number) {
        open(tools[number - 1])
      } else {
        return false
      }
    }
    return true
  }

  private func read() {
    switch clipboard.read() {
    case .text(let text, _):
      model.text = text
      model.message = "Choose a tool to open this text in."
    case .unavailable(let kind):
      model.message = "Not read: \(ClipboardRules.describe(kind).lowercased())."
    }
  }

  private func open(_ tool: Tool) {
    let text = model.text
    let screen = window.screen
    send(.dismiss)
    onOpenTool(tool, text, screen)
  }

  private func drag(_ file: URL?, _ x: CGFloat) {
    model.dragTools = file.map(DroppedFile.tools) ?? []
    if let file, DroppedFile.isPicture(file) {
      model.dragTitle = "Drop to add it to the shelf"
    } else {
      model.dragTitle = model.dragTools.isEmpty ? "Carrylet cannot open this file yet" : "Drop on a tool"
    }
    model.selected = tile(x) ?? -1
    if !dragging {
      dragging = true
      send(.dragIn)
    }
  }

  private func tile(_ x: CGFloat) -> Int? {
    guard model.state == .drag else { return nil }
    return PanelLayout.tile(
      at: x - inset, width: hotspot.bounds.width - inset * 2, count: model.dragTools.count)
  }

  private func drop(_ file: URL, _ x: CGFloat) -> Bool {
    dragging = false
    if DroppedFile.isPicture(file) {
      onAddPicture(file)
      send(.dismiss)
      return true
    }
    let tools = DroppedFile.tools(for: file)
    guard let first = tools.first else {
      send(.dismiss)
      return false
    }
    let tool = tile(x).map { tools[$0] } ?? first
    do {
      let text = try DroppedFile.text(of: file)
      model.text = text
      open(tool)
      return true
    } catch {
      model.message =
        error as? DroppedFile.Problem == .tooBig
        ? "That file is over 5 MB." : "That file could not be read as text."
      return false
    }
  }

  private func send(_ event: Hover.Event) {
    switch hover.handle(event) {
    case .wait(let seconds, let open):
      timer?.cancel()
      timer = Task { [weak self] in
        try? await Task.sleep(for: .seconds(seconds))
        if !Task.isCancelled { self?.send(.timer(open: open)) }
      }
    case .stopWaiting:
      timer?.cancel()
    case .show(let state):
      timer?.cancel()
      show(state)
    case nil:
      break
    }
  }

  private func show(_ state: PanelState) {
    model.state = state
    if state == .closed {
      model.text = nil
      model.message = ""
      model.pinned = false
      model.selected = 0
    } else {
      model.clipboard = clipboard.kind
    }
    position()
  }

  /// On the screen the pointer is on.
  private func position() {
    let pointer = NSEvent.mouseLocation
    let screen =
      NSScreen.screens.first { NSMouseInRect(pointer, $0.frame, false) } ?? NSScreen.screens.first
    guard let screen else { return }
    let shape = ScreenShape(
      frame: screen.frame, safeTop: screen.safeAreaInsets.top,
      leftOfNotch: screen.auxiliaryTopLeftArea?.width ?? 0,
      rightOfNotch: screen.auxiliaryTopRightArea?.width ?? 0)
    model.safeTop = shape.safeTop
    model.hasNotch = shape.hasNotch
    window.setFrame(
      PanelLayout.frame(model.state, on: shape, collecting: model.collected != nil), display: true)
  }
}
