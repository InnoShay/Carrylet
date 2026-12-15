import Foundation

/// Finds screenshots that have appeared in a folder since it began looking.
public struct ScreenshotScanner: Sendable {
  public static let mark = "com.apple.metadata:kMDItemIsScreenCapture"
  private static let pictures: Set<String> = ["png", "jpg", "jpeg", "heic", "tiff", "gif"]

  public let folder: URL
  private var seen: Set<String>

  /// What is already there is never treated as new.
  public init(folder: URL) throws {
    self.folder = folder
    seen = Set(try Self.files(in: folder).map(\.lastPathComponent))
  }

  private static func files(in folder: URL) throws -> [URL] {
    try FileManager.default.contentsOfDirectory(
      at: folder, includingPropertiesForKeys: [.creationDateKey], options: .skipsHiddenFiles)
  }

  public static func isScreenshot(_ file: URL) -> Bool {
    getxattr(file.path, mark, nil, 0, 0, 0) > 0
  }

  /// New screenshots, oldest first. A file still being written is looked at again next time.
  public mutating func newShots(now: Date = Date()) throws -> [URL] {
    var found: [(URL, Date)] = []
    for file in try Self.files(in: folder) where !seen.contains(file.lastPathComponent) {
      let name = file.lastPathComponent
      guard Self.pictures.contains(file.pathExtension.lowercased()) else {
        seen.insert(name)
        continue
      }
      let created = (try? file.resourceValues(forKeys: [.creationDateKey]))?.creationDate ?? now
      let attributes = try? FileManager.default.attributesOfItem(atPath: file.path)
      let size = attributes?[.size] as? Int ?? 0
      if Self.isScreenshot(file) && size > 0 {
        seen.insert(name)
        found.append((file, created))
      } else if now.timeIntervalSince(created) > 10 {
        seen.insert(name)
      }
    }
    return found.sorted { ($0.1, $0.0.path) < ($1.1, $1.0.path) }.map(\.0)
  }

  /// When screenshots go to the clipboard alone, no file ever appears to be watched.
  public static var savesToClipboardOnly: Bool {
    UserDefaults(suiteName: "com.apple.screencapture")?.string(forKey: "target") == "clipboard"
  }

  /// Where macOS saves screenshots unless told otherwise.
  public static var systemFolder: URL {
    let chosen = UserDefaults(suiteName: "com.apple.screencapture")?.string(forKey: "location")
    let path = (chosen ?? "~/Desktop") as NSString
    return URL(fileURLWithPath: path.expandingTildeInPath, isDirectory: true)
  }
}
