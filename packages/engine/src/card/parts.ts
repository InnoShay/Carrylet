import { prepareMarkdown } from '../clean-copy/footnotes.ts';
import { fromHtml } from '../clean-copy/from-html.ts';
import { fromMarkdown } from '../clean-copy/from-markdown.ts';
import { type Block, type Inline, plainText } from '../clean-copy/tree.ts';

export interface PartOptions {
  html?: string;
  /** How many characters of code fit across the card. */
  charsPerLine?: number;
}

const CODE_LINES = 12;
const WIDE_COLUMNS = 4;
const WIDE_ROW = 60;
const LONG_PARAGRAPH = 420;
const MARK = '↪ ';

function wrapped(line: string, width: number): string[] {
  if (line.length <= width) return [line];
  const lines = [line.slice(0, width)];
  const room = width - MARK.length;
  for (let at = width; at < line.length; at += room)
    lines.push(MARK + line.slice(at, at + room));
  return lines;
}

function codeParts(block: Block & { kind: 'code' }, width: number): Block[] {
  const lines = block.text
    .replace(/\n$/, '')
    .split('\n')
    .flatMap((line) => wrapped(line, width));
  const parts: Block[] = [];
  for (let at = 0; at < lines.length; at += CODE_LINES) {
    parts.push({ ...block, text: lines.slice(at, at + CODE_LINES).join('\n') });
  }
  return parts;
}

/** A table that cannot shrink enough to read becomes one paragraph for each row. */
function tableParts(block: Block & { kind: 'table' }): Block[] {
  const all = [block.head, ...block.rows];
  const wide =
    block.head.length > WIDE_COLUMNS ||
    all.some(
      (row) => row.reduce((sum, cell) => sum + plainText(cell).length, 0) > WIDE_ROW,
    );
  if (!wide) return [block];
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

/** Long paragraphs are cut between sentences, so a slide can end inside one. */
function paragraphParts(block: Block & { kind: 'paragraph' }): Block[] {
  if (plainText(block.children).length <= LONG_PARAGRAPH) return [block];
  const parts: Block[] = [];
  let children: Inline[] = [];
  let length = 0;
  const close = () => {
    if (children.length > 0) parts.push({ kind: 'paragraph', children });
    children = [];
    length = 0;
  };
  for (const inline of block.children) {
    const pieces: Inline[] =
      inline.kind === 'text'
        ? inline.text.split(/(?<=[.!?।] )/).map((text) => ({ kind: 'text', text }))
        : [inline];
    for (const piece of pieces) {
      const size = plainText([piece]).length;
      if (length + size > LONG_PARAGRAPH) close();
      children.push(piece);
      length += size;
    }
  }
  close();
  return parts;
}

/** The answer as pieces small enough to place one by one on slides. */
export function cardParts(text: string, options: PartOptions = {}): Block[] {
  const width = Math.max(10, options.charsPerLine ?? 52);
  const blocks = options.html
    ? fromHtml(options.html).blocks
    : fromMarkdown(prepareMarkdown(text.replace(/\r\n?/g, '\n')));
  return blocks.flatMap((block): Block[] => {
    if (block.kind === 'code') return codeParts(block, width);
    if (block.kind === 'table') return tableParts(block);
    if (block.kind === 'paragraph') return paragraphParts(block);
    if (block.kind !== 'list') return [block];
    return block.items.map((item, i) => ({
      ...block,
      start: block.start + i,
      items: [item],
    }));
  });
}
