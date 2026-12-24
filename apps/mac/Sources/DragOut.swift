import AppKit
import SwiftUI

/// A handle that drags several files at once, which SwiftUI alone cannot.
struct DragOut: NSViewRepresentable {
  var label: String
  /// Asked for when the drag begins, so nothing is copied before it is needed.
  var files: () -> [URL]

  func makeNSView(context: Context) -> Handle {
    Handle()
  }

  func updateNSView(_ view: Handle, context: Context) {
    view.files = files
    view.title.stringValue = label
    view.setAccessibilityLabel(label)
  }

  final class Handle: NSView, NSDraggingSource {
    var files: () -> [URL] = { [] }
    let title = NSTextField(labelWithString: "")
    /// Says that this is picked up and not pressed or typed in.
    private let grip = NSImageView(
      image: NSImage(systemSymbolName: "hand.draw", accessibilityDescription: nil) ?? NSImage())

    override init(frame: NSRect) {
      super.init(frame: frame)
      wantsLayer = true
      title.translatesAutoresizingMaskIntoConstraints = false
      grip.translatesAutoresizingMaskIntoConstraints = false
      grip.contentTintColor = .controlAccentColor
      addSubview(grip)
      addSubview(title)
      NSLayoutConstraint.activate([
        grip.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 10),
        grip.centerYAnchor.constraint(equalTo: centerYAnchor),
        title.leadingAnchor.constraint(equalTo: grip.trailingAnchor, constant: 6),
        title.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -10),
        title.centerYAnchor.constraint(equalTo: centerYAnchor),
        heightAnchor.constraint(equalToConstant: 28),
      ])
    }

    required init?(coder: NSCoder) { nil }

    // Set here so that the outline follows light and dark.
    override var wantsUpdateLayer: Bool { true }

    override func updateLayer() {
      layer?.cornerRadius = 8
      layer?.borderWidth = 1
      layer?.backgroundColor = NSColor.quaternarySystemFill.cgColor
      layer?.borderColor = NSColor.separatorColor.cgColor
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
      super.hitTest(point) == nil ? nil : self
    }

    override func mouseDragged(with event: NSEvent) {
      let start = convert(event.locationInWindow, from: nil)
      let items = files().enumerated().map { index, file in
        let item = NSDraggingItem(pasteboardWriter: file as NSURL)
        let icon = NSWorkspace.shared.icon(forFile: file.path)
        let offset = CGFloat(min(index, 4)) * 4
        item.setDraggingFrame(
          NSRect(x: start.x - 24 + offset, y: start.y - 24 - offset, width: 48, height: 48),
          contents: icon)
        return item
      }
      if !items.isEmpty { beginDraggingSession(with: items, event: event, source: self) }
    }

    func draggingSession(
      _ session: NSDraggingSession, sourceOperationMaskFor context: NSDraggingContext
    ) -> NSDragOperation {
      .copy
    }
  }
}
