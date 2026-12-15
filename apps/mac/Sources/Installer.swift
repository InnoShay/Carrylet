import AppKit
import CarryletCore

/// Moving into Applications, and removing what Carrylet saved.
@MainActor
enum Installer {
  static func offerMove() {
    let app = Bundle.main.bundleURL
    guard Install.shouldOfferMove(from: app, home: FileManager.default.homeDirectoryForCurrentUser) else {
      return
    }
    let alert = NSAlert()
    alert.messageText = "Move Carrylet to Applications?"
    alert.informativeText = "It works best from there, and updates need it."
    alert.addButton(withTitle: "Move and reopen")
    alert.addButton(withTitle: "Not now")
    NSApp.activate()
    guard alert.runModal() == .alertFirstButtonReturn else { return }
    let destination = URL(filePath: "/Applications").appending(path: app.lastPathComponent)
    do {
      if FileManager.default.fileExists(atPath: destination.path) {
        try FileManager.default.trashItem(at: destination, resultingItemURL: nil)
      }
      try FileManager.default.copyItem(at: app, to: destination)
    } catch {
      let failed = NSAlert()
      failed.messageText = "Carrylet could not be moved. Drag it to Applications in Finder."
      failed.runModal()
      return
    }
    let configuration = NSWorkspace.OpenConfiguration()
    configuration.createsNewApplicationInstance = true
    NSWorkspace.shared.openApplication(at: destination, configuration: configuration) { _, _ in
      Task { @MainActor in NSApp.terminate(nil) }
    }
  }

  /// Settings, shelf list, add-ons, saved passwords and the login item. The person's own files stay.
  static func removeData(folder: URL, keychainService: String) throws {
    if FileManager.default.fileExists(atPath: folder.path) {
      try FileManager.default.removeItem(at: folder)
    }
    let items: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: keychainService,
      kSecMatchLimit as String: kSecMatchLimitAll,
    ]
    SecItemDelete(items as CFDictionary)
  }
}
