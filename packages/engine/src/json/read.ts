/**
 * A strict JSON reader that keeps every number and string exactly as written.
 * It uses its own stack, so deep nesting cannot overflow.
 */
export type Node =
  | { kind: 'value'; raw: string }
  | { kind: 'list'; items: Node[] }
  | { kind: 'object'; entries: [string, Node][] };

const SPACE = /[ \t\n\r]*/y;
// biome-ignore lint/suspicious/noControlCharactersInRegex: JSON forbids these inside strings.
const STRING = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
const SCALAR = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;

/** The tree, or undefined when the text is not strictly valid JSON. */
export function readJson(text: string): Node | undefined {
  let at = 0;
  const skip = () => {
    SPACE.lastIndex = at;
    SPACE.exec(text);
    at = SPACE.lastIndex;
  };
  const take = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const found = pattern.exec(text)?.[0];
    if (found !== undefined) at = pattern.lastIndex;
    return found;
  };
  const open: (Node & { kind: 'list' | 'object' })[] = [];
  const keys: string[] = [];
  const readKey = () => {
    skip();
    const key = take(STRING);
    skip();
    if (key === undefined || text[at] !== ':') return false;
    at++;
    keys.push(key);
    return true;
  };
  for (;;) {
    skip();
    let done: Node;
    const mark = text[at];
    if (mark === '{' || mark === '[') {
      at++;
      const node: Node =
        mark === '{' ? { kind: 'object', entries: [] } : { kind: 'list', items: [] };
      skip();
      if (text[at] !== (mark === '{' ? '}' : ']')) {
        open.push(node);
        if (node.kind === 'object' && !readKey()) return undefined;
        continue;
      }
      at++;
      done = node;
    } else {
      const raw = take(mark === '"' ? STRING : SCALAR);
      if (raw === undefined) return undefined;
      done = { kind: 'value', raw };
    }
    for (;;) {
      const parent = open.at(-1);
      if (!parent) {
        skip();
        return at === text.length ? done : undefined;
      }
      if (parent.kind === 'list') parent.items.push(done);
      else parent.entries.push([keys.pop() ?? '""', done]);
      skip();
      const next = text[at];
      at++;
      if (next === ',') {
        if (parent.kind === 'object' && !readKey()) return undefined;
        break;
      }
      if (next !== (parent.kind === 'object' ? '}' : ']')) return undefined;
      open.pop();
      done = parent;
    }
  }
}

/** Writes the tree out. An indent of 0 puts it on one line. */
export function writeJson(root: Node, indent: number, sortKeys = false): string {
  const out: string[] = [];
  // Either a piece of text to add as it is, or a node still to be written.
  const todo: (string | { node: Node; depth: number })[] = [{ node: root, depth: 0 }];
  const line = (depth: number) =>
    indent ? `\n${' '.repeat(Math.min(depth, 40) * indent)}` : '';
  for (let job = todo.pop(); job !== undefined; job = todo.pop()) {
    if (typeof job === 'string') {
      out.push(job);
      continue;
    }
    const { node, depth } = job;
    if (node.kind === 'value') {
      out.push(node.raw);
      continue;
    }
    const [start, end] = node.kind === 'list' ? ['[', ']'] : ['{', '}'];
    const parts: [string, Node][] =
      node.kind === 'list'
        ? node.items.map((item) => ['', item])
        : (sortKeys
            ? [...node.entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            : node.entries
          ).map(([key, value]) => [`${key}:${indent ? ' ' : ''}`, value]);
    out.push(start ?? '');
    todo.push(parts.length > 0 ? `${line(depth)}${end}` : (end ?? ''));
    for (let i = parts.length - 1; i >= 0; i--) {
      const [label, value] = parts[i] ?? ['', node];
      todo.push(
        { node: value, depth: depth + 1 },
        `${i > 0 ? ',' : ''}${line(depth + 1)}${label}`,
      );
    }
  }
  return out.join('');
}

/** Key names used more than once in one object. */
export function repeatedKeys(root: Node): string[] {
  const found = new Set<string>();
  const todo = [root];
  for (let node = todo.pop(); node; node = todo.pop()) {
    if (node.kind === 'list') for (const item of node.items) todo.push(item);
    if (node.kind !== 'object') continue;
    const seen = new Set<string>();
    for (const [key, value] of node.entries) {
      const name = JSON.parse(key) as string;
      if (seen.has(name)) found.add(name);
      seen.add(name);
      todo.push(value);
    }
  }
  return [...found];
}
