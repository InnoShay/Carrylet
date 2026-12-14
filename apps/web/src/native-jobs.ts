// The Mac app loads this out of sight, to do the file jobs that the web code already does.
import type { Kind } from '@carrylet/files/kinds';
import { runJob } from './tools/files/run.ts';
import type { Settings } from './tools/files/types.ts';

export interface JobSpec {
  id: string;
  files: { address: string; name: string; kind: Kind; locked: boolean }[];
  settings: Settings;
}

type Handler = { postMessage(message: number | 'ready'): unknown };
const tell = (message: number | 'ready') => {
  (
    globalThis as { webkit?: { messageHandlers?: { jobs?: Handler } } }
  ).webkit?.messageHandlers?.jobs?.postMessage(message);
};

let made: Blob[] = [];

async function run({ id, files, settings }: JobSpec) {
  const sources = await Promise.all(
    files.map(async ({ address, name, kind, locked }) => {
      const answer = await fetch(address);
      if (!answer.ok) throw new Error(`${name} could not be read.`);
      return { file: new File([await answer.blob()], name), kind, locked };
    }),
  );
  const outcome = await runJob(
    id,
    sources,
    settings,
    new AbortController().signal,
    tell,
  );
  made = outcome.outputs.map(({ blob }) => blob);
  return {
    outputs: outcome.outputs.map(({ name, blob }) => ({ name, size: blob.size })),
    notes: outcome.notes,
    clashes: outcome.clashes,
    print: outcome.print ?? null,
  };
}

/** Results go back a piece at a time, as text, so none has to be held twice. */
async function piece(index: number, offset: number, length: number) {
  const blob = made[index]?.slice(offset, offset + length);
  if (!blob) throw new Error('There is no such result.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(text);
}

Object.assign(globalThis, { carryletJobs: { run, piece } });
// The app waits for this; the page can finish loading before this code has run.
tell('ready');
