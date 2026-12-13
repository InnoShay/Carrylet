import { passesLuhn, passesVerhoeff } from './checksums.ts';
import type { Candidate } from './types.ts';

const digitsOf = (value: string) => value.replace(/\D/g, '');

const isIp = (value: string) => value.split('.').every((part) => Number(part) <= 255);

const RULES: [type: string, pattern: RegExp, valid?: (value: string) => boolean][] = [
  [
    'EMAIL',
    /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}(?![A-Za-z0-9-])(?!:[\w.~-]{0,100}\/)/g,
  ],
  [
    'UPI',
    /(?<![A-Za-z0-9._-])[A-Za-z0-9._-]{2,60}@(?:okaxis|okhdfcbank|okicici|oksbi|ybl|paytm|upi|ibl|axl|apl|fbl)(?![A-Za-z0-9.-])/g,
  ],
  [
    'PHONE',
    /(?<![\w+])\+\d[\d -]{7,16}\d(?!\w)/g,
    // "+2023 2024 2025" is a run of years.
    (value) => !/^\+(?:19|20)\d\d(?:[ -](?:19|20)\d\d)+$/.test(value),
  ],
  ['PHONE', /(?<![\w.-])[6-9]\d{4}[ -]\d{5}(?![\w.-])/g],
  [
    'CARD',
    /(?<![\w.-])[3-6]\d[\d -]{9,21}\d(?![\w.-])/g,
    (value) => {
      const digits = digitsOf(value);
      return digits.length >= 13 && digits.length <= 19 && passesLuhn(digits);
    },
  ],
  [
    'AADHAAR',
    /(?<![\w.+-])[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![\w.-])/g,
    (value) => passesVerhoeff(digitsOf(value)),
  ],
  ['PAN', /(?<![A-Za-z0-9])[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z](?![A-Za-z0-9])/g],
  [
    'IP',
    /(?<![\w.])(?<!(?:section|version|chapter|clause|§)[ \t]{0,3})\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(?![\w.])/gi,
    isIp,
  ],
];

export function findPersonal(text: string): Candidate[] {
  return RULES.flatMap(([type, pattern, valid]) =>
    Array.from(text.matchAll(pattern))
      .filter((match) => valid?.(match[0]) ?? true)
      .map(
        (match): Candidate => ({
          type,
          category: 'personal',
          certainty: 'sure',
          start: match.index,
          end: match.index + match[0].length,
        }),
      ),
  );
}
