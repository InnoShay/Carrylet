import AppKit
import CarryletCore
import WebKit

/// Does the jobs the shared web code already knows, in a web view nobody sees.
@MainActor
struct WebRunner {
  static let limit = 200 * 1024 * 1024
  private static let pieceSize = 3 * 1024 * 1024
  let content: WebContent

  struct Result {
    var output = JobOutput()
    var clashes: [String] = []
  }

  func run(_ request: JobRequest, picks: [String: String] = [:], progress: @escaping @Sendable (Double) -> Void)
    async throws -> Result
  {
    var total = 0
    for file in request.files {
      total += try FileManager.default.attributesOfItem(atPath: file.url.path)[.size] as? Int ?? 0
    }
    guard total <= Self.limit else { throw FileFailure("This works on files up to 200 MB in all.") }
    guard let first = request.files.first else { return Result() }

    let page = JobPage(content: content, inputs: request.files.map(\.url), progress: progress)
    return try await withTaskCancellationHandler {
      defer { page.close() }
      try await page.load()
      let files = request.files.enumerated().map { index, file in
        [
          "address": "\(WebContent.scheme)://\(WebContent.host)/job-input/\(index)", "name": file.name,
          "kind": file.kind.rawValue, "locked": file.locked,
        ] as [String: Any]
      }
      let settings: [String: Any] = [
        "level": request.level.rawValue, "password": request.password, "headings": true,
        "contents": false, "picks": picks,
      ]
      let spec: [String: Any] = ["id": request.action.id, "files": files, "settings": settings]
      guard
        let answer = try await page.call("return await carryletJobs.run(spec)", ["spec": spec])
          as? [String: Any],
        let outputs = answer["outputs"] as? [[String: Any]]
      else { throw FileFailure("This could not be done.") }

      var result = Result()
      result.output.notes = answer["notes"] as? [String] ?? []
      result.clashes = (answer["clashes"] as? [[String: Any]] ?? []).compactMap { $0["key"] as? String }

      let work = FileManager.default.temporaryDirectory.appending(path: "carrylet-web-\(UUID().uuidString)")
      try FileManager.default.createDirectory(at: work, withIntermediateDirectories: true)
      defer { try? FileManager.default.removeItem(at: work) }
      let folder = request.folder ?? first.url.deletingLastPathComponent()

      let fallback =
        FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        ?? FileManager.default.temporaryDirectory
      // What comes out of a zip stays together in a new folder instead of landing loose.
      let together = request.action.id == "unlock-zip" && outputs.count > 1
      let inside = work.appending(path: "inside")
      try FileManager.default.createDirectory(at: inside, withIntermediateDirectories: true)
      do {
        for (index, output) in outputs.enumerated() {
          try Task.checkCancellation()
          guard let name = output["name"] as? String, let size = output["size"] as? Int else { continue }
          let made = work.appending(path: "\(index)")
          try await page.save(index, size: size, to: made, pieceSize: Self.pieceSize)
          // A name from inside a zip must not point anywhere else.
          let safe = URL(filePath: name).lastPathComponent
          if together {
            _ = try OutputName.place(made, named: safe, in: inside)
          } else {
            try result.output.keep(made, named: safe, in: folder, fallback: fallback)
          }
        }
        if together {
          let name = first.url.deletingPathExtension().lastPathComponent
          try result.output.keep(inside, named: name, in: folder, fallback: fallback)
        }
        if let html = answer["print"] as? String {
          let made = work.appending(path: "printed.pdf")
          try await PagePrinter(content: content).pdf(of: html, to: made)
          try Task.checkCancellation()
          try result.output.keep(
            made, named: OutputName.make(first.url, "pdf"), in: folder, fallback: fallback)
        }
      } catch {
        if Task.isCancelled { result.output.discard() }
        throw error
      }
      return result
    } onCancel: {
      Task { @MainActor in page.close() }
    }
  }
}

