import CarryletCore
import Carbon.HIToolbox

/// A shortcut that works in every app, without asking for any permission.
@MainActor
final class HotKey {
  private var key: EventHotKeyRef?
  private var handler: EventHandlerRef?
  var onPress: () -> Void = {}

  init() {
    var pressed = EventTypeSpec(
      eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
    InstallEventHandler(
      GetApplicationEventTarget(),
      { _, _, data in
        guard let data else { return noErr }
        let owner = Unmanaged<HotKey>.fromOpaque(data).takeUnretainedValue()
        // The system delivers these on the main thread.
        MainActor.assumeIsolated { owner.onPress() }
        return noErr
      }, 1, &pressed, Unmanaged.passUnretained(self).toOpaque(), &handler)
  }

  /// False when another app already owns the keys.
  func register(_ shortcut: Shortcut) -> Bool {
    if let key { UnregisterEventHotKey(key) }
    key = nil
    var modifiers = 0
    if shortcut.control { modifiers |= controlKey }
    if shortcut.option { modifiers |= optionKey }
    if shortcut.command { modifiers |= cmdKey }
    if shortcut.shift { modifiers |= shiftKey }
    let id = EventHotKeyID(signature: OSType(0x4352_4C54), id: 1)
    return RegisterEventHotKey(
      shortcut.keyCode, UInt32(modifiers), id, GetApplicationEventTarget(), 0, &key) == noErr
  }
}
