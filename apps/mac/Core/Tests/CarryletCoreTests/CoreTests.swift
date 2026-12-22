import CoreGraphics
import Foundation
import Testing

@testable import CarryletCore

private func temporaryFolder() throws -> URL {
  let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
  try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  return folder
}

@Test func servesOnlyFilesInsideTheFolder() throws {
  let outer = try temporaryFolder()
  let root = outer.appendingPathComponent("web")
  try FileManager.default.createDirectory(
    at: root.appendingPathComponent("assets"), withIntermediateDirectories: true)
  for name in ["web/index.html", "web/clean-copy.html", "web/assets/a.js", "secret.txt"] {
    try Data("x".utf8).write(to: outer.appendingPathComponent(name))
  }
  try FileManager.default.createSymbolicLink(
    at: root.appendingPathComponent("out.txt"),
    withDestinationURL: outer.appendingPathComponent("secret.txt"))
  let content = WebContent(root: root)
  func found(_ text: String) -> String? {
    URL(string: text).flatMap(content.file)?.lastPathComponent
  }
  #expect(found("carrylet://app/") == "index.html")
  #expect(found("carrylet://app/clean-copy?x=1") == "clean-copy.html")
  #expect(found("carrylet://app/assets/a.js") == "a.js")
  #expect(found("carrylet://app/../secret.txt") == nil)
  #expect(found("carrylet://app/%2E%2E/secret.txt") == nil)
  #expect(found("carrylet://app/assets%2F..%2F..%2Fsecret.txt") == nil)
  #expect(found("carrylet://app/out.txt") == nil)
  #expect(found("carrylet://app/assets") == nil)
  #expect(found("carrylet://other/index.html") == nil)
  #expect(found("https://app/index.html") == nil)
}

@Test func acceptsOnlyKnownMessages() {
  #expect(BridgeRequest(["type": "readClipboard"]) == .readClipboard)
  #expect(BridgeRequest(["type": "incoming"]) == .incoming)
  #expect(
    BridgeRequest(["type": "writeClipboard", "text": "a"]) == .writeClipboard(text: "a", html: nil))
  #expect(
    BridgeRequest(["type": "writeClipboard", "text": "a", "aside": true])
      == .writeClipboard(text: "a", html: nil, aside: true))
  let png = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1])
  #expect(
    BridgeRequest(["type": "writeImage", "png": png.base64EncodedString()])
      == .writeImage(png: png))
  #expect(BridgeRequest(["type": "writeImage", "png": Data("no".utf8).base64EncodedString()]) == nil)
  #expect(BridgeRequest(["type": "writeClipboard", "text": 1]) == nil)
  #expect(BridgeRequest(["type": "runCommand"]) == nil)
  #expect(BridgeRequest("readClipboard") == nil)
}

@Test func neverReadsAPrivateClipboard() {
  let kind = ClipboardRules.kind
  #expect(kind([]) == .empty)
  #expect(kind(["public.utf8-plain-text", "org.nspasteboard.ConcealedType"]) == .secret)
  #expect(kind(["org.nspasteboard.TransientType", "public.png"]) == .secret)
  #expect(kind(["public.utf8-plain-text"]) == .text)
  #expect(kind(["public.file-url", "public.utf8-plain-text"]) == .files)
  #expect(kind(["public.tiff"]) == .image)
}

