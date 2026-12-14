import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

/// Pictures, with macOS's own readers and writers. Camera and location details are not copied.
public enum Pictures {
  /// The first frame, turned the right way up.
  public static func open(_ file: URL, longestSide: Int? = nil) throws -> CGImage {
    guard let source = CGImageSourceCreateWithURL(file as CFURL, nil),
      let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let width = properties[kCGImagePropertyPixelWidth] as? Int,
      let height = properties[kCGImagePropertyPixelHeight] as? Int
    else { throw FileFailure("We can't read this picture.") }
    // A small file can claim a size that would fill the memory.
    guard Double(width) * Double(height) <= 150_000_000 else {
      throw FileFailure("This picture is too large.")
    }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: min(max(width, height), longestSide ?? .max),
    ]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      throw FileFailure("We can't read this picture.")
    }
    return image
  }

  public static func write(_ image: CGImage, as type: UTType, to file: URL, quality: Double = 0.92) throws {
    let picture = type == .jpeg || type == .bmp ? try onWhite(image) : image
    guard
      let destination = CGImageDestinationCreateWithURL(
        file as CFURL, type.identifier as CFString, 1, nil)
    else { throw FileFailure("This picture could not be saved.") }
    CGImageDestinationAddImage(
      destination, picture, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    guard CGImageDestinationFinalize(destination) else {
      throw FileFailure("This picture could not be saved.")
    }
  }

  static func canvas(width: Int, height: Int, white: Bool) throws -> CGContext {
    guard
      let context = CGContext(
        data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    else { throw FileFailure("This picture is too large.") }
    if white {
      context.setFillColor(gray: 1, alpha: 1)
      context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    }
    return context
  }

  private static func onWhite(_ image: CGImage) throws -> CGImage {
    let context = try canvas(width: image.width, height: image.height, white: true)
    context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
    guard let flat = context.makeImage() else { throw FileFailure("This picture is too large.") }
    return flat
  }

  /// One page for each picture, the size of the picture.
  public static func pdf(_ files: [URL], to destination: URL) throws {
    var box = CGRect.zero
    guard let context = CGContext(destination as CFURL, mediaBox: &box, nil) else {
      throw FileFailure("The PDF could not be made.")
    }
    for file in files {
      try Task.checkCancellation()
      let image = try open(file)
      var page = CGRect(x: 0, y: 0, width: image.width, height: image.height)
      context.beginPage(mediaBox: &page)
      context.draw(image, in: page)
      context.endPage()
    }
    context.closePDF()
  }

  /// The pictures one under another, all scaled to the widest.
  public static func tall(_ files: [URL], to destination: URL) throws {
    let images = try files.map { try open($0) }
    let width = images.map(\.width).max() ?? 0
    let heights = images.map { Int((Double($0.height) * Double(width) / Double($0.width)).rounded()) }
    let total = heights.reduce(0, +)
    guard width > 0, total <= 60_000, width * total <= 250_000_000 else {
      throw FileFailure("Together these are too tall for one picture. Make a PDF instead.")
    }
    let context = try canvas(width: width, height: total, white: false)
    var top = total
    for (image, height) in zip(images, heights) {
      try Task.checkCancellation()
      top -= height
      context.draw(image, in: CGRect(x: 0, y: top, width: width, height: height))
    }
    guard let joined = context.makeImage() else { throw FileFailure("This picture is too large.") }
    try write(joined, as: .png, to: destination)
  }
}
