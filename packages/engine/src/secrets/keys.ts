import type { Candidate } from './types.ts';

// A key must not be the tail of a longer word, which also keeps scanning linear.
const START = '(?<![A-Za-z0-9_-])';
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

// Walked forwards once, so many openings without an ending cost nothing extra.
function privateKeys(text: string): Candidate[] {
  const found: Candidate[] = [];
  let from = 0;
  for (const begin of text.matchAll(BEGIN)) {
    if (begin.index < from) continue;
    END_LINE.lastIndex = begin.index + begin[0].length;
    const end = END_LINE.exec(text);
    if (!end) break;
    from = end.index + end[0].length;
    found.push({
      type: 'PRIVATE_KEY',
      category: 'key',
      certainty: 'sure',
      start: begin.index,
      end: from,
    });
  }
  return found;
}

export function findKeys(text: string): Candidate[] {
  const found = SHAPES.flatMap(([type, pattern]) =>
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
  return [...found, ...privateKeys(text)];
}