@Test func keepsSettingsAndSurvivesBadFiles() throws {
  let store = SettingsStore(file: try temporaryFolder().appendingPathComponent("a/settings.json"))
  #expect(store.load() == AppSettings())
  var changed = AppSettings()
  changed.hoverOpens = false
  changed.openShortcut = Shortcut(keyCode: 8, key: "C", command: true)
  try store.save(changed)
  #expect(store.load() == changed)
  try Data(#"{"hoverDelay": 99, "openShortcut": {"keyCode": 1}, "extra": true}"#.utf8)
    .write(to: store.file)
  #expect(store.load().hoverDelay == 1.5)
  #expect(store.load().openShortcut == .openPanel)
  try Data("not json".utf8).write(to: store.file)
  #expect(store.load() == AppSettings())
}

@Test func namesShortcuts() {
  #expect(Shortcut.openPanel.label == "⌃⌥V")
  #expect(!Shortcut(keyCode: 9, key: "V", shift: true).isUsable)
}

@Test func placesThePanelAroundTheNotch() {
  let notched = ScreenShape(
    frame: CGRect(x: 0, y: 0, width: 1512, height: 982), safeTop: 32, leftOfNotch: 658,
    rightOfNotch: 658)
  #expect(PanelLayout.frame(.closed, on: notched) == CGRect(x: 658, y: 950, width: 196, height: 32))
  #expect(PanelLayout.frame(.open, on: notched) == CGRect(x: 436, y: 738, width: 640, height: 244))
  let external = ScreenShape(frame: CGRect(x: 1512, y: 0, width: 1920, height: 1080))
  #expect(
    PanelLayout.frame(.closed, on: external) == CGRect(x: 2412, y: 1074, width: 120, height: 6))
  #expect(PanelLayout.tile(at: 0, width: 600, count: 3) == 0)
  #expect(PanelLayout.tile(at: 599, width: 600, count: 3) == 2)
  #expect(PanelLayout.tile(at: 600, width: 600, count: 3) == nil)
  #expect(PanelLayout.tile(at: 10, width: 600, count: 0) == nil)
}

@Test func opensAfterAPauseAndStaysWhileHeld() {
  var hover = Hover()
  #expect(hover.handle(.pointerIn) == .wait(seconds: 0.25, thenOpen: true))
  #expect(hover.handle(.pointerOut) == .stopWaiting)
  #expect(hover.handle(.timer(open: true)) == .show(.open))
  #expect(hover.handle(.pointerOut) == .wait(seconds: 0.42, thenOpen: false))
  hover.held = true
  #expect(hover.handle(.pointerOut) == nil)
  #expect(hover.handle(.dismiss) == .show(.closed))
  #expect(!hover.held)
}

@Test func aDragWaitsBeforeOpening() {
  var hover = Hover()
  hover.hoverOpens = false
  #expect(hover.handle(.pointerIn) == nil)
  #expect(hover.handle(.dragIn) == .wait(seconds: 0.25, thenOpen: true))
  #expect(hover.handle(.dragOut) == .stopWaiting)
  _ = hover.handle(.dragIn)
  #expect(hover.handle(.timer(open: true)) == .show(.drag))
  #expect(hover.handle(.shortcut) == .show(.closed))
  #expect(hover.handle(.shortcut) == .show(.open))
}

@Test func offersToolsForADroppedFile() throws {
  let folder = try temporaryFolder()
  #expect(DroppedFile.tools(for: folder.appendingPathComponent("a.JSON")).first == .fixJson)
  #expect(DroppedFile.tools(for: folder.appendingPathComponent("a.log")).first == .logTrim)
  #expect(DroppedFile.tools(for: folder.appendingPathComponent("a.mp4")).isEmpty)
  let text = folder.appendingPathComponent("a.txt")
  try Data("héllo".utf8).write(to: text)
  #expect(try DroppedFile.text(of: text) == "héllo")
  try Data([0xFF, 0xFE, 0xFD]).write(to: text)
  #expect(throws: DroppedFile.Problem.notText) { try DroppedFile.text(of: text) }
  try Data(count: DroppedFile.limit + 1).write(to: text)
  #expect(throws: DroppedFile.Problem.tooBig) { try DroppedFile.text(of: text) }
}

@Test func reportsAProblemWithOnlyTheVersion() throws {
  let address = try #require(ProblemReport.address(version: "1.2.3"))
  let parts = try #require(URLComponents(url: address, resolvingAgainstBaseURL: false))
  #expect(address.host() == "github.com")
  let body = try #require(parts.queryItems?.first { $0.name == "body" }?.value)
  #expect(body.contains("Version: 1.2.3"))
}

