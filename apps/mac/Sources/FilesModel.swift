import AppKit
import CarryletCore
import Observation
import PDFKit
import Security

/// The File Tools window: what was chosen, what can be done with it, and the jobs under way.
@MainActor
@Observable
final class FilesModel {
  struct Extra: Equatable {
    /// JSON keys that differ between the files being joined.
    var clashes: [String] = []
    /// Originals whose locked copy has been opened again successfully.
    var checked: [URL] = []
    var request: [URL] = []
  }

  private(set) var files: [PickedFile] = []
  var job = FileJob.convert
  var actionID = ""
  var level = Level.balanced
  var password = ""
  var again = ""
  var saveInKeychain = false
  var message = ""
  private(set) var extras: [UUID: Extra] = [:]
  private(set) var settings = AppSettings()
  let queue = JobQueue()
  let content: WebContent
  let addons: URL
  /// Told whether each job worked, for the anonymous totals.
  var onFinished: (Bool) -> Void = { _ in }
  /// Asks before anything is fetched from the internet.
  var confirmDownload: @MainActor (Addon) -> Bool = { FilesModel.ask($0) }

  init(
    content: WebContent,
    addons: URL = SettingsStore.standard.file.deletingLastPathComponent().appending(path: "addons")
  ) {
    self.content = content
    self.addons = addons
  }

  func apply(_ settings: AppSettings) {
    self.settings = settings
    level = settings.compression
  }

  // MARK: - What can be done

  func offers(_ job: FileJob) -> [FileAction] {
    FileAction.offers(
      job, for: files, switchedOff: settings.switchedOff, office: Documents.office != nil,
      python: Addon.bundledPython != nil)
  }

  var jobs: [FileJob] { settings.jobOrder.filter { !offers($0).isEmpty } }

  var action: FileAction? {
    let list = offers(job)
    return list.first { $0.id == actionID }
      ?? list.first { job == .lock && $0.id == settings.lockKind } ?? list.first
  }

  var needsPassword: Bool {
    guard let action else { return false }
    return action.job == .lock || (action.job == .unlock && files.contains(where: \.locked))
  }

  /// Why Start cannot be pressed yet.
  var problem: String? {
    guard let action else { return files.isEmpty ? "Add a file first." : "We can't read this kind of file yet." }
    if action.job == .lock {
      if password.count < 8 { return "Use at least 8 characters." }
      if password != again { return "The two passwords differ." }
    }
    if needsPassword, password.isEmpty { return "Type the password." }
    return nil
  }

  // MARK: - The files

  func add(_ urls: [URL], job wanted: FileJob? = nil, replacing: Bool = false) {
    if replacing { files = [] }
    for url in urls where !files.contains(where: { $0.url == url }) {
      files.append(PickedFile(url))
    }
    if let wanted { job = wanted }
    settle()
  }

  func remove(_ file: PickedFile) {
    files.removeAll { $0.id == file.id }
    settle()
  }

  func move(_ file: PickedFile, by step: Int) {
    guard let index = files.firstIndex(of: file), files.indices.contains(index + step) else { return }
    files.swapAt(index, index + step)
  }

  func clear() {
    files = []
    password = ""
    again = ""
    message = ""
  }

  private func settle() {
    message = ""
    if offers(job).isEmpty, let first = jobs.first { job = first }
  }

  // MARK: - Running

  func start(picks: [String: String] = [:]) {
    guard let action, problem == nil else { return }
    run(action, files: files, password: needsPassword ? password : "", picks: picks)
    password = ""
    again = ""
  }

  @discardableResult
  func run(
    _ action: FileAction, files: [PickedFile], password: String = "", picks: [String: String] = [:]
  ) -> UUID? {
    let addon =
      action.engine == .pandoc ? Addon.pandoc : action.engine == .python ? Addon.bundledPython : nil
    if action.engine == .pandoc || action.engine == .python {
      guard let addon else { return nil }
      if addon.installed(in: addons) == nil, !confirmDownload(addon) { return nil }
    }
    let installed = addon?.installed(in: addons)
    let pandoc = action.engine == .pandoc ? installed : nil
    let request = JobRequest(
      action: action, files: files, level: level, password: password,
      folder: settings.saveFolder.map { URL(filePath: $0, directoryHint: .isDirectory) }, pandoc: pandoc,
      python: action.engine == .python ? installed : nil)
    let keep = saveInKeychain && action.job == .lock
    let title = files.count == 1 ? "\(action.title): \(files[0].name)" : "\(action.title): \(files.count) files"
    var id: UUID?
    id = queue.add(title) { [weak self, content, addons] progress in
      var request = request
      if action.engine == .pandoc, request.pandoc == nil {
        if let ready = addon?.installed(in: addons) {
          request.pandoc = ready
        } else {
          request.pandoc = try await Self.fetch(addon, into: addons)
        }
      }
      if action.engine == .python, request.python == nil {
        if let ready = addon?.installed(in: addons) {
          request.python = ready
        } else {
          request.python = try await Self.fetch(addon, into: addons)
        }
      }
      var worked = false
      defer { if !Task.isCancelled { self?.onFinished(worked) } }
      var clashes: [String] = []
      var output: JobOutput
      if action.engine == .web {
        let result = try await WebRunner(content: content).run(request, picks: picks, progress: progress)
        output = result.output
        clashes = result.clashes
      } else {
        output = try await NativeRunner().run(request, progress: progress)
      }
      var extra = Extra(clashes: clashes, request: files.map(\.url))
      if action.job == .lock, !output.files.isEmpty {
        // Only copies that open again and hold everything may replace the originals.
        if await Self.holds(output.files, originals: files, password: password, content: content) {
          if keep, !output.files.allSatisfy({ Self.remember(password, for: $0) }) {
            output.notes.append("The password could not be saved in Keychain, so keep your own note of it.")
          } else {
            extra.checked = files.map(\.url)
          }
        } else {
          output.notes.append("The locked copy could not be checked against every original, so keep them.")
        }
      }
      if let id { self?.extras[id] = extra }
      worked = !output.files.isEmpty
      return output
    }
    return id
  }

