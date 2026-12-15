/// What may be read from the clipboard, following nspasteboard.org.
public enum ClipboardRules {
  public enum Kind: Equatable, Sendable {
    case empty, secret, text, image, files, other
  }

  private static let hidden: Set<String> = [
    "org.nspasteboard.ConcealedType", "org.nspasteboard.TransientType",
  ]

  /// Decided from the type names alone, before anything is read.
  public static func kind(of types: [String]) -> Kind {
    if types.isEmpty { return .empty }
    if types.contains(where: hidden.contains) { return .secret }
    if types.contains("public.file-url") { return .files }
    if types.contains("public.utf8-plain-text") || types.contains("public.html") { return .text }
    if types.contains("public.png") || types.contains("public.tiff") { return .image }
    return .other
  }

  public static func describe(_ kind: Kind) -> String {
    switch kind {
    case .empty: "Nothing"
    case .secret: "Marked private, not read"
    case .text: "Text"
    case .image: "A picture"
    case .files: "A file"
    case .other: "Something else"
    }
  }
}
