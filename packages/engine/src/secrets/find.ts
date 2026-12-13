import { findInContext } from './context.ts';
import { joinSplitLines } from './join.ts';
import { findKeys } from './keys.ts';
import { findPersonal } from './personal.ts';
import { RULES } from './rules.generated.ts';
import { findByRules } from './rules.ts';
import type { Candidate, Finding } from './types.ts';

export type { Category, Finding } from './types.ts';

const HARMLESS =
  /test|example|dummy|sample|fake|x{8}|@example\.(?:com|org|net)$|^(?:127\.0\.0\.1|0\.0\.0\.0)$|^4111[ -]?1111[ -]?1111[ -]?1111$/i;

function findWords(text: string, words: string[]): Candidate[] {
  const lower = text.toLowerCase();
  const letter = /[\p{L}\p{N}_]/u;
  return words.flatMap((word) => {
    const needle = word.trim().toLowerCase();
    const found: Candidate[] = [];
    if (!needle) return found;
    for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, at + 1)) {
      const end = at + needle.length;
      if (letter.test(text[at - 1] ?? '') || letter.test(text[end] ?? '')) continue;
      found.push({ type: 'WORD', category: 'word', certainty: 'sure', start: at, end });
    }
    return found;
  });
}

// "user:password@host" also reads as an email address; the password is the finding.
function withoutFalseEmails(candidates: Candidate[]): Candidate[] {
  const passwords = candidates.filter((found) => found.type === 'PASSWORD');
  return candidates.filter(
    (found) =>
      found.type !== 'EMAIL' ||
      !passwords.some(
        (secret) =>
          found.start >= secret.start &&
          found.start < secret.end &&
          found.end > secret.end,
      ),
  );
}

// Of two findings on the same text, keep the longer, then the more certain.
function withoutOverlaps(candidates: Candidate[]): Candidate[] {
  const ranked = [...candidates].sort(
    (a, b) =>
      b.end - b.start - (a.end - a.start) ||
      Number(b.certainty === 'sure') - Number(a.certainty === 'sure'),
  );
  const taken: Candidate[] = [];
  for (const candidate of ranked) {
    // Kept in order of position, so only the neighbours can overlap.
    let low = 0;
    let high = taken.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((taken[middle]?.start ?? 0) < candidate.start) low = middle + 1;
      else high = middle;
    }
    const before = taken[low - 1];
    const after = taken[low];
    if (before && before.end > candidate.start) continue;
    if (after && after.start < candidate.end) continue;
    taken.splice(low, 0, candidate);
  }
  return taken;
}

export function findSecrets(
  input: string,
  options: { words?: string[] } = {},
): Finding[] {
  const joined = joinSplitLines(input);
  const inJoined = [
    ...findKeys(joined.text),
    ...findByRules(joined.text, RULES),
    ...findInContext(joined.text),
  ].map((found) => ({
    ...found,
    start: joined.original(found.start),
    end: joined.original(found.end - 1) + 1,
  }));
  const all = [
    ...inJoined,
    ...findPersonal(input),
    ...findWords(input, options.words ?? []),
  ];
  return withoutOverlaps(withoutFalseEmails(all)).map((found) => {
    const value = input.slice(found.start, found.end);
    return { ...found, value, likelyHarmless: HARMLESS.test(value) };
  });
}
