export type Language = 'python' | 'braces' | 'prose' | 'other';

export interface Named {
  name: string;
  /** First and one past the last line. */
  from: number;
  to: number;
  /** The body without its name, used to notice renames. */
  body: string;
}

export function languageOf(lines: string[]): Language {
  let python = 0;
  let braces = 0;
  let sentences = 0;
  for (const line of lines) {
    if (
      /^\s*(?:def |class \w+.*:\s*$|from [\w.]+ import |elif |except\b.*:\s*$)/.test(line)
    )
      python++;
    if (
      /[{};]\s*(?:\/\/.*)?$|^\s*(?:function |const |let |import |export |#include )/.test(
        line,
      )
    ) {
      braces++;
    }
    if (/[a-z]{2}[.?!](?:\s|$)/.test(line) && line.includes(' ')) sentences++;
  }
  if (python > 0 && python >= braces / 2) return 'python';
  if (braces > 0 && braces >= sentences / 2) return 'braces';
  return sentences > 0 ? 'prose' : 'other';
}

const NOT_NAMES = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'return',
  'function',
  'else',
  'do',
  'new',
  'with',
  'sizeof',
]);

// Declarations that open a named block. Every pattern is anchored to one line.
const DECLARATIONS = [
  /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/,
  /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(?:class|interface|enum|struct)\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]{1,100})?=\s*(?:async\s+)?(?:function\b|\([^)]{0,200}\)\s*(?::[^=]{1,60})?=>|[A-Za-z_$][\w$]*\s*=>)/,
  // A method or a C-like function: optional words, a name, brackets, an opening brace.
  /^\s*(?:(?:[A-Za-z_][\w:<>,[\]*&]{0,60})\s{1,4}){0,4}[*&]?([A-Za-z_~][\w:]{0,60})\s*\([^;=]{0,200}\)\s*(?:const\s*|override\s*|throws [\w, .]{1,100}|:\s*[^={]{1,80})?\{/,
];

const nameIn = (line: string): string | undefined => {
  for (const pattern of DECLARATIONS) {
    const name = pattern.exec(line)?.[1];
    if (name && !NOT_NAMES.has(name)) return name;
  }
  return undefined;
};

/** Brackets opened less brackets closed, ignoring those inside quotes and comments. */
function depthChange(
  line: string,
  state: { comment: boolean },
): { change: number; opened: boolean } {
  let change = 0;
  let opened = false;
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const mark = line[i];
    if (state.comment) {
      if (mark === '*' && line[i + 1] === '/') {
        state.comment = false;
        i++;
      }
    } else if (quote) {
      if (mark === '\\') i++;
      else if (mark === quote) quote = '';
    } else if (mark === '/' && line[i + 1] === '/') {
      break;
    } else if (mark === '/' && line[i + 1] === '*') {
      state.comment = true;
      i++;
    } else if (mark === '"' || mark === "'" || mark === '`') {
      quote = mark;
    } else if (mark === '{') {
      change++;
      opened = true;
    } else if (mark === '}') {
      change--;
    }
  }
  return { change, opened };
}

function inBraces(lines: string[]): Named[] {
  const found: Named[] = [];
  const open: { item: Named; depth: number; opened: boolean }[] = [];
  const state = { comment: false };
  let depth = 0;
  lines.forEach((line, i) => {
    const name = state.comment ? undefined : nameIn(line);
    if (name) {
      // A declaration with no braces, such as a one line arrow, ends where it starts.
      const item: Named = { name, from: i, to: i + 1, body: '' };
      found.push(item);
      open.push({ item, depth, opened: false });
    }
    const { change, opened } = depthChange(line, state);
    depth += change;
    for (let at = open.length - 1; at >= 0; at--) {
      const each = open[at];
      if (!each) continue;
      each.opened ||= opened;
      const closed = each.opened && depth <= each.depth;
      const bare = !each.opened && /;\s*$/.test(line);
      if (closed || bare) {
        each.item.to = i + 1;
        open.splice(at, 1);
      }
    }
  });
  for (const each of open) each.item.to = lines.length;
  return found;
}

function inPython(lines: string[]): Named[] {
  const found: Named[] = [];
  const open: { item: Named; indent: number }[] = [];
  let last = 0;
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const indent = line.length - line.trimStart().length;
    while (open.length > 0 && indent <= (open.at(-1)?.indent ?? 0)) {
      const done = open.pop();
      if (done) done.item.to = last + 1;
    }
    const name = /^\s*(?:async\s+)?(?:def|class)\s+([A-Za-z_]\w*)/.exec(line)?.[1];
    if (name) {
      const item: Named = { name, from: i, to: i + 1, body: '' };
      found.push(item);
      open.push({ item, indent });
    }
    last = i;
  });
  for (const each of open) each.item.to = last + 1;
  return found;
}

export function namedBlocks(lines: string[], language: Language): Named[] {
  const found =
    language === 'python'
      ? inPython(lines)
      : language === 'braces'
        ? inBraces(lines)
        : [];
  for (const item of found) {
    const whole = lines.slice(item.from, item.to).join('\n');
    item.body = whole.replace(item.name, '').replace(/\s+/g, ' ').trim();
  }
  return found;
}

/** What each import line brings in, written the same way however it was spaced. */
export function importsOf(lines: string[]): string[] {
  return lines
    .filter((line) =>
      /^\s*(?:import\s|from\s+[\w.]+\s+import\s|#include\s|using\s|(?:const|let|var)\s[^=]{1,100}=\s*require\()/.test(
        line,
      ),
    )
    .map((line) => line.trim().replace(/\s+/g, ' ').replace(/;$/, ''));
}
