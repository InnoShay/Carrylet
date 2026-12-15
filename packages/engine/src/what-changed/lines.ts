import { diffArrays } from 'diff';

export interface Line {
  text: string;
  /** Where the line starts, and ends including its line break. */
  start: number;
  end: number;
}

export function linesOf(text: string): Line[] {
  const lines: Line[] = [];
  for (let start = 0; start < text.length; ) {
    const found = text.indexOf('\n', start);
    const end = found < 0 ? text.length : found + 1;
    lines.push({ text: text.slice(start, found < 0 ? end : found), start, end });
    start = end;
  }
  return lines;
}

/** A run of lines that differ: before[from, to) became after[newFrom, newTo). */
export interface Block {
  from: number;
  to: number;
  newFrom: number;
  newTo: number;
}

// Beyond this many differences the two are treated as wholly different, which
// keeps unrelated files from taking minutes.
const MAX_EDITS = 3000;

export function compareLines(before: string[], after: string[]): Block[] {
  if (before.length === after.length && before.every((line, i) => line === after[i]))
    return [];
  const parts = diffArrays(before, after, { maxEditLength: MAX_EDITS });
  if (!parts) return [{ from: 0, to: before.length, newFrom: 0, newTo: after.length }];
  const blocks: Block[] = [];
  let at = 0;
  let newAt = 0;
  let open: Block | undefined;
  for (const part of parts) {
    const count = part.value.length;
    if (!part.added && !part.removed) {
      at += count;
      newAt += count;
      open = undefined;
      continue;
    }
    if (!open) {
      open = { from: at, to: at, newFrom: newAt, newTo: newAt };
      blocks.push(open);
    }
    if (part.removed) {
      at += count;
      open.to = at;
    } else {
      newAt += count;
      open.newTo = newAt;
    }
  }
  return blocks;
}
