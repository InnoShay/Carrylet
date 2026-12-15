import {
  type JsonNode,
  neutralise,
  readJson,
  readSeparated,
  writeJson,
  writeTable,
} from '@carrylet/engine/convert';
import { delimiterOf } from './data.ts';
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

/** A name, and which of the columns so named it is. Repeated names stay apart. */
const keysOf = (head: string[]): string[] => {
  const seen = new Map<string, number>();
  return head.map((name) => {
    const nth = seen.get(name) ?? 0;
    seen.set(name, nth + 1);
    return JSON.stringify([name, nth]);
  });
};
const nameOf = (key: string) => (JSON.parse(key) as [string, number])[0];

/** Columns are matched by their names, not their places. */
export function mergeCsv(files: Text[]): { text: string; mismatches: string[] } {
  const longer: string[] = [];
  const tables = files.map(({ name, text }) => {
    const clean = text.replace(/^﻿/, '');
    const [head, ...rows] = readSeparated(clean, delimiterOf(clean));
    if (!head) throw new FileProblem(`${name} is empty.`);
    // Cells past the last heading get a column of their own rather than being lost.
    const width = rows.reduce((most, row) => Math.max(most, row.length), head.length);
    if (width > head.length) {
      longer.push(`${name} has more cells than headings in some rows.`);
    }
    const headings = Array.from(
      { length: width },
      (_, i) => head[i] ?? `column ${i + 1}`,
    );
    return { name, keys: keysOf(headings), rows };
  });
  const columns = [...new Set(tables.flatMap(({ keys }) => keys))];
  const mismatches = tables.flatMap(({ name, keys }) => {
    const missing = columns.filter((column) => !keys.includes(column)).map(nameOf);
    return missing.length > 0
      ? [`${name} has no column ${[...new Set(missing)].join(', ')}.`]
      : [];
  });
  const rows = tables.flatMap(({ keys, rows: body }) => {
    const places = columns.map((column) => keys.indexOf(column));
    return body.map((row) => places.map((place) => row[place] ?? ''));
  });
  const all = [columns.map(nameOf), ...rows];
  if (all.some((row) => row.some((cell) => neutralise(cell) !== cell))) {
    longer.push(
      "Cells a spreadsheet would run as formulas are saved starting with ' instead.",
    );
  }
  return { text: writeTable(all, 'csv', true), mismatches: [...mismatches, ...longer] };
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
