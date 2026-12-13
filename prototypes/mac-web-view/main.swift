// Throwaway: can the shared web tools run inside the Mac app?
import AppKit
import WebKit

let webFolder = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? "web")

let policy =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'"

@MainActor
final class Files: NSObject, WKURLSchemeHandler {
  private let types = [
    "html": "text/html", "js": "text/javascript", "wasm": "application/wasm",
  ]

  func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
    guard let url = task.request.url else { return }
    let name = url.lastPathComponent
    let body: Data
    if name == "result" {
      body = Data(String(received(task.request)).utf8)
    } else if name == "big.bin" {
      body = Data(count: 100 * 1024 * 1024)
    } else if let file = try? Data(contentsOf: webFolder.appendingPathComponent(name)) {
      body = file
    } else {
      task.didFailWithError(URLError(.fileDoesNotExist))
      return
    }
    let headers = [
      "Content-Type": types[url.pathExtension] ?? "application/octet-stream",
      "Content-Length": String(body.count),
      "Content-Security-Policy": policy,
    ]
    guard
      let response = HTTPURLResponse(
        url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)
    else { return }
    task.didReceive(response)
    task.didReceive(body)
    task.didFinish()
  }

  func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}

  // A request body can arrive as data or as a stream.
  private func received(_ request: URLRequest) -> Int {
    if let body = request.httpBody { return body.count }
    guard let stream = request.httpBodyStream else { return -1 }
    stream.open()
    defer { stream.close() }
    var buffer = [UInt8](repeating: 0, count: 1 << 20)
    var total = 0
    while true {
      let count = stream.read(&buffer, maxLength: buffer.count)
      if count <= 0 { return total }
      total += count
    }
  }
}

@MainActor
final class Probe: NSObject, WKScriptMessageHandlerWithReply {
  private var failures = 0
  // A private pasteboard, so the test never replaces what the user copied.
  private let board = NSPasteboard(name: NSPasteboard.Name("carrylet.prototype"))

  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    guard let body = message.body as? [String: Any], let type = body["type"] as? String else {
      return (nil, "unknown message")
    }
    switch type {
    case "result":
      let ok = body["ok"] as? Bool ?? false
      if !ok { failures += 1 }
      print(ok ? "PASS" : "FAIL", body["name"] ?? "", "-", body["detail"] ?? "")
    case "clipboard":
      board.clearContents()
      board.setString(body["text"] as? String ?? "", forType: .string)
      return (board.string(forType: .string), nil)
    case "done":
      board.releaseGlobally()
      exit(failures == 0 ? 0 : 1)
    default:
      return (nil, "unknown message")
    }
    return (nil, nil)
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let configuration = WKWebViewConfiguration()
let files = Files()
let probe = Probe()
configuration.setURLSchemeHandler(files, forURLScheme: "carrylet")
configuration.userContentController.addScriptMessageHandler(
  probe, contentWorld: .page, name: "probe")
let view = WKWebView(frame: .zero, configuration: configuration)
if let start = URL(string: "carrylet://app/index.html") {
  view.load(URLRequest(url: start))
}
DispatchQueue.main.asyncAfter(deadline: .now() + 60) {
  print("FAIL timed out")
  exit(2)
}
app.run()
