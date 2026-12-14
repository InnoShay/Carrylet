import Foundation
import Sparkle

/// Updates through Sparkle. A build without a signing key cannot be updated, so it offers nothing.
@MainActor
struct Updater {
  private let controller: SPUStandardUpdaterController

  init?(bundle: Bundle = .main) {
    let key = bundle.object(forInfoDictionaryKey: "SUPublicEDKey") as? String ?? ""
    guard !key.isEmpty else { return nil }
    controller = SPUStandardUpdaterController(
      startingUpdater: true, updaterDelegate: nil, userDriverDelegate: nil)
  }

  func check() {
    controller.checkForUpdates(nil)
  }
}
