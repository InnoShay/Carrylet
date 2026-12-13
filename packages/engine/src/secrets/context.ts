import { entropy } from './entropy.ts';
import type { Candidate } from './types.ts';
import { looksLikePassword } from './values.ts';

// The keyword may end a longer name (PGPASSWORD, adminPassword), but the short
// form "pass" must stand on its own so that words such as "bypass" are left alone.
const KEY = '(?:password|passwd|passphrase|pwd|(?<![A-Za-z])pass)';
// Quoted values may hold escaped quotes. Each branch starts differently, so this stays linear.
const QUOTED = String.raw`"((?:[^"\\\n]|\\.)+)"|'((?:[^'\\\n]|\\.)+)'`;
const ASSIGNED = new RegExp(
  String.raw`(${KEY})(["']?[ \t]{0,5}(?:=>|:=|={1,3}|:)[ \t]{0,5})(?:${QUOTED}|([^\s"'][^\s"'&;,]*))`,
  'dgi',
);
// An env or YAML line: the value is everything after the separator.
const LINE = new RegExp(
  String.raw`^[ \t]{0,20}(?:export[ \t]+|- )?[A-Za-z0-9_-]{0,60}?(${KEY})[ \t]{0,5}[=:][ \t]{0,5}([^\s"'][^\n]*?)[ \t]*\r?$`,
  'dgim',
);
// The value on the following line, as in YAML blocks and pasted emails.
const NEXT_LINE = new RegExp(
  String.raw`${KEY}["']?[ \t]{0,5}:[ \t]{0,5}(?:[|>][+-]?)?[ \t]{0,5}\r?\n[ \t]{0,40}(\S+)[ \t]*\r?$`,
  'dgim',
);

const SURE: RegExp[] = [
  /authorization["']?[ \t]{0,5}[:=][ \t]{0,5}["']?(?:(?:bearer|basic|token|apikey|key)[ \t]{1,5})?([A-Za-z0-9._~+/=-]{16,})/dgi,
  /(?<![A-Za-z])Bearer[ \t]{1,5}((?=[A-Za-z._~+/=-]{0,200}\d)[A-Za-z0-9._~+/=-]{20,})/dg,
  /(?:x-api-key|api-key|x-auth-token)["']?[ \t]{0,5}[:=][ \t]{0,5}["']?([A-Za-z0-9._~+/=-]{8,})/dgi,
  /(?<![A-Za-z])(?:set-)?cookie:[ \t]{0,5}([^\r\n]{8,})/dgi,
  /<(?:password|passwd|pwd)>([^<\n]{1,500})<\//dgi,
  /(?<![A-Za-z0-9-])--(?:password|passwd)[ \t]{1,5}["']?([^\s"'-][^\s"']*)/dgi,
  /(?<![^\s])(?:-u|--user)[ \t]{1,5}["']?[^\s:"']{1,60}:((?!\d+(?![^\s"']))[^\s"'/]+)/dg,
];

// The password may itself hold "@" or "/", so it runs to the last "@" before the host.
const ADDRESS =
  /(?<![A-Za-z0-9+.-])[a-z][a-z0-9+.-]{1,30}:\/\/[^\s:/@"']{0,100}:(?!\d{1,5}[/?#])([^\s"']{1,200})@(?=[^\s/@"']{1,255}(?:[/?#\s"']|$))/dgi;

const NEAR =
  /(?:secret|token|api[_-]?key|access[_-]?key|account[_-]?key)[A-Za-z_-]{0,20}["']?[ \t]{0,5}[=: ][ \t]{0,5}["']?([A-Za-z0-9+/_-]{16,200})/dgi;
const HEX_ONLY = /^[a-f0-9-]+$/i;

const password = (start: number, end: number): Candidate => ({
  type: 'PASSWORD',
  category: 'password',
  certainty: 'sure',
  start,
  end,
});

function captured(
  text: string,
  pattern: RegExp,
  make: (
    start: number,
    end: number,
    value: string,
    match: RegExpExecArray,
  ) => Candidate | undefined,
): Candidate[] {
  const found: Candidate[] = [];
  for (const match of text.matchAll(pattern)) {
    const span = match.indices?.slice(1).findLast((pair) => pair !== undefined);
    if (!span) continue;
    const candidate = make(span[0], span[1], text.slice(span[0], span[1]), match);
    if (candidate) found.push(candidate);
  }
  return found;
}

// Lock files and minified code are full of random strings that are not secrets.
function looksGenerated(text: string): boolean {
  return (
    /integrity["']?[ :]{1,3}["']?sha\d{3}-/.test(text) ||
    text.split('\n').some((line) => line.length > 2000)
  );
}

export function findInContext(text: string): Candidate[] {
  const found = [
    ...captured(text, ASSIGNED, (start, end, value, match) => {
      const [, key = '', separator = ''] = match;
      const quoted = match[3] !== undefined || match[4] !== undefined;
      return looksLikePassword(value, {
        key,
        separator,
        quoted,
        after: text.slice(end, end + 4),
      })
        ? password(start, end)
        : undefined;
    }),
    ...captured(text, LINE, (start, _end, value, match) => {
      const separator = match[0].slice(0, -value.length).trimEnd().slice(-1);
      const rest = value.replace(/[ \t]+#[^\n]*$|[,;]+$/, '');
      return looksLikePassword(rest, {
        key: match[1] ?? '',
        separator,
        quoted: false,
        line: true,
      })
        ? password(start, start + rest.length)
        : undefined;
    }),
    ...captured(text, NEXT_LINE, (start, end, value) =>
      /[^A-Za-z:]/.test(value) && !value.endsWith(':') ? password(start, end) : undefined,
    ),
    ...SURE.flatMap((pattern) =>
      captured(text, pattern, (start, end) => ({
        ...password(start, end),
        type: 'AUTH_TOKEN',
      })),
    ),
    ...captured(text, ADDRESS, password),
  ];
  if (looksGenerated(text)) return found;
  return [
    ...found,
    ...captured(text, NEAR, (start, end, value) =>
      HEX_ONLY.test(value) || !/\d/.test(value) || entropy(value) < 3.5
        ? undefined
        : { type: 'SECRET', category: 'password', certainty: 'maybe', start, end },
    ),
  ];
}
