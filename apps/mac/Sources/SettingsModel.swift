import AppKit
import ApplicationServices
import CarryletCore
import Observation
import ServiceManagement

@MainActor
@Observable
final class SettingsModel {
  private(set) var settings: AppSettings
  private(set) var startsAtLogin = SMAppService.mainApp.status == .enabled
  var message = ""
  private let store: SettingsStore
  private let addons: URL
  var onChange: (AppSettings) -> Void = { _ in }

  init(store: SettingsStore) {
    self.store = store
    addons = store.file.deletingLastPathComponent().appending(path: "addons")
    settings = store.load()
  }

  func change(_ edit: (inout AppSettings) -> Void) {
    edit(&settings)
    do {
      try store.save(settings)
    } catch {
      message = "The settings could not be saved."
    }
    onChange(settings)
  }

  func setStartsAtLogin(_ wanted: Bool) {
    do {
      if wanted {
        try SMAppService.mainApp.register()
      } else {
        try SMAppService.mainApp.unregister()
      }
      message = ""
    } catch {
      message = "macOS did not allow that. Check Login Items in System AppSettings."
    }
    startsAtLogin = SMAppService.mainApp.status == .enabled
  }

  /// Choosing the folder is also what gives permission to read it.
  func chooseScreenshotFolder() {
    let panel = NSOpenPanel()
    panel.canChooseDirectories = true
    panel.canChooseFiles = false
    panel.directoryURL = ScreenshotScanner.systemFolder
    panel.message = "Choose the folder macOS saves your screenshots in."
    NSApp.activate()
    guard panel.runModal() == .OK, let folder = panel.url else { return }
    change { $0.screenshotFolder = folder.path }
  }

  var hasPandoc: Bool {
    access(keyPath: \.message)
    return Addon.pandoc?.installed(in: addons) != nil
  }

  func addPandoc() async throws {
    _ = try await FilesModel.fetch(Addon.pandoc, into: addons)
    message = "Added."
  }

  /// Asks first. The app closes afterwards, ready to be dragged to the Trash.
  func removeEverything() {
    let alert = NSAlert()
    alert.messageText = "Remove all Carrylet data?"
    alert.informativeText =
      "Settings, the shelf list, add-ons, passwords saved by Carrylet and the login item are removed. "
      + "Your screenshots and files stay. Without its saved password a locked file cannot be opened."
    alert.addButton(withTitle: "Cancel")
    alert.addButton(withTitle: "Remove all")
    NSApp.activate()
    guard alert.runModal() == .alertSecondButtonReturn else { return }
    do {
      if startsAtLogin { try SMAppService.mainApp.unregister() }
      try Installer.removeData(
        folder: store.file.deletingLastPathComponent(), keychainService: "Carrylet locked files")
      NSApp.terminate(nil)
    } catch {
      message = "Some data could not be removed."
    }
  }

  func removeAddon(_ addon: Addon) {
    do {
      try FileManager.default.removeItem(at: addons.appending(path: "\(addon.id)-\(addon.version)"))
      message = "Removed."
    } catch {
      message = "The add-on could not be removed."
    }
  }

  /// Turning it on asks macOS for the permission it needs, and only then.
  func setPasteForMe(_ on: Bool) {
    change { $0.pasteForMe = on }
    if on && !AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary) {
      message = "Allow Carrylet under Privacy and Security, Accessibility. Until then nothing is pasted."
    }
  }

  func chooseSaveFolder() {
    let panel = NSOpenPanel()
    panel.canChooseDirectories = true
    panel.canChooseFiles = false
    panel.canCreateDirectories = true
    NSApp.activate()
    guard panel.runModal() == .OK, let folder = panel.url else { return }
    change { $0.saveFolder = folder.path }
  }

  func export() {
    let panel = NSSavePanel()
    panel.nameFieldStringValue = "carrylet-settings.json"
    guard panel.runModal() == .OK, let file = panel.url else { return }
    do {
      try store.write(settings, to: file)
      message = "Exported."
    } catch {
      message = "The file could not be written."
    }
  }

  func importFile() {
    let panel = NSOpenPanel()
    panel.allowedContentTypes = [.json]
    guard panel.runModal() == .OK, let file = panel.url else { return }
    do {
      let found = try SettingsStore.read(file)
      change { $0 = found }
      message = "Imported."
    } catch {
      message = "That is not a Carrylet settings file."
    }
  }
}
