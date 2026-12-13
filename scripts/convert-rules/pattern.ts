// Reads the subset of RE2 the rule file uses. Case folding and "dot matches
// line breaks" are resolved here, because scoped flags are not yet safe in
// every browser the engine runs in.
export type Node =
  | { kind: 'text'; source: string; sample: string[] }
  | { kind: 'anchor'; source: string }
  | { kind: 'group'; capture: boolean; options: Node[][] }
  | { kind: 'repeat'; node: Node; min: number; max: number; lazy: boolean };

interface Flags {
  fold: boolean;
  dotAll: boolean;
}

type Range = [number, number];

const code = (mark: string) => mark.charCodeAt(0);
const hex = (value: number) =>
  value >= 32 && value < 127 && !'\\]^-[$.|?*+(){}/'.includes(String.fromCharCode(value))
    ? String.fromCharCode(value)
    : `\\x${value.toString(16).padStart(2, '0')}`;

const NAMED: Record<string, Range[]> = {
  d: [[code('0'), code('9')]],
  w: [
    [code('a'), code('z')],
    [code('A'), code('Z')],
    [code('0'), code('9')],
    [code('_'), code('_')],
  ],
  s: [
    [9, 10],
    [12, 13],
    [32, 32],
  ],
};
const CONTROL: Record<string, number> = { n: 10, r: 13, t: 9, f: 12, v: 11 };

function folded(ranges: Range[]): Range[] {
  const extra: Range[] = [];
  for (const [from, to] of ranges) {
    for (const [first, last, shift] of [
      [code('a'), code('z'), -32],
      [code('A'), code('Z'), 32],
    ] as const) {
      const low = Math.max(from, first);
      const high = Math.min(to, last);
      if (low <= high) extra.push([low + shift, high + shift]);
    }
  }
  return [...ranges, ...extra];
}

const inside = (ranges: Range[], value: number) =>
  ranges.some(([from, to]) => value >= from && value <= to);

function samplesOf(ranges: Range[], negated: boolean): string[] {
  const usual = 'aZ3bY7cX9dW1eV5fU2gT8hS4_-. !#"\'=:;,/';
  const preferred = [...usual].filter((mark) => inside(ranges, code(mark)) !== negated);
  if (preferred.length > 0) return preferred;
  return negated ? ['~'] : [String.fromCharCode(ranges[0]?.[0] ?? 126)];
}

function set(ranges: Range[], negated: boolean, classes = ''): Node {
  const body = ranges
    .map(([from, to]) => (from === to ? hex(from) : `${hex(from)}-${hex(to)}`))
    .join('');
  return {
    kind: 'text',
    source: `[${negated ? '^' : ''}${body}${classes}]`,
    sample: samplesOf(ranges, negated),
  };
}

