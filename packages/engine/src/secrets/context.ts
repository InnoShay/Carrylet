import type { Candidate } from './types.ts';

// The value is quoted, or runs to the next space or separator.
const VALUE = `(?:"([^"\\n]{1,200})"|'([^'\\n]{1,200})'|([^\\s"'&;,]{1,200}))`;
const PASSWORD = new RegExp(
  `(?<![A-Za-z])(?:password|passwd|pwd)["']?[ \\t]{0,5}[=:][ \\t]{0,5}${VALUE}`,
  'dgi',
);
const AUTHORIZATION =
  /(?<![A-Za-z])authorization["']?[ \t]{0,5}[:=][ \t]{0,5}["']?(?:bearer|basic|token)[ \t]{1,5}([A-Za-z0-9._~+/=-]{8,})/dgi;
const ADDRESS =
  /(?<![A-Za-z0-9+.-])[a-z][a-z0-9+.-]{1,30}:\/\/[^\s:/@"']{0,100}:([^\s/@"']{1,200})@/dgi;

// Words and shapes that stand where a password would go without being one.
const PLACEHOLDER =
  /^(?:[*x.•]+|<.*|\$.*|\{.*|%.*|string|null|none|undefined|true|false|your[_ -].*|.*\.value|process\.env.*)$/i;
const CALL = /^[A-Za-z_][\w.]{0,80}\($|\(\)$/;
const WORD = /^[A-Za-z]{1,12}$/;

// "password: it must be long" is a sentence, "password: swordfish" is not.
function isSentence(text: string, value: string, end: number): boolean {
  return WORD.test(value) && /^ {1,3}[A-Za-z]/.test(text.slice(end, end + 4));
}

const NEAR =
  /(?<![A-Za-z])(?:secret|token|api[_-]?key|access[_-]?key)[A-Za-z_-]{0,20}["']?[ \t]{0,5}[=: ][ \t]{0,5}["']?([A-Za-z0-9+/_-]{16,200})/dgi;
const HEX_ONLY = /^[a-f0-9-]+$/i;

function captured(
  text: string,
  pattern: RegExp,
  make: (start: number, end: number, value: string) => Candidate | undefined,
): Candidate[] {
  const found: Candidate[] = [];
  for (const match of text.matchAll(pattern)) {
    const span = match.indices?.slice(1).find((pair) => pair !== undefined);
    if (!span) continue;
    const candidate = make(span[0], span[1], text.slice(span[0], span[1]));
    if (candidate) found.push(candidate);
  }
  return found;
}

/** How mixed the characters are, in bits for each character. */
function entropy(value: string): number {
  const counts = new Map<string, number>();
  for (const mark of value) counts.set(mark, (counts.get(mark) ?? 0) + 1);
  return Array.from(counts.values()).reduce((sum, count) => {
    const share = count / value.length;
    return sum - share * Math.log2(share);
  }, 0);
}

// Lock files and minified code are full of random strings that are not secrets.
function looksGenerated(text: string): boolean {
  return (
    /integrity["']?[ :]{1,3}["']?sha\d{3}-/.test(text) ||
    text.split('\n').some((line) => line.length > 2000)
  );
}

export function findInContext(text: string): Candidate[] {
  const password = (start: number, end: number, value: string): Candidate | undefined =>
    PLACEHOLDER.test(value) || CALL.test(value) || isSentence(text, value, end)
      ? undefined
      : { type: 'PASSWORD', category: 'password', certainty: 'sure', start, end };

  const found = [
    ...captured(text, PASSWORD, password),
    ...captured(text, AUTHORIZATION, (start, end) => ({
      type: 'AUTH_TOKEN',
      category: 'password',
      certainty: 'sure',
      start,
      end,
    })),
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
