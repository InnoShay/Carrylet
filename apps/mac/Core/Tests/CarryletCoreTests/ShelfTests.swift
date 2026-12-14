import CoreGraphics
import Foundation
import Testing

@testable import CarryletCore

private func folder() throws -> URL {
  let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
  try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  return folder
}

private func write(_ name: String, in folder: URL, screenshot: Bool, bytes: Int = 4) throws -> URL {
  let file = folder.appendingPathComponent(name)
  try Data(count: bytes).write(to: file)
  if screenshot {
    let value: [UInt8] = [1]
    #expect(setxattr(file.path, ScreenshotScanner.mark, value, 1, 0, 0) == 0)
  }
  return file
}

@Test func findsOnlyNewScreenshotsAndLosesNone() throws {
  let place = try folder()
  _ = try write("old.png", in: place, screenshot: true)
  var scanner = try ScreenshotScanner(folder: place)
  #expect(try scanner.newShots().isEmpty)
  for index in 0..<50 {
    _ = try write(String(format: "shot %02d.png", index), in: place, screenshot: true)
  }
  _ = try write("download.png", in: place, screenshot: false)
  _ = try write("note.txt", in: place, screenshot: true)
  #expect(try scanner.newShots().count == 50)
  #expect(try scanner.newShots().isEmpty)
}

@Test func waitsForAFileThatIsStillBeingWritten() throws {
  let place = try folder()
  var scanner = try ScreenshotScanner(folder: place)
  let file = try write("a.png", in: place, screenshot: true, bytes: 0)
  #expect(try scanner.newShots().isEmpty)
  try Data(count: 8).write(to: file)
  _ = setxattr(file.path, ScreenshotScanner.mark, [UInt8(1)], 1, 0, 0)
  #expect(try scanner.newShots().map(\.lastPathComponent) == ["a.png"])
}

@Test func collectsASetAndDropsAnEmptyOne() {
  var shelf = Shelf()
  shelf.startCollecting(named: "Login bug")
  #expect(shelf.finishCollecting() == nil)
  #expect(shelf.sets.isEmpty)
  shelf.add(URL(fileURLWithPath: "/before.png"))
  shelf.startCollecting(named: "Login bug")
  for index in 1...12 { shelf.add(URL(fileURLWithPath: "/\(index).png")) }
  shelf.add(URL(fileURLWithPath: "/12.png"))
  let set = shelf.finishCollecting()
  #expect(set?.shots.count == 12)
  #expect(shelf.recent.count == 10)
  #expect(shelf.recent.first?.path == "/12.png")
  #expect(shelf.collecting == nil)
}

@Test func listsAFileOnceHoweverItsFolderIsSpelled() throws {
  let place = try folder()
  let file = try write("a.png", in: place, screenshot: true)
  var shelf = Shelf()
  shelf.add(file)
  shelf.add(URL(fileURLWithPath: "/private" + file.resolvingSymlinksInPath().path))
  #expect(shelf.recent.count == 1)
}

@Test func reordersMovesAndRemovesShots() {
  var shelf = Shelf()
  shelf.startCollecting(named: "a")
  for name in ["1", "2", "3"] { shelf.add(URL(fileURLWithPath: "/\(name)")) }
  let first = shelf.finishCollecting()!
  shelf.startCollecting(named: "b")
  shelf.add(URL(fileURLWithPath: "/4"))
  let second = shelf.finishCollecting()!
  func paths(_ set: UUID) -> [String] { shelf.sets[shelf.index(of: set)!].shots.map(\.path) }
  shelf.move(first.shots[2].id, before: first.shots[0].id, in: first.id)
  #expect(paths(first.id) == ["/3", "/1", "/2"])
  shelf.move(first.shots[2].id, before: nil, in: first.id)
  #expect(paths(first.id) == ["/1", "/2", "/3"])
  shelf.move(first.shots[0].id, from: first.id, to: second.id)
  #expect(paths(second.id) == ["/4", "/1"])
  shelf.removeShots([first.shots[1].id], from: first.id)
  #expect(paths(first.id) == ["/3"])
  shelf.remove(set: second.id)
  #expect(shelf.sets.map(\.name) == ["a"])
}

@Test func addsRecentShotsToAnEarlierSetAndFindsOldOnes() {
  var shelf = Shelf()
  shelf.startCollecting(named: "old")
  shelf.add(URL(fileURLWithPath: "/1"), at: Date(timeIntervalSince1970: 0))
  let set = shelf.finishCollecting()!
  shelf.add(URL(fileURLWithPath: "/2"), at: Date(timeIntervalSince1970: 0), keeping: 1)
  #expect(shelf.recent.map(\.path) == ["/2"])
  shelf.addRecent([shelf.recent[0].id], to: set.id)
  shelf.addRecent([shelf.recent[0].id], to: set.id)
  #expect(shelf.sets[0].shots.map(\.path) == ["/1", "/2"])
  let now = Date(timeIntervalSince1970: 100)
  #expect(shelf.oldSets(before: now).map(\.name) == ["old"])
  shelf.sets[0].pinned = true
  #expect(shelf.oldSets(before: now).isEmpty)
}

@Test func keepsTheShelfAndSetsAsideOneItCannotRead() throws {
  let store = ShelfStore(file: try folder().appendingPathComponent("shelf.json"))
  var shelf = Shelf()
  shelf.add(URL(fileURLWithPath: "/a.png"))
  try store.save(shelf)
  #expect(store.load() == shelf)
  try Data("{".utf8).write(to: store.file)
  #expect(store.load() == Shelf())
  #expect(
    FileManager.default.fileExists(atPath: store.file.appendingPathExtension("unreadable").path))
}

@Test func namesAndLaysOutLikeTheWeb() {
  #expect(ShelfRules.fileName("Login bug!", 0, "png") == "login-bug-01.png")
  #expect(ShelfRules.fileName("../..", 11, "png") == "screenshot-12.png")
  let date = Date(timeIntervalSince1970: 0)
  #expect(
    ShelfRules.suggestedName(app: "Safari", at: date, zone: TimeZone(identifier: "UTC")!)
      == "Safari 1 Jan 00.00")
  var shot = Shot(file: URL(fileURLWithPath: "/a"))
  shot.caption = " one "
  #expect(ShelfRules.captions([Shot(file: shot.file), shot]) == "2. one")
  let tall = ShelfRules.tall(Array(repeating: CGSize(width: 10, height: 7000), count: 5))
  #expect(tall.map(\.size.height) == [14000, 14000, 7000])
  let grid = ShelfRules.grid(Array(repeating: CGSize(width: 100, height: 50), count: 5))
  #expect(grid.first?.size == CGSize(width: 300, height: 100))
  #expect(grid.first?.items[3].frame == CGRect(x: 0, y: 50, width: 100, height: 50))
  #expect(ShelfRules.tall([]).isEmpty && ShelfRules.grid([]).isEmpty)
}
