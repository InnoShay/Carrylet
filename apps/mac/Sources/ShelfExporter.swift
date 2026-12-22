import AppKit
import CarryletCore
import ImageIO
import UniformTypeIdentifiers

/// Makes the files a set can be sent as. Originals are only ever read.
struct ShelfExporter {
  enum Problem: Error {
    case unreadable(String), notMade
  }

  /// A new folder for each export, so names never collide.
  var parent = FileManager.default.temporaryDirectory.appendingPathComponent("Carrylet")

  private func folder() throws -> URL {
    let folder = parent.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder
  }

  private func image(_ shot: Shot) throws -> CGImage {
    guard let source = CGImageSourceCreateWithURL(shot.file as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else { throw Problem.unreadable(shot.file.lastPathComponent) }
    return image
  }

  private func size(_ image: CGImage) -> CGSize {
    CGSize(width: image.width, height: image.height)
  }

  /// Draws at pixel size, with the origin at the top left as the layout measures.
  private func draw(
    _ images: [CGImage], on page: ShelfRules.Page, stamps: Bool, firstNumber: Int = 1
  ) throws -> CGImage {
    guard
      let context = CGContext(
        data: nil, width: Int(page.size.width), height: Int(page.size.height), bitsPerComponent: 8,
        bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    else { throw Problem.notMade }
    for item in page.items {
      var frame = item.frame
      frame.origin.y = page.size.height - frame.maxY
      context.draw(images[item.index], in: frame)
      if stamps { stamp(item.index + firstNumber, in: frame, context) }
    }
    guard let made = context.makeImage() else { throw Problem.notMade }
    return made
  }

  private func stamp(_ number: Int, in frame: CGRect, _ context: CGContext) {
    let radius = max(10, min(48, frame.width / 30))
    let circle = CGRect(
      x: frame.minX + radius / 2, y: frame.maxY - radius * 2.5, width: radius * 2,
      height: radius * 2)
    context.setFillColor(CGColor(srgbRed: 0.18, green: 0.27, blue: 0.88, alpha: 1))
    context.fillEllipse(in: circle)
    let text = NSAttributedString(
      string: String(number),
      attributes: [
        .font: NSFont.boldSystemFont(ofSize: radius), .foregroundColor: NSColor.white,
      ])
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
    let size = text.size()
    text.draw(at: NSPoint(x: circle.midX - size.width / 2, y: circle.midY - size.height / 2))
    NSGraphicsContext.restoreGraphicsState()
  }

  private func write(_ image: CGImage, to file: URL) throws {
    guard
      let target = CGImageDestinationCreateWithURL(
        file as CFURL, UTType.png.identifier as CFString, 1, nil)
    else { throw Problem.notMade }
    CGImageDestinationAddImage(target, image, nil)
    guard CGImageDestinationFinalize(target) else { throw Problem.notMade }
  }

  private func page(for image: CGImage) -> ShelfRules.Page {
    ShelfRules.Page(size: size(image), items: [(0, CGRect(origin: .zero, size: size(image)))])
  }

  /// Copies with numbered names, ready to be dragged somewhere.
  func numbered(_ set: ShotSet, stamps: Bool) throws -> [URL] {
    let folder = try folder()
    return try set.shots.enumerated().map { index, shot in
      // A number can only be drawn on a picture; other files are copied as they are.
      let mark = stamps && DroppedFile.isPicture(shot.file)
      let extensionName = mark ? "png" : shot.file.pathExtension.lowercased()
      let file = folder.appendingPathComponent(
        ShelfRules.fileName(set.name, index, extensionName))
      if mark {
        let image = try image(shot)
        try write(draw([image], on: page(for: image), stamps: true, firstNumber: index + 1), to: file)
      } else {
        try FileManager.default.copyItem(at: shot.file, to: file)
      }
      return file
    }
  }

  private func joined(
    _ set: ShotSet, stamps: Bool, shape: String, layout: ([CGSize]) -> [ShelfRules.Page]
  ) throws -> [URL] {
    let images = try set.shots.map(image)
    let folder = try folder()
    let pages = layout(images.map(size))
    return try pages.enumerated().map { index, page in
      let file = folder.appendingPathComponent(
        ShelfRules.joinedName(set.name, shape, index, of: pages.count))
      try write(draw(images, on: page, stamps: stamps), to: file)
      return file
    }
  }

  func tall(_ set: ShotSet, stamps: Bool) throws -> [URL] {
    try joined(set, stamps: stamps, shape: "tall") { ShelfRules.tall($0) }
  }

  func grid(_ set: ShotSet, stamps: Bool) throws -> [URL] {
    try joined(set, stamps: stamps, shape: "grid") { ShelfRules.grid($0) }
  }

  private func whole(_ set: ShotSet, _ extensionName: String) throws -> URL {
    let slug = ShelfRules.slug(set.name)
    return try folder().appendingPathComponent(
      "\(slug.isEmpty ? "screenshots" : slug).\(extensionName)")
  }

  func files(_ set: ShotSet, as format: ExportFormat, stamps: Bool) async throws -> [URL] {
    // A set holding other files is sent as the files themselves.
    let joins = format == .tall || format == .grid || format == .pdf
    return switch joins && !set.allPictures ? .files : format {
    case .files: try numbered(set, stamps: stamps)
    case .tall: try tall(set, stamps: stamps)
    case .grid: try grid(set, stamps: stamps)
    case .pdf: [try pdf(set, stamps: stamps)]
    case .zip: [try await zip(set, stamps: stamps)]
    }
  }

  /// One page for each shot, at the shot's own shape.
  func pdf(_ set: ShotSet, stamps: Bool) throws -> URL {
    let file = try whole(set, "pdf")
    guard let context = CGContext(file as CFURL, mediaBox: nil, nil) else { throw Problem.notMade }
    for (index, shot) in set.shots.enumerated() {
      var picture = try image(shot)
      if stamps {
        picture = try draw([picture], on: page(for: picture), stamps: true, firstNumber: index + 1)
      }
      // Screen pixels are three quarters of a point.
      var box = CGRect(x: 0, y: 0, width: picture.width * 3 / 4, height: picture.height * 3 / 4)
      context.beginPage(mediaBox: &box)
      context.draw(picture, in: box)
      context.endPage()
    }
    context.closePDF()
    return file
  }

  func zip(_ set: ShotSet, stamps: Bool) async throws -> URL {
    let files = try numbered(set, stamps: stamps)
    guard let source = files.first?.deletingLastPathComponent() else { throw Problem.notMade }
    let captions = ShelfRules.captions(set.shots)
    if !captions.isEmpty {
      try Data(captions.utf8).write(to: source.appendingPathComponent("captions.txt"))
    }
    let file = try whole(set, "zip")
    let ditto = Process()
    ditto.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
    ditto.arguments = ["-c", "-k", "--norsrc", source.path, file.path]
    let status: Int32 = try await withCheckedThrowingContinuation { done in
      ditto.terminationHandler = { done.resume(returning: $0.terminationStatus) }
      do {
        try ditto.run()
      } catch {
        done.resume(throwing: error)
      }
    }
    guard status == 0 else { throw Problem.notMade }
    return file
  }
}
