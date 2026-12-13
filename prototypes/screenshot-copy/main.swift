// Throwaway: how quickly does a new screenshot reach the clipboard?
// Usage: screenshot-copy [folder] [pasteboard name]
import AppKit

let arguments = Array(CommandLine.arguments.dropFirst())

func screenshotFolder() -> URL {
  if let first = arguments.first { return URL(fileURLWithPath: first, isDirectory: true) }
  let chosen = UserDefaults(suiteName: "com.apple.screencapture")?.string(forKey: "location")
  let path = chosen ?? "~/Desktop"
  return URL(fileURLWithPath: (path as NSString).expandingTildeInPath, isDirectory: true)
}

func isScreenshot(_ file: URL) -> Bool {
  getxattr(file.path, "com.apple.metadata:kMDItemIsScreenCapture", nil, 0, 0, 0) > 0
}

@MainActor
final class Watcher {
  private let folder = screenshotFolder()
  private let board =
    arguments.count > 1
    ? NSPasteboard(name: NSPasteboard.Name(arguments[1])) : NSPasteboard.general
  private var seen: Set<String> = []
  private var source: DispatchSourceFileSystemObject?

  private func files() throws -> [URL] {
    try FileManager.default.contentsOfDirectory(
      at: folder, includingPropertiesForKeys: [.creationDateKey], options: .skipsHiddenFiles)
  }

  func start() throws {
    seen = Set(try files().map(\.lastPathComponent))
    let descriptor = open(folder.path, O_EVTONLY)
    guard descriptor >= 0 else { throw CocoaError(.fileReadNoPermission) }
    let source = DispatchSource.makeFileSystemObjectSource(
      fileDescriptor: descriptor, eventMask: .write, queue: .main)
    source.setEventHandler { [weak self] in
      MainActor.assumeIsolated { self?.scan() }
    }
    source.setCancelHandler { close(descriptor) }
    source.resume()
    self.source = source
    print("Watching \(folder.path)")
  }

  private func scan() {
    guard let current = try? files() else {
      print("Cannot read the folder.")
      return
    }
    for file in current where !seen.contains(file.lastPathComponent) {
      seen.insert(file.lastPathComponent)
      if isScreenshot(file) { copy(file) } else { print("Ignored \(file.lastPathComponent)") }
    }
  }

  private func copy(_ file: URL) {
    guard let image = try? Data(contentsOf: file) else {
      print("Could not read \(file.lastPathComponent)")
      return
    }
    // One item holding both forms, so chat boxes take the image and Finder the file.
    let item = NSPasteboardItem()
    item.setData(image, forType: .png)
    item.setString(file.absoluteString, forType: .fileURL)
    board.clearContents()
    board.writeObjects([item])
    let created = (try? file.resourceValues(forKeys: [.creationDateKey]))?.creationDate
    let delay = created.map { String(format: "%.2f s after the file appeared", -$0.timeIntervalSinceNow) }
    print("Copied \(file.lastPathComponent), \(delay ?? "time unknown")")
  }
}

setvbuf(stdout, nil, _IOLBF, 0)
let watcher = Watcher()
do {
  try watcher.start()
} catch {
  print("Cannot watch the folder: \(error.localizedDescription)")
  exit(1)
}
RunLoop.main.run()
