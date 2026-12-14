import type { Destination } from '@carrylet/engine';
import { z } from 'zod';
import { COUNTS_KEY } from './counting.ts';
import { local, read, session, write } from './storage.ts';
import { applyTheme } from './theme.ts';
import { SHELF_DATABASE } from './tools/shelf/store.ts';
import { savedWords, splitWords, WORDS_KEY } from './words.ts';

export const DESTINATIONS = [
  'whatsapp',
  'slack',
  'linkedin',
  'email',
  'docs',
  'github',
  'plain',
] as const satisfies readonly Destination[];

z.config({ jitless: true });

// The same file shape is used on every surface. Real values and fingerprints are never in it.
const SCHEMA = z.object({
  version: z.literal(1),
  destination: z.enum(DESTINATIONS),
  maskWords: z.array(z.string().max(200)).max(500),
  countsEnabled: z.boolean(),
  theme: z.enum(['system', 'light', 'dark']),
  cursor: z.boolean(),
});
export type Settings = z.infer<typeof SCHEMA>;

export function loadSettings(): Settings {
  const destination = read(local, 'carrylet.destination');
  const theme = read(local, 'carrylet.theme');
  return {
    version: 1,
    destination: DESTINATIONS.find((each) => each === destination) ?? 'whatsapp',
    maskWords: splitWords(savedWords()),
    countsEnabled: read(local, COUNTS_KEY) !== false,
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
    cursor: read(local, 'carrylet.cursor') !== false,
  };
}

export function saveSettings(settings: Settings): void {
  write(local, 'carrylet.destination', settings.destination);
  write(local, WORDS_KEY, settings.maskWords.join(', '));
  write(local, COUNTS_KEY, settings.countsEnabled);
  write(local, 'carrylet.theme', settings.theme === 'system' ? null : settings.theme);
  write(local, 'carrylet.cursor', settings.cursor);
  applyTheme();
}

export function parseSettings(text: string): Settings | undefined {
  try {
    return SCHEMA.parse(JSON.parse(text));
  } catch {
    return undefined;
  }
}

/** Forgets everything this site saved in the browser. */
export function clearEverything(): void {
  for (const store of [local, session]) {
    try {
      for (const key of Object.keys(store())) {
        if (key.startsWith('carrylet.')) store().removeItem(key);
      }
    } catch {
      // A blocked store holds nothing to forget.
    }
  }
  // Screenshot sets the person chose to keep.
  globalThis.indexedDB?.deleteDatabase(SHELF_DATABASE);
  applyTheme();
}
