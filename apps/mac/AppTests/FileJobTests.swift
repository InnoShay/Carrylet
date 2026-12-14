import CarryletCore
import PDFKit
import SwiftUI
import XCTest

@testable import Carrylet

/// The jobs done by the bundled web code, run for real in the built app.
@MainActor
final class FileJobTests: XCTestCase {
  private var folder = URL(filePath: "/")

  override func setUp() async throws {
    let url = FileManager.default.temporaryDirectory.appending(path: "jobs-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    folder = url.resolvingSymlinksInPath()
  }

  private func file(_ name: String, _ text: String) throws -> PickedFile {
    let url = folder.appending(path: name)
    try Data(text.utf8).write(to: url)
    return PickedFile(url)
  }

  private func run(_ id: String, _ files: [PickedFile], password: String = "") async throws -> JobOutput {
    let web = try XCTUnwrap(Bundle.main.url(forResource: "dist", withExtension: nil))
    let action = try XCTUnwrap(FileAction.all.first { $0.id == id })
    let result = try await WebRunner(content: WebContent(root: web)).run(
      JobRequest(action: action, files: files, password: password)
    ) { _ in }
    return result.output
  }

  private func text(_ output: JobOutput) throws -> String {
    try String(contentsOf: XCTUnwrap(output.files.first, "\(output.notes)"), encoding: .utf8)
  }

  func testDataAndDocuments() async throws {
    let table = try file("list.csv", "name,code\nAsha,007\n")
    let converted = try await run("csv-json", [table])
    let json = try text(converted)
    XCTAssertTrue(json.contains("007"), json)

    let notes = try file("notes.md", "# Title\n\nSome *words*.")
    let word = try await run("md-docx", [notes])
    let back = try await run("docx-markdown", word.files.map { PickedFile($0) })
    let markdown = try text(back)
    XCTAssertTrue(markdown.contains("# Title"))
    let html = try await run("md-html", [notes])
    XCTAssertTrue(try text(html).contains("<h1>Title</h1>"))
  }

  func testMarkdownPrintsToSeveralPages() async throws {
    let long = try file("long.md", (1...200).map { "Line number \($0)." }.joined(separator: "\n\n"))
    let done = try await run("md-pdf", [long])
    let document = try XCTUnwrap(PDFDocument(url: try XCTUnwrap(done.files.first, "\(done.notes)")))
    XCTAssertGreaterThan(document.pageCount, 1)
    XCTAssertTrue(document.string?.contains("Line number 200.") == true)
  }

  func testLockedZipAndPdfNeedThePassword() async throws {
    let password = ["correct", "horse", "battery"].joined(separator: " ")
    let bytes = String(repeating: "private words\n", count: 400_000)
    let secret = try file("secret.txt", bytes)
    let locked = try await run("lock-zip", [secret], password: password)
    let zip = PickedFile(try XCTUnwrap(locked.files.first, "\(locked.notes)"))
    XCTAssertTrue(zip.locked)
    do {
      _ = try await run("unlock-zip", [zip], password: "wrong password")
      XCTFail("opened with the wrong password")
    } catch let failure as FileFailure {
      XCTAssertEqual(failure.description, "That password is not right.")
    }
    try FileManager.default.removeItem(at: secret.url)
    let opened = try await run("unlock-zip", [zip], password: password)
    let again = try text(opened)
    XCTAssertEqual(again, bytes)

    let page = try await run("md-pdf", [try file("page.md", "Hello")])
    let pdf = try await run("lock-pdf", page.files.map { PickedFile($0) }, password: password)
    let lockedPdf = PickedFile(try XCTUnwrap(pdf.files.first, "\(pdf.notes)"))
    XCTAssertTrue(lockedPdf.locked)
    let unlocked = try await run("unlock-pdf", [lockedPdf], password: password)
    XCTAssertTrue(
      PDFDocument(url: try XCTUnwrap(unlocked.files.first, "\(unlocked.notes)"))?.string?.contains("Hello") == true)
  }

  func testPicturesAndSound() async throws {
    let picture = folder.appending(path: "dot.png")
    let context = try XCTUnwrap(
      CGContext(
        data: nil, width: 40, height: 40, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
    context.setFillColor(red: 1, green: 0, blue: 0, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: 40, height: 40))
    let image = try XCTUnwrap(context.makeImage())
    try XCTUnwrap(NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]))
      .write(to: picture)
    for id in ["to-webp", "to-avif"] {
      let done = try await run(id, [PickedFile(picture)])
      XCTAssertEqual(done.files.first?.pathExtension, String(id.dropFirst(3)), "\(done.notes)")
    }

    // One second of a tone, as a WAV file.
    var wav = Data("RIFF".utf8)
    func add<T: FixedWidthInteger>(_ value: T) { withUnsafeBytes(of: value.littleEndian) { wav.append(contentsOf: $0) } }
    add(UInt32(36 + 88_200))
    wav.append(Data("WAVEfmt ".utf8))
    add(UInt32(16)); add(UInt16(1)); add(UInt16(1)); add(UInt32(44_100)); add(UInt32(88_200))
    add(UInt16(2)); add(UInt16(16))
    wav.append(Data("data".utf8))
    add(UInt32(88_200))
    for i in 0..<44_100 { add(Int16(sin(Double(i) * 0.06) * 8000)) }
    let tone = folder.appending(path: "tone.wav")
    try wav.write(to: tone)
    let mp3 = try await run("to-mp3", [PickedFile(tone)])
    XCTAssertEqual(mp3.files.first?.pathExtension, "mp3", "\(mp3.notes)")
  }

