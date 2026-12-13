import { diffLines, diffWordsWithSpace } from 'diff';
import type { Change } from '../contract.ts';
import { HIDDEN } from './tidy.ts';

// Word by word comparison slows badly on large text, so big input is compared by line.
const BY_WORD_LIMIT = 100_000;

export function listChanges(before: string, after: string, reason: string): Change[] {
  if (before === after) return [];
  const parts =
    (before.length < BY_WORD_LIMIT
      ? diffWordsWithSpace(before, after, { maxEditLength: 4000 })
      : diffLines(before, after, { maxEditLength: 4000 })) ?? [];
  const whole: Change = {
    kind: 'altered',
    before,
    after,
    start: 0,
    end: before.length,
    reason,
    certain: true,
  };
  if (parts.length === 0) return [whole];
  const changes: Change[] = [];
  let at = 0;
  let open: Change | undefined;
  for (const part of parts) {
    if (!part.added && !part.removed) {
      at += part.value.length;
      open = undefined;
      continue;
    }
    if (!open) {
      open = {
        kind: 'added',
        before: '',
        after: '',
        start: at,
        end: at,
        reason,
        certain: true,
      };
      changes.push(open);
    }
    if (part.removed) {
      open.before += part.value;
      at += part.value.length;
      open.end = at;
    } else {
      open.after += part.value;
    }
    open.kind = !open.before ? 'added' : !open.after ? 'removed' : 'altered';
  }
  return changes.map((change) =>
    change.before.replace(HIDDEN, '') === change.after && change.before !== change.after
      ? { ...change, reason: 'Hidden character removed.' }
      : change,
  );
}
