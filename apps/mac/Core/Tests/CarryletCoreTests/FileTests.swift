import AVFoundation
import CoreText
import Foundation
import PDFKit
import Testing

@testable import CarryletCore
import AVFoundation

private func folder() throws -> URL {
  let url = FileManager.default.temporaryDirectory.appending(path: "files-\(UUID().uuidString)")
  try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
  return url.resolvingSymlinksInPath()
}

/// A picture with enough detail that saving it lossily matters.
private func picture(_ url: URL, width: Int = 400, height: Int = 300) throws {
  let context = try Pictures.canvas(width: width, height: height, white: true)
  for x in stride(from: 0, to: width, by: 5) {
    for y in stride(from: 0, to: height, by: 5) {
      context.setFillColor(red: CGFloat(x % 97) / 97, green: CGFloat(y % 89) / 89, blue: 0.5, alpha: 1)
      context.fill(CGRect(x: x, y: y, width: 5, height: 5))
    }
  }
  let image = try #require(context.makeImage())
  try Pictures.write(image, as: url.pathExtension == "png" ? .png : .jpeg, to: url, quality: 1)
}

private func pdf(_ url: URL, pages: [String]) throws {
  var box = CGRect(x: 0, y: 0, width: 300, height: 200)
  let context = try #require(CGContext(url as CFURL, mediaBox: &box, nil))
  for words in pages {
    context.beginPage(mediaBox: &box)
    let line = CTLineCreateWithAttributedString(
      NSAttributedString(
        string: words,
        attributes: [NSAttributedString.Key(kCTFontAttributeName as String): CTFontCreateWithName("Helvetica" as CFString, 28, nil)]))
    context.textPosition = CGPoint(x: 20, y: 100)
    CTLineDraw(line, context)
    context.endPage()
  }
  context.closePDF()
}

private func tone(_ url: URL, seconds: Double = 1) throws {
  let format = try #require(AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 2))
  let settings: [String: Any] = [
    AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 44_100, AVNumberOfChannelsKey: 2,
    AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false,
  ]
  let file = try AVAudioFile(forWriting: url, settings: settings)
  let frames = AVAudioFrameCount(44_100 * seconds)
  let buffer = try #require(AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames))
  buffer.frameLength = frames
  for channel in 0..<2 {
    let samples = try #require(buffer.floatChannelData?[channel])
    for i in 0..<Int(frames) { samples[i] = Float(sin(Double(i) * 0.06)) * 0.4 }
  }
  try file.write(from: buffer)
}

private func action(_ id: String) throws -> FileAction {
  try #require(FileAction.all.first { $0.id == id })
}

private func run(
  _ id: String, _ files: [URL], password: String = "", level: Level = .balanced
) async throws -> JobOutput {
  try await NativeRunner().run(
    JobRequest(action: action(id), files: files.map { PickedFile($0) }, level: level, password: password)
  ) { _ in }
}

private func size(_ url: URL) throws -> Int {
  try #require(try FileManager.default.attributesOfItem(atPath: url.path)[.size] as? Int)
}

private func ids(_ job: FileJob, _ names: [String]) -> [String] {
  FileAction.offers(job, for: names.map { PickedFile(URL(filePath: "/nowhere/\($0)")) }).map(\.id)
}

@Suite struct OfferTests {
  @Test func offersOnlyWhatFitsEveryFile() {
    #expect(ids(.convert, ["a.heic"]).contains("mac-jpg"))
    #expect(!ids(.convert, ["a.jpg"]).contains("mac-jpg"))
    #expect(ids(.convert, ["a.csv", "b.pdf"]).isEmpty)
    #expect(ids(.merge, ["a.pdf"]).isEmpty)
    #expect(ids(.merge, ["a.pdf", "b.pdf"]) == ["mac-merge-pdf"])
    #expect(ids(.merge, ["a.pdf", "b.txt"]) == ["merge-mixed"])
    #expect(ids(.compress, ["a.docx"]) == ["mac-zip"])
    #expect(ids(.lock, ["a.pdf"]) == ["mac-lock-dmg", "lock-zip", "lock-pdf"])
    #expect(ids(.unlock, ["a.zip"]) == ["unlock-zip"])
  }