  /// Puts originals in the Trash once their locked copy has been checked.
  func trashOriginals(of id: UUID) {
    guard let checked = extras[id]?.checked, !checked.isEmpty else { return }
    do {
      for file in checked { try FileManager.default.trashItem(at: file, resultingItemURL: nil) }
      files.removeAll { checked.contains($0.url) }
      message = "Moved to the Trash. This is not secure erasing."
      extras[id]?.checked = []
    } catch {
      message = "An original could not be moved to the Trash."
    }
  }

  /// True when the locked copies open with the password and nothing is missing from them.
  private static func holds(
    _ copies: [URL], originals: [PickedFile], password: String, content: WebContent
  ) async -> Bool {
    guard let first = copies.first else { return false }
    let kind = FileKind(of: first)
    // A PDF gets one locked copy each, in the same order.
    if kind == .pdf {
      return copies.count == originals.count
        && zip(originals, copies).allSatisfy { opens($0.1, password: password, like: $0.0.url) }
    }
    guard kind == .dmg || kind == .zip, copies.count == 1 else { return false }
    let folder = FileManager.default.temporaryDirectory.appending(path: "carrylet-check-\(UUID().uuidString)")
    defer { try? FileManager.default.removeItem(at: folder) }
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      let id = kind == .dmg ? "mac-unlock-dmg" : "unlock-zip"
      guard let action = FileAction.all.first(where: { $0.id == id }) else { return false }
      let request = JobRequest(action: action, files: [PickedFile(first)], password: password, folder: folder)
      let output =
        action.engine == .web
        ? try await WebRunner(content: content).run(request) { _ in }.output
        : try await NativeRunner().run(request) { _ in }
      return Contents.covers(output.files, originals.map(\.url))
    } catch {
      return false
    }
  }

  private static func opens(_ copy: URL, password: String, like original: URL) -> Bool {
    guard let locked = PDFDocument(url: copy), locked.isEncrypted, locked.unlock(withPassword: password),
      let source = PDFDocument(url: original)
    else { return false }
    return locked.pageCount == source.pageCount
  }

  static func fetch(_ addon: Addon?, into folder: URL) async throws -> URL {
    guard let addon else { throw FileFailure("This add-on is not available.") }
    let download: URL
    do {
      let (file, response) = try await URLSession.shared.download(from: addon.address)
      guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
      download = file
    } catch {
      try Task.checkCancellation()
      throw FileFailure("The add-on could not be downloaded. Check your connection.")
    }
    defer { try? FileManager.default.removeItem(at: download) }
    return try await addon.install(download, in: folder)
  }

  private static func ask(_ addon: Addon) -> Bool {
    let alert = NSAlert()
    alert.messageText = "This needs the document add-on. Download it now?"
    alert.informativeText = addon.id == "pandoc"
      ? "Pandoc, about 45 MB, from its official release on GitHub."
      : "Python with MarkItDown and docxcompose, from the Carrylet release on GitHub. It is a large download."
    alert.addButton(withTitle: "Download")
    alert.addButton(withTitle: "Not now")
    NSApp.activate()
    return alert.runModal() == .alertFirstButtonReturn
  }

  /// One item for each locked file, named by where it is and when. Nothing saved before is replaced.
  private static func remember(_ password: String, for file: URL) -> Bool {
    let item: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: "Carrylet locked files",
      kSecAttrAccount as String: "\(file.path) (\(Date().formatted(.iso8601)))",
      kSecValueData as String: Data(password.utf8),
    ]
    return SecItemAdd(item as CFDictionary, nil) == errSecSuccess
  }
}
