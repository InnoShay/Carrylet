import type { Vault } from '@carrylet/engine';
import { read, session, write } from '../storage.ts';

// Real values live only in this tab, and are forgotten after an hour unused.
const KEY = 'carrylet.vault';
export const IDLE_LIMIT = 60 * 60 * 1000;

export const emptyVault = (): Vault => ({ entries: [], counters: {} });

export function loadVault(now = Date.now()): Vault {
  const saved = read(session, KEY) as { vault?: Vault; used?: number } | null;
  if (!saved?.vault || !saved.used || now - saved.used > IDLE_LIMIT) {
    write(session, KEY, null);
    return emptyVault();
  }
  return saved.vault;
}

export function saveVault(vault: Vault, now = Date.now()): void {
  write(session, KEY, vault.entries.length === 0 ? null : { vault, used: now });
}