/// One web view for one job, thrown away afterwards.
@MainActor
private final class JobPage: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  private let view: WKWebView
  private let progress: @Sendable (Double) -> Void
  private var loaded: CheckedContinuation<Void, any Error>?
  private var closed = false

  init(content: WebContent, inputs: [URL], progress: @escaping @Sendable (Double) -> Void) {
    self.progress = progress
    let configuration = WKWebViewConfiguration()
    configuration.setURLSchemeHandler(
      SchemeHandler(content: content, inputs: inputs), forURLScheme: WebContent.scheme)
    configuration.websiteDataStore = .nonPersistent()
    view = WKWebView(frame: CGRect(x: 0, y: 0, width: 800, height: 600), configuration: configuration)
    super.init()
    view.configuration.userContentController.add(self, name: "jobs")
    view.navigationDelegate = self
  }

  func load() async throws {
    try Task.checkCancellation()
    guard let address = WebContent.address("/native-jobs") else { return }
    try await withCheckedThrowingContinuation { loaded = $0; view.load(URLRequest(url: address)) }
  }

  func call(_ script: String, _ arguments: [String: Any]) async throws -> Any? {
    try Task.checkCancellation()
    do {
      return try await view.callAsyncJavaScript(script, arguments: arguments, contentWorld: .page)
    } catch {
      try Task.checkCancellation()
      // The web code writes plain messages; anything else gets one of ours.
      let message = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String
      let plain = message?.split(separator: ": ", maxSplits: 1).last.map(String.init)
      throw FileFailure(
        message?.hasPrefix("FileProblem") == true ? plain ?? "This could not be done." : "This could not be done.")
    }
  }

  func save(_ index: Int, size: Int, to file: URL, pieceSize: Int) async throws {
    guard FileManager.default.createFile(atPath: file.path, contents: nil) else {
      throw FileFailure("There is no room to save the result.")
    }
    let handle = try FileHandle(forWritingTo: file)
    defer { try? handle.close() }
    for offset in stride(from: 0, to: size, by: pieceSize) {
      let text =
        try await call(
          "return await carryletJobs.piece(index, offset, length)",
          ["index": index, "offset": offset, "length": pieceSize]) as? String
      guard let data = text.flatMap({ Data(base64Encoded: $0) }) else {
        throw FileFailure("This could not be done.")
      }
      try handle.write(contentsOf: data)
    }
  }

  func close() {
    guard !closed else { return }
    closed = true
    finishLoading(CancellationError())
    view.configuration.userContentController.removeScriptMessageHandler(forName: "jobs")
    view.stopLoading()
    // Leaving the page ends its workers and any call still waiting on it.
    view.loadHTMLString("", baseURL: nil)
  }

  private func finishLoading(_ error: (any Error)?) {
    let waiting = loaded
    loaded = nil
    if let error { waiting?.resume(throwing: error) } else { waiting?.resume() }
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) {
    finishLoading(error)
  }

  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error
  ) {
    finishLoading(error)
  }

  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
  ) async -> WKNavigationActionPolicy {
    let scheme = action.request.url?.scheme
    return scheme == WebContent.scheme || scheme == "about" ? .allow : .cancel
  }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    if let done = message.body as? Double {
      progress(done)
    } else if message.body as? String == "ready" {
      finishLoading(nil)
    }
  }
}

/// Prints a page to a PDF file, over as many sheets as it needs.
@MainActor
final class PagePrinter: NSObject, WKNavigationDelegate {
  private let content: WebContent
  private var loaded: CheckedContinuation<Void, Never>?
  private var printed: CheckedContinuation<Bool, Never>?

  init(content: WebContent) {
    self.content = content
  }

  func pdf(of html: String, to file: URL) async throws {
    let paper = NSPrintInfo.shared.paperSize
    let configuration = WKWebViewConfiguration()
    configuration.defaultWebpagePreferences.allowsContentJavaScript = false
    let view = WKWebView(frame: CGRect(origin: .zero, size: paper), configuration: configuration)
    view.navigationDelegate = self
    // Printing needs a window; this one is never put on the screen.
    let window = NSWindow(contentRect: view.frame, styleMask: .borderless, backing: .buffered, defer: true)
    window.isReleasedWhenClosed = false
    window.contentView = view
    defer { window.close() }
    await withCheckedContinuation { loaded = $0; view.loadHTMLString(html, baseURL: nil) }

    let info = NSPrintInfo(dictionary: [.jobDisposition: NSPrintInfo.JobDisposition.save, .jobSavingURL: file])
    info.paperSize = paper
    (info.topMargin, info.bottomMargin, info.leftMargin, info.rightMargin) = (48, 48, 48, 48)
    info.horizontalPagination = .fit
    info.verticalPagination = .automatic
    let operation = view.printOperation(with: info)
    operation.showsPrintPanel = false
    operation.showsProgressPanel = false
    operation.view?.frame = view.bounds
    let worked = await withCheckedContinuation { continuation in
      printed = continuation
      operation.runModal(
        for: window, delegate: self, didRun: #selector(didPrint(_:success:context:)), contextInfo: nil)
    }
    guard worked else { throw FileFailure("The PDF could not be made.") }
  }

  /// AppKit calls this from the thread that did the printing.
  @objc nonisolated private func didPrint(
    _ operation: NSPrintOperation, success: Bool, context: UnsafeMutableRawPointer?
  ) {
    Task { @MainActor in
      printed?.resume(returning: success)
      printed = nil
    }
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    loaded?.resume()
    loaded = nil
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) {
    loaded?.resume()
    loaded = nil
  }
}
