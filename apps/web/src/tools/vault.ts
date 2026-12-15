import type { Vault } from '@carrylet/engine';
import { read, session, write } from '../storage.ts';

// Real values live only in this tab, and are forgotten after an hour unused.
const KEY = 'carrylet.vault';
export const IDLE_LIMIT = 60 * 60 * 1000;

interface Saved {
  vault: Vault;
  /** When the person last did something with these values. */
  used: number;
}

/** The same vault with no values. The numbers stay, so none is handed out twice. */
export const emptied = (vault: Vault): Vault => ({
  entries: [],
  counters: vault.counters,
});

// Kept in memory too, for browsers that will not store anything.
let memory: Saved | undefined;

const saved = (): Saved | undefined =>
  memory ?? (read(session, KEY) as Saved | null) ?? undefined;

export function saveVault(vault: Vault, used = Date.now()): void {
  memory = { vault, used };
  write(session, KEY, memory);
}

/** The values as they stand. Any left unused too long are erased on the way. */
export function loadVault(now = Date.now()): Vault {
  const found = saved();
  if (!found?.vault) return { entries: [], counters: {} };
  if (found.vault.entries.length > 0 && now - found.used > IDLE_LIMIT) {
    saveVault(emptied(found.vault), now);
    return emptied(found.vault);
  }
  return found.vault;
}

/** Restarts the hour. */
export function touchVault(): void {
  const vault = loadVault();
  if (vault.entries.length > 0) saveVault(vault);
}
