import AVFoundation
import Foundation

public enum Media {
  public enum Sound: Sendable {
    case wav, aiff, caf, flac
    case aac(bitRate: Int)

    func settings(for source: AVAudioFile) -> [String: Any] {
      let format = source.processingFormat
      let channels = format.channelCount
      var settings: [String: Any] = [
        AVSampleRateKey: format.sampleRate, AVNumberOfChannelsKey: Int(channels),
      ]
      // What the original holds is kept: 24-bit stays 24-bit.
      let original = source.fileFormat.settings
      let bits = original[AVLinearPCMBitDepthKey] as? Int ?? 0
      switch self {
      case .wav, .aiff, .caf:
        settings[AVFormatIDKey] = kAudioFormatLinearPCM
        settings[AVLinearPCMBitDepthKey] = [16, 24, 32].contains(bits) ? bits : 16
        settings[AVLinearPCMIsFloatKey] = original[AVLinearPCMIsFloatKey] as? Bool ?? false
        if case .aiff = self {
          settings[AVLinearPCMIsBigEndianKey] = true
          settings[AVLinearPCMIsFloatKey] = false
        }
      case .flac:
        settings[AVFormatIDKey] = kAudioFormatFLAC
        if bits > 16 { settings[AVEncoderBitDepthHintKey] = 24 }
      case .aac(let bitRate):
        // AAC stops at 48 kHz, and each rate takes only some bit rates.
        let rate = min(format.sampleRate, 48_000)
        settings[AVSampleRateKey] = rate
        settings[AVFormatIDKey] = kAudioFormatMPEG4AAC
        settings[AVEncoderBitRateKey] = Self.nearest(
          channels > 1 ? bitRate : bitRate / 2, from: format, rate: rate)
      }
      return settings
    }

    /// The highest bit rate the encoder takes that is not above the one asked for.
    private static func nearest(_ wanted: Int, from format: AVAudioFormat, rate: Double) -> Int {
      let target: [String: Any] = [
        AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: rate,
        AVNumberOfChannelsKey: Int(format.channelCount),
      ]
      guard let aac = AVAudioFormat(settings: target),
        let converter = AVAudioConverter(from: format, to: aac),
        let allowed = converter.applicableEncodeBitRates?.map(\.intValue), let lowest = allowed.min()
      else { return wanted }
      return allowed.filter { $0 <= wanted }.max() ?? lowest
    }
  }

  public static func sound(_ file: URL, as sound: Sound, to destination: URL) throws {
    let input = try AVAudioFile(forReading: file)
    let format = input.processingFormat
    let output = try AVAudioFile(
      forWriting: destination, settings: sound.settings(for: input),
      commonFormat: format.commonFormat, interleaved: format.isInterleaved)
    let target = output.processingFormat
    guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 32_768) else {
      throw FileFailure("This sound could not be read.")
    }
    if target.sampleRate == format.sampleRate {
      while input.framePosition < input.length {
        try Task.checkCancellation()
        try input.read(into: buffer)
        if buffer.frameLength == 0 { break }
        try output.write(from: buffer)
      }
      return
    }
    try resample(input, into: output, through: buffer)
  }

  private static func resample(
    _ input: AVAudioFile, into output: AVAudioFile, through buffer: AVAudioPCMBuffer
  ) throws {
    let target = output.processingFormat
    guard let converter = AVAudioConverter(from: input.processingFormat, to: target),
      let made = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: 32_768)
    else { throw FileFailure("This sound could not be read.") }
    // The converter asks for more on this same thread, while `convert` runs.
    nonisolated(unsafe) let source = input
    nonisolated(unsafe) let feed = buffer
    while true {
      try Task.checkCancellation()
      var failure: NSError?
      let status = converter.convert(to: made, error: &failure) { _, state in
        if source.framePosition >= source.length || (try? source.read(into: feed)) == nil
          || feed.frameLength == 0
        {
          state.pointee = .endOfStream
          return nil
        }
        state.pointee = .haveData
        return feed
      }
      if status == .error { throw FileFailure("This sound could not be read.") }
      if made.frameLength > 0 { try output.write(from: made) }
      if status != .haveData { break }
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
