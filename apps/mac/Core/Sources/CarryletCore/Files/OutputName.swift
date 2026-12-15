import Foundation

public enum OutputName {
  /// `report compressed.pdf`.
  public static func make(_ source: URL, _ extension_: String, _ what: String = "") -> String {
    let stem = source.deletingPathExtension().lastPathComponent
    return "\(what.isEmpty ? stem : "\(stem) \(what)").\(extension_)"
  }

  /// Moves a finished file into place under a name nothing else has.
  public static func place(_ made: URL, named name: String, in folder: URL) throws -> URL {
    let asked = URL(filePath: name)
    let stem = asked.deletingPathExtension().lastPathComponent
    let suffix = asked.pathExtension.isEmpty ? "" : ".\(asked.pathExtension)"
    for number in 1...999 {
      let candidate = folder.appending(path: number == 1 ? "\(stem)\(suffix)" : "\(stem) \(number)\(suffix)")
      if FileManager.default.fileExists(atPath: candidate.path) { continue }
      // A move never writes over a file, so two jobs cannot take the same name.
      do {
        try FileManager.default.moveItem(at: made, to: candidate)
        return candidate
      } catch CocoaError.fileWriteFileExists {
        continue
      }
    }
    throw FileFailure("There are too many files with this name.")
  }
}

/// A plain message about why a file could not be done.
public struct FileFailure: Error, Equatable, Sendable, CustomStringConvertible {
  public let description: String
  public init(_ description: String) { self.description = description }
}
