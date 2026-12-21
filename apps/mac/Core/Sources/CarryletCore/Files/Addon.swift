import CryptoKit
import Foundation

/// An extra program fetched only when a conversion needs it, and only if it is exactly the one expected.
public struct Addon: Equatable, Sendable {
  public let id: String
  public let version: String
  public let address: URL
  public let sha256: String
  /// The program's file name; where it sits inside the download differs between releases.
  public let program: String

  public init(id: String, version: String, address: URL, sha256: String, program: String) {
    self.id = id
    self.version = version
    self.address = address
    self.sha256 = sha256
    self.program = program
  }

  public func installed(in folder: URL) -> URL? {
    let root = folder.appending(path: "\(id)-\(version)")
    let found = FileManager.default.enumerator(at: root, includingPropertiesForKeys: nil)
    while let url = found?.nextObject() as? URL {
      if url.lastPathComponent == program, url.deletingLastPathComponent().lastPathComponent == "bin",
        FileManager.default.isExecutableFile(atPath: url.path)
      {
        return url
      }
    }
    return nil
  }

  /// Official releases, pinned by their SHA-256.
  public static var pandoc: Addon? {
    #if arch(arm64)
      let (name, hash) = ("arm64", "58d6593884fec9d4424b641b92503c316d9c36decb2891ff8d73ae74dd3b6304")
    #else
      let (name, hash) = ("x86_64", "891708579061e7b1c1a6ce0df30ebb3cb2b6d0ca045ed3c8554ab830c1e0c270")
    #endif
    let file = "pandoc-3.14-\(name)-macOS.zip"
    return URL(string: "https://github.com/jgm/pandoc/releases/download/3.14/\(file)").map {
      Addon(id: "pandoc", version: "3.14", address: $0, sha256: hash, program: "pandoc")
    }
  }

  /// MarkItDown and docxcompose with their own Python, built by the release that built the app.
  /// Nothing is offered unless that build wrote the pack's hash into the app.
  public static func python(appVersion: String, sha256: String) -> Addon? {
    guard sha256.count == 64, sha256.allSatisfy(\.isHexDigit) else { return nil }
    #if arch(arm64)
      let name = "arm64"
    #else
      let name = "x86_64"
    #endif
    let address =
      "https://github.com/InnoShay/Carrylet/releases/download/v\(appVersion)/carrylet-python-\(name).zip"
    return URL(string: address).map {
      Addon(id: "python", version: appVersion, address: $0, sha256: sha256.lowercased(), program: "python3")
    }
  }

  /// The pack this copy of the app was built with, if any.
  public static var bundledPython: Addon? {
    #if arch(arm64)
      let key = "CarryletPythonArm"
    #else
      let key = "CarryletPythonIntel"
    #endif
    let info = Bundle.main.infoDictionary
    return python(
      appVersion: info?["CFBundleShortVersionString"] as? String ?? "",
      sha256: info?[key] as? String ?? "")
  }

  public static func hash(of file: URL) throws -> String {
    let handle = try FileHandle(forReadingFrom: file)
    defer { try? handle.close() }
    var hasher = SHA256()
    while let part = try handle.read(upToCount: 1 << 20), !part.isEmpty {
      hasher.update(data: part)
    }
    return hasher.finalize().map { String(format: "%02x", $0) }.joined()
  }

  /// Unpacks a zip already on disk, after checking it is the expected one.
  public func install(_ download: URL, in folder: URL) async throws -> URL {
    guard try Self.hash(of: download) == sha256 else {
      throw FileFailure("The download did not match and was thrown away. Try again later.")
    }
    let staging = folder.appending(path: "installing-\(UUID().uuidString)")
    defer { try? FileManager.default.removeItem(at: staging) }
    try FileManager.default.createDirectory(at: staging, withIntermediateDirectories: true)
    try await Command.run("/usr/bin/ditto", ["-x", "-k", download.path, staging.path])
    // Another job may have set it up meanwhile, and may be running it.
    if let program = installed(in: folder) { return program }
    let final = folder.appending(path: "\(id)-\(version)")
    try? FileManager.default.removeItem(at: final)
    try FileManager.default.moveItem(at: staging, to: final)
    guard let program = installed(in: folder) else {
      throw FileFailure("The add-on could not be set up.")
    }
    // An update brings its own copy, so earlier ones are only taking up room.
    let others = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    for name in others where name.hasPrefix("\(id)-") && name != "\(id)-\(version)" {
      try? FileManager.default.removeItem(at: folder.appending(path: name))
    }
    return program
  }
}
