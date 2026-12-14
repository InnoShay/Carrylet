import Foundation

/// Runs one of the system's own programs. A secret only ever goes in on standard input.
enum Command {
  /// The same, with the internet shut off for the program and anything it starts.
  static func offline(_ program: String, _ arguments: [String]) async throws {
    let rules = "(version 1)(allow default)(deny network-outbound (remote ip))"
    try await run("/usr/bin/sandbox-exec", ["-p", rules, program] + arguments)
  }

  static func run(
    _ program: String, _ arguments: [String], input: Data? = nil, in folder: URL? = nil
  ) async throws {
    let process = Process()
    process.executableURL = URL(filePath: program)
    process.arguments = arguments
    if let folder { process.currentDirectoryURL = folder }
    process.standardOutput = FileHandle.nullDevice
    process.standardError = FileHandle.nullDevice
    let pipe = Pipe()
    process.standardInput = pipe

    let box = ProcessBox(process)
    do {
      try await withTaskCancellationHandler {
        try Task.checkCancellation()
        defer { box.finish() }
        try await withCheckedThrowingContinuation { (done: CheckedContinuation<Void, any Error>) in
          process.terminationHandler = { finished in
            if finished.terminationStatus == 0 {
              done.resume()
            } else {
              done.resume(throwing: FileFailure("This file could not be done."))
            }
          }
          do {
            try box.start()
            if let input { try? pipe.fileHandleForWriting.write(contentsOf: input) }
            try? pipe.fileHandleForWriting.close()
          } catch {
            process.terminationHandler = nil
            done.resume(throwing: error)
          }
        }
      } onCancel: {
        box.stop()
      }
    } catch {
      // A stopped program fails; what matters is that it was stopped.
      try Task.checkCancellation()
      throw error
    }
    try Task.checkCancellation()
  }
}

/// Holds a `Process` so that stopping and starting cannot cross: once stopped, it never starts.
private final class ProcessBox: @unchecked Sendable {
  private let process: Process
  private let lock = NSLock()
  private var stopped = false

  init(_ process: Process) { self.process = process }

  func start() throws {
    try lock.withLock {
      if stopped { throw CancellationError() }
      try process.run()
    }
  }

  func stop() {
    lock.withLock {
      stopped = true
      if process.isRunning { process.terminate() }
    }
  }

  func finish() {
    lock.withLock { stopped = true }
  }
}
