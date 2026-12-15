/// When the panel opens and closes. Time is kept by the caller.
public struct Hover: Sendable {
  public enum Event: Sendable {
    case pointerIn, pointerOut, dragIn, dragOut, dismiss, shortcut
    case timer(open: Bool)
  }

  public enum Effect: Equatable, Sendable {
    case wait(seconds: Double, thenOpen: Bool)
    case show(PanelState)
    case stopWaiting
  }

  public static let closeDelay = 0.42

  public private(set) var state = PanelState.closed
  public var delay = 0.25
  public var hoverOpens = true
  /// Typing or a pin keeps it up when the pointer wanders off.
  public var held = false
  private var dragging = false

  public init() {}

  public mutating func handle(_ event: Event) -> Effect? {
    switch event {
    case .pointerIn:
      if state != .closed { return .stopWaiting }
      return hoverOpens ? .wait(seconds: delay, thenOpen: true) : nil
    case .pointerOut:
      if state == .closed { return .stopWaiting }
      return held ? nil : .wait(seconds: Self.closeDelay, thenOpen: false)
    case .dragIn:
      dragging = true
      // A file only passing the top of the screen should not open anything.
      return state == .closed ? .wait(seconds: delay, thenOpen: true) : show(.drag)
    case .dragOut:
      dragging = false
      return state == .closed ? .stopWaiting : .wait(seconds: Self.closeDelay, thenOpen: false)
    case .timer(let open):
      if open { return show(dragging ? .drag : .open) }
      return show(.closed)
    case .shortcut:
      return show(state == .closed ? .open : .closed)
    case .dismiss:
      return show(.closed)
    }
  }

  private mutating func show(_ next: PanelState) -> Effect {
    state = next
    if next == .closed {
      held = false
      dragging = false
    }
    return .show(next)
  }
}
