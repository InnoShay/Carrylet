import type { Change, EngineError, Input, LogTrimOptions, Result } from '../contract.ts';
import { tooLarge } from '../limits.ts';
import {
  byProcess,
  cleanLines,
  inKnownShape,
  type Kind,
  kindOf,
  type Process,
  shapeOf,
} from './lines.ts';

const SHORT_LOG = 40;
const MOST_ERRORS = 50;
const number = (n: number) => n.toLocaleString('en-US');

/** Python puts the source line under each frame; it belongs to that frame. */
function keepSourceWithFrames(lines: string[], kinds: Kind[]): void {
  for (let i = 1; i < lines.length; i++) {
    const above = kinds[i - 1];
    const kind = kinds[i];
    if (!kind || !above?.frame || kind.frame || !/^\s{4}/.test(lines[i] ?? '')) continue;
    Object.assign(kind, {
      frame: true,
      error: false,
      warning: false,
      library: above.library,
    });
  }
}

/** The lines that matter, with what is around them. */
function chosen(
  kinds: Kind[],
  shapes: string[],
  size: 'short' | 'medium' | 'full',
  around: number,
) {
  const keep = new Uint8Array(kinds.length).fill(size === 'full' ? 1 : 0);
  const errors = new Map<string, number>();
  let first = -1;
  let last = -1;
  const mark = (at: number, reach: number) => {
    for (
      let i = Math.max(0, at - reach);
      i <= Math.min(kinds.length - 1, at + reach);
      i++
    )
      keep[i] = 1;
    // A stack belongs to its error, however long it is.
    for (let i = at + 1; i < kinds.length && (kinds[i]?.frame || kinds[i]?.cause); i++) {
      if (!kinds[i]?.library) keep[i] = 1;
    }
  };
  kinds.forEach((kind, i) => {
    if (kind.error) {
      if (first < 0) first = i;
      last = i;
      const shape = shapes[i] ?? '';
      if (!errors.has(shape) && errors.size < MOST_ERRORS) {
        errors.set(shape, i);
        mark(i, around);
      }
    }
    if (kind.cause) mark(i, around);
    if (size === 'medium' && kind.warning) mark(i, 0);
  });
  if (first >= 0) mark(first, around);
  if (last >= 0) mark(last, around);
  return { keep, errors: [...errors.values()], first, last };
}

/** What each line of one process is, and which of them matter. */
function read({ name, lines, at }: Process) {
  const kinds = lines.map(kindOf);
  keepSourceWithFrames(lines, kinds);
  const shapes = lines.map(shapeOf);
  const errors = chosen(kinds, shapes, 'full', 0).errors.map((i) => lines[i] ?? '');
  const first = kinds.findIndex((kind) => kind.error);
  return { name, lines, at, kinds, shapes, errors, first };
}

