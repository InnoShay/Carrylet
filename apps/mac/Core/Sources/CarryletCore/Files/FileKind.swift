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
      // Bit 0 of the flags of the first entry says it is encrypted.
      guard let handle = try? FileHandle(forReadingFrom: url) else { return false }
      defer { try? handle.close() }
      guard let head = try? handle.read(upToCount: 8), head.count == 8,
        head.starts(with: [0x50, 0x4B, 0x03, 0x04])
      else { return false }
      return head[head.startIndex + 6] & 1 == 1
    case .dmg:
      // Encrypted images made by macOS start with these letters.
      guard let handle = try? FileHandle(forReadingFrom: url) else { return false }
      defer { try? handle.close() }
      return (try? handle.read(upToCount: 8)) == Data("encrcdsa".utf8)
    default:
      return false
    }
  }
}
