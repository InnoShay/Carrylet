import AppKit
import CarryletCore
import Observation

/// The shelf, and the watch on the screenshot folder.
@MainActor
@Observable
final class ShelfModel {
  private(set) var shelf: Shelf
  var message = ""
  private(set) var settings = AppSettings()

  private let store: ShelfStore
  private let board: NSPasteboard
  let exporter = ShelfExporter()
  private var scanner: ScreenshotScanner?
  private var source: (any DispatchSourceFileSystemObject)?
  private var retry: Task<Void, Never>?
  var onChange: () -> Void = {}

  init(store: ShelfStore, board: NSPasteboard = .general) {
    self.store = store
    self.board = board
    shelf = store.load()
  }

  private func edit(_ change: (inout Shelf) -> Void) {
    change(&shelf)
    do {
      try store.save(shelf)
    } catch {
      message = "The shelf could not be saved."
    }
    onChange()
  }

  // MARK: Watching

  func apply(_ next: AppSettings) {
    if next.screenshotFolder != nil && ScreenshotScanner.savesToClipboardOnly {
      message =
        "macOS puts your screenshots on the clipboard only, so none reach the folder. "
        + "In the Screenshot app, under Options, choose a folder under Save to."
    }
    let moved = next.screenshotFolder != settings.screenshotFolder
    settings = next
    if moved { watch() }
  }

  private func watch() {
    source?.cancel()
    source = nil
    scanner = nil
    guard let path = settings.screenshotFolder else { return }
    let folder = URL(fileURLWithPath: path, isDirectory: true)
    let descriptor = open(path, O_EVTONLY)
    guard descriptor >= 0, let found = try? ScreenshotScanner(folder: folder) else {
      if descriptor >= 0 { close(descriptor) }
      message = "Carrylet cannot see your screenshot folder. Choose it again."
      return
    }
    scanner = found
    let watcher = DispatchSource.makeFileSystemObjectSource(
      fileDescriptor: descriptor, eventMask: [.write, .rename, .delete], queue: .main)
    watcher.setEventHandler { [weak self] in
      MainActor.assumeIsolated { self?.scan() }
    }
    watcher.setCancelHandler { close(descriptor) }
    watcher.resume()
    source = watcher
  }

