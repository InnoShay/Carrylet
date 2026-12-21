import Foundation

/// A picture on the shelf. The file stays where the person keeps it.
public struct Shot: Codable, Equatable, Identifiable, Sendable {
  public var id: UUID
  public var path: String
  public var added: Date
  public var caption: String

  public init(file: URL, added: Date = Date()) {
    id = UUID()
    // One spelling for each file, or the same picture could be listed twice.
    path = file.resolvingSymlinksInPath().path
    self.added = added
    caption = ""
  }

  public var file: URL { URL(fileURLWithPath: path) }
  public var isMissing: Bool { !FileManager.default.fileExists(atPath: path) }
}

public enum SetColor: String, Codable, CaseIterable, Sendable {
  case blue, gold, green, red, plain
}

public struct ShotSet: Codable, Equatable, Identifiable, Sendable {
  public var id = UUID()
  public var name: String
  public var color = SetColor.blue
  public var pinned = false
  public var shots: [Shot] = []

  public init(name: String) {
    self.name = name
  }

  /// Joining into an image or PDF only makes sense for pictures.
  public var allPictures: Bool { shots.allSatisfy { DroppedFile.isPicture($0.file) } }
}

public enum ExportFormat: String, Codable, CaseIterable, Sendable {
  case files, tall, grid, pdf, zip

  public var title: String {
    switch self {
    case .files: "Numbered files"
    case .tall: "One image"
    case .grid: "Grid"
    case .pdf: "PDF"
    case .zip: "Zip"
    }
  }
}

public struct Shelf: Codable, Equatable, Sendable {
  public static let currentVersion = 1
  public static let recentLimit = 10

  public var version = Shelf.currentVersion
  /// Newest first.
  public var recent: [Shot] = []
  public var sets: [ShotSet] = []
  public var collecting: UUID?

  public init() {}

  public var collectingSet: ShotSet? { sets.first { $0.id == collecting } }

  public mutating func add(_ file: URL, at date: Date = Date(), keeping limit: Int = recentLimit) {
    let shot = Shot(file: file, added: date)
    recent.removeAll { $0.path == shot.path }
    recent.insert(shot, at: 0)
    recent = Array(recent.prefix(max(1, limit)))
    if let index = index(of: collecting), !sets[index].shots.contains(where: { $0.path == shot.path })
    {
      sets[index].shots.append(shot)
    }
  }

  public mutating func startCollecting(named name: String) {
    let set = ShotSet(name: name)
    sets.insert(set, at: 0)
    collecting = set.id
  }

  /// The set that was being collected, or nothing if no shot arrived.
  public mutating func finishCollecting() -> ShotSet? {
    defer { collecting = nil }
    guard let index = index(of: collecting) else { return nil }
    if sets[index].shots.isEmpty {
      sets.remove(at: index)
      return nil
    }
    return sets[index]
  }

  public func index(of set: UUID?) -> Int? {
    sets.firstIndex { $0.id == set }
  }

  /// Puts copies of recent shots into a set that was made earlier.
  public mutating func addRecent(_ ids: [UUID], to set: UUID) {
    guard let index = index(of: set) else { return }
    for shot in recent where ids.contains(shot.id) {
      if !sets[index].shots.contains(where: { $0.path == shot.path }) {
        sets[index].shots.append(shot)
      }
    }
  }

  /// Sets that may be cleared away: not pinned, not being collected, and nothing new for a while.
  public func oldSets(before date: Date) -> [ShotSet] {
    sets.filter { set in
      !set.pinned && set.id != collecting && set.shots.allSatisfy { $0.added < date }
    }
  }

  public mutating func removeShots(_ ids: Set<UUID>, from set: UUID) {
    guard let index = index(of: set) else { return }
    sets[index].shots.removeAll { ids.contains($0.id) }
  }

  /// Puts a shot in front of another in the same set, or at the end.
  public mutating func move(_ shot: UUID, before other: UUID?, in set: UUID) {
    guard let index = index(of: set), shot != other,
      let from = sets[index].shots.firstIndex(where: { $0.id == shot })
    else { return }
    let moved = sets[index].shots.remove(at: from)
    let to = sets[index].shots.firstIndex { $0.id == other } ?? sets[index].shots.endIndex
    sets[index].shots.insert(moved, at: to)
  }

  public mutating func move(_ shot: UUID, from source: UUID, to target: UUID) {
    guard source != target, let from = index(of: source), let to = index(of: target),
      let at = sets[from].shots.firstIndex(where: { $0.id == shot })
    else { return }
    sets[to].shots.append(sets[from].shots.remove(at: at))
  }

  public mutating func remove(set: UUID) {
    sets.removeAll { $0.id == set }
    if collecting == set { collecting = nil }
  }
}

public struct ShelfStore: Sendable {
  public let file: URL

  public init(file: URL) {
    self.file = file
  }

  public static var standard: ShelfStore {
    ShelfStore(
      file: SettingsStore.standard.file.deletingLastPathComponent()
        .appendingPathComponent("shelf.json"))
  }

  public func load() -> Shelf {
    guard let data = try? Data(contentsOf: file) else { return Shelf() }
    if let shelf = try? JSONDecoder().decode(Shelf.self, from: data) { return shelf }
    // Kept aside, so that the next save does not destroy what could not be read.
    let aside = file.appendingPathExtension("unreadable")
    try? FileManager.default.removeItem(at: aside)
    try? FileManager.default.moveItem(at: file, to: aside)
    return Shelf()
  }

  public func save(_ shelf: Shelf) throws {
    try FileManager.default.createDirectory(
      at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    try JSONEncoder().encode(shelf).write(to: file, options: .atomic)
  }
}
