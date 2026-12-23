private let cameraData = "Location and camera details are left out."
private let onWhite = "See-through parts become white. Location and camera details are left out."
private let wordsOnly = "The text is kept. The layout is not."
private let fromWord = "Headings, lists, tables and links are kept. Pictures and styling are not."
private let flat = "For a list of flat records."

private let everything = Set(FileKind.allCases)
private let pictures = FileKind.pictures
private let readable: Set<FileKind> = [.png, .jpg, .heic, .gif, .tiff, .bmp, .webp, .avif]
private let written: Set<FileKind> = [.doc, .docx, .rtf, .odt, .html, .text]
private let sound: Set<FileKind> = [.audio, .video]

extension FileAction {
  public static let all: [FileAction] = converting + compressing + joining + locking

  private static let converting: [FileAction] = [
    .init("mac-png", .convert, "PNG", .exact, readable.subtracting([.png]), note: cameraData),
    .init("mac-jpg", .convert, "JPG", .good, readable.subtracting([.jpg]), note: onWhite),
    .init("mac-tiff", .convert, "TIFF", .exact, readable.subtracting([.tiff]), note: cameraData),
    .init("mac-bmp", .convert, "BMP", .exact, readable.subtracting([.bmp]), note: cameraData),
    .init("to-png", .convert, "PNG", .good, [.svg], engine: .web),
    .init("to-jpg", .convert, "JPG", .good, [.svg], engine: .web, note: onWhite),
    .init("to-webp", .convert, "WebP", .good, [.png, .jpg], engine: .web, note: cameraData),
    .init("to-avif", .convert, "AVIF", .good, [.png, .jpg], engine: .web, note: cameraData),
    .init("mac-pdf", .convert, "PDF", .exact, [.png, .jpg, .heic, .tiff]),

    .init("mac-pdf-png", .convert, "PNG pictures of the pages", .good, [.pdf]),
    .init("mac-pdf-jpg", .convert, "JPG pictures of the pages", .good, [.pdf]),
    .init("mac-pdf-text", .convert, "Text", .good, [.pdf], note: "Scanned pages have no text to take."),
    .init("mac-pdf-ocr", .convert, "Text from a scan (OCR)", .good, [.pdf]),
    .init("pdf-markdown", .convert, "Markdown", .approximate, [.pdf], engine: .web, note: wordsOnly),
    .init("pdf-docx", .convert, "Word", .approximate, [.pdf], engine: .web, note: wordsOnly),

    .init("md-html", .convert, "HTML", .exact, [.markdown], engine: .web),
    .init("md-pdf", .convert, "PDF", .good, [.markdown], engine: .web),
    .init("md-docx", .convert, "Word", .good, [.markdown], engine: .web),
    .init("docx-html", .convert, "HTML", .good, [.docx], engine: .web, note: fromWord),
    .init("docx-markdown", .convert, "Markdown", .good, [.docx], engine: .web, note: fromWord),
    .init("docx-text", .convert, "Text", .good, [.docx], engine: .web, note: fromWord),

    .init("mac-docx", .convert, "Word (.docx)", .good, written.subtracting([.docx])),
    .init("mac-doc", .convert, "Word 97 (.doc)", .good, written.subtracting([.doc])),
    .init("mac-rtf", .convert, "RTF", .good, written.subtracting([.rtf])),
    .init("mac-odt", .convert, "OpenDocument", .good, written.subtracting([.odt])),
    .init("mac-html", .convert, "HTML", .good, written.subtracting([.html, .docx])),
    .init("mac-txt", .convert, "Text", .good, written.subtracting([.text, .docx])),

    .init("pandoc-epub", .convert, "EPUB", .good, [.markdown, .docx, .html], engine: .pandoc),
    .init("pandoc-markdown", .convert, "Markdown", .good, [.html, .epub], engine: .pandoc),
    .init("pandoc-docx", .convert, "Word", .good, [.epub], engine: .pandoc),
    .init("pandoc-html", .convert, "HTML", .good, [.epub], engine: .pandoc),
    .init("office-pdf", .convert, "PDF keeping the layout", .good, [.docx, .pptx, .xlsx], engine: .office),

    .init("markitdown-md", .convert, "Markdown", .approximate, [.pptx, .xlsx], engine: .python, note: wordsOnly),

    .init("csv-json", .convert, "JSON", .exact, [.csv], engine: .web),
    .init("csv-yaml", .convert, "YAML", .exact, [.csv], engine: .web),
    .init("csv-markdown", .convert, "Markdown table", .exact, [.csv], engine: .web),
    .init("json-csv", .convert, "CSV", .exact, [.json], engine: .web, note: flat),
    .init("json-yaml", .convert, "YAML", .exact, [.json], engine: .web),
    .init("json-markdown", .convert, "Markdown table", .exact, [.json], engine: .web, note: flat),
    .init("yaml-json", .convert, "JSON", .exact, [.yaml], engine: .web, note: "Comments are left out."),
    .init("yaml-csv", .convert, "CSV", .exact, [.yaml], engine: .web, note: flat),
    .init("yaml-markdown", .convert, "Markdown table", .exact, [.yaml], engine: .web, note: flat),

    .init("mac-mp4", .convert, "MP4", .good, [.video]),
    .init("mac-mov", .convert, "MOV", .good, [.video]),
    .init("mac-m4a", .convert, "M4A", .good, sound),
    .init("to-mp3", .convert, "MP3", .good, sound, engine: .web),
    .init("mac-wav", .convert, "WAV", .exact, [.audio]),
    .init("mac-aiff", .convert, "AIFF", .exact, [.audio]),
    .init("mac-caf", .convert, "CAF", .exact, [.audio]),
    .init("mac-flac", .convert, "FLAC", .exact, [.audio]),
  ]

