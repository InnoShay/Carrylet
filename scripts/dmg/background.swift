// Draws the installer window's background: swift scripts/dmg/background.swift scripts/dmg/background.png
import AppKit

let size = NSSize(width: 660, height: 400)
let picture = NSBitmapImageRep(
  bitmapDataPlanes: nil, pixelsWide: Int(size.width), pixelsHigh: Int(size.height), bitsPerSample: 8,
  samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0,
  bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: picture)
NSColor(srgbRed: 0.93, green: 0.94, blue: 0.97, alpha: 1).setFill()
NSRect(origin: .zero, size: size).fill()

// The arrow sits between the two icons, which are centred 200 points from the bottom.
let blue = NSColor(srgbRed: 0.18, green: 0.27, blue: 0.88, alpha: 1)
blue.setStroke()
let arrow = NSBezierPath()
arrow.lineWidth = 8
arrow.lineCapStyle = .round
arrow.lineJoinStyle = .round
arrow.move(to: NSPoint(x: 280, y: 200))
arrow.line(to: NSPoint(x: 378, y: 200))
arrow.move(to: NSPoint(x: 354, y: 224))
arrow.line(to: NSPoint(x: 380, y: 200))
arrow.line(to: NSPoint(x: 354, y: 176))
arrow.stroke()

let words = NSAttributedString(
  string: "Drag Carrylet to Applications",
  attributes: [
    .font: NSFont.systemFont(ofSize: 20, weight: .semibold),
    .foregroundColor: NSColor(srgbRed: 0.08, green: 0.09, blue: 0.14, alpha: 1),
  ])
words.draw(at: NSPoint(x: (size.width - words.size().width) / 2, y: 62))
NSGraphicsContext.restoreGraphicsState()
try picture.representation(using: .png, properties: [:])!
  .write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