@Test func saysBesideTheOriginalOnlyWhenEveryResultIs() {
  let a = URL(filePath: "/one/a.png")
  let b = URL(filePath: "/two/b.png")
  let beside = JobOutput(files: [URL(filePath: "/one/a.webp")])
  #expect(beside.isBeside([a]))
  #expect(!beside.isBeside([a, b]))
  #expect(!JobOutput(files: [URL(filePath: "/Downloads/a.webp")]).isBeside([a]))
  #expect(!JobOutput().isBeside([a]))
}

@Test func documentsCanGoOnTheShelfToo() {
  func tiles(_ names: [String]) -> [PanelTile] {
    PanelTile.tiles(for: names.map { PickedFile(URL(filePath: "/nowhere/\($0)")) })
  }
  #expect(tiles(["a.pdf"]).last == .shelf)
  #expect(tiles(["a.json"]).last == .shelf)
  #expect(tiles(["a.zip"]) == [.unzip, .job(.lock)])
}

@Test func onlySetsOfPicturesCanBeJoined() {
  var set = ShotSet(name: "Mix")
  set.shots = [Shot(file: URL(filePath: "/a.png"))]
  #expect(set.allPictures)
  set.shots.append(Shot(file: URL(filePath: "/b.pdf")))
  #expect(!set.allPictures)
}

@Test func pastesOnlyWhenAskedAllowedAndSomewhereElse() {
  func paste(_ on: Bool, _ trusted: Bool, _ front: String?) -> Bool {
    PasteForMe.shouldPaste(enabled: on, trusted: trusted, front: front, own: "app.carrylet")
  }
  #expect(paste(true, true, "com.apple.Notes"))
  #expect(!paste(false, true, "com.apple.Notes"))
  #expect(!paste(true, false, "com.apple.Notes"))
  #expect(!paste(true, true, "app.carrylet"))
  #expect(!paste(true, true, nil))
}

