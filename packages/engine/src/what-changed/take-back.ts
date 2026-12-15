import type { Change, EngineError } from '../contract.ts';
import { tooLarge } from '../limits.ts';
import { compareLines, linesOf } from './lines.ts';

const textOf = (text: string) =>
  linesOf(text.replace(/\r\n?/g, '\n')).map((line) => line.text);

/**
 * The line of the new version where a removed block belongs: just after the
 * nearest unchanged line above it.
 */
export function anchorFor(before: string, after: string, change: Change): number {
  const old = textOf(before);
  const line = linesOf(before).findIndex((each) => each.end > change.start);
  const target = line < 0 ? old.length : line;
  let shift = 0;
  for (const block of compareLines(old, textOf(after))) {
    if (block.from >= target) break;
    // The block holds the removed lines, so they go where its new lines begin.
    if (block.to > target) return block.newFrom;
    shift = block.newTo - block.to;
  }
  return target + shift;
}

/** Puts removed lines into the new version before the given line. */
export function takeBack(
  after: string,
  change: Change,
  at?: number,
): { text: string } | EngineError {
  const large = tooLarge(after);
  if (large) return large;
  const lines = linesOf(after);
  const line = Math.max(0, Math.min(at ?? lines.length, lines.length));
  const offset = lines[line]?.start ?? after.length;
  const head = after.slice(0, offset);
  const block = change.before.endsWith('\n') ? change.before : `${change.before}\n`;
  const gap = head && !head.endsWith('\n') ? '\n' : '';
  return { text: head + gap + block + after.slice(offset) };
}
