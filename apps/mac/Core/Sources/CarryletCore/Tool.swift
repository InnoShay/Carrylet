/// The seven tools that work on text. The web build holds their screens.
public enum Tool: String, CaseIterable, Sendable {
  case cleanCopy, safePaste, whatChanged, fixJson, tableMover, logTrim, chatCard

  public var name: String {
    switch self {
    case .cleanCopy: "Clean Copy"
    case .safePaste: "Safe Paste"
    case .whatChanged: "What Changed"
    case .fixJson: "Fix JSON"
    case .tableMover: "Table Mover"
    case .logTrim: "Log Trim"
    case .chatCard: "Chat Card"
    }
  }

  public var path: String {
    switch self {
    case .cleanCopy: "/clean-copy"
    case .safePaste: "/safe-paste"
    case .whatChanged: "/what-changed"
    case .fixJson: "/fix-json"
    case .tableMover: "/table-mover"
    case .logTrim: "/log-trim"
    case .chatCard: "/chat-card"
    }
  }

  public var symbol: String {
    switch self {
    case .cleanCopy: "sparkles"
    case .safePaste: "lock.shield"
    case .whatChanged: "arrow.left.arrow.right"
    case .fixJson: "curlybraces"
    case .tableMover: "tablecells"
    case .logTrim: "scissors"
    case .chatCard: "photo"
    }
  }
}
