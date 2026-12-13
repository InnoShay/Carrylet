import type { Input, ToolId } from './contract.ts';
import { findSecrets } from './secrets/find.ts';

export interface Suggestion {
  tool: ToolId;
  score: number;
  reason: string;
}

// Detection only needs a look, so very large input is judged by its first part.
const LOOK = 100_000;

function json(text: string): Suggestion | undefined {
  const trimmed = text.trim();
  const whole =
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'));
  if (whole) return { tool: 'fixJson', score: 0.9, reason: 'Looks like JSON.' };
  if (/^[ \t]{0,3}```json\b/m.test(text)) {
    return { tool: 'fixJson', score: 0.8, reason: 'Has a JSON block.' };
  }
  return undefined;
}

const FRAME =
  /^[ \t]{1,8}at [^\n]{1,300}[:(]\d+|^[ \t]{1,8}File "[^"\n]{1,300}", line \d+|^Traceback \(most recent call last\)/m;
const STAMPED = /\b\d{2}:\d{2}:\d{2}\b|\b(?:INFO|WARN|WARNING|ERROR|DEBUG|FATAL)\b/;

function log(lines: string[], text: string): Suggestion | undefined {
  if (FRAME.test(text))
    return { tool: 'logTrim', score: 0.9, reason: 'Has a stack trace.' };
  if (lines.length >= 20 && lines.filter((line) => STAMPED.test(line)).length >= 20) {
    return { tool: 'logTrim', score: 0.8, reason: 'Lines carry times or levels.' };
  }
  return undefined;
}

const DIVIDER =
  /^[ \t]{0,3}\|?[ \t]*:?-{2,}:?[ \t]*(?:\|[ \t]*:?-{2,}:?[ \t]*){1,60}\|?[ \t]*$/;

function steadyFields(lines: string[], separator: string): boolean {
  const rows = lines.filter((line) => line.trim()).slice(0, 50);
  if (rows.length < 3) return false;
  const counts = rows.map((row) => row.split(separator).length);
  if ((counts[0] ?? 1) < 2 || !counts.every((count) => count === counts[0])) return false;
  // Sentences have a space after their commas; data rarely does.
  return separator !== ',' || rows.every((row) => !row.includes(', '));
}

function table(lines: string[]): Suggestion | undefined {
  const divider = lines.some(
    (line, i) => DIVIDER.test(line) && (lines[i - 1] ?? '').includes('|'),
  );
  if (divider) return { tool: 'tableMove', score: 0.9, reason: 'Has a Markdown table.' };
  if (['\t', ',', ';'].some((separator) => steadyFields(lines, separator))) {
    return { tool: 'tableMove', score: 0.75, reason: 'Rows have matching fields.' };
  }
  return undefined;
}

const MARKS = /^#{1,6} [^\n]|^[ \t]{0,3}```|\*\*[^*\n]{1,200}\*\*/m;

function formatted(text: string): Suggestion[] {
  if (!MARKS.test(text)) return [];
  return [
    { tool: 'cleanCopy', score: 0.7, reason: 'Has headings, bold or code.' },
    { tool: 'chatCard', score: 0.55, reason: 'Would make a tidy image.' },
  ];
}

function secret(text: string): Suggestion | undefined {
  const found = findSecrets(text).filter((item) => item.certainty === 'sure');
  const serious = found.some(
    (item) =>
      item.category === 'key' ||
      item.category === 'password' ||
      item.type === 'CARD' ||
      item.type === 'AADHAAR',
  );
  if (serious)
    return { tool: 'safePaste', score: 1, reason: 'Has a key, password or ID.' };
  // Above the threshold, below everything that names the kind of text.
  if (found.length > 0) {
    return { tool: 'safePaste', score: 0.5, reason: 'Has personal details.' };
  }
  return undefined;
}

export function detect(input: Input): Suggestion[] {
  if (input.second?.trim()) {
    return [{ tool: 'whatChanged', score: 1, reason: 'Two versions to compare.' }];
  }
  const text = input.text.slice(0, LOOK);
  const lines = text.split(/\r?\n/);
  return [secret(text), json(text), log(lines, text), table(lines), ...formatted(text)]
    .filter((item) => item !== undefined)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}
