import AppKit
import CarryletCore
import SwiftUI

struct SettingsView: View {
  let model: SettingsModel

  private func binding<Value>(_ path: WritableKeyPath<AppSettings, Value>) -> Binding<Value> {
    Binding(
      get: { model.settings[keyPath: path] },
      set: { value in model.change { $0[keyPath: path] = value } })
  }

  var body: some View {
    Form {
      Section("Panel") {
        Toggle("Open when the pointer rests at the top centre", isOn: binding(\.hoverOpens))
        LabeledContent("Pause before opening") {
          Slider(value: binding(\.hoverDelay), in: AppSettings.delays)
          Text("\(model.settings.hoverDelay, specifier: "%.2f") s").monospacedDigit()
        }
        LabeledContent("Open the panel") {
          ShortcutRecorder(shortcut: binding(\.openShortcut))
        }
        Picker("Show on", selection: binding(\.panelScreen)) {
          Text("The screen with the pointer").tag(PanelScreen.pointer)
          Text("The main screen").tag(PanelScreen.main)
        }
        Toggle("Hang below the menu bar", isOn: binding(\.panelBelowMenuBar))
        Toggle(
          "Paste for me",
          isOn: Binding(get: { model.settings.pasteForMe }, set: { model.setPasteForMe($0) }))
        Text(
          "After you press Copy in a tool window, Carrylet closes it and pastes into the app you were in. "
            + "macOS asks you to allow this under Accessibility."
        )
        .font(.caption).foregroundStyle(.secondary)
        Text("VoiceOver also uses Control and Option. Choose other keys if you use it.")
          .font(.caption).foregroundStyle(.secondary)
      }
      Section("Screenshots") {
        LabeledContent("Folder") {
          Text(model.settings.screenshotFolder ?? "Not chosen").lineLimit(1).truncationMode(.middle)
          Button("Choose…") { model.chooseScreenshotFolder() }
          if model.settings.screenshotFolder != nil {
            Button("Stop watching") { model.change { $0.screenshotFolder = nil } }
          }
        }
        Toggle("Copy each new screenshot", isOn: binding(\.copyScreenshots))
        Toggle("Copy the whole set when you finish", isOn: binding(\.copyOnFinish))
        Toggle("Number each picture when sending", isOn: binding(\.numberStamps))
        Picker("Send a set as", selection: binding(\.exportFormat)) {
          ForEach(ExportFormat.allCases, id: \.self) { Text($0.title).tag($0) }
        }
        Picker("Recent shots to keep", selection: binding(\.recentCount)) {
          ForEach([5, 10, 20, 50], id: \.self) { Text("\($0)").tag($0) }
        }
        LabeledContent("Capture an area") {
          ShortcutRecorder(shortcut: binding(\.captureShortcut))
        }
        LabeledContent("Start or finish a set") {
          ShortcutRecorder(shortcut: binding(\.collectShortcut))
        }
        Text(
          "Copying a screenshot replaces what you copied before. While the small preview shows "
            + "in the corner, macOS has not saved the file yet. You can turn the preview off in the "
            + "Screenshot app, under Options, or use the capture keys above, which save at once. "
            + "macOS will ask to let Carrylet record the screen."
        )
        .font(.caption).foregroundStyle(.secondary)
      }
      FileToolSettings(model: model)
      Section("General") {
        Toggle(
          "Start at login",
          isOn: Binding(get: { model.startsAtLogin }, set: { model.setStartsAtLogin($0) }))
        Toggle("Show an icon in the Dock", isOn: binding(\.showDockIcon))
        Toggle("Send anonymous counts", isOn: binding(\.countsEnabled))
        HStack {
          Button("Export settings…") { model.export() }
          Button("Import settings…") { model.importFile() }
        }
      }
      Section("Privacy") {
        Button("Remove all Carrylet data…") { model.removeEverything() }
      }
      Section("About") {
        LabeledContent(
          "Version",
          value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
            ?? "")
        Text("What you work on stays on this Mac. The network is used only for updates, add-ons and counts.")
        if let source = URL(string: "https://github.com/InnoShay/Carrylet") {
          Link("Source code and licences", destination: source)
        }
      }
      if !model.message.isEmpty { Text(model.message) }
    }
    .formStyle(.grouped)
    .frame(width: 560, height: 640)
  }
}

/// Press the button, then the keys.
struct ShortcutRecorder: View {
  @Binding var shortcut: Shortcut
  @State private var monitor: Any?

