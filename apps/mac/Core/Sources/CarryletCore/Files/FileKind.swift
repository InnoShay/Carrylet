import CoreGraphics
import Foundation

/// What a file is, judged by its name. The raw values match the shared web code.
public enum FileKind: String, Sendable, CaseIterable {
  case png, jpg, heic, gif, tiff, bmp, webp, avif, svg
  case pdf, docx, doc, rtf, odt, html, epub, pptx, xlsx
  case text, markdown, csv, json, yaml
  case audio, video, zip, dmg, other

  public static let pictures: Set<FileKind> = [.png, .jpg, .heic, .gif, .tiff, .bmp, .webp, .avif, .svg]

  private static let extensions: [String: FileKind] = [
    "png": .png, "jpg": .jpg, "jpeg": .jpg, "heic": .heic, "heif": .heic, "gif": .gif,
    "tif": .tiff, "tiff": .tiff, "bmp": .bmp, "webp": .webp, "avif": .avif, "svg": .svg,
    "pdf": .pdf, "docx": .docx, "doc": .doc, "rtf": .rtf, "odt": .odt, "html": .html,
    "htm": .html, "epub": .epub, "pptx": .pptx, "xlsx": .xlsx, "txt": .text, "log": .text,
    "md": .markdown, "markdown": .markdown, "csv": .csv, "tsv": .csv, "json": .json,
    "yaml": .yaml, "yml": .yaml, "m4a": .audio, "wav": .audio, "aiff": .audio, "aif": .audio,
    "caf": .audio, "flac": .audio, "mp3": .audio, "aac": .audio, "mp4": .video, "mov": .video,
    "m4v": .video, "zip": .zip, "dmg": .dmg,
  ]

  public init(of file: URL) {
    self = Self.extensions[file.pathExtension.lowercased()] ?? .other
  }
}

public struct PickedFile: Equatable, Identifiable, Sendable {
  public var url: URL
  public var kind: FileKind
  /// Asks for a password before anything can be read.
  public var locked: Bool
  public var isFolder: Bool

  public var id: URL { url }
  public var name: String { url.lastPathComponent }

  public init(_ url: URL) {
    self.url = url
    kind = FileKind(of: url)
    locked = Self.isLocked(url, kind: kind)
    isFolder = (try? url.resourceValues(forKeys: [.isDirectoryKey]))?.isDirectory == true
  }

  private static func isLocked(_ url: URL, kind: FileKind) -> Bool {
    switch kind {
    case .pdf:
      return CGPDFDocument(url as CFURL).map { $0.isEncrypted && !$0.unlockWithPassword("") } ?? false
    case .zip:
      return zipIsLocked(url)
    case .dmg:
      // Encrypted images made by macOS start with these letters.
      guard let handle = try? FileHandle(forReadingFrom: url) else { return false }
      defer { try? handle.close() }
      return (try? handle.read(upToCount: 8)) == Data("encrcdsa".utf8)
    default:
      return false
    }
  }

  /// True when any entry in the zip's table of contents is encrypted, wherever it comes.
  private static func zipIsLocked(_ url: URL) -> Bool {
    guard let data = try? Data(contentsOf: url, options: .mappedIfSafe), data.count >= 22 else { return false }
    func number(_ at: Int, _ bytes: Int) -> Int {
      guard at >= 0, at + bytes <= data.count else { return 0 }
      return (0..<bytes).reduce(0) { $0 | Int(data[data.startIndex + at + $1]) << (8 * $1) }
    }
    // The end record sits in the last 64 KB or so, after any comment.
    let lowest = max(0, data.count - 65_557)
    guard let end = stride(from: data.count - 22, through: lowest, by: -1).first(where: {
      number($0, 4) == 0x0605_4b50
    }) else { return false }
    var at = number(end + 16, 4)
    for _ in 0..<number(end + 10, 2) {
      guard number(at, 4) == 0x0201_4b50 else { break }
      if number(at + 8, 2) & 1 == 1 { return true }
      at += 46 + number(at + 28, 2) + number(at + 30, 2) + number(at + 32, 2)
    }
    return false
  }
}
