import CoreGraphics

/// The facts about a screen that decide where the panel goes.
public struct ScreenShape: Equatable, Sendable {
  public var frame: CGRect
  /// Height taken by the camera housing, zero where there is none.
  public var safeTop: CGFloat
  /// Widths of the menu bar areas either side of the housing.
  public var leftOfNotch: CGFloat
  public var rightOfNotch: CGFloat

  public init(frame: CGRect, safeTop: CGFloat = 0, leftOfNotch: CGFloat = 0, rightOfNotch: CGFloat = 0)
  {
    self.frame = frame
    self.safeTop = safeTop
    self.leftOfNotch = leftOfNotch
    self.rightOfNotch = rightOfNotch
  }

  public var hasNotch: Bool { safeTop > 0 && leftOfNotch > 0 && rightOfNotch > 0 }

  /// The same screen as if it began under the menu bar.
  public func below(menuBar height: CGFloat) -> ScreenShape {
    var lower = frame
    lower.size.height -= height
    return ScreenShape(frame: lower)
  }
}

public enum PanelState: Equatable, Sendable {
  case closed, open, drag
}

public enum PanelLayout {
  public static let open = CGSize(width: 640, height: 212)
  public static let drag = CGSize(width: 600, height: 172)
  /// Room for a row of choices under the tiles.
  public static let choicesHeight: CGFloat = 40
  /// Room for the job under way in the open panel.
  public static let workingHeight: CGFloat = 36
  /// Shallow where there is no notch, so the menu bar under it stays usable.
  public static let pill = CGSize(width: 120, height: 6)

  /// Wider while collecting, to show the last shot and the count.
  public static let collecting = CGSize(width: 316, height: 32)

  public static func size(
    _ state: PanelState, on screen: ScreenShape, collecting isCollecting: Bool = false,
    choosing: Bool = false, working: Bool = false
  ) -> CGSize {
    let notch = CGSize(
      width: screen.frame.width - screen.leftOfNotch - screen.rightOfNotch, height: screen.safeTop)
    switch state {
    case .closed:
      if isCollecting || working {
        return CGSize(width: collecting.width, height: max(collecting.height, screen.safeTop))
      }
      return screen.hasNotch ? notch : pill
    case .open:
      let extra = working ? workingHeight : 0
      return CGSize(width: open.width, height: open.height + screen.safeTop + extra)
    case .drag:
      let extra = choosing ? choicesHeight : 0
      return CGSize(width: drag.width, height: drag.height + screen.safeTop + extra)
    }
  }

  /// Centred, hanging from the top edge. Screen coordinates start at the bottom.
  public static func frame(
    _ state: PanelState, on screen: ScreenShape, collecting: Bool = false, choosing: Bool = false,
    working: Bool = false
  ) -> CGRect {
    let size = size(
      state, on: screen, collecting: collecting, choosing: choosing, working: working)
    return CGRect(
      x: (screen.frame.midX - size.width / 2).rounded(), y: screen.frame.maxY - size.height,
      width: size.width, height: size.height)
  }

  /// Which of a row of equal tiles is under the pointer.
  public static func tile(at x: CGFloat, width: CGFloat, count: Int) -> Int? {
    guard count > 0, width > 0, x >= 0, x < width else { return nil }
    return Int(x / (width / CGFloat(count)))
  }
}
