import { findSecrets, fingerprint, type SafePasteOptions } from '@carrylet/engine';
import type { Settings } from './settings.ts';

export const optionsFor = (settings: Settings): SafePasteOptions => ({
  tool: 'safePaste',
  personal: settings.personal ? 'mask' : 'highlight',
  words: settings.words,
  trusted: settings.trusted,
});

export interface Hit {
  type: string;
  /** Enough to recognise it by, and never the whole of it. */
  hint: string;
}

const hint = (value: string) => `${value.slice(0, Math.min(4, value.length >> 2))}…`;

/**
 * What would be hidden if this were pasted. It runs while the paste is waiting,
 * so it has to answer at once.
 */
export function hits(text: string, settings: Settings): Hit[] {
  const { trusted } = settings;
  return findSecrets(text, { words: settings.words })
    .filter(
      (found) =>
        found.certainty === 'sure' &&
        (found.category !== 'personal' || settings.personal) &&
        !(
          trusted.fingerprints.length > 0 &&
          trusted.fingerprints.includes(fingerprint(found.value, trusted.salt))
        ),
    )
    .map((found) => ({ type: found.type, hint: hint(found.value) }));
}
