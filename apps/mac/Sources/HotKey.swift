import CarryletCore
import Carbon.HIToolbox

/// Shortcuts that work in every app, without asking for any permission.
@MainActor
final class HotKeys {
  enum Name: UInt32 {
    case panel = 1
    case collect = 2
    case capture = 3
    case files = 4
  }

  private var keys: [Name: EventHotKeyRef] = [:]
  private var handler: EventHandlerRef?
  var onPress: (Name) -> Void = { _ in }

  init() {
    var pressed = EventTypeSpec(
      eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
    InstallEventHandler(
      GetApplicationEventTarget(),
      { _, event, data in
        var id = EventHotKeyID()
        GetEventParameter(
          event, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID), nil,
          MemoryLayout<EventHotKeyID>.size, nil, &id)
        guard let data, let name = Name(rawValue: id.id) else { return noErr }
        let owner = Unmanaged<HotKeys>.fromOpaque(data).takeUnretainedValue()
        // The system delivers these on the main thread.
        MainActor.assumeIsolated { owner.onPress(name) }
        return noErr
      }, 1, &pressed, Unmanaged.passUnretained(self).toOpaque(), &handler)
  }

  /// False when another app already owns the keys.
  func register(_ shortcut: Shortcut, as name: Name) -> Bool {
    if let key = keys.removeValue(forKey: name) { UnregisterEventHotKey(key) }
    var modifiers = 0
    if shortcut.control { modifiers |= controlKey }
    if shortcut.option { modifiers |= optionKey }
    if shortcut.command { modifiers |= cmdKey }
    if shortcut.shift { modifiers |= shiftKey }
    let id = EventHotKeyID(signature: OSType(0x4352_4C54), id: name.rawValue)
    var key: EventHotKeyRef?
    let status = RegisterEventHotKey(
      shortcut.keyCode, UInt32(modifiers), id, GetApplicationEventTarget(), 0, &key)
    keys[name] = key
    return status == noErr
  }
}
