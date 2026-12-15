import AppKit
import CarryletCore

/// The only code that touches the clipboard, and only when the person asks.
@MainActor
struct ClipboardService {
  enum Read: Equatable {
    case text(String, html: String?)
    case unavailable(ClipboardRules.Kind)
  }

  var board = NSPasteboard.general

  /// From the type names, so nothing is read just by looking.
  var kind: ClipboardRules.Kind {
    ClipboardRules.kind(of: (board.types ?? []).map(\.rawValue))
  }

  func read() -> Read {
    let kind = kind
    guard kind == .text, let text = board.string(forType: .string) else { return .unavailable(kind) }
    return .text(text, html: board.string(forType: .html))
  }

  func write(_ text: String, html: String?) -> Bool {
    board.clearContents()
    let plain = board.setString(text, forType: .string)
    guard let html else { return plain }
    return board.setString(html, forType: .html) && plain
  }

  func writeImage(_ png: Data) -> Bool {
    board.clearContents()
    return board.setData(png, forType: .png)
  }
}
