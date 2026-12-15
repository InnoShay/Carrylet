import {
  type JsonNode,
  readJson,
  readSeparated,
  readTables,
  writeJson,
  writeTable,
} from '@carrylet/engine/convert';
import { isAlias, isMap, isScalar, isSeq, parseDocument, stringify } from 'yaml';
import { FileProblem } from './errors.ts';

export type DataFormat = 'csv' | 'json' | 'yaml' | 'markdown';

const MAX_NODES = 2_000_000;
/** Each alias repeats what it points at, so a few can multiply into millions. */
const MAX_ALIASES = 1000;
const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/** Reads YAML into the same exact tree that JSON gives. */
function fromYaml(text: string): JsonNode {
  const document = parseDocument(text, { intAsBigInt: true });
  if (document.errors.length > 0) throw new FileProblem('This YAML has a mistake in it.');
  let count = 0;
  let aliases = 0;
  const walk = (node: unknown, depth: number): JsonNode => {
    // Aliases can make a small file unfold into an enormous one.
    if (
      ++count > MAX_NODES ||
      depth > 500 ||
      (isAlias(node) && ++aliases > MAX_ALIASES)
    ) {
      throw new FileProblem('This YAML unfolds into too much to convert.');
    }
    if (isAlias(node)) return walk(node.resolve(document), depth + 1);
    if (isSeq(node)) {
      return { kind: 'list', items: node.items.map((item) => walk(item, depth + 1)) };
    }
    if (isMap(node)) {
      return {
        kind: 'object',
        entries: node.items.map(({ key, value }) => [
          JSON.stringify(String(isScalar(key) ? key.value : key)),
          walk(value, depth + 1),
        ]),
      };
    }
    const value = isScalar(node) ? node.value : null;
    const source = isScalar(node) ? node.source : undefined;
    if (typeof value === 'number' || typeof value === 'bigint') {
      if (source && JSON_NUMBER.test(source)) return { kind: 'value', raw: source };
      return {
        kind: 'value',
        raw: Number.isFinite(Number(value)) ? String(value) : 'null',
      };
    }
    return { kind: 'value', raw: JSON.stringify(value ?? null) };
  };
  return walk(document.contents, 0);
}

/** Block style, with every number written exactly as it was. */
function toYaml(node: JsonNode, indent = ''): string {
  const scalar = (raw: string) =>
    raw.startsWith('"')
      ? stringify(JSON.parse(raw), { blockQuote: false, lineWidth: 0 }).trimEnd()
      : raw;
  const child = (value: JsonNode, lead: string): string => {
    if (value.kind === 'value') return `${lead} ${scalar(value.raw)}\n`;
    const empty =
      value.kind === 'list' ? value.items.length === 0 : value.entries.length === 0;
    if (empty) return `${lead} ${value.kind === 'list' ? '[]' : '{}'}\n`;
    return `${lead}\n${toYaml(value, `${indent}  `)}`;
  };
  if (node.kind === 'value') return `${indent}${scalar(node.raw)}\n`;
  if (node.kind === 'list') {
    if (node.items.length === 0) return `${indent}[]\n`;
    return node.items.map((item) => child(item, `${indent}-`)).join('');
  }
  if (node.entries.length === 0) return `${indent}{}\n`;
  return node.entries
    .map(([key, value]) => child(value, `${indent}${scalar(key)}:`))
    .join('');
}

/** The mark that appears most in the headings, outside quotes. A comma when none does. */
export function delimiterOf(text: string): string {
  const counts = new Map([
    [',', 0],
    [';', 0],
    ['\t', 0],
  ]);
  let quoted = false;
  for (const mark of text) {
    if (mark === '"') quoted = !quoted;
    else if (!quoted && mark === '\n') break;
    else if (!quoted && counts.has(mark)) counts.set(mark, (counts.get(mark) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ',';
}

function rowsOf(text: string, from: DataFormat): string[][] {
  // A CSV may have one column, which a search for tables would not take for one.
  const rows =
    from === 'csv'
      ? readSeparated(text, delimiterOf(text))
      : (readTables(text)[0]?.rows ?? []);
  if (rows.length === 0) throw new FileProblem('There is no table in this file.');
  return rows;
}

export function convertData(text: string, from: DataFormat, to: DataFormat): string {
  const clean = text.replace(/^﻿/, '');
  if (from === 'json' || from === 'yaml') {
    const tree = from === 'json' ? readJson(clean) : fromYaml(clean);
    if (!tree)
      throw new FileProblem('This JSON has a mistake in it. Fix JSON can repair it.');
    if (to === 'json') return `${writeJson(tree, 2)}\n`;
    if (to === 'yaml') return toYaml(tree);
    return writeTable(
      rowsOf(writeJson(tree, 0), 'json'),
      to === 'csv' ? 'csv' : 'markdown',
      true,
    );
  }
  const rows = rowsOf(clean, from);
  if (to === 'csv') return writeTable(rows, 'csv', true);
  if (to === 'markdown') return writeTable(rows, 'markdown', true);
  const json = writeTable(rows, 'json', true);
  return to === 'json'
    ? `${json}\n`
    : toYaml(readJson(json) ?? { kind: 'list', items: [] });
}
