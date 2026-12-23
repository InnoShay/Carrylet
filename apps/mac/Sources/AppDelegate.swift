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
  private var files: FilesModel?
  private var filesWindow: NSWindow?
  private var counter: CounterService?
  private var updater: Updater?
  private var setup: SetupModel?
  private var setupWindow: NSWindow?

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
    Installer.offerMove()
    let clipboard = ClipboardService()
    let settings = SettingsModel(store: .standard)
    let tools = ToolWindow(host: WebHost(content: WebContent(root: web), clipboard: clipboard))
    let panel = PanelController(clipboard: clipboard)
    let menuBar = MenuBar()
    let hotKeys = HotKeys()
    let shelf = ShelfModel(store: .standard)
    let files = FilesModel(content: WebContent(root: web))
    let counter = CounterService(
      site: Bundle.main.object(forInfoDictionaryKey: "CarryletSite") as? String,
      folder: SettingsStore.standard.file.deletingLastPathComponent())
    let setup = SetupModel(settings: settings)
    let updater = Updater()
    let collect = {
      shelf.toggleCollecting(app: NSWorkspace.shared.frontmostApplication?.localizedName)
    }

    panel.onOpenTool = { tool, text, screen in
      counter.count(tool.countedName)
      tools.show(tool, text: text, on: screen)
    }
    panel.onOpened = { setup.sawPanel = true }
    panel.onDropped = { setup.sawDrop = true }
    files.onFinished = { worked in counter.count("files", worked ? .run : .error) }
    files.queue.onChange = { panel.show(working: files.queue.active) }
    panel.model.onCancelJob = { files.queue.cancel($0) }
    setup.onFinish = { [weak self] in self?.setupWindow?.close() }
    menuBar.onSetup = { [weak self] in
      setup.restart()
      self?.showSetup()
    }
    if let updater {
      menuBar.offerUpdates()
      menuBar.onUpdate = { updater.check() }
    }
    panel.onSettings = { [weak self] in self?.showSettings() }
    menuBar.onPanel = { panel.toggle() }
    menuBar.onTool = { tool in
      counter.count(tool.countedName)
      tools.show(tool, on: nil)
    }
    menuBar.onSettings = { [weak self] in self?.showSettings() }
    panel.onCollect = collect
    panel.onShelf = { [weak self] in self?.showShelf() }
    panel.onAddPicture = { shelf.add($0) }
    menuBar.onCollect = collect
    menuBar.onShelf = { [weak self] in self?.showShelf() }
    menuBar.onCapture = { shelf.capture() }
    panel.onFiles = { [weak self] urls, job in
      files.add(urls, job: job, replacing: !urls.isEmpty)
      self?.showFiles()
    }
    panel.onRun = { [weak self] action, picked in
      files.add(picked.map(\.url), job: action.job, replacing: true)
      files.run(action, files: picked)
      self?.showFiles()
    }
    menuBar.onFiles = { [weak self] in self?.showFiles() }
    hotKeys.onPress = { [weak self] name in
      switch name {
      case .panel: panel.toggle()
      case .collect: collect()
      case .capture: shelf.capture()
      case .files:
        // Only the files that were copied are looked at, and only when asked.
        let copied =
          NSPasteboard.general.readObjects(
            forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        files.add(copied, replacing: !copied.isEmpty)
        if copied.isEmpty { files.message = "Copy a file in Finder first, or drop one here." }
        self?.showFiles()
      }
    }
    var newest = shelf.shelf.recent.first?.id
    shelf.onChange = {
      if shelf.shelf.recent.first?.id != newest {
        newest = shelf.shelf.recent.first?.id
        setup.sawShot = true
        counter.count("shelf")
      }
      panel.show(recent: shelf.shelf.recent, collected: shelf.shelf.collectingSet?.shots.count)
    }
    settings.onChange = { [weak self] in self?.apply($0) }

    self.settings = settings
    self.tools = tools
    self.panel = panel
    self.menuBar = menuBar
    self.hotKeys = hotKeys
    self.shelf = shelf
    self.files = files
    self.counter = counter
    self.updater = updater
    self.setup = setup
    NSApp.mainMenu = MenuBar.editMenu()
    panel.start(settings.settings)
    apply(settings.settings)
    shelf.onChange()
    if !settings.settings.setupDone { showSetup() }
  }

  func applicationWillTerminate(_ notification: Notification) {
    counter?.send()
  }

  private func showSetup() {
    guard let setup else { return }
    if setupWindow == nil {
      let window = NSWindow(contentViewController: NSHostingController(rootView: SetupView(model: setup)))
      window.title = "Set up Carrylet"
      window.styleMask = [.titled, .closable]
      window.isReleasedWhenClosed = false
      window.center()
      setupWindow = window
    }
    NSApp.activate()
    setupWindow?.makeKeyAndOrderFront(nil)
  }

  private func apply(_ settings: AppSettings) {
    NSApp.setActivationPolicy(settings.showDockIcon ? .regular : .accessory)
    panel?.apply(settings)
    tools?.pasteForMe = settings.pasteForMe
    shelf?.apply(settings)
    files?.apply(settings)
    counter?.apply(settings)
    for (shortcut, name) in [
      (settings.openShortcut, HotKeys.Name.panel), (settings.collectShortcut, .collect),
      (settings.captureShortcut, .capture), (settings.filesShortcut, .files),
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

  private func showFiles() {
    guard let files else { return }
    if filesWindow == nil {
      let window = NSWindow(contentViewController: NSHostingController(rootView: FilesView(model: files)))
      window.title = "File Tools"
      window.styleMask = [.titled, .closable, .resizable, .miniaturizable]
      window.isReleasedWhenClosed = false
      window.setContentSize(NSSize(width: 860, height: 600))
      window.center()
      filesWindow = window
    }
    NSApp.activate()
    filesWindow?.makeKeyAndOrderFront(nil)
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
