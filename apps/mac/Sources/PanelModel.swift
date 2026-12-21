import CarryletCore
import CoreGraphics
import Foundation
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
  var dragTiles: [PanelTile] = []
  /// What the tile under a resting file can do with it.
  var choices: [FileAction] = []
  var choice = -1
  var dragTitle = ""
  var message = ""
  var recent: [Shot] = []
  /// Shots in the set being collected, or nil when not collecting.
  var collected: Int?
  /// File jobs not finished yet, the one under way first.
  var working: [JobQueue.Job] = []

  var tiles: [PanelTile] { state == .drag ? dragTiles : Tool.allCases.map(PanelTile.tool) }

  var onRead: () -> Void = {}
  var onOpen: (Tool) -> Void = { _ in }
  var onFiles: () -> Void = {}
  var onPin: () -> Void = {}
  var onSettings: () -> Void = {}
  var onCollect: () -> Void = {}
  var onShelf: () -> Void = {}
  var onCancelJob: (UUID) -> Void = { _ in }
}
