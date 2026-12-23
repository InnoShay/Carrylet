import CoreGraphics
import Foundation

/// Names and layout for sets. The same rules as the web version.
public enum ShelfRules {
  public static let maxSide: CGFloat = 16000

  public static func slug(_ name: String) -> String {
    let words = name.lowercased().split { !($0.isLetter || $0.isNumber) }
    return String(words.joined(separator: "-").prefix(60))
  }

  public static func fileName(_ set: String, _ index: Int, _ ext: String) -> String {
    let name = slug(set)
    let numbered = "\(name.isEmpty ? "screenshot" : name)-\(String(format: "%02d", index + 1))"
    return ext.isEmpty ? numbered : "\(numbered).\(ext)"
  }

  /// A joined picture says how it was joined, and is numbered only when there are several.
  public static func joinedName(_ set: String, _ shape: String, _ index: Int, of count: Int) -> String {
    let name = slug(set)
    let base = "\(name.isEmpty ? "screenshots" : name)-\(shape)"
    return count == 1 ? "\(base).png" : "\(base)-\(String(format: "%02d", index + 1)).png"
  }

  public static func captions(_ shots: [Shot]) -> String {
    shots.enumerated().compactMap { index, shot in
      let text = shot.caption.trimmingCharacters(in: .whitespacesAndNewlines)
      return text.isEmpty ? nil : "\(index + 1). \(text)"
    }.joined(separator: "\n")
  }

  public static func suggestedName(app: String?, at date: Date, zone: TimeZone = .current) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_GB_POSIX")
    formatter.timeZone = zone
    formatter.dateFormat = "d MMM HH.mm"
    return "\(app ?? "Shots") \(formatter.string(from: date))"
  }

  public struct Page: Equatable, Sendable {
    public var size: CGSize
    /// Measured from the top left, in the order of the shots.
    public var items: [(index: Int, frame: CGRect)]

    public init(size: CGSize, items: [(index: Int, frame: CGRect)]) {
      self.size = size
      self.items = items
    }

    public static func == (a: Page, b: Page) -> Bool {
      a.size == b.size && a.items.map(\.index) == b.items.map(\.index)
        && a.items.map(\.frame) == b.items.map(\.frame)
    }
  }

  private static func fit(_ size: CGSize, _ width: CGFloat, _ height: CGFloat) -> CGSize {
    let scale = min(1, width / size.width, height / size.height)
    return CGSize(
      width: max(1, (size.width * scale).rounded()), height: max(1, (size.height * scale).rounded()))
  }

  /// One under another, in as many pictures as the limit calls for.
  public static func tall(_ sizes: [CGSize], max limit: CGFloat = maxSide) -> [Page] {
    var groups: [[(index: Int, size: CGSize)]] = []
    var height: CGFloat = 0
    for (index, size) in sizes.enumerated() {
      let fitted = fit(size, limit, limit)
      if groups.isEmpty || height + fitted.height > limit {
        groups.append([])
        height = 0
      }
      groups[groups.count - 1].append((index, fitted))
      height += fitted.height
    }
    return groups.map { group in
      let width = group.map(\.size.width).max() ?? 0
      var y: CGFloat = 0
      let items = group.map { item in
        let frame = CGRect(
          origin: CGPoint(x: ((width - item.size.width) / 2).rounded(), y: y), size: item.size)
        y += item.size.height
        return (index: item.index, frame: frame)
      }
      return Page(size: CGSize(width: width, height: y), items: items)
    }
  }

  /// Rows of equal cells, shrunk as far as the limit needs.
  public static func grid(_ sizes: [CGSize], max limit: CGFloat = maxSide) -> [Page] {
    guard let widest = sizes.map(\.width).max(), let tallest = sizes.map(\.height).max() else {
      return []
    }
    let columns = Int(Double(sizes.count).squareRoot().rounded(.up))
    let rows = Int((Double(sizes.count) / Double(columns)).rounded(.up))
    let scale = min(1, limit / (CGFloat(columns) * widest), limit / (CGFloat(rows) * tallest))
    let cell = CGSize(
      width: (widest * scale).rounded(.down), height: (tallest * scale).rounded(.down))
    let items = sizes.enumerated().map { index, size in
      let fitted = fit(size, cell.width, cell.height)
      let origin = CGPoint(
        x: CGFloat(index % columns) * cell.width + ((cell.width - fitted.width) / 2).rounded(),
        y: CGFloat(index / columns) * cell.height + ((cell.height - fitted.height) / 2).rounded())
      return (index: index, frame: CGRect(origin: origin, size: fitted))
    }
    return [
      Page(
        size: CGSize(width: CGFloat(columns) * cell.width, height: CGFloat(rows) * cell.height),
        items: items)
    ]
  }
}