  private static let compressing: [FileAction] = [
    .init("mac-shrink-picture", .compress, "Shrink pictures", .good, [.png, .jpg, .heic], note: cameraData),
    .init("shrink-picture", .compress, "Shrink pictures", .good, [.webp], engine: .web, note: cameraData),
    .init("mac-shrink-pdf", .compress, "Lighter PDF", .good, [.pdf], note: "Pictures are re-saved. Text stays selectable."),
    .init("mac-pdf-smallest", .compress, "Smallest PDF", .approximate, [.pdf], note: "Pages become pictures. Text will no longer be selectable."),
    .init("mac-shrink-audio", .compress, "Shrink audio", .good, [.audio], note: "Saved as M4A."),
    .init("mac-shrink-video", .compress, "Shrink video", .good, [.video], note: "Saved as MP4."),
    // Last, because it rarely makes photos, sound or PDFs much smaller.
    .init("mac-zip", .compress, "Zip", .exact, everything, together: 1, note: "Every byte is kept."),
  ]

  private static let joining: [FileAction] = [
    .init("mac-merge-pdf", .merge, "One PDF", .exact, [.pdf], together: 2),
    .init("mac-merge-pictures", .merge, "One PDF", .good, readable, together: 2),
    .init("mac-merge-tall", .merge, "One tall picture", .good, readable, together: 2),
    .init("merge-markdown", .merge, "One Markdown file", .exact, [.markdown], engine: .web, together: 2),
    .init("merge-text", .merge, "One text file", .exact, [.text], engine: .web, together: 2),
    .init("merge-csv", .merge, "One CSV", .exact, [.csv], engine: .web, together: 2, note: "Columns are matched by name."),
    .init("merge-json", .merge, "One JSON file", .exact, [.json], engine: .web, together: 2),
    .init("merge-docx", .merge, "One Word file", .approximate, [.docx], engine: .python, together: 2, note: "The first file's headers and footers are used."),
    .init("merge-mixed", .merge, "One PDF", .good, pictures.union([.pdf, .text, .markdown]), engine: .web, together: 2, note: "Text pages become pictures."),
  ]

  private static let locking: [FileAction] = [
    .init("mac-lock-dmg", .lock, "Locked disk image (AES-256)", .exact, everything, together: 1, note: "Hides file names. Opens on any Mac."),
    .init("lock-zip", .lock, "Locked zip (AES-256)", .exact, everything, engine: .web, together: 1, note: "Windows cannot open it on its own; 7-Zip and Keka can. File names stay visible."),
    .init("lock-pdf", .lock, "PDF password (AES-256)", .exact, [.pdf], engine: .web, note: "Opens in any PDF reader."),
    .init("mac-unlock-dmg", .unlock, "Open the disk image", .exact, [.dmg]),
    .init("unlock-zip", .unlock, "Open the zip", .exact, [.zip], engine: .web),
    .init("unlock-pdf", .unlock, "Remove the PDF password", .exact, [.pdf], engine: .web),
  ]
}
