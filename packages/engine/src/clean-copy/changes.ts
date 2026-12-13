import { diffLines, diffWordsWithSpace } from 'diff';
import type { Change } from '../contract.ts';
import { HIDDEN } from './tidy.ts';

// Comparing gets much slower as text and differences grow, so long text is
// compared a paragraph at a time, and very large input is reported as one change.
const BY_WORD_LIMIT = 10_000;
const ONE_CHANGE_LIMIT = 1_000_000;

const PARAGRAPH_END = /(?<=\n\n)(?!\n)/;

function compare(
  before: string,
  after: string,
  offset: number,
  reason: string,
): Change[] {
  if (before === after) return [];
  const limit = { maxEditLength: 600 };
  const parts =
    before.length < BY_WORD_LIMIT
      ? diffWordsWithSpace(before, after, limit)
      : diffLines(before, after, limit);
  if (!parts) {
    const end = offset + before.length;
    return [
      { kind: 'altered', before, after, start: offset, end, reason, certain: true },
    ];
  }
  const changes: Change[] = [];
  let at = offset;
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
  return changes;
}

function byParagraph(before: string, after: string, reason: string): Change[] {
  const old = before.split(PARAGRAPH_END);
  const fresh = after.split(PARAGRAPH_END);
  // Paragraphs only line up when none was added or removed.
  if (old.length !== fresh.length) return compare(before, after, 0, reason);
  const changes: Change[] = [];
  let offset = 0;
  old.forEach((paragraph, i) => {
    for (const change of compare(paragraph, fresh[i] ?? '', offset, reason))
      changes.push(change);
    offset += paragraph.length;
  });
  return changes;
}

export function listChanges(before: string, after: string, reason: string): Change[] {
  if (before === after) return [];
  if (before.length > ONE_CHANGE_LIMIT) {
    return [
      {
        kind: 'altered',
        before,
        after,
        start: 0,
        end: before.length,
        reason,
        certain: true,
      },
    ];
  }
  return byParagraph(before, after, reason).map((change) =>
    change.before !== change.after && change.before.replace(HIDDEN, '') === change.after
      ? { ...change, reason: 'Hidden character removed.' }
      : change,
  );
}
