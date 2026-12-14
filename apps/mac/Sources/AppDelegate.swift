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
  private var hotKeys: HotKeys?
  private var shelf: ShelfModel?
  private var shelfWindow: NSWindow?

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
    let hotKeys = HotKeys()
    let shelf = ShelfModel(store: .standard)
    let collect = {
      shelf.toggleCollecting(app: NSWorkspace.shared.frontmostApplication?.localizedName)
    }

    panel.onOpenTool = { tool, text, screen in tools.show(tool, text: text, on: screen) }
    panel.onSettings = { [weak self] in self?.showSettings() }
    menuBar.onPanel = { panel.toggle() }
    menuBar.onTool = { tools.show($0, on: nil) }
    menuBar.onSettings = { [weak self] in self?.showSettings() }
    panel.onCollect = collect
    panel.onShelf = { [weak self] in self?.showShelf() }
    panel.onAddPicture = { shelf.add($0) }
    menuBar.onCollect = collect
    menuBar.onShelf = { [weak self] in self?.showShelf() }
    menuBar.onCapture = { shelf.capture() }
    hotKeys.onPress = { name in
      switch name {
      case .panel: panel.toggle()
      case .collect: collect()
      case .capture: shelf.capture()
      }
    }
    shelf.onChange = {
      panel.show(recent: shelf.shelf.recent, collected: shelf.shelf.collectingSet?.shots.count)
    }
    settings.onChange = { [weak self] in self?.apply($0) }

    self.settings = settings
    self.tools = tools
    self.panel = panel
    self.menuBar = menuBar
    self.hotKeys = hotKeys
    self.shelf = shelf
    NSApp.mainMenu = MenuBar.editMenu()
    panel.start(settings.settings)
    apply(settings.settings)
    shelf.onChange()
  }

  private func apply(_ settings: AppSettings) {
    NSApp.setActivationPolicy(settings.showDockIcon ? .regular : .accessory)
    panel?.apply(settings)
    shelf?.apply(settings)
    for (shortcut, name) in [
      (settings.openShortcut, HotKeys.Name.panel), (settings.collectShortcut, .collect),
      (settings.captureShortcut, .capture),
    ] where hotKeys?.register(shortcut, as: name) == false {
      self.settings?.message = "Another app uses \(shortcut.label). Choose other keys."
    }
  }

  private func showShelf() {
    guard let shelf else { return }
    if shelfWindow == nil {
      let view = ShelfView(model: shelf) { [weak self] in self?.settings?.chooseScreenshotFolder() }
      let window = NSWindow(contentViewController: NSHostingController(rootView: view))
      window.title = "Screenshot Shelf"
      window.styleMask = [.titled, .closable, .resizable, .miniaturizable]
      window.isReleasedWhenClosed = false
      window.setContentSize(NSSize(width: 900, height: 620))
      window.center()
      shelfWindow = window
    }
    NSApp.activate()
    shelfWindow?.makeKeyAndOrderFront(nil)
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
