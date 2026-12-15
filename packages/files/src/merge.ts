import {
  type JsonNode,
  readJson,
  readSeparated,
  writeJson,
  writeTable,
} from '@carrylet/engine/convert';
import { FileProblem } from './errors.ts';

export interface Text {
  name: string;
  text: string;
}

const ended = (text: string) => (text === '' || text.endsWith('\n') ? text : `${text}\n`);
const stem = (name: string) => name.replace(/\.[^.]+$/, '');

/** Each file exactly as it is, with a line break wherever one was missing. */
export const mergeText = (files: Text[]): string =>
  files.map(({ text }, i) => (i === files.length - 1 ? text : ended(text))).join('');

export function mergeMarkdown(
  files: Text[],
  { headings = false, contents = false } = {},
): string {
  const anchor = (title: string) =>
    title
      .toLowerCase()
      .replace(/[^\p{L}\p{N} -]/gu, '')
      .replace(/ /g, '-');
  const list = contents
    ? `${files.map(({ name }) => `- [${stem(name)}](#${anchor(stem(name))})`).join('\n')}\n\n`
    : '';
  const parts = files.map(
    ({ name, text }) =>
      `${headings || contents ? `## ${stem(name)}\n\n` : ''}${ended(text)}`,
  );
  return list + parts.join('\n');
}

/** Columns are matched by their names, not their places. */
export function mergeCsv(files: Text[]): { text: string; mismatches: string[] } {
  const tables = files.map(({ name, text }) => {
    const clean = text.replace(/^﻿/, '');
    const first = clean.split('\n', 1)[0] ?? '';
    const delimiter = [',', ';', '\t'].find((mark) => first.includes(mark)) ?? ',';
    const [head, ...rows] = readSeparated(clean, delimiter);
    if (!head) throw new FileProblem(`${name} is empty.`);
    return { name, head, rows };
  });
  const columns = [...new Set(tables.flatMap(({ head }) => head))];
  const mismatches = tables.flatMap(({ name, head }) => {
    const missing = columns.filter((column) => !head.includes(column));
    return missing.length > 0 ? [`${name} has no column ${missing.join(', ')}.`] : [];
  });
  const rows = tables.flatMap(({ head, rows: body }) =>
    body.map((row) => columns.map((column) => row[head.indexOf(column)] ?? '')),
  );
  return { text: writeTable([columns, ...rows], 'csv', true), mismatches };
}

export interface Clash {
  key: string;
  /** The files that give this key different values. */
  files: string[];
}

/**
 * Lists are joined and objects combined. Where two files disagree, the chosen
 * file wins, and without a choice the last one does.
 */
export function mergeJson(
  files: Text[],
  picks: Record<string, string> = {},
): { text: string; clashes: Clash[] } {
  const trees = files.map(({ name, text }) => {
    const tree = readJson(text.replace(/^﻿/, ''));
    if (!tree)
      throw new FileProblem(`${name} is not valid JSON. Fix JSON can repair it.`);
    return { name, tree };
  });
  const [first] = trees;
  if (!first) return { text: '', clashes: [] };
  if (trees.every(({ tree }) => tree.kind === 'list')) {
    const items = trees.flatMap(({ tree }) => (tree.kind === 'list' ? tree.items : []));
    return { text: `${writeJson({ kind: 'list', items }, 2)}\n`, clashes: [] };
  }
  if (!trees.every(({ tree }) => tree.kind === 'object')) {
    throw new FileProblem('Join files that are all lists, or all objects.');
  }
  const found = new Map<string, { name: string; value: JsonNode }[]>();
  for (const { name, tree } of trees) {
    if (tree.kind !== 'object') continue;
    for (const [raw, value] of tree.entries) {
      const key = JSON.parse(raw) as string;
      found.set(key, [...(found.get(key) ?? []), { name, value }]);
    }
  }
  const clashes: Clash[] = [];
  const entries: [string, JsonNode][] = [];
  for (const [key, given] of found) {
    if (new Set(given.map(({ value }) => writeJson(value, 0, true))).size > 1) {
      clashes.push({ key, files: given.map(({ name }) => name) });
    }
    const chosen = given.find(({ name }) => name === picks[key]) ?? given.at(-1);
    if (chosen) entries.push([JSON.stringify(key), chosen.value]);
  }
  return { text: `${writeJson({ kind: 'object', entries }, 2)}\n`, clashes };
}