  private func settle(_ model: FilesModel) async throws {
    for _ in 0..<1000 where model.queue.isBusy { try await Task.sleep(for: .milliseconds(20)) }
    XCTAssertFalse(model.queue.isBusy)
  }

  func testLockingIsCheckedBeforeTheOriginalMayGo() async throws {
    let web = try XCTUnwrap(Bundle.main.url(forResource: "dist", withExtension: nil))
    let model = FilesModel(content: WebContent(root: web), addons: folder.appending(path: "addons"))
    let secret = try file("secret.txt", "private")
    model.add([secret.url], job: .lock)
    XCTAssertEqual(model.action?.id, "mac-lock-dmg")
    model.password = "short"
    XCTAssertEqual(model.problem, "Use at least 8 characters.")
    let password = ["correct", "horse", "battery"].joined(separator: " ")
    for id in ["mac-lock-dmg", "lock-zip"] {
      model.actionID = id
      model.password = password
      model.again = password
      XCTAssertNil(model.problem)
      model.start()
      XCTAssertEqual(model.password, "")
      try await settle(model)
      let job = try XCTUnwrap(model.queue.jobs.first)
      XCTAssertEqual(model.extras[job.id]?.checked, [secret.url], "\(job.state)")
    }
  }

  func testOriginalsStayWhenOneOfThemGotNoLockedCopy() async throws {
    let web = try XCTUnwrap(Bundle.main.url(forResource: "dist", withExtension: nil))
    let model = FilesModel(content: WebContent(root: web), addons: folder.appending(path: "addons"))
    let good = folder.appending(path: "good.pdf")
    let pages = PDFDocument()
    pages.insert(PDFPage(), at: 0)
    XCTAssertTrue(pages.write(to: good))
    let damaged = try file("damaged.pdf", "not a PDF at all")
    let password = ["correct", "horse", "battery"].joined(separator: " ")
    for (files, checked) in [([good], [good]), ([good, damaged.url], [])] {
      model.clear()
      model.add(files, job: .lock)
      model.actionID = "lock-pdf"
      model.password = password
      model.again = password
      model.start()
      try await settle(model)
      let job = try XCTUnwrap(model.queue.jobs.first)
      XCTAssertEqual(model.extras[job.id]?.checked, checked, "\(job.state)")
    }
  }

