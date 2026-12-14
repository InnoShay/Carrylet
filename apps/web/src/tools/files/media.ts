import { FileProblem } from '@carrylet/files/errors';
import type { Can } from '@carrylet/files/offers';
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  canEncodeAudio,
  canEncodeVideo,
  Input,
  Mp3OutputFormat,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_LOW,
  QUALITY_MEDIUM,
  WavOutputFormat,
  WebMOutputFormat,
} from 'mediabunny';

export type MediaType = 'mp3' | 'wav' | 'm4a' | 'mp4' | 'webm';
export type Level = 'light' | 'balanced' | 'small';

const QUALITY = { light: QUALITY_HIGH, balanced: QUALITY_MEDIUM, small: QUALITY_LOW };

export const mediaSupport = async (): Promise<Can> => ({
  aac: await canEncodeAudio('aac'),
  mp4: await canEncodeVideo('avc'),
  webm: await canEncodeVideo('vp9'),
});

const FORMATS = {
  mp3: () => new Mp3OutputFormat(),
  wav: () => new WavOutputFormat(),
  m4a: () => new Mp4OutputFormat(),
  mp4: () => new Mp4OutputFormat(),
  webm: () => new WebMOutputFormat(),
};

export async function convertMedia(
  file: Blob,
  to: MediaType,
  level: Level,
  signal: AbortSignal,
  progress: (done: number) => void,
): Promise<Blob> {
  if (to === 'mp3' && !(await canEncodeAudio('mp3'))) {
    const { registerMp3Encoder } = await import('@mediabunny/mp3-encoder');
    registerMp3Encoder();
  }
  const sound = to === 'mp3' || to === 'wav' || to === 'm4a';
  const target = new BufferTarget();
  const output = new Output({ format: FORMATS[to](), target });
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const conversion = await Conversion.init({
      input,
      output,
      video: sound ? { discard: true } : { bitrate: QUALITY[level] },
      audio: to === 'wav' ? {} : { bitrate: QUALITY[level] },
      // Where and when something was recorded is not carried over.
      tags: {},
      showWarnings: false,
    });
    const lost = conversion.discardedTracks.filter(
      (each) => each.reason !== 'discarded_by_user',
    );
    if (!conversion.isValid || lost.length > 0) {
      throw new FileProblem(
        'This browser cannot read the sound or picture in this file.',
      );
    }
    conversion.onProgress = progress;
    const stop = () => void conversion.cancel();
    signal.addEventListener('abort', stop);
    try {
      signal.throwIfAborted();
      await conversion.execute();
    } finally {
      signal.removeEventListener('abort', stop);
    }
    signal.throwIfAborted();
    if (!target.buffer) throw new FileProblem('The new file could not be written.');
    return new Blob([target.buffer], { type: await output.getMimeType() });
  } catch (cause) {
    if (cause instanceof FileProblem || signal.aborted) throw cause;
    throw new FileProblem('This file could not be converted. It may be damaged.');
  } finally {
    input.dispose();
  }
}
