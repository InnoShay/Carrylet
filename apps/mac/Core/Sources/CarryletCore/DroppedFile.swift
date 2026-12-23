import Foundation

/// Which tools can take a file that is dragged in, and reading it for them.
public enum DroppedFile {
  public static let limit = 5 * 1024 * 1024

  public enum Problem: Error, Equatable {
    case tooBig, notText
  }

  private static let pictures: Set<String> = [
    "png", "jpg", "jpeg", "heic", "tiff", "gif", "webp", "avif", "bmp",
  ]

  /// Pictures go to the shelf.
  public static func isPicture(_ file: URL) -> Bool {
    pictures.contains(file.pathExtension.lowercased())
  }

  public static func tools(for file: URL) -> [Tool] {
    switch file.pathExtension.lowercased() {
    case "json": [.fixJson, .safePaste, .whatChanged]
    case "log": [.logTrim, .safePaste]
    case "csv", "tsv": [.tableMover, .safePaste]
    case "txt", "md", "markdown", "html":
      [.cleanCopy, .safePaste, .whatChanged, .chatCard]
    default: []
    }
  }

  public static func text(of file: URL) throws -> String {
    // Asked of the disk each time: a URL remembers the size it saw first.
    let size = try FileManager.default.attributesOfItem(atPath: file.path)[.size] as? Int ?? 0
    if size > limit { throw Problem.tooBig }
    let data = try Data(contentsOf: file)
    // Foundation's reader accepts some bytes that are not UTF-8, so compare both ways.
    let text = String(decoding: data, as: UTF8.self)
    guard Data(text.utf8) == data else { throw Problem.notText }
    return text
  }
}
