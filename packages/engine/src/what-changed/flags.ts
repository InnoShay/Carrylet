/** Checks on code that compare what is in the two versions. */

const PHRASE =
  /(?:rest of (?:the |your )?(?:code|file|function|class|component)|existing (?:code|implementation|logic|methods|functions)|remain(?:s|ing)? (?:the )?(?:same|unchanged)|(?:code|content|logic) (?:is )?unchanged|unchanged (?:code|from)|omitted|same as (?:before|above)|keep (?:the )?(?:existing|rest)|previous (?:code|methods|cases|functions) here|stay(?:s|ing)? (?:the )?same|(?:other|remaining) (?:code|methods|cases|functions) (?:here|remains?)|add the remaining|no changes to|rest (?:unchanged|of (?:the )?implementation))/i;
const COMMENT = /(?:\/\/|#|\/\*|<!--|--)\s*(.{0,200})$/;

function isMarker(line: string): boolean {
  const trimmed = line.trim();
  if (/^(?:\.{3}|…)$/.test(trimmed)) return true;
  const comment =
    COMMENT.exec(trimmed)?.[1] ?? (/^\*\s/.test(trimmed) ? trimmed : undefined);
  if (comment === undefined) return false;
  return (
    PHRASE.test(comment) ||
    /^(?:\.{3}|…)/.test(comment) ||
    /(?:\.{3}|…)\s*(?:\*\/|-->)?$/.test(comment)
  );
}

/** Lines of the new version that stand in for code, and were not there before. */
export function skippedMarkers(before: string[], after: string[]): string[] {
  const old = new Set(before.map((line) => line.trim()));
  return after
    .filter((line) => isMarker(line) && !old.has(line.trim()))
    .map((line) => line.trim());
}

/** Lines that match the pattern, counted by how many more one side has. */
function newLines(before: string[], after: string[], pattern: RegExp): string[] {
  const old = new Map<string, number>();
  for (const line of before) old.set(line.trim(), (old.get(line.trim()) ?? 0) + 1);
  return after.flatMap((line) => {
    const key = line.trim();
    if (!pattern.test(key)) return [];
    const left = old.get(key) ?? 0;
    old.set(key, left - 1);
    return left > 0 ? [] : [key];
  });
}

const count = (lines: string[], pattern: RegExp) =>
  lines.filter((line) => pattern.test(line)).length;

const HANDLING =
  /(?:^|[\s}])(?:catch\s*[({]|except\b.{0,100}:\s*$|finally\s*[{:]|\.catch\()/;
const TEST =
  /^\s*(?:(?:it|test)(?:\.\w+)?\s*\(|(?:async\s+)?def\s+test_|@Test\b|TEST(?:_F)?\()/;
const SKIPPED_TEST =
  /\b(?:it|test|describe)\.(?:skip|todo)\b|\bx(?:it|describe)\s*\(|@(?:pytest\.mark\.skip|unittest\.skip|Disabled|Ignore)/;
const IGNORE =
  /@ts-(?:ignore|nocheck|expect-error)|eslint-disable|biome-ignore|#\s*(?:type:\s*ignore|noqa|pylint:\s*disable)|@SuppressWarnings|#pragma warning/;
const UNFINISHED =
  /\b(?:TODO|FIXME|XXX)\b|NotImplementedError|not (?:yet )?implemented|your (?:code|logic|implementation) here|\bplaceholder\b(?!\s*[:=])/i;

export interface Safety {
  handlingRemoved: number;
  testsRemoved: number;
  ignores: string[];
  unfinished: string[];
}

export function safety(before: string[], after: string[]): Safety {
  const tests = (lines: string[]) => count(lines, TEST) - count(lines, SKIPPED_TEST);
  return {
    handlingRemoved: Math.max(0, count(before, HANDLING) - count(after, HANDLING)),
    testsRemoved: Math.max(0, tests(before) - tests(after)),
    ignores: newLines(before, after, IGNORE),
    unfinished: newLines(before, after, UNFINISHED),
  };
}

// Numbers, quoted text and addresses: what a setting usually is.
const VALUE =
  /\b\d[\d_]*(?:\.\d+)?\b|"(?:[^"\\\n]|\\.){0,200}"|'(?:[^'\\\n]|\\.){0,200}'|https?:\/\/[^\s"'`)]{1,200}|\b(?:true|false|True|False)\b/g;

/** The same line apart from its values means a value was changed. */
export function changedValues(
  removed: string[],
  added: string[],
): { from: string; to: string }[] {
  const shape = (line: string) => line.trim().replace(VALUE, '\u0000');
  const waiting = new Map<string, string[]>();
  for (const line of added) {
    const key = shape(line);
    const list = waiting.get(key);
    if (list) list.push(line);
    else waiting.set(key, [line]);
  }
  return removed.flatMap((line) => {
    const key = shape(line);
    if (!key.includes('\u0000')) return [];
    const match = waiting.get(key)?.shift();
    if (match === undefined || match.trim() === line.trim()) return [];
    return [{ from: line.trim(), to: match.trim() }];
  });
}
