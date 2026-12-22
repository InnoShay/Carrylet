public enum FileJob: String, CaseIterable, Codable, Sendable {
  case convert, compress, merge, lock, unlock

  public var title: String {
    switch self {
    case .convert: "Convert"
    case .compress: "Compress"
    case .merge: "Merge"
    case .lock: "Lock"
    case .unlock: "Unlock"
    }
  }
}

/// One thing that can be done to files, with what it takes and how honest the result is.
public struct FileAction: Identifiable, Hashable, Sendable {
  public enum Label: String, Sendable {
    case exact = "Exact"
    case good = "Good"
    case approximate = "Approximate"
  }

  /// Who does the work: macOS, the shared web code, or an extra program.
  public enum Engine: String, Sendable {
    case native, web, pandoc, office, python
  }

  public let id: String
  public let job: FileJob
  public let title: String
  public let label: Label
  public let note: String?
  public let engine: Engine
  let accepts: Set<FileKind>
  /// Takes all the files at once and makes one result from at least this many.
  let together: Int?

  init(
    _ id: String, _ job: FileJob, _ title: String, _ label: Label, _ accepts: Set<FileKind>,
    engine: Engine = .native, together: Int? = nil, note: String? = nil
  ) {
    self.id = id
    self.job = job
    self.title = title
    self.label = label
    self.accepts = accepts
    self.engine = engine
    self.together = together
    self.note = note
  }

  /// What the settings list calls it, so two "PNG" rows can be told apart.
  public var longTitle: String {
    let from = FileKind.allCases.filter(accepts.contains).map { $0.rawValue.uppercased() }
    let list = from.count > 6 ? "many files" : from.joined(separator: ", ")
    return "\(job.title): \(title) from \(list)"
  }

  private func takes(_ files: [PickedFile]) -> Bool {
    guard !files.isEmpty, files.allSatisfy({ accepts.contains($0.kind) }) else { return false }
    if let together, files.count < together { return false }
    // A file is not offered the format it is already in.
    if job == .convert, files.allSatisfy({ Self.format(of: $0) == id.split(separator: "-").last.map(String.init) }) {
      return false
    }
    // The web code reads files, not folders.
    if engine == .web, files.contains(where: \.isFolder) { return false }
    if job == .unlock {
      // A zip with no password can be opened here too.
      if id == "unlock-zip" { return files.count == 1 }
      return files.allSatisfy(\.locked)
    }
    // A locked file can only be packed up as it is.
    if files.contains(where: \.locked), id != "mac-zip", id != "lock-zip", id != "mac-lock-dmg" {
      return false
    }
    // Mixed means more than one sort that no simpler joining takes.
    if id == "merge-mixed" {
      let kinds = Set(files.map(\.kind))
      return !kinds.isSubset(of: FileKind.pictures) && kinds != [.pdf]
    }
    return true
  }

  private static func format(of file: PickedFile) -> String {
    let name = file.url.pathExtension.lowercased()
    return name == "aif" ? "aiff" : name
  }

  public static func offers(
    _ job: FileJob, for files: [PickedFile], switchedOff: Set<String> = [], office: Bool = false,
    python: Bool = false
  ) -> [FileAction] {
    all.filter {
      $0.job == job && !switchedOff.contains($0.id) && (office || $0.engine != .office) && (python || $0.engine != .python)
        && $0.takes(files)
    }
  }
}
