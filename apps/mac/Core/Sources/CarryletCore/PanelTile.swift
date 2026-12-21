import Foundation

/// What a dragged file can be dropped on.
public enum PanelTile: Hashable, Sendable {
  case shelf
  case tool(Tool)
  case job(FileJob)
  /// A zip with no password: the unlock job, under a plainer name.
  case unzip

  public var name: String {
    switch self {
    case .shelf: "Shelf"
    case .tool(let tool): tool.name
    case .job(let job): job.title
    case .unzip: "Unzip"
    }
  }

  public var symbol: String {
    switch self {
    case .shelf: "square.stack"
    case .tool(let tool): tool.symbol
    case .job(.convert): "arrow.triangle.2.circlepath"
    case .job(.compress): "arrow.down.right.and.arrow.up.left"
    case .job(.merge): "square.on.square"
    case .job(.lock): "lock"
    case .job(.unlock): "lock.open"
    case .unzip: "doc.zipper"
    }
  }

  public var job: FileJob? {
    switch self {
    case .job(let job): job
    case .unzip: .unlock
    case .shelf, .tool: nil
    }
  }

  /// Only what can really take these files.
  public static func tiles(
    for files: [PickedFile], order: [FileJob] = FileJob.allCases, python: Bool = false
  ) -> [PanelTile] {
    guard let first = files.first else { return [] }
    if files.contains(where: \.locked) {
      return FileAction.offers(.unlock, for: files).isEmpty ? [] : [.job(.unlock)]
    }
    if files.count == 1, first.kind == .zip { return [.unzip, .job(.lock)] }
    if files.count == 1, first.kind == .dmg { return [.job(.unlock), .job(.lock)] }
    let jobs = order.filter { $0 != .unlock && !FileAction.offers($0, for: files, python: python).isEmpty }
      .map(PanelTile.job)
    if files.allSatisfy({ DroppedFile.isPicture($0.url) }) { return [.shelf] + jobs }
    // The text tools take one file at a time.
    let tools = files.count == 1 ? DroppedFile.tools(for: first.url).map(PanelTile.tool) : []
    if first.kind == .json || first.url.pathExtension.lowercased() == "log" {
      return Array(tools.prefix(1)) + jobs + [.shelf]
    }
    return jobs + tools.prefix(2) + [.shelf]
  }
}