export function parsePattern(pattern: string): Node[][] {
  let at = 0;
  const peek = () => pattern[at] ?? '';
  const take = () => pattern[at++] ?? '';
  const fail = (why: string): never => {
    throw new Error(`${why} at ${at}`);
  };
  const eat = (text: string) => {
    if (!pattern.startsWith(text, at)) return false;
    at += text.length;
    return true;
  };

  // A character written as an escape, or undefined for a class such as \d.
  function escapedCode(mark: string): number | undefined {
    if (mark === 'x') {
      const digits = pattern.slice(at, at + 2);
      if (!/^[0-9a-fA-F]{2}$/.test(digits)) fail('unsupported \\x form');
      at += 2;
      return Number.parseInt(digits, 16);
    }
    if (mark in CONTROL) return CONTROL[mark];
    if (/[A-Za-z0-9]/.test(mark)) return undefined;
    return code(mark);
  }

  function literal(value: number, flags: Flags): Node {
    const mark = String.fromCharCode(value);
    if (flags.fold && /[A-Za-z]/.test(mark)) {
      return set(folded([[value, value]]), false);
    }
    return { kind: 'text', source: hex(value), sample: [mark] };
  }

  function escaped(flags: Flags): Node {
    const mark = take();
    if (mark === 'b' || mark === 'B') return { kind: 'anchor', source: `\\${mark}` };
    if (mark === 'z') return { kind: 'anchor', source: '$' };
    const lower = mark.toLowerCase();
    const named = NAMED[lower];
    if (named) {
      return {
        kind: 'text',
        source: `\\${mark}`,
        sample: samplesOf(named, mark !== lower),
      };
    }
    const value = escapedCode(mark) ?? fail(`unsupported escape \\${mark}`);
    return literal(value, flags);
  }

  function characterSet(flags: Flags): Node {
    const negated = eat('^');
    const ranges: Range[] = [];
    let classes = '';
    let first = true;
    const single = (): number | undefined => {
      if (!eat('\\')) return code(take());
      const mark = take();
      const value = escapedCode(mark);
      if (value !== undefined) return value;
      const named = NAMED[mark];
      if (named) ranges.push(...named);
      else if (NAMED[mark.toLowerCase()]) classes += `\\${mark}`;
      else fail(`unsupported escape \\${mark}`);
      return undefined;
    };
    while (at < pattern.length && (first || peek() !== ']')) {
      first = false;
      if (eat('[:alnum:]')) {
        ranges.push(...(NAMED.w ?? []).slice(0, 3));
        continue;
      }
      if (pattern.startsWith('[:', at)) fail('unsupported named class');
      const from = single();
      if (from === undefined) continue;
      if (peek() === '-' && pattern[at + 1] !== ']') {
        at++;
        const to = single() ?? fail('unsupported range');
        ranges.push([from, to]);
      } else {
        ranges.push([from, from]);
      }
    }
    if (!eat(']')) fail('unclosed class');
    return set(flags.fold ? folded(ranges) : ranges, negated, classes);
  }

  function group(flags: Flags): Node | undefined {
    let inner = { ...flags };
    let capture = true;
    if (eat('?P<') || eat('?<')) {
      while (at < pattern.length && take() !== '>');
    } else if (eat('?')) {
      capture = false;
      let on = true;
      for (let mark = take(); mark !== ':'; mark = take()) {
        if (mark === ')') {
          // A bare flag group changes the rest of the enclosing group.
          Object.assign(flags, inner);
          return undefined;
        }
        if (mark === '-') on = false;
        else if (mark === 'i') inner = { ...inner, fold: on };
        else if (mark === 's') inner = { ...inner, dotAll: on };
        else fail(`unsupported group flag ${mark}`);
      }
    }
    const options = alternatives(inner);
    if (!eat(')')) fail('unclosed group');
    return { kind: 'group', capture, options };
  }

  function atom(flags: Flags): Node | undefined {
    const mark = take();
    if (mark === '(') return group(flags);
    if (mark === '[') return characterSet(flags);
    if (mark === '\\') return escaped(flags);
    if (mark === '^' || mark === '$') return { kind: 'anchor', source: mark };
    if (mark === '.') {
      return {
        kind: 'text',
        source: flags.dotAll ? '[\\s\\S]' : '.',
        sample: ['a', 'Z', '3'],
      };
    }
    return literal(code(mark), flags);
  }

  function quantified(node: Node): Node {
    let bounds: [number, number] | undefined;
    if (eat('*')) bounds = [0, Number.POSITIVE_INFINITY];
    else if (eat('+')) bounds = [1, Number.POSITIVE_INFINITY];
    else if (eat('?')) bounds = [0, 1];
    else {
      const match = /^\{(\d+)(,(\d*))?\}/.exec(pattern.slice(at));
      if (match) {
        at += match[0].length;
        const min = Number(match[1]);
        const open = match[3] === '' ? Number.POSITIVE_INFINITY : Number(match[3]);
        bounds = [min, match[2] === undefined ? min : open];
      }
    }
    if (!bounds) return node;
    const [min, max] = bounds;
    return { kind: 'repeat', node, min, max, lazy: eat('?') };
  }

  function alternatives(flags: Flags): Node[][] {
    const options: Node[][] = [[]];
    while (at < pattern.length && peek() !== ')') {
      if (eat('|')) {
        options.push([]);
        continue;
      }
      const node = atom(flags);
      if (node) options.at(-1)?.push(quantified(node));
    }
    return options;
  }

  const result = alternatives({ fold: false, dotAll: false });
  if (at < pattern.length) fail('unmatched )');
  return result;
}
