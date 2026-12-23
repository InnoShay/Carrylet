import AVFoundation
import Foundation
import UniformTypeIdentifiers

public enum Level: String, Codable, CaseIterable, Sendable {
  case light, balanced, small
}

public struct JobOutput: Equatable, Sendable {
  public var files: [URL] = []
  public var notes: [String] = []
  public init(files: [URL] = [], notes: [String] = []) {
    self.files = files
    self.notes = notes
  }

  /// True only when the originals share a folder and every result is in it.
  public func isBeside(_ originals: [URL]) -> Bool {
    let folders = Set(originals.map { $0.deletingLastPathComponent().standardizedFileURL.path })
    guard folders.count == 1, !files.isEmpty else { return false }
    return files.allSatisfy { folders.contains($0.deletingLastPathComponent().standardizedFileURL.path) }
  }

  /// Takes back the results of a job that was cancelled. Each is a new file this app made.
  public func discard() {
    for file in files { try? FileManager.default.removeItem(at: file) }
  }

  /// Moves a finished file into `folder`, or into `fallback` when that one cannot be written to.
  public mutating func keep(_ made: URL, named name: String, in folder: URL, fallback: URL) throws {
    do {
      files.append(try OutputName.place(made, named: name, in: folder))
    } catch let error as CocoaError where error.code == .fileWriteNoPermission || error.code == .fileWriteVolumeReadOnly {
      files.append(try OutputName.place(made, named: name, in: fallback))
      notes.append("That folder cannot be written to, so \(name) is in Downloads.")
    }
  }
}

/// What a job needs besides the files.
public struct JobRequest: Sendable {
  public var action: FileAction
  public var files: [PickedFile]
  public var level: Level
  public var password: String
  /// Where results go; beside the first file when nil.
  public var folder: URL?
  /// The Python add-on's program, for the conversions that need it.
  public var python: URL?
  public var pandoc: URL?

  public init(
    action: FileAction, files: [PickedFile], level: Level = .balanced, password: String = "",
    folder: URL? = nil, pandoc: URL? = nil, python: URL? = nil
  ) {
    self.action = action
    self.files = files
    self.level = level
    self.password = password
    self.folder = folder
    self.python = python
    self.pandoc = pandoc
  }
}

private let same = "This is as small as we can make it. Your file is unchanged."

/// Does the jobs macOS can do itself. Originals are only ever read.
public struct NativeRunner: Sendable {
  private let fallback: URL

  /// `fallback` takes results when the original's folder cannot be written to.
  public init(
    fallback: URL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
  ) {
    self.fallback = fallback
  }

