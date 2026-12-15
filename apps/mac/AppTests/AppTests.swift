import AppKit
import CarryletCore
import SwiftUI
import WebKit
import XCTest

@testable import Carrylet

@MainActor
final class WebHostTests: XCTestCase {
  private var board: NSPasteboard!
  private var host: WebHost!

  override func setUp() async throws {
    // A private clipboard, so a test run never replaces what the person copied.
    board = NSPasteboard(name: NSPasteboard.Name("carrylet.tests.\(UUID().uuidString)"))
    let web = try XCTUnwrap(Bundle.main.url(forResource: "dist", withExtension: nil))
    host = WebHost(content: WebContent(root: web), clipboard: ClipboardService(board: board))
    host.view.frame = NSRect(x: 0, y: 0, width: 1000, height: 700)
  }

  override func tearDown() async throws {
    board.releaseGlobally()
  }

  private func wait(
    _ script: String, file: StaticString = #filePath, line: UInt = #line
  ) async throws {
    for _ in 0..<200 {
      let found = try? await host.view.evaluateJavaScript("Boolean(\(script))") as? Bool
      if found == true { return }
      try await Task.sleep(for: .milliseconds(100))
    }
    let body = try? await host.view.evaluateJavaScript("document.body.innerText") as? String
    XCTFail("Never true: \(script)\nPage: \(body?.prefix(500) ?? "none")", file: file, line: line)
  }

  func testEveryToolOpens() async throws {
    for tool in Tool.allCases {
      host.open(tool)
      try await wait(
        "location.pathname === '\(tool.path)' && document.querySelector('h1')?.textContent === '\(tool.name)' && document.querySelector('textarea')")
    }
  }

  func testTextArrivesIsWorkedOnAndCopies() async throws {
    host.open(.cleanCopy, text: "## Plan\n\n**Run** it")
    try await wait("document.querySelector('textarea')?.value.startsWith('## Plan')")
    // The engine runs in a worker, which must load from the app's own address.
    try await wait("document.body.innerText.includes('*Plan*')")
    _ = try await host.view.evaluateJavaScript(
      "[...document.querySelectorAll('button')].find(b => b.textContent.startsWith('Copy for')).click()")
    for _ in 0..<50 where board.string(forType: .string) == nil {
      try await Task.sleep(for: .milliseconds(100))
    }
    XCTAssertEqual(board.string(forType: .string), "*Plan*\n\n*Run* it")
  }

  func testPasteButtonReadsThroughTheAppAndSkipsPrivateItems() async throws {
    board.clearContents()
    board.setString("from the Mac", forType: .string)
    host.open(.logTrim)
    let paste =
      "[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Paste')"
    try await wait(paste)
    _ = try await host.view.evaluateJavaScript("\(paste).click()")
    try await wait("document.querySelector('textarea').value === 'from the Mac'")

    board.clearContents()
    board.setString("hunter2", forType: .string)
    board.setString("", forType: NSPasteboard.PasteboardType("org.nspasteboard.ConcealedType"))
    XCTAssertEqual(
      ClipboardService(board: board).read(), .unavailable(.secret))
  }

  func testChatCardPictureReachesTheClipboard() async throws {
    // A page hidden from every screen stops drawing, so this window is on one but see-through.
    let window = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: 1000, height: 700), styleMask: [.borderless],
      backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.alphaValue = 0.01
    window.ignoresMouseEvents = true
    window.level = .floating
    window.contentView = host.view
    window.orderFrontRegardless()
    defer { window.close() }
    host.open(.chatCard, text: "A short answer to share.")
    let copy =
      "[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Copy image' && !b.disabled)"
    try await wait(copy)
    _ = try await host.view.evaluateJavaScript("\(copy).click()")
    for _ in 0..<150 where board.data(forType: .png) == nil {
      try await Task.sleep(for: .milliseconds(100))
    }
    let png = try XCTUnwrap(board.data(forType: .png))
    let picture = try XCTUnwrap(NSBitmapImageRep(data: png))
    XCTAssertGreaterThan(picture.pixelsWide, 500)
  }

  func testNothingIsLoadedFromOutside() async throws {
    host.open(.cleanCopy)
    try await wait("document.querySelector('textarea')")
    _ = try await host.view.evaluateJavaScript(
      "window.outside = 'waiting'; fetch('https://example.com').then(() => outside = 'reached', () => outside = 'blocked'); 1")
    try await wait("window.outside === 'blocked'")
  }
}

