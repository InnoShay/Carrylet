import Foundation

/// Encrypted disk images, made and opened by `hdiutil`. The password goes in on standard input.
public enum DiskImage {
  private static let tool = "/usr/bin/hdiutil"

  /// `hdiutil` reads up to a zero byte, and would take a newline as part of the password.
  private static func secret(_ password: String) -> Data { Data(password.utf8) + Data([0]) }

  public static func lock(_ files: [URL], password: String, name: String, to destination: URL) async throws {
    let staging = destination.deletingLastPathComponent().appending(path: "staging-\(UUID().uuidString)")
    defer { try? FileManager.default.removeItem(at: staging) }
    try FileManager.default.createDirectory(at: staging, withIntermediateDirectories: true)
    for file in files {
      try Task.checkCancellation()
      var copy = staging.appending(path: file.lastPathComponent)
      var number = 2
      while FileManager.default.fileExists(atPath: copy.path) {
        copy = staging.appending(path: "\(number) \(file.lastPathComponent)")
        number += 1
      }
      try FileManager.default.copyItem(at: file, to: copy)
    }
    try await Command.run(
      tool,
      [
        "create", "-srcfolder", staging.path, "-volname", name, "-encryption", "AES-256",
        "-stdinpass", "-format", "UDZO", destination.path,
      ], input: secret(password))
  }

  /// Copies what is inside into `folder`.
  public static func unlock(_ image: URL, password: String, into folder: URL) async throws {
    let mount = folder.deletingLastPathComponent().appending(path: "mount-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: mount, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: mount) }
    do {
      try await Command.run(
        tool,
        ["attach", "-stdinpass", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", mount.path, image.path],
        input: secret(password))
    } catch is FileFailure {
      throw FileFailure("That password is not right, or the file is damaged.")
    }
    var failure: (any Error)?
    do {
      let inside = try FileManager.default.contentsOfDirectory(
        at: mount, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)
      for item in inside {
        try FileManager.default.copyItem(at: item, to: folder.appending(path: item.lastPathComponent))
      }
    } catch {
      failure = error
    }
    // Detached even when the job was cancelled, so no volume is left behind.
    await Task.detached { try? await Command.run(tool, ["detach", mount.path, "-force"]) }.value
    if let failure { throw failure }
  }
}
