import { describe, expect, it } from 'vitest';
import { formatOf, type Kind } from '../src/kinds.ts';
import { JOBS, type Job, offersFor } from '../src/offers.ts';

const CAN = { aac: true, mp4: true, webm: true };
const ids = (job: Job, kinds: Kind[], can = CAN) =>
  offersFor(
    job,
    kinds.map((kind) => ({ kind })),
    can,
  ).map((offer) => offer.id);

describe('what can be done', () => {
  it('offers only what every file can become', () => {
    expect(ids('convert', ['png'])).toContain('to-jpg');
    expect(ids('convert', ['png'])).not.toContain('to-png');
    // Each still has something to gain, so a mixed pile keeps both.
    expect(ids('convert', ['png', 'jpg'])).toEqual([
      'to-png',
      'to-jpg',
      'to-webp',
      'to-avif',
      'to-pdf',
    ]);
    expect(ids('convert', ['png', 'json'])).toEqual([]);
    expect(ids('convert', ['other'])).toEqual([]);
  });

  it('leaves out what the browser cannot encode', () => {
    const none = { aac: false, mp4: false, webm: false };
    expect(ids('convert', ['video'], none)).toEqual(['to-mp3', 'to-wav']);
    expect(ids('compress', ['video'], none)).toEqual(['zip']);
  });

  it('puts what most people want first', () => {
    expect(ids('compress', ['jpg'])).toEqual(['shrink-picture', 'zip']);
    expect(ids('compress', ['pdf'])[0]).toBe('pdf-tidy');
    expect(ids('compress', ['pdf']).at(-1)).toBe('zip');
    expect(ids('lock', ['png'])).toEqual(['lock-zip']);
  });

  it('does not offer what every file already is', () => {
    const to = (...files: Parameters<typeof offersFor>[1]) =>
      offersFor('convert', files, CAN).map((offer) => offer.id);
    const sound = (format: string) => ({ kind: 'audio' as const, format });
    expect(to(sound('wav'))).toEqual(['to-mp3', 'to-m4a']);
    expect(to(sound('m4a'))).toEqual(['to-mp3', 'to-wav']);
    expect(to(sound('wav'), sound('mp3'))).toEqual(['to-mp3', 'to-wav', 'to-m4a']);
    expect(to({ kind: 'webp' })).toContain('to-png');
  });

  it('goes by what is in the file, not what it is called', () => {
    const riff = new TextEncoder().encode('RIFF\0\0\0\0WAVEfmt ');
    expect(formatOf('audio', 'song.mp3', riff)).toBe('wav');
    expect(formatOf('webp', 'image.png', riff)).toBe('webp');
    expect(formatOf('audio', 'song.MP3', new Uint8Array([0xff, 0xfb]))).toBe('mp3');
  });

  it('matches merging to the kinds', () => {
    expect(ids('merge', ['pdf'])).toEqual([]);
    expect(ids('merge', ['pdf', 'pdf'])).toEqual(['merge-pdf']);
    expect(ids('merge', ['png', 'jpg'])).toEqual(['merge-pictures-pdf', 'merge-tall']);
    expect(ids('merge', ['pdf', 'png', 'markdown'])).toEqual(['merge-mixed']);
    expect(ids('merge', ['csv', 'csv'])).toEqual(['merge-csv']);
    expect(ids('merge', ['docx', 'docx'])).toEqual([]);
  });

  it('unlocks before anything else', () => {
    const locked = [{ kind: 'pdf' as const, locked: true }];
    expect(offersFor('unlock', locked, CAN).map((offer) => offer.id)).toEqual([
      'unlock-pdf',
    ]);
    expect(offersFor('convert', locked, CAN)).toEqual([]);
    expect(offersFor('lock', locked, CAN)).toEqual([]);
    expect(ids('unlock', ['pdf'])).toEqual([]);
    expect(ids('lock', ['pdf'])).toEqual(['lock-pdf', 'lock-zip']);
    for (const job of JOBS) expect(ids(job, [])).toEqual([]);
  });
});