  public func run(_ request: JobRequest, progress: @Sendable (Double) -> Void) async throws -> JobOutput {
    let work = FileManager.default.temporaryDirectory.appending(path: "carrylet-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: work, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: work) }
    var output = JobOutput()
    guard let first = request.files.first else { return output }

    if request.action.together != nil {
      let (made, name, note) = try await together(request, work)
      try save(made, named: name, beside: first.url, request, into: &output)
      if let note { output.notes.append(note) }
      return output
    }

    for (index, file) in request.files.enumerated() {
      if Task.isCancelled {
        output.discard()
        throw CancellationError()
      }
      do {
        let folder = work.appending(path: "\(index)")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try await one(request, file, folder, into: &output)
      } catch is CancellationError {
        output.discard()
        throw CancellationError()
      } catch {
        // One file that fails does not stop the rest.
        let why = (error as? FileFailure)?.description ?? "This file could not be done."
        output.notes.append("\(file.name): \(why)")
      }
      progress(Double(index + 1) / Double(request.files.count))
    }
    return output
  }

  private func save(
    _ made: URL, named name: String, beside source: URL, _ request: JobRequest,
    into output: inout JobOutput
  ) throws {
    let folder = request.folder ?? source.deletingLastPathComponent()
    try output.keep(made, named: name, in: folder, fallback: fallback)
  }

  private func together(_ request: JobRequest, _ work: URL) async throws -> (URL, String, String?) {
    let files = request.files.map(\.url)
    let single = files.count == 1 ? files.first : nil
    func named(_ extension_: String, _ what: String) -> String {
      single.map { OutputName.make($0, extension_, what) } ?? "\(what).\(extension_)"
    }
    switch request.action.id {
    case "mac-zip":
      let out = work.appending(path: "out.zip")
      let staging = work.appending(path: "in")
      try FileManager.default.createDirectory(at: staging, withIntermediateDirectories: true)
      for (index, file) in files.enumerated() {
        var copy = staging.appending(path: file.lastPathComponent)
        if FileManager.default.fileExists(atPath: copy.path) {
          copy = staging.appending(path: "\(index + 1) \(file.lastPathComponent)")
        }
        try FileManager.default.copyItem(at: file, to: copy)
      }
      try await Command.run("/usr/bin/ditto", ["-c", "-k", "--norsrc", staging.path, out.path])
      return (out, named("zip", "compressed"), nil)
    case "mac-lock-dmg":
      let out = work.appending(path: "out.dmg")
      let name = named("dmg", "locked")
      try await DiskImage.lock(
        files, password: request.password, name: URL(filePath: name).deletingPathExtension().lastPathComponent,
        to: out)
      return (out, name, nil)
    case "merge-docx":
      guard let python = request.python else { throw FileFailure("This needs the Python add-on.") }
      let out = work.appending(path: "out.docx")
      try await Documents.joinWord(python, files, to: out)
      return (out, "joined.docx", nil)
    case "mac-merge-pdf":
      let out = work.appending(path: "out.pdf")
      let pages = try Pdfs.merge(files, to: out)
      return (out, "joined.pdf", "\(pages) pages.")
    case "mac-merge-pictures":
      let out = work.appending(path: "out.pdf")
      try Pictures.pdf(files, to: out)
      return (out, "joined.pdf", nil)
    case "mac-merge-tall":
      let out = work.appending(path: "out.png")
      try Pictures.tall(files, to: out)
      return (out, "joined.png", nil)
    default:
      throw FileFailure("That is not something this Mac can do.")
    }
  }

  private func one(
    _ request: JobRequest, _ file: PickedFile, _ work: URL, into output: inout JobOutput
  ) async throws {
    let source = file.url
    let level = request.level
    func out(_ extension_: String) -> URL { work.appending(path: "out.\(extension_)") }
    func keep(_ made: URL, _ extension_: String, _ what: String = "") throws {
      try save(made, named: OutputName.make(source, extension_, what), beside: source, request, into: &output)
    }
    /// Never hands back a file bigger than the one it came from.
    func keepIfSmaller(_ made: URL, _ extension_: String) throws {
      let sizes = try [made, source].map {
        try FileManager.default.attributesOfItem(atPath: $0.path)[.size] as? Int ?? 0
      }
      if let after = sizes.first, let before = sizes.last, after < before {
        try keep(made, extension_, "compressed")
      } else {
        output.notes.append("\(file.name): \(same)")
      }
    }

    let id = request.action.id
    switch id {
    case "mac-png", "mac-jpg", "mac-tiff", "mac-bmp":
      let types: [String: UTType] = ["mac-png": .png, "mac-jpg": .jpeg, "mac-tiff": .tiff, "mac-bmp": .bmp]
      let extension_ = String(id.dropFirst(4))
      let made = out(extension_)
      try Pictures.write(Pictures.open(source), as: types[id] ?? .png, to: made)
      try keep(made, extension_)
    case "mac-pdf":
      let made = out("pdf")
      try Pictures.pdf([source], to: made)
      try keep(made, "pdf")
    case "mac-pdf-png", "mac-pdf-jpg":
      let type: UTType = id == "mac-pdf-png" ? .png : .jpeg
      let pages = try Pdfs.pages(of: source, as: type, into: work)
      for page in pages {
        let number = page.deletingPathExtension().lastPathComponent
        try keep(page, page.pathExtension, number)
      }
    case "mac-pdf-text", "mac-pdf-ocr":
      let made = out("txt")
      let text = try id == "mac-pdf-text" ? Pdfs.text(of: source) : Pdfs.scannedText(of: source)
      try Data(text.utf8).write(to: made)
      try keep(made, "txt")
    case "mac-docx", "mac-doc", "mac-rtf", "mac-odt", "mac-html", "mac-txt":
      let format = String(id.dropFirst(4))
      let made = out(format)
      try await Documents.textutil(source, to: format, at: made)
      try keep(made, format)
    case "pandoc-epub", "pandoc-markdown", "pandoc-docx", "pandoc-html":
      guard let pandoc = request.pandoc else {
        throw FileFailure("This needs the document add-on.")
      }
      let kind = String(id.dropFirst(7))
      let extension_ = kind == "markdown" ? "md" : kind
      let made = out(extension_)
      try await Documents.pandoc(pandoc, source, to: made)
      try keep(made, extension_)
    case "markitdown-md":
      guard let python = request.python else { throw FileFailure("This needs the Python add-on.") }
      let made = out("md")
      try await Documents.markdown(python, source, to: made)
      try keep(made, "md")
    case "office-pdf":
      guard let office = Documents.office else { throw FileFailure("This needs LibreOffice.") }
      try keep(try await Documents.officePdf(office, source, into: work), "pdf")
    case "mac-mp4", "mac-mov":
      let type: AVFileType = id == "mac-mp4" ? .mp4 : .mov
      let extension_ = String(id.dropFirst(4))
      let made = out(extension_)
      try await Media.export(source, preset: AVAssetExportPresetHighestQuality, type: type, to: made)
      try keep(made, extension_)
    case "mac-m4a":
      let made = out("m4a")
      if file.kind == .video {
        try await Media.export(source, preset: AVAssetExportPresetAppleM4A, type: .m4a, to: made)
      } else {
        try Media.sound(source, as: .aac(bitRate: 192_000), to: made)
      }
      try keep(made, "m4a")
    case "mac-wav", "mac-aiff", "mac-caf", "mac-flac":
      let sounds: [String: Media.Sound] = ["mac-wav": .wav, "mac-aiff": .aiff, "mac-caf": .caf, "mac-flac": .flac]
      let extension_ = String(id.dropFirst(4))
      let made = out(extension_)
      try Media.sound(source, as: sounds[id] ?? .wav, to: made)
      try keep(made, extension_)
    case "mac-shrink-picture":
      // PNG keeps every pixel value, so only fewer pixels can make it smaller.
      let longest: [Level: Int] = [.light: 6000, .balanced: 3000, .small: 1800]
      let quality: [Level: Double] = [.light: 0.85, .balanced: 0.7, .small: 0.5]
      let type: UTType = file.kind == .png ? .png : file.kind == .heic ? .heic : .jpeg
      let extension_ = file.kind == .jpg ? "jpg" : file.kind.rawValue
      let made = out(extension_)
      let image = try Pictures.open(source, longestSide: longest[level])
      try Pictures.write(image, as: type, to: made, quality: quality[level] ?? 0.7)
      try keepIfSmaller(made, extension_)
    case "mac-shrink-pdf":
      let made = out("pdf")
      try Pdfs.lighten(source, to: made)
      try keepIfSmaller(made, "pdf")
    case "mac-pdf-smallest":
      let made = out("pdf")
      let scale: [Level: CGFloat] = [.light: 2, .balanced: 1.5, .small: 1]
      let quality: [Level: Double] = [.light: 0.8, .balanced: 0.6, .small: 0.4]
      try Pdfs.flatten(source, scale: scale[level] ?? 1.5, quality: quality[level] ?? 0.6, to: made)
      try keepIfSmaller(made, "pdf")
    case "mac-shrink-audio":
      let rate: [Level: Int] = [.light: 192_000, .balanced: 128_000, .small: 96_000]
      let made = out("m4a")
      try Media.sound(source, as: .aac(bitRate: rate[level] ?? 128_000), to: made)
      try keepIfSmaller(made, "m4a")
    case "mac-shrink-video":
      let preset: [Level: String] = [
        .light: AVAssetExportPreset1920x1080, .balanced: AVAssetExportPreset1280x720,
        .small: AVAssetExportPreset640x480,
      ]
      let made = out("mp4")
      try await Media.export(source, preset: preset[level] ?? AVAssetExportPreset1280x720, type: .mp4, to: made)
      try keepIfSmaller(made, "mp4")
    case "mac-unlock-dmg":
      let inside = work.appending(path: "inside")
      try FileManager.default.createDirectory(at: inside, withIntermediateDirectories: true)
      try await DiskImage.unlock(source, password: request.password, into: inside)
      let items = try FileManager.default.contentsOfDirectory(at: inside, includingPropertiesForKeys: nil)
      // Several things stay together in a new folder instead of landing loose.
      if items.count > 1 {
        let name = source.deletingPathExtension().lastPathComponent
        try save(inside, named: name, beside: source, request, into: &output)
      } else if let only = items.first {
        try save(only, named: only.lastPathComponent, beside: source, request, into: &output)
      }
    default:
      throw FileFailure("That is not something this Mac can do.")
    }
  }
}
