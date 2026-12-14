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
        Text("VoiceOver also uses Control and Option. Choose other keys if you use it.")
          .font(.caption).foregroundStyle(.secondary)
      }
      Section("General") {
        Toggle(
          "Start at login",
          isOn: Binding(get: { model.startsAtLogin }, set: { model.setStartsAtLogin($0) }))
        Toggle("Show an icon in the Dock", isOn: binding(\.showDockIcon))
        HStack {
          Button("Export settings…") { model.export() }
          Button("Import settings…") { model.importFile() }
        }
      }
      Section("About") {
        LabeledContent(
          "Version",
          value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
            ?? "")
        Text("Text you work on stays on this Mac. Nothing is counted or sent.")
        if let source = URL(string: "https://github.com/InnoShay/Carrylet") {
          Link("Source code and licences", destination: source)
        }
      }
      if !model.message.isEmpty { Text(model.message) }
    }
    .formStyle(.grouped)
    .frame(width: 520, height: 500)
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
