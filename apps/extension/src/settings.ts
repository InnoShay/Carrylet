import { z } from 'zod';

// The validator must not build code at run time: extensions forbid it.
z.config({ jitless: true });

const SCHEMA = z.object({
  personal: z.boolean().catch(true),
  /** True masks a paste straight away; false asks first. */
  auto: z.boolean().catch(false),
  words: z.array(z.string().max(200)).max(500).catch([]),
  trusted: z
    .object({ salt: z.string(), fingerprints: z.array(z.string()) })
    .catch({ salt: '', fingerprints: [] }),
  paused: z.array(z.string()).catch([]),
  extraSites: z.array(z.string()).catch([]),
});
export type Settings = z.infer<typeof SCHEMA>;

export const readSettings = (stored: unknown): Settings => SCHEMA.parse(stored ?? {});

export async function loadSettings(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get('settings');
  return readSettings(settings);
}

export async function saveSettings(change: Partial<Settings>): Promise<Settings> {
  const next = { ...(await loadSettings()), ...change };
  await chrome.storage.local.set({ settings: next });
  return next;
}
