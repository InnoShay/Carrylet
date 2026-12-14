import Foundation

/// Which bundled file answers an address. Nothing outside the folder ever does.
public struct WebContent: Sendable {
  public static let scheme = "carrylet"
  public static let host = "app"
  /// The website's policy, with no way out to the internet.
  public static let policy =
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
    + "img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; "
    + "connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; "
    + "frame-ancestors 'none'; form-action 'self'"

  public let root: URL

  public init(root: URL) {
    self.root = root.resolvingSymlinksInPath()
  }

  public static func address(_ path: String) -> URL? {
    URL(string: "\(scheme)://\(host)\(path)")
  }

  public func file(for address: URL) -> URL? {
    guard address.scheme == Self.scheme, address.host() == Self.host else { return nil }
    let parts = address.path(percentEncoded: false).split(separator: "/").map(String.init)
    guard !parts.contains(where: { $0 == ".." || $0 == "." }) else { return nil }
    var file = parts.reduce(root) { $0.appendingPathComponent($1) }
    if parts.isEmpty {
      file = root.appendingPathComponent("index.html")
    } else if file.pathExtension.isEmpty {
      file = file.appendingPathExtension("html")
    }
    let real = file.resolvingSymlinksInPath()
    var isFolder: ObjCBool = false
    guard real.path.hasPrefix(root.path + "/"),
      FileManager.default.fileExists(atPath: real.path, isDirectory: &isFolder), !isFolder.boolValue
    else { return nil }
    return real
  }

  public static func mimeType(of file: URL) -> String {
    switch file.pathExtension {
    case "html": "text/html; charset=utf-8"
    case "js": "text/javascript; charset=utf-8"
    case "css": "text/css; charset=utf-8"
    case "json", "webmanifest": "application/json"
    case "wasm": "application/wasm"
    case "svg": "image/svg+xml"
    case "png": "image/png"
    case "woff2": "font/woff2"
    case "txt": "text/plain; charset=utf-8"
    default: "application/octet-stream"
    }
  }
}