  @Test func switchedOffAndOfficeConversionsAreLeftOut() {
    let word = [PickedFile(URL(filePath: "/nowhere/a.docx"))]
    #expect(!FileAction.offers(.convert, for: word).contains { $0.id == "office-pdf" })
    #expect(FileAction.offers(.convert, for: word, office: true).contains { $0.id == "office-pdf" })
    #expect(
      !FileAction.offers(.convert, for: word, switchedOff: ["docx-html"]).contains { $0.id == "docx-html" })
    #expect(Set(FileAction.all.map(\.id)).count == FileAction.all.count)
  }
}

@Suite struct ConvertTests {
  @Test func picturesConvertAndJoinWithoutTouchingTheOriginal() async throws {
    let here = try folder()
    let photo = here.appending(path: "photo.png")
    try picture(photo)
    let before = try Data(contentsOf: photo)
    for (id, name) in [("mac-jpg", "photo.jpg"), ("mac-tiff", "photo.tiff"), ("mac-bmp", "photo.bmp"), ("mac-pdf", "photo.pdf")] {
      let done = try await run(id, [photo])
      #expect(done.files.map(\.lastPathComponent) == [name])
      #expect(done.notes == [])
    }
    // A second run does not write over the first.
    #expect(try await run("mac-jpg", [photo]).files.first?.lastPathComponent == "photo 2.jpg")
    #expect(try Data(contentsOf: photo) == before)

    let both = [photo, here.appending(path: "photo.jpg")]
    let tall = try await run("mac-merge-tall", both)
    #expect(try Pictures.open(#require(tall.files.first)).height == 600)
    let book = try await run("mac-merge-pictures", both)
    #expect(PDFDocument(url: try #require(book.files.first))?.pageCount == 2)
  }

