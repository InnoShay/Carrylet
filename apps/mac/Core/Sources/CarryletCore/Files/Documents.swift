import Foundation

/// Word processing files, through `textutil`, and the optional extra programs.
public enum Documents {
  public static func textutil(_ file: URL, to format: String, at destination: URL) async throws {
    // HTML may name pictures on the internet; they are not to be fetched.
    try await Command.run(
      "/usr/bin/textutil",
      ["-convert", format, "-noload", "-nostore", "-output", destination.path, "--", file.path])
  }

  public static func pandoc(_ program: URL, _ file: URL, to destination: URL) async throws {
    // The sandbox stops a document from pulling in other files or addresses.
    try await Command.run(
      program.path, ["--sandbox", "--standalone", "--output", destination.path, "--", file.path],
      in: file.deletingLastPathComponent())
  }

  private static let joinWord = """
    import sys
    from docx import Document
    from docxcompose.composer import Composer
    joined = Composer(Document(sys.argv[1]))
    for name in sys.argv[3:]:
        joined.append(Document(name))
    joined.save(sys.argv[2])
    """

  /// Slides and sheets to Markdown, with the pack's own Python and no network.
  public static func markdown(_ python: URL, _ file: URL, to destination: URL) async throws {
    try await Command.offline(python.path, ["-I", "-m", "markitdown", file.path, "-o", destination.path])
  }

  public static func joinWord(_ python: URL, _ files: [URL], to destination: URL) async throws {
    guard let first = files.first else { return }
    try await Command.offline(
      python.path, ["-I", "-c", joinWord, first.path, destination.path] + files.dropFirst().map(\.path))
  }

  /// LibreOffice if the person has it.
  public static var office: URL? {
    let program = URL(filePath: "/Applications/LibreOffice.app/Contents/MacOS/soffice")
    return FileManager.default.isExecutableFile(atPath: program.path) ? program : nil
  }

  public static func officePdf(_ program: URL, _ file: URL, into folder: URL) async throws -> URL {
    // A document can point at pictures on the web; none of them is fetched.
    try await Command.offline(
      program.path, ["--headless", "--convert-to", "pdf", "--outdir", folder.path, file.path])
    let made = folder.appending(path: OutputName.make(file, "pdf"))
    guard FileManager.default.fileExists(atPath: made.path) else {
      throw FileFailure("LibreOffice could not open this file.")
    }
    return made
  }
}
