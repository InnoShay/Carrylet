import Foundation

/// The only things the web screens may ask the app for.
public enum BridgeRequest: Equatable, Sendable {
  case readClipboard
  /// `aside`: something other than the result, so it is not pasted for the person.
  case writeClipboard(text: String, html: String?, aside: Bool = false)
  case writeImage(png: Data)
  /// Text that was waiting for the tool that has just opened.
  case incoming

  public static let textLimit = 20 * 1024 * 1024
  public static let imageLimit = 40 * 1024 * 1024
  private static let pngStart = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])

  public init?(_ body: Any) {
    guard let message = body as? [String: Any], let type = message["type"] as? String else {
      return nil
    }
    switch type {
    case "readClipboard":
      self = .readClipboard
    case "incoming":
      self = .incoming
    case "writeClipboard":
      guard let text = message["text"] as? String, text.utf8.count <= Self.textLimit else {
        return nil
      }
      let html = message["html"] as? String
      if let html, html.utf8.count > Self.textLimit { return nil }
      self = .writeClipboard(text: text, html: html, aside: message["aside"] as? Bool ?? false)
    case "writeImage":
      guard let encoded = message["png"] as? String, encoded.utf8.count <= Self.imageLimit,
        let png = Data(base64Encoded: encoded), png.starts(with: Self.pngStart)
      else { return nil }
      self = .writeImage(png: png)
    default:
      return nil
    }
  }
}