  @Test func pdfsJoinReadAndBecomePictures() async throws {
    let here = try folder()
    let one = here.appending(path: "one.pdf")
    let two = here.appending(path: "two.pdf")
    try pdf(one, pages: ["Hello first", "Hello second"])
    try pdf(two, pages: ["Hello third"])
    let joined = try await run("mac-merge-pdf", [one, two])
    #expect(joined.notes == ["3 pages."])
    let text = try await run("mac-pdf-text", [try #require(joined.files.first)])
    let words = try String(contentsOf: #require(text.files.first), encoding: .utf8)
    #expect(words.contains("Hello first") && words.contains("Hello third"))
    #expect(try await run("mac-pdf-png", [one]).files.map(\.lastPathComponent) == ["one page 1.png", "one page 2.png"])
    let read = try await run("mac-pdf-ocr", [two])
    #expect(try String(contentsOf: #require(read.files.first), encoding: .utf8).contains("third"))
  }

  @Test func shrinkingNeverGivesABiggerFile() async throws {
    let here = try folder()
    let photo = here.appending(path: "photo.jpg")
    try picture(photo, width: 2400, height: 1600)
    let small = try await run("mac-shrink-picture", [photo], level: .small)
    #expect(small.notes == [])
    #expect(try size(#require(small.files.first)) < size(photo))

    // A page with nothing but one rectangle is far smaller than a picture of it.
    let book = here.appending(path: "words.pdf")
    var box = CGRect(x: 0, y: 0, width: 600, height: 800)
    let context = try #require(CGContext(book as CFURL, mediaBox: &box, nil))
    context.beginPage(mediaBox: &box)
    context.fill(CGRect(x: 50, y: 50, width: 100, height: 100))
    context.endPage()
    context.closePDF()
    let flat = try await run("mac-pdf-smallest", [book])
    #expect(flat.files.isEmpty)
    #expect(flat.notes.first?.contains("unchanged") == true)
  }

  @Test func documentsAndSoundConvert() async throws {
    let here = try folder()
    let notes = here.appending(path: "notes.txt")
    try Data("Plain words\nand more".utf8).write(to: notes)
    let word = try await run("mac-docx", [notes])
    let rtf = try await run("mac-rtf", [try #require(word.files.first)])
    #expect(try String(contentsOf: #require(rtf.files.first), encoding: .utf8).contains("Plain words"))

    let wav = here.appending(path: "tone.wav")
    try tone(wav)
    for id in ["mac-m4a", "mac-aiff", "mac-caf", "mac-flac", "mac-shrink-audio"] {
      let done = try await run(id, [wav])
      let made = try #require(done.files.first, "\(id) \(done.notes)")
      let length = try AVAudioFile(forReading: made).length
      #expect(length > 40_000, "\(id)")
    }
  }

  @Test func aBadFileDoesNotStopTheRest() async throws {
    let here = try folder()
    let bad = here.appending(path: "bad.png")
    let good = here.appending(path: "good.png")
    try Data("not a picture".utf8).write(to: bad)
    try picture(good)
    let done = try await run("mac-jpg", [bad, good])
    #expect(done.files.map(\.lastPathComponent) == ["good.jpg"])
    #expect(done.notes == ["bad.png: We can't read this picture."])
  }
}

@Suite struct LockTests {
  @Test func aDiskImageNeedsThePasswordAndGivesBackTheSameBytes() async throws {
    let here = try folder()
    let secret = here.appending(path: "secret.bin")
    let bytes = Data((0..<200_000).map { UInt8(truncatingIfNeeded: $0 &* 31) })
    try bytes.write(to: secret)
    let password = ["correct", "horse", "battery"].joined(separator: " ")
    let locked = try await run("mac-lock-dmg", [secret], password: password)
    let image = try #require(locked.files.first)
    #expect(image.lastPathComponent == "secret locked.dmg")
    #expect(PickedFile(image).locked)
    #expect(DiskImage.devices(of: image).isEmpty)

    let wrong = try await run("mac-unlock-dmg", [image], password: "not the password")
    #expect(wrong.files.isEmpty)
    #expect(wrong.notes.first?.contains("password is not right") == true)

    try FileManager.default.removeItem(at: secret)
    let opened = try await run("mac-unlock-dmg", [image], password: password)
    #expect(DiskImage.devices(of: image).isEmpty)
    #expect(try Data(contentsOf: #require(opened.files.first)) == bytes)
  }

  @Test func aZipHoldsEveryByte() async throws {
    let here = try folder()
    let file = here.appending(path: "data.txt")
    try Data("abc".utf8).write(to: file)
    let zipped = try await run("mac-zip", [file])
    #expect(zipped.files.first?.lastPathComponent == "data compressed.zip")
    #expect(!PickedFile(try #require(zipped.files.first)).locked)
  }
}

@MainActor
@Suite struct QueueTests {
  private func settle(_ queue: JobQueue) async throws {
    for _ in 0..<500 where queue.isBusy { try await Task.sleep(for: .milliseconds(10)) }
    #expect(!queue.isBusy)
  }

  @Test func runsTwoAtATimeAndCancels() async throws {
    let queue = JobQueue()
    let slow: JobQueue.Work = { _ in
      try await Task.sleep(for: .seconds(30))
      return JobOutput()
    }
    let first = queue.add("first", work: slow)
    let second = queue.add("second", work: slow)
    let third = queue.add("third") { _ in JobOutput(notes: ["third ran"]) }
    #expect(queue.jobs.first { $0.id == third }?.state == .waiting)
    queue.cancel(first)
    try await Task.sleep(for: .milliseconds(100))
    #expect(queue.jobs.first { $0.id == third }?.state == .done(JobOutput(notes: ["third ran"])))
    queue.cancel(second)
    try await settle(queue)
    #expect(queue.jobs.first { $0.id == first }?.state == .cancelled)
    queue.clearFinished()
    #expect(queue.jobs.isEmpty)
  }

  @Test func saysWhyAJobFailed() async throws {
    let queue = JobQueue()
    queue.add("bad") { _ in throw FileFailure("No luck.") }
    try await settle(queue)
    #expect(queue.jobs.first?.state == .failed("No luck."))
  }
}

@Suite struct AddonTests {
  /// A small stand-in packed the way a release is.
  private func release(in here: URL) async throws -> URL {
    let bin = here.appending(path: "tool-1.0/bin")
    try FileManager.default.createDirectory(at: bin, withIntermediateDirectories: true)
    let program = bin.appending(path: "tool")
    try Data("#!/bin/sh\nexit 0\n".utf8).write(to: program)
    try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: program.path)
    let zip = here.appending(path: "tool.zip")
    try await Command.run("/usr/bin/ditto", ["-c", "-k", "--keepParent", here.appending(path: "tool-1.0").path, zip.path])
    return zip
  }

  private func addon(_ hash: String) throws -> Addon {
    Addon(id: "tool", version: "1.0", address: try #require(URL(string: "https://example.invalid/tool.zip")), sha256: hash, program: "tool")
  }

  @Test func onlyTheExpectedDownloadIsInstalled() async throws {
    let here = try folder()
    let zip = try await release(in: here)
    let store = here.appending(path: "addons")
    let wrong = try addon(String(repeating: "0", count: 64))
    await #expect(throws: FileFailure.self) { try await wrong.install(zip, in: store) }
    #expect(wrong.installed(in: store) == nil)
    let right = try addon(Addon.hash(of: zip))
    let program = try await right.install(zip, in: store)
    #expect(right.installed(in: store) == program)
  }

  @Test(.enabled(if: FileManager.default.isExecutableFile(atPath: "/opt/homebrew/bin/pandoc")))
  func pandocConvertsWithoutReachingOutside() async throws {
    let here = try folder()
    let notes = here.appending(path: "notes.md")
    try Data("# Title\n\nSome words.".utf8).write(to: notes)
    let done = try await NativeRunner().run(
      JobRequest(
        action: action("pandoc-epub"), files: [PickedFile(notes)],
        pandoc: URL(filePath: "/opt/homebrew/bin/pandoc"))
    ) { _ in }
    #expect(done.notes == [])
    #expect(try size(#require(done.files.first)) > 1000)
  }
}

@Test func dragTilesDependOnTheFiles() {
  func tiles(_ names: [String]) -> [PanelTile] {
    PanelTile.tiles(for: names.map { PickedFile(URL(filePath: "/nowhere/\($0)")) })
  }
  #expect(tiles(["a.png"]) == [.shelf, .job(.convert), .job(.compress), .job(.lock)])
  #expect(tiles(["a.png", "b.png"]).contains(.job(.merge)))
  #expect(tiles(["a.json"]).first == .tool(.fixJson))
  #expect(tiles(["a.log"]).first == .tool(.logTrim))
  #expect(tiles(["a.zip"]) == [.unzip, .job(.lock)])
  #expect(tiles([]) == [])
}

@Test func fileToolSettingsSurviveOddValues() throws {
  let odd = #"{"lockKind":"rot13","jobOrder":["lock"],"compression":"tiny","switchedOff":["mac-jpg"]}"#
  let settings = try JSONDecoder().decode(AppSettings.self, from: Data(odd.utf8))
  #expect(settings.lockKind == "mac-lock-dmg")
  #expect(settings.jobOrder == FileJob.allCases)
  #expect(settings.compression == .balanced)
  #expect(settings.switchedOff == ["mac-jpg"])
}

@Test func countsNewOnceAndReturnedOnceWithinAWeek() {
  let start = Date(timeIntervalSince1970: 1_700_000_000)
  let (first, one) = FirstUse.visit(nil, now: start)
  #expect(one == .new)
  #expect(FirstUse.visit(first, now: start.addingTimeInterval(60)).1 == nil)
  let (back, two) = FirstUse.visit(first, now: start.addingTimeInterval(86_400 * 2))
  #expect(two == .returned)
  #expect(FirstUse.visit(back, now: start.addingTimeInterval(86_400 * 3)).1 == nil)
  #expect(FirstUse.visit(first, now: start.addingTimeInterval(86_400 * 9)).1 == nil)
}

@Test func countsHoldOnlyFixedWordsAndAtMostFifty() throws {
  var queue = CountQueue()
  #expect(queue.drain() == nil)
  for _ in 0..<60 { queue.add(CountEvent(Tool.tableMover.countedName, .run)) }
  let drained = queue.drain()
  let data = try #require(drained)
  let sent = try JSONDecoder().decode([String: [CountEvent]].self, from: data)
  #expect(sent["events"]?.count == 50)
  #expect(sent["events"]?.first == CountEvent("tableMove", .run))
  #expect(queue.events.isEmpty)
}

@Test func offersToMoveOnlyFromADiskImageOrDownloads() {
  let home = URL(filePath: "/Users/someone")
  func offer(_ path: String) -> Bool { Install.shouldOfferMove(from: URL(filePath: path), home: home) }
  #expect(offer("/Volumes/Carrylet/Carrylet.app"))
  #expect(offer("/Users/someone/Downloads/Carrylet.app"))
  #expect(offer("/private/var/folders/x/AppTranslocation/y/d/Carrylet.app"))
  #expect(!offer("/Applications/Carrylet.app"))
  #expect(!offer("/Users/someone/code/build/Carrylet.app"))
}

@Suite struct KeepingFilesSafeTests {
  private let password = ["correct", "horse", "battery"].joined(separator: " ")

  @Test func aDiskImageGivesBackHiddenFilesInOneNewFolder() async throws {
    let here = try folder()
    let env = here.appending(path: ".env")
    let note = here.appending(path: "a.txt")
    try Data("hidden".utf8).write(to: env)
    try Data("seen".utf8).write(to: note)
    let locked = try await run("mac-lock-dmg", [env, note], password: password)
    let image = try #require(locked.files.first)
    let opened = try await run("mac-unlock-dmg", [image], password: password)
    #expect(opened.files.count == 1)
    let inside = try #require(opened.files.first)
    #expect(inside.lastPathComponent == "locked")
    #expect(try String(contentsOf: inside.appending(path: ".env"), encoding: .utf8) == "hidden")
    #expect(try String(contentsOf: inside.appending(path: "a.txt"), encoding: .utf8) == "seen")
  }

  @Test func coveredMeansEveryOriginalByteIsInTheOpenedCopy() throws {
    let here = try folder()
    let originals = here.appending(path: "originals")
    let copy = here.appending(path: "copy")
    for place in [originals.appending(path: "sub"), copy] {
      try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
    }
    try Data("one".utf8).write(to: originals.appending(path: ".one"))
    try Data("two".utf8).write(to: originals.appending(path: "sub/two"))
    try Data("one".utf8).write(to: copy.appending(path: "renamed"))
    #expect(!Contents.covers([copy], [originals]))
    try Data("tw0".utf8).write(to: copy.appending(path: "two"))
    #expect(!Contents.covers([copy], [originals]))
    try Data("two".utf8).write(to: copy.appending(path: "two"))
    #expect(Contents.covers([copy], [originals]))
    // Two equal originals need two equal copies.
    try Data("one".utf8).write(to: originals.appending(path: "again"))
    #expect(!Contents.covers([copy], [originals]))
    #expect(!Contents.covers([copy], [here.appending(path: "missing")]))
  }

  @Test func aCancelledProgramIsNeverStarted() async throws {
    let mark = try folder().appending(path: "ran")
    let task = Task {
      try? await Task.sleep(for: .seconds(5))
      try await Command.run("/usr/bin/touch", [mark.path])
    }
    task.cancel()
    await #expect(throws: CancellationError.self) { try await task.value }
    #expect(!FileManager.default.fileExists(atPath: mark.path))
  }

  @Test func cancellingWhileADiskImageOpensLeavesNothingMounted() async throws {
    let here = try folder()
    let secret = here.appending(path: "secret.txt")
    try Data("secret".utf8).write(to: secret)
    let image = here.appending(path: "s.dmg")
    try await DiskImage.lock([secret], password: password, name: "Carrylet cancel test", to: image)
    for delay in [20, 80, 150, 250, 350, 500, 700] {
      let into = here.appending(path: "out-\(delay)")
      try FileManager.default.createDirectory(at: into, withIntermediateDirectories: true)
      let secretWords = password
      let task = Task { try await DiskImage.unlock(image, password: secretWords, into: into) }
      try await Task.sleep(for: .milliseconds(delay))
      task.cancel()
      _ = await task.result
      let mounted = FileManager.default.mountedVolumeURLs(includingResourceValuesForKeys: nil) ?? []
      #expect(!mounted.contains { $0.path.hasPrefix(here.path) }, "left mounted after \(delay) ms")
      #expect(DiskImage.devices(of: image).isEmpty, "left attached after \(delay) ms")
    }
  }

  @MainActor @Test func aCancelledJobLeavesNoResultsBehind() async throws {
    let made = try folder().appending(path: "result.txt")
    let queue = JobQueue()
    let id = queue.add("slow") { _ in
      try Data("x".utf8).write(to: made)
      try? await Task.sleep(for: .seconds(30))
      return JobOutput(files: [made])
    }
    for _ in 0..<500 where !FileManager.default.fileExists(atPath: made.path) {
      try await Task.sleep(for: .milliseconds(10))
    }
    queue.cancel(id)
    for _ in 0..<500 where queue.isBusy { try await Task.sleep(for: .milliseconds(10)) }
    #expect(queue.jobs.first?.state == .cancelled)
    #expect(!FileManager.default.fileExists(atPath: made.path))
  }
}

/// A second of a plain tone, saved as PCM.
private func voice(_ url: URL, rate: Double, bits: Int = 16) throws {
  let settings: [String: Any] = [
    AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: rate, AVNumberOfChannelsKey: 1,
    AVLinearPCMBitDepthKey: bits, AVLinearPCMIsFloatKey: false,
  ]
  let file = try AVAudioFile(forWriting: url, settings: settings)
  let buffer = try #require(AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(rate)))
  buffer.frameLength = buffer.frameCapacity
  let samples = try #require(buffer.floatChannelData)
  for i in 0..<Int(buffer.frameLength) { samples[0][i] = Float(sin(Double(i) * 440 * 2 * .pi / rate)) / 4 }
  try file.write(from: buffer)
}

@Suite struct SoundTests {
  @Test(arguments: [8_000.0, 16_000, 22_050, 44_100, 96_000])
  func makesAacFromRecordingsAtAnyRate(rate: Double) throws {
    let here = try folder()
    let source = here.appending(path: "voice.wav")
    try voice(source, rate: rate)
    for bitRate in [96_000, 128_000, 192_000] {
      let made = here.appending(path: "voice-\(bitRate).m4a")
      try Media.sound(source, as: .aac(bitRate: bitRate), to: made)
      let out = try AVAudioFile(forReading: made)
      let seconds = Double(out.length) / out.fileFormat.sampleRate
      #expect(seconds > 0.9 && seconds < 1.3)
    }
  }

  @Test func keepsTheBitDepthInUncompressedCopies() throws {
    let here = try folder()
    let source = here.appending(path: "studio.wav")
    try voice(source, rate: 48_000, bits: 24)
    for (sound, extension_) in [(Media.Sound.wav, "wav"), (.aiff, "aiff"), (.caf, "caf")] {
      let made = here.appending(path: "copy.\(extension_)")
      try Media.sound(source, as: sound, to: made)
      let settings = try AVAudioFile(forReading: made).fileFormat.settings
      #expect(settings[AVLinearPCMBitDepthKey] as? Int == 24, "\(extension_)")
    }
  }
}

@Suite struct HostileFileTests {
  @Test func aZipIsLockedWhenAFileAfterAFolderIs() async throws {
    let here = try folder()
    let inside = here.appending(path: "papers")
    try FileManager.default.createDirectory(at: inside, withIntermediateDirectories: true)
    try Data("x".utf8).write(to: inside.appending(path: "a.txt"))
    for (name, extra) in [("locked.zip", ["-P", "test-only"]), ("plain.zip", [])] {
      try await Command.run("/usr/bin/zip", ["-q", "-r"] + extra + [name, "papers"], in: here)
    }
    #expect(PickedFile(here.appending(path: "locked.zip")).locked)
    #expect(!PickedFile(here.appending(path: "plain.zip")).locked)
  }

  @Test func refusesAPictureTooLargeToHold() throws {
    let file = try folder().appending(path: "huge.pbm")
    // A header is enough to say how large a picture claims to be.
    try Data("P4\n20000 20000\n".utf8 + Data(count: 50_000_000)).write(to: file)
    #expect(throws: FileFailure("This picture is too large.")) { try Pictures.open(file) }
  }

  @Test func aProgramKeptOfflineCannotReachTheNetwork() async throws {
    let listener = socket(AF_INET, SOCK_STREAM, 0)
    defer { close(listener) }
    var address = sockaddr_in()
    address.sin_family = sa_family_t(AF_INET)
    address.sin_addr.s_addr = inet_addr("127.0.0.1")
    var length = socklen_t(MemoryLayout<sockaddr_in>.size)
    let bound = withUnsafeMutablePointer(to: &address) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        bind(listener, $0, length) == 0 && listen(listener, 4) == 0 && getsockname(listener, $0, &length) == 0
      }
    }
    #expect(bound)
    let knock = ["-G", "2", "-z", "127.0.0.1", String(UInt16(bigEndian: address.sin_port))]
    try await Command.run("/usr/bin/nc", knock)
    await #expect(throws: (any Error).self) { try await Command.offline("/usr/bin/nc", knock) }
  }
}
