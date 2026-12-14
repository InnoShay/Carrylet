import CarryletCore
import CoreGraphics
import Observation

/// What the panel is showing.
@MainActor
@Observable
final class PanelModel {
  var state = PanelState.closed
  var safeTop: CGFloat = 0
  var hasNotch = false
  var clipboard = ClipboardRules.Kind.empty
  /// Held only after the person presses Read, and dropped when the panel closes.
  var text: String?
  var selected = 0
  var pinned = false
  var dragTools: [Tool] = []
  var dragTitle = ""
  var message = ""
  var recent: [Shot] = []
  /// Shots in the set being collected, or nil when not collecting.
  var collected: Int?

  var tools: [Tool] { state == .drag ? dragTools : Tool.allCases }

  var onRead: () -> Void = {}
  var onOpen: (Tool) -> Void = { _ in }
  var onPin: () -> Void = {}
  var onSettings: () -> Void = {}
  var onCollect: () -> Void = {}
  var onShelf: () -> Void = {}
}