  var body: some View {
    Button(monitor == nil ? shortcut.label : "Press the keys, or Esc") {
      monitor == nil ? start() : stop()
    }
    .onDisappear(perform: stop)
  }

  private func start() {
    monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
      let flags = event.modifierFlags
      let next = Shortcut(
        keyCode: UInt32(event.keyCode),
        key: (event.charactersIgnoringModifiers ?? "").uppercased(),
        control: flags.contains(.control), option: flags.contains(.option),
        command: flags.contains(.command), shift: flags.contains(.shift))
      let escape = event.keyCode == 53
      MainActor.assumeIsolated {
        if !escape && !next.isUsable { return }
        if !escape { shortcut = next }
        stop()
      }
      return nil
    }
  }

  private func stop() {
    if let monitor { NSEvent.removeMonitor(monitor) }
    monitor = nil
  }
}

private struct FileToolSettings: View {
  let model: SettingsModel
  @State private var listing = false

  private func binding<Value>(_ path: WritableKeyPath<AppSettings, Value>) -> Binding<Value> {
    Binding(
      get: { model.settings[keyPath: path] },
      set: { value in model.change { $0[keyPath: path] = value } })
  }

  var body: some View {
    Section("File Tools") {
      LabeledContent("Use the copied file") { ShortcutRecorder(shortcut: binding(\.filesShortcut)) }
      Picker("Compress", selection: binding(\.compression)) {
        Text("Light").tag(Level.light)
        Text("Balanced").tag(Level.balanced)
        Text("Small").tag(Level.small)
      }
      Picker("Lock with", selection: binding(\.lockKind)) {
        Text("Disk image").tag("mac-lock-dmg")
        Text("Zip").tag("lock-zip")
      }
      LabeledContent("Save results") {
        Text(model.settings.saveFolder ?? "Beside the original").lineLimit(1).truncationMode(.middle)
        Button("Choose…") { model.chooseSaveFolder() }
        if model.settings.saveFolder != nil {
          Button("Beside the original") { model.change { $0.saveFolder = nil } }
        }
      }
      ForEach(Array(model.settings.jobOrder.enumerated()), id: \.element) { index, job in
        LabeledContent("Tile \(index + 1): \(job.title)") {
          Button {
            model.change { $0.jobOrder.swapAt(index, index - 1) }
          } label: {
            Image(systemName: "arrow.up")
          }
          .disabled(index == 0)
          .accessibilityLabel("Move \(job.title) earlier")
        }
      }
      LabeledContent("Conversions") {
        Button("Choose which show…") { listing = true }
      }
      if let python = Addon.bundledPython {
        LabeledContent("Python add-on (slides, sheets, joining Word)") {
          if python.installed(in: model.addons) != nil {
            Button("Remove") { model.removeAddon(python) }
          } else {
            Text("Downloaded when first needed")
          }
        }
      }
      if let pandoc = Addon.pandoc {
        LabeledContent("Document add-on (Pandoc \(pandoc.version))") {
          if model.hasPandoc {
            Button("Remove") { model.removeAddon(pandoc) }
          } else {
            Text("Downloaded when first needed")
          }
        }
      }
    }
    .sheet(isPresented: $listing) { ConversionList(model: model) }
  }
}

private struct ConversionList: View {
  let model: SettingsModel
  @State private var search = ""
  @Environment(\.dismiss) private var dismiss

  private var shown: [FileAction] {
    FileAction.all.filter {
      ($0.engine != .python || Addon.bundledPython != nil)
        && (search.isEmpty || $0.longTitle.localizedCaseInsensitiveContains(search))
    }
  }

  var body: some View {
    VStack(alignment: .leading) {
      TextField("Search", text: $search)
      List(shown) { action in
        Toggle(
          isOn: Binding(
            get: { !model.settings.switchedOff.contains(action.id) },
            set: { on in
              model.change {
                if on { $0.switchedOff.remove(action.id) } else { $0.switchedOff.insert(action.id) }
              }
            })
        ) {
          Text(action.longTitle)
          Text(
            action.label.rawValue
              + (action.engine == .pandoc ? " · needs the document add-on" : "")
              + (action.engine == .office ? " · needs LibreOffice" : "")
              + (action.engine == .python ? " · needs the Python add-on" : ""))
        }
      }
      HStack {
        Spacer()
        Button("Done") { dismiss() }.keyboardShortcut(.defaultAction)
      }
    }
    .padding()
    .frame(width: 520, height: 520)
  }
}
