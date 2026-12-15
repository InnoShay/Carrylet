import AVFoundation
import Foundation

public enum Media {
  public enum Sound: Sendable {
    case wav, aiff, caf, flac
    case aac(bitRate: Int)

    func settings(rate: Double, channels: AVAudioChannelCount) -> [String: Any] {
      var settings: [String: Any] = [AVSampleRateKey: rate, AVNumberOfChannelsKey: Int(channels)]
      switch self {
      case .wav, .aiff, .caf:
        settings[AVFormatIDKey] = kAudioFormatLinearPCM
        settings[AVLinearPCMBitDepthKey] = 16
        settings[AVLinearPCMIsFloatKey] = false
        if case .aiff = self { settings[AVLinearPCMIsBigEndianKey] = true }
      case .flac:
        settings[AVFormatIDKey] = kAudioFormatFLAC
      case .aac(let bitRate):
        settings[AVFormatIDKey] = kAudioFormatMPEG4AAC
        settings[AVEncoderBitRateKey] = channels > 1 ? bitRate : bitRate / 2
      }
      return settings
    }
  }

  public static func sound(_ file: URL, as sound: Sound, to destination: URL) throws {
    let input = try AVAudioFile(forReading: file)
    let format = input.processingFormat
    let output = try AVAudioFile(
      forWriting: destination,
      settings: sound.settings(rate: format.sampleRate, channels: format.channelCount),
      commonFormat: format.commonFormat, interleaved: format.isInterleaved)
    guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 32_768) else {
      throw FileFailure("This sound could not be read.")
    }
    while input.framePosition < input.length {
      try Task.checkCancellation()
      try input.read(into: buffer)
      if buffer.frameLength == 0 { break }
      try output.write(from: buffer)
    }
  }

  /// Re-packs or re-encodes with one of Apple's presets, leaving out location and similar details.
  public static func export(
    _ file: URL, preset: String, type: AVFileType, to destination: URL
  ) async throws {
    let asset = AVURLAsset(url: file)
    guard let session = AVAssetExportSession(asset: asset, presetName: preset) else {
      throw FileFailure("This Mac cannot make that from this file.")
    }
    session.outputURL = destination
    session.outputFileType = type
    session.metadataItemFilter = .forSharing()
    let box = ExportBox(session)
    await withTaskCancellationHandler {
      await box.session.export()
    } onCancel: {
      box.session.cancelExport()
    }
    try Task.checkCancellation()
    guard session.status == .completed else {
      throw FileFailure("This Mac cannot make that from this file.")
    }
  }
}

/// Cancelling an export from another thread is allowed.
private final class ExportBox: @unchecked Sendable {
  let session: AVAssetExportSession
  init(_ session: AVAssetExportSession) { self.session = session }
}
