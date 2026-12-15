import AppKit
import CarryletCore
import Observation

/// First run: every step can be skipped.
@MainActor
@Observable
final class SetupModel {
  enum Step: Int, CaseIterable {
    case welcome, folder, thumbnail, tryShot, panel, drop, shortcuts, login, addons, counts, done
  }

  private(set) var step = Step.welcome
  /// Set by the app when the person does what a step asks.
  var sawShot = false
  var sawPanel = false
  var sawDrop = false
  var wantsPandoc = false
  var downloading = false
  var note = ""
  let settings: SettingsModel
  var onFinish: () -> Void = {}

  init(settings: SettingsModel) {
    self.settings = settings
  }

  /// Steps that would ask about something the person has no use for are left out.
  private var steps: [Step] {
    Step.allCases.filter {
      $0 != .tryShot && $0 != .thumbnail || settings.settings.screenshotFolder != nil
    }
  }

  var position: String { "\((steps.firstIndex(of: step) ?? 0) + 1) of \(steps.count)" }

  func next() {
    guard let index = steps.firstIndex(of: step), index + 1 < steps.count else { return finish() }
    step = steps[index + 1]
  }

  func back() {
    guard let index = steps.firstIndex(of: step), index > 0 else { return }
    step = steps[index - 1]
  }

  func restart() {
    step = .welcome
    sawShot = false
    sawPanel = false
    sawDrop = false
  }

  func finish() {
    settings.change { $0.setupDone = true }
    onFinish()
  }
}