  func scan() {
    retry?.cancel()
    guard scanner != nil else { return }
    do {
      let found = try scanner?.newShots() ?? []
      for file in found { add(file) }
      // The newest is the one to paste.
      if settings.copyScreenshots, let newest = found.last { copy(newest) }
    } catch {
      message = "Carrylet cannot see your screenshot folder. Choose it again."
    }
    // A file can be written after the folder has said it changed.
    retry = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(300))
      if !Task.isCancelled { self?.scanAgain() }
    }
  }

  private func scanAgain() {
    guard let found = try? scanner?.newShots(), !found.isEmpty else { return }
    for file in found { add(file) }
    if settings.copyScreenshots, let newest = found.last { copy(newest) }
  }

  /// The picture and the file together: chat boxes take one, Finder the other.
  private func copy(_ file: URL) {
    guard let data = try? Data(contentsOf: file), let image = NSImage(data: data),
      let tiff = image.tiffRepresentation
    else { return }
    let item = NSPasteboardItem()
    if file.pathExtension.lowercased() == "png" {
      item.setData(data, forType: .png)
    } else {
      item.setData(tiff, forType: .tiff)
    }
    item.setString(file.absoluteString, forType: .fileURL)
    board.clearContents()
    board.writeObjects([item])
  }

  // MARK: Sets

  func add(_ file: URL) {
    edit { $0.add(file, keeping: settings.recentCount) }
  }

  var isCollecting: Bool { shelf.collecting != nil }

  func toggleCollecting(app: String?) {
    if isCollecting {
      finish()
    } else {
      edit { $0.startCollecting(named: ShelfRules.suggestedName(app: app, at: Date())) }
      message =
        settings.screenshotFolder == nil
        ? "Collecting. Choose your screenshot folder, or drag pictures to the top."
        : "Collecting. Take your screenshots."
    }
  }

  private func finish() {
    var finished: ShotSet?
    edit { finished = $0.finishCollecting() }
    guard let set = finished else {
      message = "No screenshots arrived. Check where macOS saves them."
      return
    }
    message = "\(set.shots.count) shots in \"\(set.name)\". Drag it where you need it."
    if settings.copyOnFinish { copyFinished(set) }
  }

  private(set) var finishing: Task<Void, Never>?

  private func copyFinished(_ set: ShotSet) {
    let (format, stamps) = (settings.exportFormat, settings.numberStamps)
    // The originals go on as they are when there is nothing to add to them.
    if format == .files && !stamps {
      copyFiles(set.shots.map(\.file))
      return
    }
    finishing = Task {
      do {
        copyFiles(try await exporter.files(set, as: format, stamps: stamps))
      } catch {
        message = "That could not be made. Check that every picture is still there."
      }
    }
  }

  /// Runs the system's own area picker, saving into the chosen folder.
  func capture() {
    guard let folder = settings.screenshotFolder else {
      message = "Choose your screenshot folder first."
      return
    }
    let file = URL(fileURLWithPath: folder).appendingPathComponent(
      "\(ShelfRules.suggestedName(app: "Screenshot", at: Date())) \(UUID().uuidString.prefix(4)).png")
    let picker = Process()
    picker.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
    picker.arguments = ["-i", "-o", file.path]
    picker.terminationHandler = { [weak self] _ in
      Task { @MainActor in self?.captured(file) }
    }
    do {
      try picker.run()
    } catch {
      message = "The screen could not be captured."
    }
  }

  /// Nothing is there when the person pressed Escape.
  private func captured(_ file: URL) {
    guard FileManager.default.fileExists(atPath: file.path) else { return }
    add(file)
    if settings.copyScreenshots { copy(file) }
  }

  func copyFiles(_ files: [URL]) {
    board.clearContents()
    board.writeObjects(files.map { $0 as NSURL })
  }

  func copyText(_ text: String) {
    board.clearContents()
    board.setString(text, forType: .string)
  }

  func rename(_ set: UUID, to name: String) {
    edit { shelf in
      if let index = shelf.index(of: set) { shelf.sets[index].name = name }
    }
  }

  func setColor(_ color: SetColor, of set: UUID) {
    edit { shelf in
      if let index = shelf.index(of: set) { shelf.sets[index].color = color }
    }
  }

  func togglePin(_ set: UUID) {
    edit { shelf in
      if let index = shelf.index(of: set) { shelf.sets[index].pinned.toggle() }
    }
  }

  func caption(_ text: String, shot: UUID, in set: UUID) {
    edit { shelf in
      if let index = shelf.index(of: set),
        let at = shelf.sets[index].shots.firstIndex(where: { $0.id == shot })
      {
        shelf.sets[index].shots[at].caption = text
      }
    }
  }

  func move(_ shot: UUID, before other: UUID, in set: UUID) {
    edit { $0.move(shot, before: other, in: set) }
  }

  func addRecent(_ shots: [UUID], to set: UUID) {
    edit { $0.addRecent(shots, to: set) }
  }

  func move(_ shot: UUID, from source: UUID, to target: UUID) {
    edit { $0.move(shot, from: source, to: target) }
  }

  /// From the shelf only; the files stay where they are.
  func remove(_ shots: Set<UUID>, from set: UUID) {
    edit { $0.removeShots(shots, from: set) }
  }

  func removeRecent(_ shots: Set<UUID>) {
    edit { shelf in shelf.recent.removeAll { shots.contains($0.id) } }
  }

  /// Puts the files in the Trash, from where they can be brought back.
  func trash(_ shots: [Shot]) {
    var failed = 0
    for shot in shots where !shot.isMissing {
      do {
        try FileManager.default.trashItem(at: shot.file, resultingItemURL: nil)
      } catch {
        failed += 1
      }
    }
    if failed > 0 { message = "\(failed) files could not be moved to the Trash." }
    let paths = Set(shots.filter(\.isMissing).map(\.path))
    edit { shelf in
      shelf.recent.removeAll { paths.contains($0.path) }
      for index in shelf.sets.indices {
        shelf.sets[index].shots.removeAll { paths.contains($0.path) }
      }
      shelf.sets.removeAll { $0.shots.isEmpty && $0.id != shelf.collecting }
    }
  }

  static let tidyAge: TimeInterval = 30 * 24 * 60 * 60

  var oldSets: [ShotSet] { shelf.oldSets(before: Date(timeIntervalSinceNow: -Self.tidyAge)) }

  /// Old unpinned sets leave the shelf and their files go to the Trash.
  func tidy() {
    let old = oldSets
    // A picture that another set also uses stays.
    let ids = Set(old.map(\.id))
    let kept = Set(shelf.sets.filter { !ids.contains($0.id) }.flatMap(\.shots).map(\.path))
    edit { shelf in shelf.sets.removeAll { ids.contains($0.id) } }
    trash(old.flatMap(\.shots).filter { !kept.contains($0.path) })
  }

  func remove(set: UUID) {
    edit { $0.remove(set: set) }
  }
}
