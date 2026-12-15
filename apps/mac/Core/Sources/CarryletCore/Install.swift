import Foundation

public enum Install {
  /// True when the app is running from somewhere it should not stay: a disk image or Downloads.
  public static func shouldOfferMove(from app: URL, home: URL) -> Bool {
    let path = app.resolvingSymlinksInPath().path
    return path.hasPrefix("/Volumes/") || path.hasPrefix(home.appending(path: "Downloads").path + "/")
      // macOS runs a freshly downloaded app from a hidden read-only copy.
      || path.contains("/AppTranslocation/")
  }
}
