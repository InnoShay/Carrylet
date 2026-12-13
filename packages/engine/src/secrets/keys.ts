import { joinAt } from './join.ts';
import type { Candidate } from './types.ts';

// A key must not be the tail of a longer word, which also keeps scanning linear.
// An escaped line break or a URL code in front of a key also counts as a boundary.
const START = '(?:(?<![A-Za-z0-9_-])|(?<=\\\\[nrt])|(?<=%[0-9A-Fa-f]{2}))';
const END = '(?![A-Za-z0-9_-])';
const shape = (body: string) => new RegExp(`${START}(?:${body})${END}`, 'g');

const SHAPES: [type: string, pattern: RegExp][] = [
  ['AWS_KEY', shape('(?:AKIA|ASIA)[A-Z0-9]{16}')],
  ['GITHUB_TOKEN', shape('gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82}')],
  ['AI_KEY', shape('sk-(?:ant|proj)-[A-Za-z0-9_-]{32,}|sk-[A-Za-z0-9]{32,}')],
  ['NPM_TOKEN', shape('npm_[A-Za-z0-9]{36}')],
  ['HF_TOKEN', shape('hf_[A-Za-z0-9]{34}')],
  ['GOOGLE_KEY', shape('AIza[A-Za-z0-9_-]{35}')],
  ['STRIPE_KEY', shape('(?:sk|rk)_live_[A-Za-z0-9]{24,}')],
  ['SLACK_TOKEN', shape('xox[abprs]-[A-Za-z0-9-]{10,}')],
  ['SUPABASE_KEY', shape('sbp_[a-f0-9]{40}|sb_secret_[A-Za-z0-9_-]{30,}')],
  [
    'LOGIN_TOKEN',
    shape('eyJ[A-Za-z0-9_-]{8,}\\.eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{10,}'),
  ],
];

const BEGIN = /-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----/g;
const END_LINE = /-----END [A-Z ]{0,30}PRIVATE KEY-----/g;
// What the lines of a key look like when its ending was cut off.
const BODY = /(?:(?:\r?\n|\\n)(?:[A-Za-z0-9+/=]{16,}|[A-Za-z-]{2,20}: [^\n]{0,100}|))+/y;

const privateKey = (start: number, end: number): Candidate => ({
  type: 'PRIVATE_KEY',
  category: 'key',
  certainty: 'sure',
  start,
  end,
});

// Walked forwards once, so many openings without an ending cost nothing extra.
function privateKeys(text: string): Candidate[] {
  const found: Candidate[] = [];
  let from = 0;
  let endings = true;
  for (const begin of text.matchAll(BEGIN)) {
    if (begin.index < from) continue;
    const bodyStart = begin.index + begin[0].length;
    END_LINE.lastIndex = bodyStart;
    const end = endings ? END_LINE.exec(text) : null;
    if (end) {
      from = end.index + end[0].length;
      found.push(privateKey(begin.index, from));
      continue;
    }
    endings = false;
    BODY.lastIndex = bodyStart;
    const body = BODY.exec(text)?.[0].trimEnd();
    if (body && /[A-Za-z0-9+/=]{16}/.test(body)) {
      from = bodyStart + body.length;
      found.push(privateKey(begin.index, from));
    }
  }
  return found;
}

const shapesIn = (text: string): Candidate[] =>
  SHAPES.flatMap(([type, pattern]) =>
    Array.from(
      text.matchAll(pattern),
      (match): Candidate => ({
        type,
        category: 'key',
        certainty: 'sure',
        start: match.index,
        end: match.index + match[0].length,
      }),
    ),
  );

export function findKeys(text: string): Candidate[] {
  return [...shapesIn(text), ...privateKeys(text)];
}

/** Keys that a plain line break cut in two. Only the known shapes are trusted this way. */
export function findWrappedKeys(text: string): Candidate[] {
  const joined = joinAt(text, /(?<=[A-Za-z0-9_-])\r?\n(?=[A-Za-z0-9_-])/g);
  if (joined.text === text) return [];
  const whole = new Set(shapesIn(text).map((found) => found.start));
  return shapesIn(joined.text).flatMap((found) => {
    const start = joined.original(found.start);
    const end = joined.original(found.end - 1) + 1;
    const wrapped = end - start > found.end - found.start;
    return wrapped && !whole.has(start) ? [{ ...found, start, end }] : [];
  });
}
