import AppKit
import CarryletCore
import WebKit

/// Shows the bundled web tools. It serves them itself and loads nothing from outside.
@MainActor
final class WebHost: NSObject {
  private(set) var view: WKWebView
  private let content: WebContent
  private let clipboard: ClipboardService
  private var waiting: String?
  /// Called after a screen has put something on the clipboard.
  var onCopied: () -> Void = {}
  private var downloads: [ObjectIdentifier: (from: URL, to: URL)] = [:]

  init(content: WebContent, clipboard: ClipboardService) {
    self.content = content
    self.clipboard = clipboard
    let configuration = WKWebViewConfiguration()
    let scheme = SchemeHandler(content: content)
    configuration.setURLSchemeHandler(scheme, forURLScheme: WebContent.scheme)
    view = WKWebView(frame: .zero, configuration: configuration)
    super.init()
    view.configuration.userContentController.addScriptMessageHandler(
      self, contentWorld: .page, name: "carrylet")
    view.navigationDelegate = self
    view.uiDelegate = self
  }

  func open(_ tool: Tool, text: String? = nil) {
    waiting = text
    guard let address = WebContent.address(tool.path) else { return }
    view.load(URLRequest(url: address))
  }

  private func answer(_ request: BridgeRequest) -> Any? {
    switch request {
    case .readClipboard:
      guard case .text(let text, let html) = clipboard.read() else { return nil }
      return html.map { ["text": text, "html": $0] } ?? ["text": text]
    case .writeClipboard(let text, let html, let aside):
      let written = clipboard.write(text, html: html)
      if written && !aside { onCopied() }
      return written
    case .writeImage(let png):
      let written = clipboard.writeImage(png)
      if written { onCopied() }
      return written
    case .incoming:
      // Handed over once, then forgotten.
      defer { waiting = nil }
      return waiting.map { ["text": $0] }
    }
  }
}

final class SchemeHandler: NSObject, WKURLSchemeHandler {
  let content: WebContent
  /// Files handed to one job, served beside the bundled screens and nothing else.
  private let inputs: [URL]

  init(content: WebContent, inputs: [URL] = []) {
    self.content = content
    self.inputs = inputs
  }

  private func file(for address: URL) -> URL? {
    let parts = address.path.split(separator: "/")
    if address.host() == WebContent.host, parts.count == 2, parts.first == "job-input" {
      return parts.last.flatMap { Int($0) }.flatMap { inputs.indices.contains($0) ? inputs[$0] : nil }
    }
    return content.file(for: address)
  }

  func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
    guard let address = task.request.url, let file = file(for: address),
      let body = try? Data(contentsOf: file, options: .mappedIfSafe),
      let response = HTTPURLResponse(
        url: address, statusCode: 200, httpVersion: "HTTP/1.1",
        headerFields: [
          "Content-Type": WebContent.mimeType(of: file),
          "Content-Length": String(body.count),
          "Content-Security-Policy": WebContent.policy,
        ])
    else {
      task.didFailWithError(URLError(.fileDoesNotExist))
      return
    }
    task.didReceive(response)
    task.didReceive(body)
    task.didFinish()
  }

  func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}
}

extension WebHost: WKScriptMessageHandlerWithReply {
  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    guard message.frameInfo.isMainFrame,
      message.frameInfo.securityOrigin.protocol == WebContent.scheme,
      let request = BridgeRequest(message.body)
    else { return (nil, "refused") }
    return (answer(request), nil)
  }
}

extension WebHost: WKNavigationDelegate, WKUIDelegate {
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
  ) async -> WKNavigationActionPolicy {
    if action.shouldPerformDownload { return .download }
    if action.request.url?.scheme == WebContent.scheme { return .allow }
    if action.navigationType == .linkActivated { openOutside(action.request.url) }
    return .cancel
  }

  func webView(
    _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
    for action: WKNavigationAction, windowFeatures: WKWindowFeatures
  ) -> WKWebView? {
    openOutside(action.request.url)
    return nil
  }

  func webView(
    _ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo
  ) async -> [URL]? {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = parameters.allowsMultipleSelection
    NSApp.activate()
    return await panel.begin() == .OK ? panel.urls : nil
  }

  private func openOutside(_ address: URL?) {
    if let address, address.scheme == "https" { NSWorkspace.shared.open(address) }
  }
}

extension WebHost: WKDownloadDelegate {
  func webView(
    _ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload
  ) {
    download.delegate = self
  }

  func download(
    _ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String
  ) async -> URL? {
    let panel = NSSavePanel()
    panel.nameFieldStringValue = suggestedFilename
    NSApp.activate()
    guard await panel.begin() == .OK, let chosen = panel.url else { return nil }
    // Written elsewhere first, so a failure leaves any file being replaced as it was.
    let holding = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    downloads[ObjectIdentifier(download)] = (holding, chosen)
    return holding
  }

  func downloadDidFinish(_ download: WKDownload) {
    guard let paths = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
    do {
      _ = try FileManager.default.replaceItemAt(paths.to, withItemAt: paths.from)
    } catch {
      NSAlert(error: error).runModal()
    }
  }

  func download(_ download: WKDownload, didFailWithError error: any Error, resumeData: Data?) {
    downloads[ObjectIdentifier(download)] = nil
    NSAlert(error: error).runModal()
  }
}