  func testAZipWithSeveralFilesOpensIntoOneNewFolder() async throws {
    let web = try XCTUnwrap(Bundle.main.url(forResource: "dist", withExtension: nil))
    let model = FilesModel(content: WebContent(root: web), addons: folder.appending(path: "addons"))
    let one = try file(".env", "hidden")
    let two = try file("two.txt", "seen")
    model.add([one.url, two.url], job: .compress)
    model.actionID = "mac-zip"
    model.start()
    try await settle(model)
    guard case .done(let zipped) = model.queue.jobs.first?.state else { return XCTFail("no zip") }
    model.clear()
    model.add(zipped.files, job: .unlock)
    model.actionID = "unlock-zip"
    model.start()
    try await settle(model)
    guard case .done(let opened) = model.queue.jobs.first?.state else { return XCTFail("not opened") }
    XCTAssertEqual(opened.files.count, 1, "\(opened.files)")
    XCTAssertTrue(Contents.covers(opened.files, [one.url, two.url]))
  }

  func testDrawsTheFilesWindow() async throws {
    let web = try XCTUnwrap(Bundle.main.url(forResource: "dist", withExtension: nil))
    let model = FilesModel(content: WebContent(root: web), addons: folder)
    let picture = try file("holiday.csv", "a,b\n1,2\n")
    model.add([picture.url])
    let action = try XCTUnwrap(model.action)
    model.run(action, files: model.files)
    try await settle(model)
    let view = NSHostingView(rootView: FilesView(model: model))
    let window = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: 860, height: 600), styleMask: [.titled], backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    window.alphaValue = 0.01
    window.appearance = NSAppearance(named: .aqua)
    window.contentView = view
    window.orderFrontRegardless()
    defer { window.close() }
    try await Task.sleep(for: .seconds(1))
    let image = try XCTUnwrap(view.bitmapImageRepForCachingDisplay(in: view.bounds))
    view.cacheDisplay(in: view.bounds, to: image)
    let png = try XCTUnwrap(image.representation(using: .png, properties: [:]))
    let attachment = XCTAttachment(data: png, uniformTypeIdentifier: "public.png")
    attachment.name = "files-window"
    attachment.lifetime = .keepAlways
    add(attachment)
    try png.write(to: URL(filePath: NSTemporaryDirectory()).appending(path: "carrylet-files-window.png"))
  }
}

@MainActor
final class SetupTests: XCTestCase {
  private func model() -> SetupModel {
    let file = FileManager.default.temporaryDirectory.appending(path: "setup-\(UUID().uuidString)/settings.json")
    return SetupModel(settings: SettingsModel(store: SettingsStore(file: file)))
  }

  func testEveryStepCanBePassedAndShotStepsWaitForAFolder() {
    let setup = model()
    var finished = false
    setup.onFinish = { finished = true }
    XCTAssertEqual(setup.position, "1 of 9")
    for _ in 0..<8 { setup.next() }
    XCTAssertEqual(setup.step, .done)
    XCTAssertFalse(finished)
    setup.next()
    XCTAssertTrue(finished)
    XCTAssertTrue(setup.settings.settings.setupDone)
    setup.restart()
    setup.settings.change { $0.screenshotFolder = "/tmp" }
    XCTAssertEqual(setup.position, "1 of 11")
  }

  func testEveryStepDraws() {
    let setup = model()
    setup.settings.change { $0.screenshotFolder = "/tmp" }
    for _ in SetupModel.Step.allCases {
      let view = NSHostingView(rootView: SetupView(model: setup))
      view.frame = NSRect(x: 0, y: 0, width: 560, height: 460)
      view.layoutSubtreeIfNeeded()
      XCTAssertEqual(view.fittingSize.width, 560, "\(setup.step)")
      if setup.step != .done { setup.next() }
    }
  }

  func testRemovingDataTakesTheFolderOnly() throws {
    let root = FileManager.default.temporaryDirectory.appending(path: "remove-\(UUID().uuidString)")
    let folder = root.appending(path: "Carrylet")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let mine = root.appending(path: "screenshot.png")
    try Data("x".utf8).write(to: mine)
    try Installer.removeData(folder: folder, keychainService: "Carrylet test \(UUID().uuidString)")
    XCTAssertFalse(FileManager.default.fileExists(atPath: folder.path))
    XCTAssertTrue(FileManager.default.fileExists(atPath: mine.path))
  }
}
