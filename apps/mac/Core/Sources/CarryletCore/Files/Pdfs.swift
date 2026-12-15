import CoreGraphics
import Foundation
import PDFKit
import UniformTypeIdentifiers
import Vision

public enum Pdfs {
  static func open(_ file: URL) throws -> PDFDocument {
    guard let document = PDFDocument(url: file) else { throw FileFailure("We can't read this PDF.") }
    guard !document.isLocked else { throw FileFailure("This PDF is locked. Unlock it first.") }
    return document
  }

  /// A page drawn on white at `scale` times its printed size.
  static func draw(_ page: PDFPage, scale: CGFloat) throws -> CGImage {
    let bounds = page.bounds(for: .cropBox)
    let turned = page.rotation % 180 != 0
    let size = turned ? CGSize(width: bounds.height, height: bounds.width) : bounds.size
    // A page can claim any size; this keeps one from taking all the memory.
    let fit = min(scale, 8000 / max(size.width, size.height, 1))
    let context = try Pictures.canvas(
      width: max(Int(size.width * fit), 1), height: max(Int(size.height * fit), 1), white: true)
    context.scaleBy(x: fit, y: fit)
    page.draw(with: .cropBox, to: context)
    guard let image = context.makeImage() else { throw FileFailure("This page is too large.") }
    return image
  }

  public static func pages(of file: URL, as type: UTType, into folder: URL) throws -> [URL] {
    let document = try open(file)
    return try (0..<document.pageCount).map { index in
      try Task.checkCancellation()
      guard let page = document.page(at: index) else { throw FileFailure("We can't read this PDF.") }
      let out = folder.appending(path: "page \(index + 1).\(type == .png ? "png" : "jpg")")
      try Pictures.write(draw(page, scale: 2), as: type, to: out)
      return out
    }
  }

  public static func text(of file: URL) throws -> String {
    let text = try open(file).string ?? ""
    guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
      throw FileFailure("There is no text in this PDF. Try Text from a scan.")
    }
    return text
  }

  public static func scannedText(of file: URL) throws -> String {
    let document = try open(file)
    let pages = try (0..<document.pageCount).map { index -> String in
      try Task.checkCancellation()
      guard let page = document.page(at: index) else { return "" }
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.automaticallyDetectsLanguage = true
      try VNImageRequestHandler(cgImage: draw(page, scale: 3)).perform([request])
      return (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
        .joined(separator: "\n")
    }
    return pages.joined(separator: "\n\n")
  }

  /// Returns the number of pages in the joined file.
  @discardableResult
  public static func merge(_ files: [URL], to destination: URL) throws -> Int {
    let joined = PDFDocument()
    for file in files {
      try Task.checkCancellation()
      let document = try open(file)
      for index in 0..<document.pageCount {
        if let page = document.page(at: index)?.copy() as? PDFPage {
          joined.insert(page, at: joined.pageCount)
        }
      }
    }
    guard joined.write(to: destination) else { throw FileFailure("The PDF could not be saved.") }
    return joined.pageCount
  }

  /// Re-saves the pictures inside. The text stays as text.
  public static func lighten(_ file: URL, to destination: URL) throws {
    let options: [PDFDocumentWriteOption: Any] = [
      .saveImagesAsJPEGOption: true, .optimizeImagesForScreenOption: true,
    ]
    guard try open(file).write(to: destination, withOptions: options) else {
      throw FileFailure("The PDF could not be saved.")
    }
  }

  /// Every page becomes a picture.
  public static func flatten(_ file: URL, scale: CGFloat, quality: Double, to destination: URL) throws {
    let document = try open(file)
    var box = CGRect.zero
    guard let context = CGContext(destination as CFURL, mediaBox: &box, nil) else {
      throw FileFailure("The PDF could not be saved.")
    }
    for index in 0..<document.pageCount {
      try Task.checkCancellation()
      guard let page = document.page(at: index) else { continue }
      let image = try draw(page, scale: scale)
      // Passing through JPEG data keeps the page small inside the PDF.
      let data = NSMutableData()
      guard
        let encoder = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil)
      else { throw FileFailure("The PDF could not be saved.") }
      CGImageDestinationAddImage(
        encoder, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
      guard CGImageDestinationFinalize(encoder), let provider = CGDataProvider(data: data),
        let jpeg = CGImage(
          jpegDataProviderSource: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
      else { throw FileFailure("The PDF could not be saved.") }
      var size = CGRect(x: 0, y: 0, width: CGFloat(image.width) / scale, height: CGFloat(image.height) / scale)
      context.beginPage(mediaBox: &size)
      context.draw(jpeg, in: size)
      context.endPage()
    }
    context.closePDF()
  }
}
