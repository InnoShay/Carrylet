import CryptoKit
import Foundation

/// Compares what files hold, not what they are called.
public enum Contents {
  /// Finder writes these itself; losing one loses nothing.
  private static let ignored: Set<String> = [".DS_Store"]

  /// True when everything in `originals` is also in `opened`, as many times over.
  public static func covers(_ opened: [URL], _ originals: [URL]) -> Bool {
    guard var held = try? fingerprints(opened), let wanted = try? fingerprints(originals) else {
      return false
    }
    for (mark, count) in wanted {
      guard held[mark, default: 0] >= count else { return false }
      held[mark]? -= count
    }
    return true
  }

  private static func fingerprints(_ roots: [URL]) throws -> [String: Int] {
    var found: [String: Int] = [:]
    var unreadable: (any Error)?
    func add(_ item: URL) throws {
      let values = try item.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
      if ignored.contains(item.lastPathComponent) { return }
      if values.isSymbolicLink == true {
        found["link " + (try FileManager.default.destinationOfSymbolicLink(atPath: item.path)), default: 0] += 1
      } else if values.isDirectory != true {
        found[try hash(item), default: 0] += 1
      }
    }
    for root in roots {
      try add(root)
      let values = try root.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
      guard values.isDirectory == true, values.isSymbolicLink != true else { continue }
      let inside = FileManager.default.enumerator(at: root, includingPropertiesForKeys: nil) { _, error in
        unreadable = error
        return false
      }
      while let item = inside?.nextObject() as? URL { try add(item) }
    }
    if let unreadable { throw unreadable }
    return found
  }

  private static func hash(_ file: URL) throws -> String {
    let handle = try FileHandle(forReadingFrom: file)
    defer { try? handle.close() }
    var hasher = SHA256()
    while let piece = try handle.read(upToCount: 1 << 20), !piece.isEmpty {
      hasher.update(data: piece)
    }
    return hasher.finalize().map { String(format: "%02x", $0) }.joined()
  }
}
