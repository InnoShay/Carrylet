import { prepareMarkdown } from '../clean-copy/footnotes.ts';
import { fromHtml } from '../clean-copy/from-html.ts';
import { fromMarkdown } from '../clean-copy/from-markdown.ts';
import { type Block, type Inline, plainText } from '../clean-copy/tree.ts';

export interface PartOptions {
  html?: string;
  /** How many characters of code fit across the card. */
  charsPerLine?: number;
}

export interface CardPart {
  /**
   * Names the piece of the text this came from. It is the same at every card
   * size, so leaving something out stays right when the size changes.
   */
  key: string;
  block: Block;
  /** The rest of a list item, shown without a second marker. */
  continued?: boolean;
  /** Part of the question, not of the answer. */
  asked?: boolean;
}

// No part is larger than this, so every part fits on a slide at full text size.
const MOST_CHARS = 420;
// A forced line costs about as much room as this many letters.
const LINE_COST = 50;
const CODE_LINES = 12;
const TABLE_ROWS = 6;
const WIDE_COLUMNS = 4;
const WIDE_ROW = 60;
const MARK = '↪ ';

const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const split = (text: string) => Array.from(letters.segment(text), (each) => each.segment);

/** Cuts a long line, never through the middle of a character. */
function wrapped(line: string, width: number): string[] {
  if (line.length <= width) return [line];
  const all = split(line);
  const lines = [all.slice(0, width).join('')];
  const room = width - MARK.length;
  for (let at = width; at < all.length; at += room)
    lines.push(MARK + all.slice(at, at + room).join(''));
  return lines;
}

const groups = <T>(list: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size),
  );

const cost = (inline: Inline) =>
  inline.kind === 'break' ? LINE_COST : plainText([inline]).length;

/** The same words in pieces small enough to move one at a time. */
function atoms(inline: Inline): Inline[] {
  if (cost(inline) <= MOST_CHARS / 4) return [inline];
  if (inline.kind === 'text' || inline.kind === 'code') {
    // Sentences first; words when a sentence is itself too long.
    return inline.text
      .split(/(?<=[.!?।] )/)
      .flatMap((sentence) =>
        sentence.length <= MOST_CHARS / 2 ? [sentence] : sentence.split(/(?<= )/),
      )
      .flatMap((word) =>
        word.length <= MOST_CHARS
          ? [word]
          : groups(split(word), MOST_CHARS / 2).map((each) => each.join('')),
      )
      .map((text) => ({ kind: inline.kind, text }));
  }
  if ('children' in inline)
    return inline.children
      .flatMap(atoms)
      .map((child) => ({ ...inline, children: [child] }));
  return [inline];
}

function runs(children: Inline[]): Inline[][] {
  const out: Inline[][] = [];
  let size = MOST_CHARS;
  for (const piece of children.flatMap(atoms)) {
    if (size + cost(piece) > MOST_CHARS) {
      out.push([]);
      size = 0;
    }
    const run = out.at(-1);
    const last = run?.at(-1);
    // Neighbouring words go back together.
    if (run && last?.kind === 'text' && piece.kind === 'text')
      run[run.length - 1] = { kind: 'text', text: last.text + piece.text };
    else run?.push(piece);
    size += cost(piece);
  }
  return out;
}

/** A table that cannot shrink enough to read becomes one paragraph for each row. */
function tableBlocks(block: Block & { kind: 'table' }): Block[] {
  const all = [block.head, ...block.rows];
  const wide =
    block.head.length > WIDE_COLUMNS ||
    all.some(
      (row) => row.reduce((sum, cell) => sum + plainText(cell).length, 0) > WIDE_ROW,
    );
  // A short table keeps its headings on every piece.
  if (!wide)
    return block.rows.length === 0
      ? [block]
      : groups(block.rows, TABLE_ROWS).map((rows) => ({ ...block, rows }));
  return block.rows.map((row) => ({
    kind: 'paragraph',
    children: row.flatMap((cell, i): Inline[] => [
      ...(i > 0 ? [{ kind: 'break' } as const] : []),
      {
        kind: 'strong',
        children: [{ kind: 'text', text: `${plainText(block.head[i] ?? [])}: ` }],
      },
      ...cell,
    ]),
  }));
}

function pieces(block: Block, key: string, width: number): CardPart[] {
  const one = (each: Block): CardPart => ({ key, block: each });
  if (block.kind === 'paragraph')
    return runs(block.children).map((children) => one({ kind: 'paragraph', children }));
  if (block.kind === 'code') {
    // Chunks are cut from the lines as written, so their names do not move.
    return groups(block.text.replace(/\n$/, '').split('\n'), CODE_LINES).flatMap(
      (lines, i) =>
        groups(
          lines.flatMap((line) => wrapped(line, width)),
          CODE_LINES,
        ).map((drawn) => ({
          key: `${key}.${i}`,
          block: { ...block, text: drawn.join('\n') },
        })),
    );
  }
  if (block.kind === 'table')
    return tableBlocks(block).flatMap((each, i) =>
      each.kind === 'table'
        ? [{ key: `${key}.${i}`, block: each }]
        : pieces(each, `${key}.${i}`, width),
    );
  if (block.kind === 'quote')
    return block.blocks
      .flatMap((inner, i) => pieces(inner, `${key}.${i}`, width))
      .map((part) => ({ key: part.key, block: { kind: 'quote', blocks: [part.block] } }));
  if (block.kind === 'list')
    return block.items.flatMap((item, i) => {
      const inner = item.blocks.flatMap((each, j) =>
        pieces(each, `${key}.${i}.${j}`, width),
      );
      return inner.map((part, n) => ({
        key: `${key}.${i}`,
        block: {
          ...block,
          start: block.start + i,
          items: [{ ...item, blocks: [part.block] }],
        },
        ...(n > 0 && { continued: true }),
      }));
    });
  return [one(block)];
}

const blocksOf = (text: string, html?: string): Block[] =>
  html
    ? fromHtml(html).blocks
    : fromMarkdown(prepareMarkdown(text.replace(/\r\n?/g, '\n')));

function wordsOf(block: Block): string {
  if (block.kind === 'paragraph' || block.kind === 'heading')
    return plainText(block.children);
  if (block.kind === 'code') return block.text;
  if (block.kind === 'list')
    return block.items.map((item) => item.blocks.map(wordsOf).join('\n')).join('\n');
  if (block.kind === 'quote') return block.blocks.map(wordsOf).join('\n');
  if (block.kind === 'table')
    return [block.head, ...block.rows]
      .map((row) => row.map(plainText).join(' | '))
      .join('\n');
  return '';
}

/** The words as they will be drawn, before any cutting: what has to be checked. */
export const cardText = (text: string, html?: string): string =>
  blocksOf(text, html).map(wordsOf).join('\n');

/** The answer as pieces small enough to place one by one on slides. */
export function cardParts(text: string, options: PartOptions = {}): CardPart[] {
  const width = Math.max(10, options.charsPerLine ?? 52);
  return blocksOf(text, options.html).flatMap((block, i) =>
    pieces(block, String(i), width),
  );
}
