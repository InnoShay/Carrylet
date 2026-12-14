import { BlobReader, BlobWriter, ZipReader, ZipWriter } from '@zip.js/zip.js';
import { FileProblem } from './errors.ts';

export interface Entry {
  name: string;
  blob: Blob;
}

export interface Limits {
  files: number;
  bytes: number;
  /** How many times bigger than its packed size a large entry may be. */
  ratio: number;
  /** What counts as large. Plain logs pack very tightly, so small ones are let through. */
  large: number;
}

export const LIMITS: Limits = {
  files: 2000,
  bytes: 1024 ** 3,
  ratio: 200,
  large: 200 * 1024 ** 2,
};

/** With a password the entries are AES-256. The old ZipCrypto method is never used. */
export async function makeZip(
  entries: Entry[],
  password?: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const writer = new ZipWriter(new BlobWriter('application/zip'), {
    useWebWorkers: false,
    ...(password ? { password, encryptionStrength: 3, zipCrypto: false } : {}),
  });
  for (const { name, blob } of entries) {
    signal?.throwIfAborted();
    await writer.add(name, new BlobReader(blob), signal ? { signal } : {});
  }
  return writer.close();
}

/** True when any file inside needs a password, wherever it sits in the list. */
export async function hasPassword(archive: Blob): Promise<boolean> {
  const reader = new ZipReader(new BlobReader(archive), { useWebWorkers: false });
  try {
    return (await reader.getEntries()).some((entry) => entry.encrypted);
  } catch {
    // A damaged zip says so when it is opened.
    return false;
  } finally {
    await reader.close().catch(() => {});
  }
}

const OUTSIDE = 'This zip tries to write outside its folder, so it was refused.';

/** A path that would land outside the folder it is unpacked into. */
const escapes = (name: string): boolean =>
  /^(?:[\\/]|[A-Za-z]:)/.test(name) || name.split(/[\\/]/).includes('..');

export async function openZip(
  archive: Blob,
  password?: string,
  signal?: AbortSignal,
  limits: Limits = LIMITS,
): Promise<Entry[]> {
  const reader = new ZipReader(new BlobReader(archive), { useWebWorkers: false });
  try {
    const entries = (await reader.getEntries()).filter((entry) => !entry.directory);
    if (entries.length > limits.files)
      throw new FileProblem('This zip holds too many files.');
    let total = 0;
    for (const entry of entries) {
      if (escapes(entry.filename)) {
        throw new FileProblem(OUTSIDE);
      }
      total += entry.uncompressedSize;
      const swollen =
        entry.uncompressedSize > limits.large &&
        entry.uncompressedSize > entry.compressedSize * limits.ratio;
      if (total > limits.bytes || swollen) {
        throw new FileProblem('This zip unpacks into far too much, so it was refused.');
      }
    }
    const opened: Entry[] = [];
    for (const entry of entries) {
      signal?.throwIfAborted();
      if (entry.encrypted && !password)
        throw new FileProblem('This zip needs its password.');
      const blob = await entry.getData(new BlobWriter(), {
        useWebWorkers: false,
        checkSignature: true,
        ...(password ? { password } : {}),
        ...(signal ? { signal } : {}),
      });
      opened.push({ name: entry.filename, blob });
    }
    return opened;
  } catch (cause) {
    if (cause instanceof FileProblem || signal?.aborted) throw cause;
    const said = cause instanceof Error ? cause.message : '';
    // The reader refuses such names itself, before they reach the check above.
    if (/unsafe filename/i.test(said)) throw new FileProblem(OUTSIDE);
    throw new FileProblem(
      /password/i.test(said)
        ? 'That password is not right.'
        : 'This zip is damaged and could not be opened.',
    );
  } finally {
    await reader.close();
  }
}
