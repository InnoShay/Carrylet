import { type DefaultTreeAdapterTypes, parse } from 'parse5';
import { type Node, readJson, writeJson } from '../json/read.ts';

export type Delimiter = ',' | ';' | '\t' | '|';

export interface Table {
  rows: string[][];
  source: 'markdown' | 'web' | 'json' | 'separated';
  delimiter?: Delimiter;
}

export interface ReadOptions {
  html?: string;
  delimiter?: Delimiter;
}

type Element = DefaultTreeAdapterTypes.Element;
type ChildNode = DefaultTreeAdapterTypes.ChildNode;

/** Separated values, with quoted cells that may hold separators and breaks. */
export function readSeparated(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let unclosedFrom = Number.POSITIVE_INFINITY;
  /** A quote wraps a cell only if its partner is followed by the cell's end. */
  const wraps = (open: number): boolean => {
    for (let at = open + 1; at < unclosedFrom; ) {
      const found = text.indexOf('"', at);
      if (found < 0) break;
      if (text[found + 1] === '"') {
        at = found + 2;
        continue;
      }
      const next = text[found + 1];
      return next === undefined || next === delimiter || next === '\n' || next === '\r';
    }
    unclosedFrom = Math.min(unclosedFrom, open);
    return false;
  };
  for (let i = 0; i < text.length; i++) {
    const mark = text[i] ?? '';
    if (quoted) {
      if (mark !== '"') cell += mark;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (mark === '"' && cell === '' && wraps(i)) quoted = true;
    else if (mark === delimiter) {
      row.push(cell);
      cell = '';
    } else if (mark === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (mark !== '\r' || text[i + 1] !== '\n') cell += mark;
  }
  if (cell !== '' || row.length > 0) rows.push([...row, cell]);
  return rows.filter((each) => each.length > 1 || each[0] !== '');
}

/** The separator that splits the most rows the same way. */
function steadiest(text: string): { delimiter: Delimiter; rows: string[][] } | undefined {
  const sample = text.slice(0, 20000);
  let best: { delimiter: Delimiter; score: number } | undefined;
  for (const delimiter of ['\t', ',', ';', '|'] as const) {
    const widths = readSeparated(sample, delimiter).map((row) => row.length);
    if (widths.length < 2) continue;
    const seen = new Map<number, number>();
    for (const width of widths) seen.set(width, (seen.get(width) ?? 0) + 1);
    const [width, times] = [...seen].sort((a, b) => b[1] - a[1])[0] ?? [1, 0];
    const share = times / widths.length;
    if (width < 2 || share < 0.75) continue;
    // Tabs rarely appear by accident, so they win a tie.
    const score = share * 100 + Math.min(width, 50) / 100 + (delimiter === '\t' ? 1 : 0);
    if (!best || score > best.score) best = { delimiter, score };
  }
  // Writing often has a comma in each line, so commas need cells that look like data.
  if (!best) return undefined;
  const rows = readSeparated(text, best.delimiter);
  if (
    best.delimiter === ',' &&
    rows.some((row) => row.some((cell) => /^ \S.*[.?!]$/.test(cell)))
  ) {
    return undefined;
  }
  return { delimiter: best.delimiter, rows };
}

const RULE_CELL = /^\s*:?-+:?\s*$/;

function pipeCells(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  for (let i = 0; i < line.length; i++) {
    const mark = line[i] ?? '';
    if (mark === '\\' && line[i + 1] === '|') {
      cell += '|';
      i++;
    } else if (mark === '|') {
      cells.push(cell);
      cell = '';
    } else cell += mark;
  }
  cells.push(cell);
  if (line.trimStart().startsWith('|')) cells.shift();
  if (line.trimEnd().endsWith('|') && !line.trimEnd().endsWith('\\|')) cells.pop();
  return cells.map((each) => each.trim().replace(/<br\s*\/?>/gi, '\n'));
}

function markdownTables(text: string): Table[] {
  const lines = text.split(/\r?\n/);
  const tables: Table[] = [];
  for (let i = 1; i < lines.length; i++) {
    const rule = lines[i] ?? '';
    const head = lines[i - 1] ?? '';
    if (!rule.includes('-') || !rule.includes('|') || !head.includes('|')) continue;
    if (!pipeCells(rule).every((cell) => RULE_CELL.test(cell))) continue;
    const rows = [pipeCells(head)];
    for (i++; i < lines.length && (lines[i] ?? '').includes('|'); i++)
      rows.push(pipeCells(lines[i] ?? ''));
    tables.push({ rows, source: 'markdown' });
  }
  return tables;
}

const isElement = (node: ChildNode): node is Element => 'tagName' in node;

function textOf(node: ChildNode): string {
  const out: string[] = [];
  const todo: ChildNode[] = [node];
  for (let next = todo.pop(); next; next = todo.pop()) {
    if ('value' in next) out.push(next.value.replace(/\s+/g, ' '));
    else if (isElement(next) && next.tagName === 'br') out.push('\n');
    else if (isElement(next) && !['script', 'style'].includes(next.tagName)) {
      for (let i = next.childNodes.length - 1; i >= 0; i--) {
        const child = next.childNodes[i];
        if (child) todo.push(child);
      }
    }
  }
  return out
    .join('')
    .replace(/ *\n */g, '\n')
    .trim();
}

function webTables(html: string): Table[] {
  // Nothing is loaded or run: the markup is only read into a tree.
  const tables: Table[] = [];
  const todo: ChildNode[] = [...parse(html).childNodes].reverse();
  let rows: string[][] | undefined;
  for (let node = todo.pop(); node; node = todo.pop()) {
    if (!isElement(node)) continue;
    if (node.tagName === 'table') {
      rows = [];
      tables.push({ rows, source: 'web' });
    }
    if (node.tagName === 'tr' && rows) {
      rows.push(
        node.childNodes
          .filter(isElement)
          .filter((c) => c.tagName === 'td' || c.tagName === 'th')
          .map(textOf),
      );
      continue;
    }
    for (let i = node.childNodes.length - 1; i >= 0; i--) {
      const child = node.childNodes[i];
      if (child) todo.push(child);
    }
  }
  return tables.filter((table) => table.rows.some((row) => row.length > 0));
}

function cellsOf(node: Node, prefix: string, into: Map<string, string>, depth: number) {
  if (node.kind === 'object' && depth < 8 && (node.entries.length > 0 || !prefix)) {
    for (const [key, value] of node.entries) {
      const name = JSON.parse(key) as string;
      cellsOf(value, prefix ? `${prefix}.${name}` : name, into, depth + 1);
    }
    return;
  }
  // Two paths can spell the same name; both values are kept.
  let column = prefix;
  for (let n = 2; into.has(column); n++) column = `${prefix}_${n}`;
  if (node.kind === 'value') {
    into.set(
      column,
      node.raw.startsWith('"')
        ? (JSON.parse(node.raw) as string)
        : node.raw === 'null'
          ? ''
          : node.raw,
    );
  } else into.set(column, writeJson(node, 0));
}

function jsonTable(text: string): Table | undefined {
  const tree = readJson(text.trim());
  if (
    tree?.kind !== 'list' ||
    tree.items.length === 0 ||
    !tree.items.every((i) => i.kind === 'object')
  ) {
    return undefined;
  }
  const columns = new Set<string>();
  const records = tree.items.map((item) => {
    const cells = new Map<string, string>();
    cellsOf(item, '', cells, 0);
    for (const column of cells.keys()) columns.add(column);
    return cells;
  });
  const names = [...columns];
  return {
    rows: [names, ...records.map((cells) => names.map((name) => cells.get(name) ?? ''))],
    source: 'json',
  };
}

/** Every table that can be found. A web table is preferred over its plain text. */
export function readTables(text: string, options: ReadOptions = {}): Table[] {
  const { html, delimiter } = options;
  if (delimiter) {
    const rows = readSeparated(text, delimiter);
    return rows.some((row) => row.length > 1)
      ? [{ rows, source: 'separated', delimiter }]
      : [];
  }
  if (html) {
    const web = webTables(html);
    if (web.length > 0) return web;
  }
  const json = jsonTable(text);
  if (json) return [json];
  const markdown = markdownTables(text);
  if (markdown.length > 0) return markdown;
  const separated = steadiest(text.replace(/^\n+/, '').trimEnd());
  return separated ? [{ ...separated, source: 'separated' }] : [];
}