/** One process's lines with the rest folded away. */
function write(
  process: ReturnType<typeof read>,
  size: 'short' | 'medium' | 'full',
  around: number,
  found: boolean,
  place: { starts: number[]; end: number },
) {
  const { lines, at, kinds, shapes } = process;
  const { keep, first, last } = chosen(kinds, shapes, size, around);
  if (!found) {
    for (let i = 0; i < lines.length; i++)
      if (i < 20 || i >= lines.length - 20) keep[i] = 1;
  }
  const out: string[] = [];
  const changes: Change[] = [];
  const seen = new Map<string, { at: number; count: number }>();
  let repeats = 0;
  let frames = 0;
  let fold: { from: number; to: number; library: number } | undefined;
  const closeFold = () => {
    if (!fold) return;
    const { from, to, library } = fold;
    const count = to - from;
    // Saying a line was left out takes a line, so a single one is shown.
    if (count === 1 && library === 0) out.push(lines[from] ?? '');
    else {
      const what =
        library === count ? `${number(count)} library frames` : `${number(count)} lines`;
      const label = `[${what} folded]`;
      const start = place.starts[at[from] ?? 0] ?? 0;
      const end = place.starts[(at[to - 1] ?? 0) + 1] ?? place.end;
      out.push(label);
      changes.push({
        kind: 'removed',
        before: lines.slice(from, to).join('\n'),
        after: label,
        start,
        end,
        line: (at[from] ?? 0) + 1,
        reason: library === count ? 'Folded library frames.' : 'Folded lines.',
        certain: true,
      });
    }
    fold = undefined;
  };

  lines.forEach((line, i) => {
    const kind = kinds[i];
    const hidden = kind?.library && size !== 'full';
    if (hidden) frames++;
    if (!keep[i] || hidden) {
      if (hidden && fold && fold.library === 0) closeFold();
      if (!hidden && fold && fold.library > 0) closeFold();
      fold ??= { from: i, to: i, library: 0 };
      fold.to = i + 1;
      if (hidden) fold.library++;
      return;
    }
    closeFold();
    const key = shapes[i] ?? '';
    // The first and the last error are always shown in full.
    const whole = kind?.frame || kind?.cause || i === first || i === last;
    const earlier = line && !whole ? seen.get(key) : undefined;
    if (earlier) {
      earlier.count++;
      repeats++;
      return;
    }
    if (line && !kind?.frame) seen.set(key, { at: out.length, count: 1 });
    out.push(line);
  });
  closeFold();
  for (const { at, count } of seen.values())
    if (count > 1) out[at] = `${out[at]}  (×${number(count)})`;
  return { out, changes, repeats, frames };
}

export function logTrim(input: Input): Result | EngineError {
  const large = tooLarge(input.text);
  if (large) return large;
  const options: LogTrimOptions =
    input.options?.tool === 'logTrim' ? input.options : { tool: 'logTrim' };
  const size = options.size ?? 'medium';
  const around = Math.max(0, Math.min(options.context ?? (size === 'short' ? 2 : 5), 50));
  const question = options.question?.trim();
  const lead = question ? `${question}\n\n` : '';

  const lines = cleanLines(input.text);
  if (lines.at(-1) === '') lines.pop();
  if (lines.length <= SHORT_LOG && size !== 'full') {
    const text = lead + lines.join('\n');
    return {
      text,
      changes: [],
      warnings: ['This log is already short.'],
      stats: {
        before: lines.length,
        after: lines.length,
        tokens: Math.ceil(text.length / 4),
      },
    };
  }

  const processes = byProcess(lines).map(read);
  const found = processes.some((each) => each.first >= 0);
  // The same error from two processes is one error.
  const distinct = new Map<string, string>();
  for (const each of processes)
    for (const line of each.errors) distinct.set(shapeOf(line).trim(), line);
  const errors = [...distinct.values()];
  const warnings = errors.slice(0, 20).map((line) => line.trim().slice(0, 200));
  if (!found) warnings.push('No clear error. Kept the start and end.');
  if (!processes.some((each) => each.lines.some(inKnownShape)))
    warnings.push('Unknown format. Only repeats and error words were used.');

  // Start of each line in the input, to say where a fold sits.
  const starts = [0];
  for (let i = input.text.indexOf('\n'); i >= 0; i = input.text.indexOf('\n', i + 1))
    starts.push(i + 1);

  const out: string[] = [];
  const changes: Change[] = [];
  let repeats = 0;
  let frames = 0;
  for (const process of processes) {
    if (process.name) out.push(`[${process.name}]`);
    const done = write(process, size, around, found, { starts, end: input.text.length });
    for (const line of done.out) out.push(line);
    for (const change of done.changes) changes.push(change);
    repeats += done.repeats;
    frames += done.frames;
  }

  // Where processes interleave, a fold spans the others' lines too.
  changes.sort((a, b) => a.start - b.start);

  const header = `Trimmed from ${number(lines.length)} lines to ${number(out.length)}. ${number(repeats)} repeats folded, ${number(frames)} library frames folded. Ask for the full log if you need it.`;
  const text = `${lead}${header}\n${out.join('\n')}`;
  return {
    text,
    changes,
    warnings,
    stats: {
      before: lines.length,
      after: out.length,
      repeats,
      frames,
      errors: errors.length,
      tokens: Math.ceil(text.length / 4),
    },
  };
}
