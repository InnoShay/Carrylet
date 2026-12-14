import { findInContext } from './context.ts';
import { joinSplitLines } from './join.ts';
import { findKeys, findWrappedKeys } from './keys.ts';
import { findPersonal } from './personal.ts';
import { RULES } from './rules.generated.ts';
import { findByRules } from './rules.ts';
import type { Candidate, Finding } from './types.ts';

export type { Category, Finding } from './types.ts';

const HARMLESS =
  /(?<![a-z])(?:test|example|dummy|sample|fake)(?![a-z])|x{8}|@example\.(?:com|org|net)$|^(?:127\.0\.0\.1|0\.0\.0\.0)$|^4111[ -]?1111[ -]?1111[ -]?1111$/i;

// Matched on the original text, because lower-casing can change its length.
function findWords(text: string, words: string[]): Candidate[] {
  return words.flatMap((word) => {
    const needle = word.trim();
    if (!needle) return [];
    const escaped = needle.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`,
      'giu',
    );
    return Array.from(
      text.matchAll(pattern),
      (match): Candidate => ({
        type: 'WORD',
        category: 'word',
        certainty: 'sure',
        start: match.index,
        end: match.index + match[0].length,
      }),
    );
  });
}

// "user:password@host" also reads as an email address; the password is the finding.
function withoutFalseEmails(candidates: Candidate[]): Candidate[] {
  const passwords = candidates
    .filter((found) => found.type === 'PASSWORD')
    .sort((a, b) => a.start - b.start);
  // The furthest end of any password that starts at or before each one.
  let furthest = 0;
  const reach = passwords.map((found) => {
    furthest = Math.max(furthest, found.end);
    return furthest;
  });
  return candidates.filter((found) => {
    if (found.type !== 'EMAIL') return true;
    let low = 0;
    let high = passwords.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((passwords[middle]?.start ?? 0) <= found.start) low = middle + 1;
      else high = middle;
    }
    const end = reach[low - 1] ?? 0;
    return !(found.start < end && found.end > end);
  });
}

const rank = (found: Candidate) =>
  (found.certainty === 'sure' ? 1e9 : 0) + found.end - found.start;

/** Overlapping findings become one that covers them all, named after the strongest. */
function merged(candidates: Candidate[]): Candidate[] {
  const out: Candidate[] = [];
  let best = 0;
  for (const found of [...candidates].sort(
    (a, b) => a.start - b.start || b.end - a.end,
  )) {
    const last = out.at(-1);
    if (!last || found.start >= last.end) {
      out.push({ ...found });
      best = rank(found);
      continue;
    }
    const end = Math.max(last.end, found.end);
    if (rank(found) > best) {
      best = rank(found);
      Object.assign(last, found, { start: last.start });
    }
    last.end = end;
  }
  return out;
}

function withoutCovered(candidates: Candidate[], covered: Candidate[]): Candidate[] {
  let next = 0;
  return candidates.filter((found) => {
    while ((covered[next]?.end ?? Number.POSITIVE_INFINITY) <= found.start) next++;
    const other = covered[next];
    return !other || other.start >= found.end;
  });
}

export function findSecrets(
  input: string,
  options: { words?: string[]; masks?: (finding: Finding) => boolean } = {},
): Finding[] {
  const describe = (found: Candidate): Finding => {
    const value = input.slice(found.start, found.end);
    return { ...found, value, likelyHarmless: HARMLESS.test(value) };
  };
  const scan = (text: string) => [
    ...findKeys(text),
    ...findByRules(text, RULES),
    ...findInContext(text),
  ];
  const joined = joinSplitLines(input);
  const inJoined =
    joined.text === input
      ? []
      : scan(joined.text).map((found) => ({
          ...found,
          start: joined.original(found.start),
          end: joined.original(found.end - 1) + 1,
        }));
  // Both readings count, so joining lines can never hide what was plain before.
  const all = withoutFalseEmails([
    ...scan(input),
    ...inJoined,
    ...findWrappedKeys(input),
    ...findPersonal(input),
    ...findWords(input, options.words ?? []),
  ]);
  // What will be masked is settled first, so a finding that is only shown can never hide it.
  const masks = options.masks ?? ((finding) => finding.certainty === 'sure');
  const hidden: Candidate[] = [];
  const shown: Candidate[] = [];
  for (const found of all) (masks(describe(found)) ? hidden : shown).push(found);
  const taken = merged(hidden);
  return [...taken, ...withoutCovered(merged(shown), taken)]
    .sort((a, b) => a.start - b.start)
    .map(describe);
}
