import type { Change, EngineError, Result, Vault } from '../contract.ts';
import { tooLarge } from '../limits.ts';

export interface Restored {
  result: Result;
  returned: string[];
  lost: string[];
  invented: string[];
}

// Chat replies often escape underscores and square brackets. A backslash before
// the brackets is only theirs if both brackets carry one; otherwise it is real text.
const NAME = '[A-Z](?:[A-Z0-9]|\\\\?_){0,60}';
const SHAPE = new RegExp(
  [
    `(?:\\\\\\[\\\\\\[|\\[\\[)(${NAME})\\\\?\\]\\\\?\\]`,
    `(?:\\\\\\[|\\[)(${NAME})\\\\?\\]`,
    `(?<![A-Za-z0-9_])(${NAME})(?![A-Za-z0-9_])`,
  ].join('|'),
  'g',
);
const NUMBERED = /_\d{1,9}$/;

export function restore(reply: string, vault: Vault): Restored | EngineError {
  const large = tooLarge(reply);
  if (large) return large;
  try {
    const values = new Map(vault.entries.map((entry) => [entry.standIn, entry.value]));
    const returned = new Set<string>();
    const invented = new Set<string>();
    const changes: Change[] = [];
    const text = reply.replace(SHAPE, (match: string, ...groups: unknown[]) => {
      const [double, single, bare] = groups as (string | undefined)[];
      const offset = groups[3] as number;
      const name = (double ?? single ?? bare ?? '').replaceAll('\\', '');
      const value = values.get(name);
      if (value === undefined) {
        if (double && NUMBERED.test(name)) invented.add(name);
        return match;
      }
      const change = {
        kind: 'altered' as const,
        before: match,
        after: value,
        start: offset,
        end: offset + match.length,
      };
      // A bare name may be ordinary text, so it is only offered.
      if (bare !== undefined) {
        changes.push({ ...change, reason: 'Possibly a stand-in.', certain: false });
        return match;
      }
      returned.add(name);
      changes.push({ ...change, reason: 'Real value put back.', certain: true });
      return value;
    });
    const offered = new Set(
      changes
        .filter((change) => !change.certain)
        .map((change) => change.before.replaceAll('\\', '')),
    );
    const lost = [...values.keys()].filter(
      (name) => !returned.has(name) && !offered.has(name),
    );
    const warnings =
      values.size === 0
        ? ['No saved values for this session. They may have expired.']
        : lost.map(
            (name) => `The reply no longer has ${name}. Check that part yourself.`,
          );
    return {
      result: {
        text,
        changes,
        warnings,
        stats: { returned: returned.size, lost: lost.length, invented: invented.size },
      },
      returned: [...returned],
      lost,
      invented: [...invented],
    };
  } catch (error) {
    return { error: 'INTERNAL', detail: error instanceof Error ? error.message : '' };
  }
}