@MainActor
final class PanelViewTests: XCTestCase {
  /// Draws the panel's states to pictures, to be looked at.
  func testDrawsEachState() throws {
    let model = PanelModel()
    model.safeTop = 32
    model.hasNotch = true
    model.clipboard = .text
    model.dragTiles = PanelTile.tiles(for: [PickedFile(URL(fileURLWithPath: "/a.json"))])
    let folder = URL(
      fileURLWithPath: ProcessInfo.processInfo.environment["SHOTS"] ?? NSTemporaryDirectory())
    for (state, size) in [
      (PanelState.open, PanelLayout.open), (PanelState.drag, PanelLayout.drag),
    ] {
      model.state = state
      let view = NSHostingView(rootView: PanelView(model: model))
      view.frame = NSRect(x: 0, y: 0, width: size.width, height: size.height + 32)
      view.layoutSubtreeIfNeeded()
      let image = try XCTUnwrap(view.bitmapImageRepForCachingDisplay(in: view.bounds))
      view.cacheDisplay(in: view.bounds, to: image)
      let png = try XCTUnwrap(image.representation(using: .png, properties: [:]))
      try png.write(to: folder.appendingPathComponent("panel-\(state).png"))
    }
  }
}

@MainActor
final class ShelfTests: XCTestCase {
  private var folder: URL!
  private var board: NSPasteboard!

  override func setUp() async throws {
    folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    board = NSPasteboard(name: NSPasteboard.Name("carrylet.tests.\(UUID().uuidString)"))
  }

  override func tearDown() async throws {
    board.releaseGlobally()
    try? FileManager.default.removeItem(at: folder)
  }

