import Foundation

/// Encrypted disk images, made and opened by `hdiutil`. The password goes in on standard input.
public enum DiskImage {
  private static let tool = "/usr/bin/hdiutil"
  /// What macOS keeps on a volume for itself. Every other hidden file belongs to the person.
  private static let volumeOwn: Set<String> = [
    ".fseventsd", ".Trashes", ".Spotlight-V100", ".TemporaryItems", ".DocumentRevisions-V100",
  ]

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
    // `create` sometimes leaves the new image attached, and then it cannot be opened.
    await eject(destination, keeping: [])
  }

  /// What `hdiutil` says is attached from an image: each disk and volume it made.
  private static func entities(of image: URL) -> [[[String: Any]]] {
    let process = Process()
    process.executableURL = URL(filePath: tool)
    process.arguments = ["info", "-plist"]
    let pipe = Pipe()
    process.standardOutput = pipe
    process.standardError = FileHandle.nullDevice
    guard (try? process.run()) != nil else { return [] }
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    process.waitUntilExit()
    let list = try? PropertyListSerialization.propertyList(from: data, format: nil)
    let images = (list as? [String: Any])?["images"] as? [[String: Any]] ?? []
    func place(_ path: String) -> String { URL(filePath: path).resolvingSymlinksInPath().path }
    let wanted = place(image.path)
    let found = images.filter { ($0["image-path"] as? String).map(place) == wanted }
    return found.compactMap { $0["system-entities"] as? [[String: Any]] }
  }

  /// The disks an image is attached as.
  static func devices(of image: URL) -> Set<String> {
    // The whole disk has the shortest name, and ejecting it takes its parts along.
    Set(
      entities(of: image).compactMap { entry in
        entry.compactMap { $0["dev-entry"] as? String }.min { $0.count < $1.count }
      })
  }

  /// Where the volumes of an image are mounted now.
  private static func mounts(of image: URL) -> [URL] {
    entities(of: image).joined().compactMap { $0["mount-point"] as? String }.map { URL(filePath: $0) }
  }

  /// The person's own files and folders on a mounted volume.
  private static func contents(of volume: URL) throws -> [URL] {
    try FileManager.default.contentsOfDirectory(at: volume, includingPropertiesForKeys: nil)
      .filter { !volumeOwn.contains($0.lastPathComponent) }
  }

  /// Ejects what this app attached and nothing the person had open before.
  private static func eject(_ image: URL, keeping before: Set<String>) async {
    await Task.detached {
      for device in devices(of: image).subtracting(before) {
        try? await Command.run(tool, ["detach", device, "-force"])
      }
    }.value
  }

  /// Copies what is inside into `folder`.
  public static func unlock(_ image: URL, password: String, into folder: URL) async throws {
    let mount = folder.deletingLastPathComponent().appending(path: "mount-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: mount, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: mount) }
    // Attaching is let finish even when the job is cancelled, so there is always something to detach.
    let arguments = [
      "attach", "-stdinpass", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", mount.path, image.path,
    ]
    let input = secret(password)
    let before = await Task.detached { devices(of: image) }.value
    do {
      try await Task.detached { try await Command.run(tool, arguments, input: input) }.value
    } catch is FileFailure {
      await eject(image, keeping: before)
      throw FileFailure("That password is not right, the file is already open, or it is damaged.")
    }
    var failure: (any Error)?
    do {
      var inside = try contents(of: mount)
      // An image that is already attached can report success and stay mounted where it was.
      if inside.isEmpty {
        let elsewhere = await Task.detached { mounts(of: image) }.value
        inside = try elsewhere.lazy.map(contents(of:)).first { !$0.isEmpty } ?? []
      }
      guard !inside.isEmpty else {
        throw FileFailure("Nothing could be read from that disk image. Eject it if it is open, then try again.")
      }
      for item in inside {
        try Task.checkCancellation()
        try FileManager.default.copyItem(at: item, to: folder.appending(path: item.lastPathComponent))
      }
    } catch {
      failure = error
    }
    await Task.detached { try? await Command.run(tool, ["detach", mount.path, "-force"]) }.value
    // The volume can go while its disk stays.
    await eject(image, keeping: before)
    if let failure { throw failure }
  }
}
