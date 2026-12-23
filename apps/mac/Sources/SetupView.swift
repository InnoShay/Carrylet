import AppKit
import CarryletCore
import SwiftUI

struct SetupView: View {
  @Bindable var model: SetupModel

  private var settings: SettingsModel { model.settings }

  var body: some View {
    VStack(spacing: 16) {
      dots
      Spacer(minLength: 0)
      step.frame(maxWidth: 440)
      Spacer(minLength: 0)
      HStack {
        Button("Back", action: model.back).disabled(model.step == .welcome)
        Spacer()
        if model.step != .done { Button("Skip setup", action: model.finish) }
        Button(model.step == .done ? "Finish" : "Continue", action: model.next)
          .buttonStyle(.borderedProminent)
          .keyboardShortcut(.defaultAction)
      }
    }
    .controlSize(.large)
    .padding(24)
    .frame(width: 560, height: 460)
    .multilineTextAlignment(.center)
  }

  /// Where in the steps this is, drawn as dots and spoken as words.
  private var dots: some View {
    HStack(spacing: 6) {
      ForEach(model.steps, id: \.self) { step in
        Capsule()
          .fill(step == model.step ? Color.accentColor : Color.secondary.opacity(0.3))
          .frame(width: step == model.step ? 18 : 6, height: 6)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(model.position)
  }

  private var symbol: String? {
    switch model.step {
    case .welcome: nil
    case .folder: "folder"
    case .thumbnail: "pip"
    case .tryShot: "camera.viewfinder"
    case .panel: "rectangle.topthird.inset.filled"
    case .drop: "tray.and.arrow.down"
    case .shortcuts: "command"
    case .login: "power"
    case .addons: "puzzlepiece.extension"
    case .counts: "chart.bar"
    case .done: "checkmark.circle"
    }
  }

  private func heading(_ title: String, _ words: String) -> some View {
    VStack(spacing: 8) {
      Text(title).font(.title2.bold())
      Text(words).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
    }
  }

  private func done(_ words: String) -> some View {
    Label(words, systemImage: "checkmark.circle.fill").foregroundStyle(.green)
  }

  private func binding(_ path: WritableKeyPath<AppSettings, Shortcut>) -> Binding<Shortcut> {
    Binding(
      get: { settings.settings[keyPath: path] },
      set: { value in settings.change { $0[keyPath: path] = value } })
  }

  @ViewBuilder private var step: some View {
    VStack(spacing: 16) {
      if let symbol {
        Image(systemName: symbol)
          .font(.system(size: 44, weight: .light))
          .foregroundStyle(.tint)
          .frame(height: 56)
          .accessibilityHidden(true)
      }
      switch model.step {
      case .welcome:
        Image(nsImage: NSApplication.shared.applicationIconImage)
          .resizable()
          .frame(width: 88, height: 88)
          .accessibilityHidden(true)
        heading("Welcome to Carrylet", "Small tools for the things you move between apps. Nothing leaves your Mac.")
        HStack(spacing: 32) {
          picture("doc.on.clipboard", "Clean what you paste")
          picture("square.stack", "Collect screenshots")
          picture("doc.zipper", "Convert and lock files")
        }
      case .folder:
        heading("Your screenshot folder", "Carrylet watches this folder for new screenshots, and nothing else.")
        Text(settings.settings.screenshotFolder ?? ScreenshotScanner.systemFolder.path)
          .font(.callout.monospaced()).lineLimit(2).truncationMode(.middle)
        if settings.settings.screenshotFolder == nil {
          Button("Choose this folder…") { settings.chooseScreenshotFolder() }
        } else {
          done("Watching")
        }
      case .thumbnail:
        heading(
          "The small preview",
          "While it shows in the corner, macOS has not saved the screenshot yet. Turn it off in the "
            + "Screenshot app under Options, or use \(settings.settings.captureShortcut.label), which saves at "
            + "once and needs Screen Recording permission.")
        Button("Open the Screenshot app") {
          NSWorkspace.shared.open(URL(filePath: "/System/Applications/Utilities/Screenshot.app"))
        }
      case .tryShot:
        heading("Try it", "Take a screenshot now with Command Shift 4.")
        if model.sawShot { done(settings.settings.copyScreenshots ? "Got it, and copied" : "Got it") }
      case .panel:
        heading("Meet the panel", "Move your pointer to the top middle of your screen and rest it there.")
        if model.sawPanel { done("That is the panel") }
      case .drop:
        heading("Drop a file", "Drag this sample to the top of your screen.")
        Label("Sample note.txt", systemImage: "doc.text")
          .padding(12)
          .background(RoundedRectangle(cornerRadius: 10).fill(.quaternary))
          .onDrag { sample() }
        if model.sawDrop { done("Dropped") }
      case .shortcuts:
        heading("Shortcuts", "They work in every app. VoiceOver also uses Control and Option, so change them if you use it.")
        Grid(alignment: .leading) {
          shortcut("Open the panel", \.openShortcut)
          shortcut("Start or finish a set", \.collectShortcut)
          shortcut("Use the copied file", \.filesShortcut)
          shortcut("Capture an area", \.captureShortcut)
        }
      case .login:
        heading("Start at login", "Carrylet can be ready when you sign in.")
        Toggle(
          "Start at login",
          isOn: Binding(get: { settings.startsAtLogin }, set: { settings.setStartsAtLogin($0) }))
      case .addons:
        heading("Optional add-on", "You can also add this later, when a conversion needs it.")
        if settings.hasPandoc {
          done("The document add-on is installed")
        } else {
          Toggle("Pandoc, about 45 MB: EPUB and more document conversions", isOn: $model.wantsPandoc)
          Button("Download now") { download() }.disabled(!model.wantsPandoc || model.downloading)
          if model.downloading { ProgressView().controlSize(.small) }
        }
      case .counts:
        heading(
          "Anonymous counts",
          "Totals of which tool was used and whether it worked, with the day. One count for a new "
            + "install and one if you come back within a week. No content, file names or identifiers.")
        Toggle(
          "Send anonymous counts",
          isOn: Binding(
            get: { settings.settings.countsEnabled },
            set: { on in settings.change { $0.countsEnabled = on } }))
      case .done:
        heading("Ready", "Carrylet lives at the top of your screen and in the menu bar.")
      }
      if !model.note.isEmpty { Text(model.note).font(.caption) }
    }
  }

  private func picture(_ symbol: String, _ words: String) -> some View {
    VStack(spacing: 8) {
      Image(systemName: symbol).font(.largeTitle).foregroundStyle(.tint)
      Text(words).font(.caption)
    }
    .frame(width: 110)
  }

  private func shortcut(_ name: String, _ path: WritableKeyPath<AppSettings, Shortcut>) -> some View {
    GridRow {
      Text(name)
      ShortcutRecorder(shortcut: binding(path))
    }
  }

  private func sample() -> NSItemProvider {
    let file = FileManager.default.temporaryDirectory.appending(path: "Sample note.txt")
    try? Data("A sample from Carrylet.   It has   extra spaces.\n".utf8).write(to: file)
    return NSItemProvider(contentsOf: file) ?? NSItemProvider()
  }

  private func download() {
    model.downloading = true
    model.note = ""
    Task {
      do {
        try await settings.addPandoc()
      } catch {
        model.note = (error as? FileFailure)?.description ?? "The add-on could not be set up."
      }
      model.downloading = false
    }
  }
}