  /// A file that looks to the app like one macOS saved as a screenshot.
  private func shoot(_ name: String, width: Int = 40, height: Int = 30) throws -> URL {
    let image = try XCTUnwrap(
      NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
        bytesPerRow: 0, bitsPerPixel: 0))
    for x in 0..<width {
      for y in 0..<height {
        image.setColor(
          NSColor(deviceRed: 0.18, green: y < height / 4 ? 0.27 : 0.6, blue: 0.88, alpha: 1), atX: x, y: y)
      }
    }
    let data = try XCTUnwrap(image.representation(using: .png, properties: [:]))
    // Marked before it appears under its name, as macOS does.
    let hidden = folder.appendingPathComponent(".\(name)")
    try data.write(to: hidden)
    let mark: [UInt8] = [1]
    setxattr(hidden.path, ScreenshotScanner.mark, mark, 1, 0, 0)
    let file = folder.appendingPathComponent(name)
    try FileManager.default.moveItem(at: hidden, to: file)
    return file
  }

  private func model() -> ShelfModel {
    let model = ShelfModel(
      store: ShelfStore(file: folder.appendingPathComponent("data/shelf.json")), board: board)
    var settings = AppSettings()
    settings.screenshotFolder = folder.path
    model.apply(settings)
    return model
  }

  private func until(_ condition: () -> Bool) async throws -> Duration {
    let clock = ContinuousClock()
    let start = clock.now
    while !condition() && clock.now - start < .seconds(5) {
      try await Task.sleep(for: .milliseconds(10))
    }
    XCTAssertTrue(condition())
    return clock.now - start
  }

  func testAScreenshotIsOnTheClipboardWithinASecond() async throws {
    let model = model()
    let file = try shoot("one.png")
    let taken = try await until { board.data(forType: .png) != nil }
    XCTAssertLessThan(taken, .seconds(1))
    XCTAssertEqual(board.string(forType: .fileURL).flatMap(URL.init)?.lastPathComponent, "one.png")
    XCTAssertEqual(model.shelf.recent.map(\.file.lastPathComponent), [file.lastPathComponent])
  }

  func testFiftyQuickShotsAreAllCollected() async throws {
    let model = model()
    model.toggleCollecting(app: "Safari")
    for index in 0..<50 { _ = try shoot(String(format: "shot %02d.png", index)) }
    _ = try await until { model.shelf.collectingSet?.shots.count == 50 }
    model.toggleCollecting(app: nil)
    XCTAssertEqual(model.shelf.sets.first?.shots.count, 50)
    XCTAssertEqual(board.readObjects(forClasses: [NSURL.self])?.count, 50)
  }

  func testFinishingCopiesInTheChosenForm() async throws {
    let model = model()
    var settings = model.settings
    settings.exportFormat = .pdf
    model.apply(settings)
    model.toggleCollecting(app: "Safari")
    _ = try shoot("a.png")
    _ = try await until { model.shelf.collectingSet?.shots.count == 1 }
    model.toggleCollecting(app: nil)
    await model.finishing?.value
    let copied = board.readObjects(forClasses: [NSURL.self]) as? [URL]
    XCTAssertEqual(copied?.map(\.pathExtension), ["pdf"])
  }

  func testEveryExportIsMadeAndOriginalsAreLeftAlone() async throws {
    var set = ShotSet(name: "Login bug")
    let files = try [shoot("a.png"), shoot("b.png", width: 60, height: 20)]
    set.shots = files.map { Shot(file: $0) }
    set.shots[0].caption = "first"
    let before = try files.map { try Data(contentsOf: $0) }
    let exporter = ShelfExporter(parent: folder.appendingPathComponent("out"))

    for stamps in [false, true] {
      XCTAssertEqual(
        try exporter.numbered(set, stamps: stamps).map(\.lastPathComponent),
        ["login-bug-01.png", "login-bug-02.png"])
      let tall = try XCTUnwrap(try exporter.tall(set, stamps: stamps).first)
      let picture = try XCTUnwrap(NSBitmapImageRep(data: Data(contentsOf: tall)))
      XCTAssertEqual([picture.pixelsWide, picture.pixelsHigh], [60, 50])
      let grid = try XCTUnwrap(try exporter.grid(set, stamps: stamps).first)
      XCTAssertNotNil(NSImage(contentsOf: grid))
      let pdf = try XCTUnwrap(CGPDFDocument(try exporter.pdf(set, stamps: stamps) as CFURL))
      XCTAssertEqual(pdf.numberOfPages, 2)
      let zip = try await exporter.zip(set, stamps: stamps)
      XCTAssertEqual(zip.lastPathComponent, "login-bug.zip")
      XCTAssertGreaterThan(try Data(contentsOf: zip).count, 100)
    }
    XCTAssertEqual(try files.map { try Data(contentsOf: $0) }, before)
  }

  func testDrawsTheShelf() throws {
    let model = model()
    model.toggleCollecting(app: "Safari")
    model.add(try shoot("a.png", width: 400, height: 250))
    // Sidebars and grids are only laid out inside a window, so it is shown see-through.
    let window = NSWindow(
      contentViewController: NSHostingController(
        rootView: ShelfView(model: model, onChooseFolder: {})))
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: .aqua)
    window.setContentSize(NSSize(width: 900, height: 620))
    window.alphaValue = 0.01
    window.ignoresMouseEvents = true
    window.orderFrontRegardless()
    defer { window.close() }
    RunLoop.main.run(until: Date().addingTimeInterval(1.5))
    let view = try XCTUnwrap(window.contentView)
    let image = try XCTUnwrap(view.bitmapImageRepForCachingDisplay(in: view.bounds))
    view.cacheDisplay(in: view.bounds, to: image)
    let shots = URL(
      fileURLWithPath: ProcessInfo.processInfo.environment["SHOTS"] ?? NSTemporaryDirectory())
    try XCTUnwrap(image.representation(using: .png, properties: [:]))
      .write(to: shots.appendingPathComponent("shelf.png"))
  }
}
