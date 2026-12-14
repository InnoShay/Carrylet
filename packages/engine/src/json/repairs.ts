import { diffArrays } from 'diff';
import type { Change } from '../contract.ts';
import { type Token, tokens } from './tokens.ts';

const unquoted = (text: string) => text.replace(/^["'“‘`]/, '').replace(/["'”’`]$/, '');
const PYTHON: Record<string, string> = { True: 'true', False: 'false', None: 'null' };

function name(
  removed: Token[],
  added: string[],
  atEnd: boolean,
): { reason: string; certain: boolean } {
  const safe = (reason: string) => ({ reason, certain: true });
  const guess = (reason: string) => ({ reason, certain: false });
  const gone = removed.map((token) => token.text);
  if (
    atEnd &&
    (added.every((t) => t === '}' || t === ']' || t === 'null') ||
      removed.some((t) => t.open))
  ) {
    return guess('Cut-off ending closed.');
  }
  if (
    gone.length > 0 &&
    gone.every((t) => t.startsWith('//') || t.startsWith('/*') || t === '/') &&
    added.length === 0
  ) {
    return safe('Comment removed.');
  }
  if (gone.join('') === ',' && added.length === 0) return safe('Extra comma removed.');
  if (gone.length === 0 && added.join('') === ',') return safe('Missing comma added.');
  if (gone.length === 0 && added.join('') === ':') return safe('Missing colon added.');
  if (gone.length === 1 && added.length === 1) {
    const [from = '', to = ''] = [gone[0], added[0]];
    if (PYTHON[from] === to) return safe('Python value written as JSON.');
    if (to === 'null') return guess(`${from} changed to null.`);
    if (unquoted(from) === unquoted(to)) {
      // Putting quotes round a number changes what it is.
      return /^[-+.]?\d/.test(from) && to.startsWith('"')
        ? guess(`${from} written as text.`)
        : safe('Quotes fixed.');
    }
  }
  const short = (text: string) => (text.length > 40 ? `${text.slice(0, 37)}...` : text);
  return guess(
    `Changed ${short(gone.join(' ')) || 'nothing'} to ${short(added.join(' ')) || 'nothing'}.`,
  );
}

/** What the repair changed, found by comparing the two readings piece by piece. */
export function repairsBetween(before: string, after: string): Change[] | undefined {
  const old = tokens(before);
  const fresh = tokens(after);
  const parts = diffArrays(
    old.map((token) => token.text),
    fresh.map((token) => token.text),
    { maxEditLength: 1000 },
  );
  if (!parts) return undefined;
  const lineStarts = [0];
  for (let i = before.indexOf('\n'); i >= 0; i = before.indexOf('\n', i + 1))
    lineStarts.push(i + 1);
  const lineOf = (offset: number) => {
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if ((lineStarts[mid] ?? 0) <= offset) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };

  const changes: Change[] = [];
  let at = 0;
  let removed: Token[] = [];
  let added: string[] = [];
  const record = (gone: Token[], fresh: string[], atEnd: boolean) => {
    const last = gone.at(-1);
    const previous = old[at - removed.length - 1];
    const start = gone[0]?.at ?? (previous ? previous.at + previous.text.length : 0);
    const end = last ? last.at + last.text.length : start;
    changes.push({
      kind: gone.length === 0 ? 'added' : fresh.length === 0 ? 'removed' : 'altered',
      before: before.slice(start, end),
      after: fresh.join(''),
      start,
      end,
      line: lineOf(start),
      ...name(gone, fresh, atEnd),
    });
  };
  const flush = () => {
    if (removed.length === 0 && added.length === 0) return;
    const atEnd = at >= old.length;
    // A trailing comma beside another fix is named on its own.
    const comma =
      removed.length > 1 && removed.at(-1)?.text === ',' && added.at(-1) !== ','
        ? removed.at(-1)
        : undefined;
    record(comma ? removed.slice(0, -1) : removed, added, atEnd && !comma);
    if (comma) record([comma], [], false);
    removed = [];
    added = [];
  };
  for (const part of parts) {
    if (part.removed) {
      removed.push(...old.slice(at, at + part.value.length));
      at += part.value.length;
    } else if (part.added) added.push(...part.value);
    else {
      flush();
      at += part.value.length;
    }
  }
  flush();
  return changes;
}