@Test func keepsThePanelPlaceAndPasteChoices() throws {
  #expect(!AppSettings().pasteForMe)
  var settings = AppSettings()
  settings.pasteForMe = true
  settings.panelScreen = .main
  settings.panelBelowMenuBar = true
  let back = try JSONDecoder().decode(AppSettings.self, from: JSONEncoder().encode(settings))
  #expect(back == settings)
  let odd = try JSONDecoder().decode(AppSettings.self, from: Data(#"{"panelScreen":"moon"}"#.utf8))
  #expect(odd.panelScreen == .pointer)
}

@Test func thePanelCanHangBelowTheMenuBar() {
  let screen = ScreenShape(
    frame: CGRect(x: 0, y: 0, width: 1512, height: 982), safeTop: 32, leftOfNotch: 660,
    rightOfNotch: 660)
  let below = screen.below(menuBar: 37)
  #expect(!below.hasNotch)
  #expect(PanelLayout.frame(.open, on: below).maxY == 945)
}

@Test func thePythonPackIsOfferedOnlyWhenARealHashIsBuiltIn() {
  #expect(Addon.python(appVersion: "1.2.0", sha256: "") == nil)
  #expect(Addon.python(appVersion: "1.2.0", sha256: "abc") == nil)
  let addon = Addon.python(appVersion: "1.2.0", sha256: String(repeating: "a", count: 64))
  #expect(addon?.address.absoluteString.contains("/download/v1.2.0/carrylet-python-") == true)
  #expect(addon?.program == "python3")
}

@Test func pythonConversionsStayHiddenWithoutThePack() {
  let files = ["a.pptx"].map { PickedFile(URL(filePath: "/nowhere/\($0)")) }
  let words = ["a.docx", "b.docx"].map { PickedFile(URL(filePath: "/nowhere/\($0)")) }
  #expect(!FileAction.offers(.convert, for: files).contains { $0.engine == .python })
  #expect(FileAction.offers(.convert, for: files, python: true).map(\.id).contains("markitdown-md"))
  #expect(FileAction.offers(.merge, for: words, python: true).map(\.id).contains("merge-docx"))
}

@Test func pythonJobsRunThePackWithNoNetworkAndKeepTheResult() async throws {
  let folder = try temporaryFolder()
  let stand = folder.appendingPathComponent("python3")
  // A stand-in that writes the last argument's file, as the real module does with -o.
  try Data("#!/bin/sh\nwhile [ $# -gt 1 ]; do [ \"$1\" = -o ] && echo made > \"$2\"; shift; done\n".utf8)
    .write(to: stand)
  try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: stand.path)
  let slides = folder.appendingPathComponent("talk.pptx")
  try Data("x".utf8).write(to: slides)
  let action = try #require(FileAction.all.first { $0.id == "markitdown-md" })
  let output = try await NativeRunner().run(
    JobRequest(action: action, files: [PickedFile(slides)], python: stand)) { _ in }
  #expect(output.files.map(\.lastPathComponent) == ["talk.md"])
}

@Test func aFileWithNoExtensionGetsNoTrailingDot() {
  #expect(ShelfRules.fileName("Login bug", 0, "") == "login-bug-01")
}

@Test func thePanelOffersWhatThePythonPackCanDo() {
  func tiles(_ names: [String], _ python: Bool) -> [PanelTile] {
    PanelTile.tiles(for: names.map { PickedFile(URL(filePath: "/nowhere/\($0)")) }, python: python)
  }
  #expect(tiles(["a.pptx"], true).contains(.job(.convert)))
  #expect(!tiles(["a.pptx"], false).contains(.job(.convert)))
  #expect(tiles(["a.docx", "b.docx"], true).contains(.job(.merge)))
}

@Test func findsTheKeyThatTypesVInTheLayoutInUse() {
  #expect(PasteKey.code(layout: "com.apple.keylayout.US") == 9)
  #expect(PasteKey.code(layout: "com.apple.keylayout.Dvorak") == 47)
}

@Test @MainActor func theQueueSaysWhatIsStillBeingDone() async throws {
  let queue = JobQueue()
  var seen: [Int] = []
  queue.onChange = { seen.append(queue.active.count) }
  let id = queue.add("a") { _ in
    try await Task.sleep(for: .seconds(30))
    return JobOutput()
  }
  #expect(queue.active.map(\.id) == [id])
  queue.cancel(id)
  while queue.isBusy { try await Task.sleep(for: .milliseconds(10)) }
  #expect(seen.first == 1)
  #expect(seen.last == 0)
}

@Test func thePanelWidensAndGrowsWhileWorking() {
  let screen = ScreenShape(frame: CGRect(x: 0, y: 0, width: 1440, height: 900))
  #expect(PanelLayout.size(.closed, on: screen, working: true) == PanelLayout.collecting)
  #expect(
    PanelLayout.size(.open, on: screen, working: true).height
      == PanelLayout.open.height + PanelLayout.workingHeight)
}

@Test func aSoundFileIsNotOfferedItsOwnFormat() {
  func ids(_ name: String) -> [String] {
    FileAction.offers(.convert, for: [PickedFile(URL(filePath: "/tmp/\(name)"))]).map(\.id)
  }
  #expect(!ids("tone.WAV").contains("mac-wav"))
  #expect(ids("tone.wav").contains("mac-m4a"))
  #expect(!ids("song.m4a").contains("mac-m4a"))
  #expect(!ids("take.aif").contains("mac-aiff"))
  #expect(!ids("clip.mov").contains("mac-mov"))
}

@Test func shrinkingComesBeforeZip() {
  let photo = [PickedFile(URL(filePath: "/tmp/photo.jpg"))]
  #expect(FileAction.offers(.compress, for: photo).map(\.id) == ["mac-shrink-picture", "mac-zip"])
}

@Test func webpAvifAndBmpArePicturesToo() {
  for name in ["a.webp", "a.AVIF", "a.bmp"] {
    #expect(DroppedFile.isPicture(URL(filePath: "/tmp/\(name)")))
  }
}

@Test func joinedPicturesSayHowTheyWereJoined() {
  #expect(ShelfRules.joinedName("Login bug", "tall", 0, of: 1) == "login-bug-tall.png")
  #expect(ShelfRules.joinedName("Login bug", "grid", 1, of: 2) == "login-bug-grid-02.png")
}
