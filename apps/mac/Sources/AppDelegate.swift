import AppKit
import CarryletCore
import SwiftUI

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
  private var menuBar: MenuBar?
  private var panel: PanelController?
  private var tools: ToolWindow?
  private var settings: SettingsModel?
  private var settingsWindow: NSWindow?
  private var hotKey: HotKey?

  func applicationDidFinishLaunching(_ notification: Notification) {
    // Tests run inside the app and must not put anything on the screen.
    if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil { return }
    guard let web = Bundle.main.url(forResource: "dist", withExtension: nil) else {
      let alert = NSAlert()
      alert.messageText = "Carrylet is missing its screens. Please install it again."
      alert.runModal()
      NSApp.terminate(nil)
      return
    }
    let clipboard = ClipboardService()
    let settings = SettingsModel(store: .standard)
    let tools = ToolWindow(host: WebHost(content: WebContent(root: web), clipboard: clipboard))
    let panel = PanelController(clipboard: clipboard)
    let menuBar = MenuBar()
    let hotKey = HotKey()

    panel.onOpenTool = { tool, text, screen in tools.show(tool, text: text, on: screen) }
    panel.onSettings = { [weak self] in self?.showSettings() }
    menuBar.onPanel = { panel.toggle() }
    menuBar.onTool = { tools.show($0, on: nil) }
    menuBar.onSettings = { [weak self] in self?.showSettings() }
    hotKey.onPress = { panel.toggle() }
    settings.onChange = { [weak self] in self?.apply($0) }

    self.settings = settings
    self.tools = tools
    self.panel = panel
    self.menuBar = menuBar
    self.hotKey = hotKey
    NSApp.mainMenu = MenuBar.editMenu()
    panel.start(settings.settings)
    apply(settings.settings)
  }

  private func apply(_ settings: AppSettings) {
    NSApp.setActivationPolicy(settings.showDockIcon ? .regular : .accessory)
    panel?.apply(settings)
    if hotKey?.register(settings.openShortcut) == false {
      self.settings?.message =
        "Another app uses \(settings.openShortcut.label). Choose other keys."
    }
  }

  private func showSettings() {
    guard let settings else { return }
    if settingsWindow == nil {
      let window = NSWindow(contentViewController: NSHostingController(rootView: SettingsView(model: settings)))
      window.title = "Carrylet Settings"
      window.styleMask = [.titled, .closable]
      window.isReleasedWhenClosed = false
      window.center()
      settingsWindow = window
    }
    NSApp.activate()
    settingsWindow?.makeKeyAndOrderFront(nil)
  }
}
