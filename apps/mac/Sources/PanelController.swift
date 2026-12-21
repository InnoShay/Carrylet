import AppKit
import CarryletCore
import SwiftUI

/// Catches the pointer and dragged files at the top of the screen.
final class HotspotView: NSView {
  var onPointer: (Bool) -> Void = { _ in }
  var onDrag: ([URL], NSPoint) -> Void = { _, _ in }
  var onDragOut: () -> Void = {}
  var onDrop: ([URL], NSPoint) -> Bool = { _, _ in false }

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

  private func files(_ info: any NSDraggingInfo) -> [URL] {
    let found = info.draggingPasteboard.readObjects(
      forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true])
    return found as? [URL] ?? []
  }

  override func draggingEntered(_ sender: any NSDraggingInfo) -> NSDragOperation {
    onDrag(files(sender), sender.draggingLocation)
    return .copy
  }

  override func draggingUpdated(_ sender: any NSDraggingInfo) -> NSDragOperation {
    onDrag(files(sender), sender.draggingLocation)
    return .copy
  }

  override func draggingExited(_ sender: (any NSDraggingInfo)?) { onDragOut() }

  override func performDragOperation(_ sender: any NSDraggingInfo) -> Bool {
    onDrop(files(sender), sender.draggingLocation)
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
  private var resting: Task<Void, Never>?
  private var picked: [PickedFile] = []
  private var jobOrder = FileJob.allCases
  private var switchedOff: Set<String> = []
  private var place = PanelScreen.pointer
  private var belowMenuBar = false

  var onOpenTool: (Tool, String?, NSScreen?) -> Void = { _, _, _ in }
  var onSettings: () -> Void = {}
  var onCollect: () -> Void = {}
  var onShelf: () -> Void = {}
  var onAddPicture: (URL) -> Void = { _ in }
  var onFiles: ([URL], FileJob?) -> Void = { _, _ in }
  var onRun: (FileAction, [PickedFile]) -> Void = { _, _ in }
  var onOpened: () -> Void = {}
  var onDropped: () -> Void = {}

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
    model.onFiles = { [weak self] in
      self?.send(.dismiss)
      self?.onFiles([], nil)
    }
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
    hotspot.onDrag = { [weak self] files, point in self?.drag(files, point) }
    hotspot.onDragOut = { [weak self] in
      self?.endDrag()
      self?.send(.dragOut)
    }
    hotspot.onDrop = { [weak self] files, point in self?.drop(files, point) ?? false }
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
    jobOrder = settings.jobOrder
    switchedOff = settings.switchedOff
    place = settings.panelScreen
    belowMenuBar = settings.panelBelowMenuBar
    position()
  }

  /// Keeps the panel's view of the shelf up to date.
  func show(recent: [Shot], collected: Int?) {
    model.recent = recent
    model.collected = collected
    position()
  }

  func show(working: [JobQueue.Job]) {
    let resized = working.isEmpty != model.working.isEmpty
    model.working = working
    if resized { position() }
  }

  func toggle() {
    send(.shortcut)
    if model.state != .closed { window.makeKey() }
  }

  private func key(_ code: UInt16, command: Bool, characters: String) -> Bool {
    guard model.state == .open else { return false }
    let tools = Tool.allCases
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

  private func drag(_ files: [URL], _ point: NSPoint) {
    if !dragging {
      dragging = true
      picked = files.map { PickedFile($0) }
      model.dragTiles = PanelTile.tiles(
        for: picked, order: jobOrder, python: Addon.bundledPython != nil)
      model.dragTitle = model.dragTiles.isEmpty ? "We can't read this kind of file yet" : "Drop on a tile"
      model.selected = -1
      send(.dragIn)
    }
    if !model.choices.isEmpty, point.y < inset + PanelLayout.choicesHeight {
      model.choice = slot(point.x, of: model.choices.count) ?? -1
      return
    }
    model.choice = -1
    let over = model.state == .drag ? slot(point.x, of: model.dragTiles.count) ?? -1 : -1
    guard over != model.selected else { return }
    model.selected = over
    showChoices([])
    resting?.cancel()
    guard model.dragTiles.indices.contains(over), let job = model.dragTiles[over].job,
      job == .convert || job == .compress || job == .merge
    else { return }
    // A short rest on a tile opens what it can do.
    resting = Task { [weak self] in
      try? await Task.sleep(for: .seconds(0.6))
      guard let self, !Task.isCancelled else { return }
      showChoices(
        Array(
          FileAction.offers(job, for: picked, switchedOff: switchedOff)
            .filter { $0.engine != .pandoc && $0.engine != .python }.prefix(5)))
    }
  }

  private func showChoices(_ choices: [FileAction]) {
    guard choices != model.choices else { return }
    model.choices = choices
    model.choice = -1
    position()
  }

  private func slot(_ x: CGFloat, of count: Int) -> Int? {
    PanelLayout.tile(at: x - inset, width: hotspot.bounds.width - inset * 2, count: count)
  }

  private func endDrag() {
    dragging = false
    resting?.cancel()
    showChoices([])
  }

  private func drop(_ files: [URL], _ point: NSPoint) -> Bool {
    let tiles = model.dragTiles
    let choice = point.y < inset + PanelLayout.choicesHeight && model.choices.indices.contains(model.choice)
      ? model.choices[model.choice] : nil
    let over = slot(point.x, of: tiles.count)
    let dropped = picked
    endDrag()
    if !files.isEmpty { onDropped() }
    if let choice {
      send(.dismiss)
      onRun(choice, dropped)
      return true
    }
    guard let tile = over.map({ tiles[$0] }) ?? tiles.first, let first = files.first else {
      send(.dismiss)
      return false
    }
    switch tile {
    case .shelf:
      files.forEach(onAddPicture)
      send(.dismiss)
    case .job, .unzip:
      send(.dismiss)
      onFiles(files, tile.job)
    case .tool(let tool):
      do {
        model.text = try DroppedFile.text(of: first)
        open(tool)
      } catch {
        model.message =
          error as? DroppedFile.Problem == .tooBig
          ? "That file is over 5 MB." : "That file could not be read as text."
        return false
      }
    }
    return true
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
      if state == .open { onOpened() }
    }
    position()
  }

  /// On the screen the person chose.
  private func position() {
    let pointer = NSEvent.mouseLocation
    let under =
      place == .pointer ? NSScreen.screens.first { NSMouseInRect(pointer, $0.frame, false) } : nil
    // The first screen is the one with the menu bar.
    let screen = under ?? NSScreen.screens.first
    guard let screen else { return }
    var shape = ScreenShape(
      frame: screen.frame, safeTop: screen.safeAreaInsets.top,
      leftOfNotch: screen.auxiliaryTopLeftArea?.width ?? 0,
      rightOfNotch: screen.auxiliaryTopRightArea?.width ?? 0)
    if belowMenuBar {
      shape = shape.below(menuBar: screen.frame.maxY - screen.visibleFrame.maxY)
    }
    model.safeTop = shape.safeTop
    model.hasNotch = shape.hasNotch
    window.setFrame(
      PanelLayout.frame(
        model.state, on: shape, collecting: model.collected != nil, choosing: !model.choices.isEmpty,
        working: !model.working.isEmpty),
      display: true)
  }
}
