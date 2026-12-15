import { jsonrepair } from 'jsonrepair';
import type { Change, EngineError, FixJsonOptions, Input, Result } from '../contract.ts';
import { tooLarge } from '../limits.ts';
import { findJsonBlocks } from './blocks.ts';
import { type Node, readJson, repeatedKeys, writeJson } from './read.ts';
import { repairsBetween } from './repairs.ts';
import { innerQuote, tokens, unclosed, withNulls } from './tokens.ts';

export { findJsonBlocks };

const NOT_JSON = 'This does not look like JSON.';
const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;
const nothing = (warning: string): Result => ({
  text: '',
  changes: [],
  warnings: [warning],
  stats: {},
});

/** Several lines that are each a whole value. */
function asLines(text: string): string | undefined {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2 || !lines.every((line) => /^[{[]/.test(line) && readJson(line)))
    return undefined;
  return `[\n${lines.join(',\n')}\n]`;
}

/** Removes the item that was still being written when the text was cut off. */
function dropUnfinished(root: Node, open: string[]): void {
  let list = -1;
  for (let i = open.length - 1; i >= 0 && list < 0; i--) if (open[i] === '[') list = i;
  const target = list >= 0 ? list : open.length - 1;
  let node: Node | undefined = root;
  for (let depth = 0; depth < target && node; depth++) {
    node =
      node.kind === 'list'
        ? node.items.at(-1)
        : node.kind === 'object'
          ? node.entries.at(-1)?.[1]
          : undefined;
  }
  if (node?.kind === 'list') node.items.pop();
  if (node?.kind === 'object') node.entries.pop();
}

function choose(source: string, offset: number, at: number, escaped: string): Result {
  const line = source.slice(0, at).split('\n').length;
  const reading = (after: string, reason: string): Change => ({
    kind: 'altered',
    before: source,
    after,
    start: offset,
    end: offset + source.length,
    line,
    reason,
    certain: false,
  });
  return {
    text: '',
    changes: [
      reading(escaped, 'The quote marks are part of the text.'),
      reading(source, 'The text ends at the quote mark.'),
    ],
    warnings: [`Stopped at line ${line}: two readings are possible. Pick one.`],
    stats: {},
  };
}

export function fixJson(input: Input): Result | EngineError {
  const large = tooLarge(input.text);
  if (large) return large;
  const options: FixJsonOptions =
    input.options?.tool === 'fixJson' ? input.options : { tool: 'fixJson' };
  const indent = options.indent ?? 2;
  try {
    const whole = input.text.trim();
    if (!whole) return nothing(NOT_JSON);
    const strict = readJson(whole);
    const lines = strict ? undefined : asLines(whole);
    const blocks = strict || lines ? [] : findJsonBlocks(input.text);
    const block = blocks[options.block ?? 0] ?? blocks[0];
    if (!strict && !lines && !block) return nothing(NOT_JSON);

    let source = strict || lines ? whole : (block?.text ?? '');
    const offset = strict || lines ? input.text.indexOf(whole) : (block?.start ?? 0);
    let tree = strict ?? readJson(lines ?? source);
    let changes: Change[] = [];
    let cutOff = false;
    const warnings: string[] = [];

    if (lines) {
      const joined: Change = {
        kind: 'altered',
        before: source,
        after: lines,
        start: offset,
        end: offset + source.length,
        line: 1,
        reason: 'Lines joined into one list.',
        certain: true,
      };
      changes = [joined];
    } else if (!tree) {
      const quote = innerQuote(source);
      if (quote && !options.reading)
        return choose(source, offset, quote.at, quote.escaped);
      if (quote && options.reading === 'inside') source = quote.escaped;
      const list = tokens(source);
      const open = unclosed(list);
      cutOff = open.length > 0 || list.at(-1)?.open === true;
      const repaired = jsonrepair(withNulls(source));
      tree = readJson(repaired);
      if (!tree) return nothing(NOT_JSON);
      const found = repairsBetween(source, repaired);
      if (!found) warnings.push('Too many repairs to list one by one. Check the result.');
      changes = (found ?? []).map((change) => ({
        ...change,
        start: change.start + offset,
        end: change.end + offset,
      }));
      if (cutOff && options.dropLast) dropUnfinished(tree, open);
    }
    if (!tree) return nothing(NOT_JSON);

    const safe = changes.filter((change) => change.certain).length;
    const guesses = changes.length - safe;
    const summary =
      changes.length === 0 && warnings.length === 0
        ? 'Valid JSON. Formatted, data unchanged.'
        : `Repaired: ${count(safe, 'safe fix', 'safe fixes')}, ${count(guesses, 'guess', 'guesses')}.${
            guesses === 1 ? ' Check the guess.' : guesses > 1 ? ' Check the guesses.' : ''
          }`;
    warnings.unshift(summary);
    if (cutOff) warnings.push('The input was cut off. Check the last item.');
    for (const key of repeatedKeys(tree).slice(0, 5)) {
      warnings.push(`The key "${key}" appears twice in one object. Both are kept.`);
    }
    if (blocks.length > 1) warnings.push(`${blocks.length} JSON blocks found.`);
    return {
      text: writeJson(tree, indent, options.sortKeys),
      changes,
      warnings,
      stats: { safe, guesses, blocks: Math.max(1, blocks.length) },
    };
  } catch (error) {
    // The repair library gives up with an error on text it cannot make sense of.
    if (error instanceof Error && error.name !== 'RangeError') return nothing(NOT_JSON);
    return { error: 'INTERNAL', detail: 'This is too tangled to repair.' };
  }
}
