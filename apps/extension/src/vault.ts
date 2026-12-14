import { mask, restore, type Vault } from '@carrylet/engine';
import { optionsFor } from './check.ts';
import type { Masked, Restored } from './messages.ts';
import type { Settings } from './settings.ts';

// Real values stay in the browser's memory-only store and leave it after an hour unused.
export const IDLE_LIMIT = 60 * 60 * 1000;

interface Saved {
  vault: Vault;
  used: number;
  masked: number;
}

const EMPTY: Saved = { vault: { entries: [], counters: {} }, used: 0, masked: 0 };

export async function loadSaved(now = Date.now()): Promise<Saved> {
  const { saved } = (await chrome.storage.session.get('saved')) as { saved?: Saved };
  if (!saved) return EMPTY;
  if (saved.vault.entries.length === 0 || now - saved.used <= IDLE_LIMIT) return saved;
  // The numbers are kept, so no stand-in is handed out twice.
  const emptied = { ...saved, vault: { entries: [], counters: saved.vault.counters } };
  await chrome.storage.session.set({ saved: emptied });
  return emptied;
}

// One at a time, so two pastes can never be given the same stand-in.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
}

export const maskText = (text: string, settings: Settings): Promise<Masked> =>
  inTurn(async () => {
    const saved = await loadSaved();
    const out = mask({ text, options: optionsFor(settings) }, saved.vault);
    if ('error' in out) throw new Error(out.detail);
    await chrome.storage.session.set({
      saved: {
        vault: out.vault,
        used: Date.now(),
        masked: saved.masked + out.result.changes.length,
      },
    });
    return { text: out.result.text };
  });

export const restoreText = (text: string): Promise<Restored> =>
  inTurn(async () => {
    const saved = await loadSaved();
    const out = restore(text, saved.vault);
    if ('error' in out) throw new Error(out.detail);
    if (out.returned.length > 0)
      await chrome.storage.session.set({ saved: { ...saved, used: Date.now() } });
    return { text: out.result.text, returned: out.returned.length };
  });
