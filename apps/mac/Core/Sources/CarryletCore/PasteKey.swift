import Carbon.HIToolbox

/// The key to press for Command V, which is not in the same place on every keyboard layout.
public enum PasteKey {
  /// Where V is on a US keyboard.
  private static let usual: UInt16 = 9

  /// Without a name, the layout in use now.
  public static func code(layout: String? = nil) -> UInt16 {
    guard let source = source(layout),
      let pointer = TISGetInputSourceProperty(source, kTISPropertyUnicodeKeyLayoutData)
    else { return usual }
    let data = Unmanaged<CFData>.fromOpaque(pointer).takeUnretainedValue() as Data
    return data.withUnsafeBytes { bytes in
      guard let keys = bytes.bindMemory(to: UCKeyboardLayout.self).baseAddress else { return usual }
      return (0..<128).first { types($0, "v", keys) } ?? usual
    }
  }

  private static func source(_ layout: String?) -> TISInputSource? {
    guard let layout else { return TISCopyCurrentKeyboardLayoutInputSource()?.takeRetainedValue() }
    let wanted = [kTISPropertyInputSourceID as String: layout] as CFDictionary
    let found = TISCreateInputSourceList(wanted, true)?.takeRetainedValue() as? [TISInputSource]
    return found?.first
  }

  /// With Command held, as some layouts move their letters back while it is.
  private static func types(
    _ code: UInt16, _ letter: String, _ keys: UnsafePointer<UCKeyboardLayout>
  ) -> Bool {
    var dead: UInt32 = 0
    var length = 0
    var text = [UniChar](repeating: 0, count: 4)
    let status = UCKeyTranslate(
      keys, code, UInt16(kUCKeyActionDown), UInt32(cmdKey >> 8), UInt32(LMGetKbdType()),
      OptionBits(kUCKeyTranslateNoDeadKeysMask), &dead, text.count, &length, &text)
    return status == noErr && String(utf16CodeUnits: text, count: length) == letter
  }
}
