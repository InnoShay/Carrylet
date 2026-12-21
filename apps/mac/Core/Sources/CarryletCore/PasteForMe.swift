public enum PasteForMe {
  /// Keys are sent only when the person asked for it, macOS allows it, and the app in
  /// front is someone else's.
  public static func shouldPaste(enabled: Bool, trusted: Bool, front: String?, own: String) -> Bool {
    enabled && trusted && front != nil && front != own
  }
}
