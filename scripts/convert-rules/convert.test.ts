import { readFileSync } from 'node:fs';
import { parse } from 'smol-toml';
import { describe, expect, it } from 'vitest';
import { RULES } from '../../packages/engine/src/secrets/rules.generated.ts';
import { findByRules } from '../../packages/engine/src/secrets/rules.ts';
import { convertRules } from './convert.ts';
import { hasNestedRepeat, sampleOf, toSource } from './emit.ts';
import { parsePattern } from './pattern.ts';

const file = parse(
  readFileSync('scripts/convert-rules/source/gitleaks.toml', 'utf8'),
) as {
  rules: { id: string; regex?: string }[];
};
const sources = new Map(file.rules.map((rule) => [rule.id, rule.regex ?? '']));
const convert = (pattern: string) => new RegExp(toSource(parsePattern(pattern)));

describe('pattern conversion', () => {
  it('folds case only where the flag applies', () => {
    expect(convert('(?i)abc').test('aBC')).toBe(true);
    expect(convert('a(?i:b)c').test('aBc')).toBe(true);
    expect(convert('a(?i:b)c').test('aBC')).toBe(false);
    expect(convert('(?i)a(?-i:b)').test('AB')).toBe(false);
    expect(convert('x(?:(?i)y)z').test('xYz')).toBe(true);
    expect(convert('x(?:(?i)y)z').test('xyZ')).toBe(false);
  });

  it('folds classes and ranges', () => {
    expect(convert('(?i)^[a-f0-9]{2}$').test('Af')).toBe(true);
    expect(convert('(?i)^[^a]$').test('A')).toBe(false);
  });

  it('keeps the meaning of other forms', () => {
    expect(convert('(?s:a.b)').test('a\nb')).toBe(true);
    expect(convert('a.b').test('a\nb')).toBe(false);
    expect(convert('ab\\z').test('abc')).toBe(false);
    expect(convert('^[[:alnum:]]+$').test('a1')).toBe(true);
    expect(convert('(?P<name>a)b').exec('ab')?.[1]).toBe('a');
  });

  it('refuses what it cannot read', () => {
    expect(() => parsePattern('\\p{Greek}')).toThrow();
    expect(() => parsePattern('(?U)a')).toThrow();
    expect(() => parsePattern('[[:space:]]')).toThrow();
  });

  it('spots repeats of something that varies', () => {
    expect(hasNestedRepeat(parsePattern('(?:a+)+'))).toBe(true);
    expect(hasNestedRepeat(parsePattern('(?:\\.[a-z]{1,9})*'))).toBe(true);
    expect(hasNestedRepeat(parsePattern('(?:[a-z]{8}-){3}a+(?:b+)?'))).toBe(false);
  });

  it('reports what it leaves out, with a reason', () => {
    const { rules, rejected } = convertRules(file);
    expect(rules).toHaveLength(RULES.length);
    expect(rejected.every((item) => item.why)).toBe(true);
    expect(rules.length + rejected.length).toBe(file.rules.length);
  });
});

// Samples are built at test time, so no key-shaped text is ever stored.
describe.each(RULES.map((rule) => [rule.id, rule] as const))('rule %s', (id, rule) => {
  const sample = sampleOf(parsePattern(sources.get(id) ?? ''));

  it('matches its own shape', () => {
    const text = `${rule.keywords[0]} ${sample}`;
    expect(findByRules(text, [rule]).length).toBeGreaterThan(0);
  });

  it('does not match its keywords alone', () => {
    expect(findByRules(rule.keywords.join(' '), [rule])).toEqual([]);
  });
});

describe('all rules together', () => {
  const keywords = [...new Set(RULES.flatMap((rule) => rule.keywords))].join(' ');

  it.each([
    'a'.repeat(100_000),
    'a.'.repeat(50_000),
    'key = '.repeat(15_000),
    ' '.repeat(100_000),
  ])('stay fast on hostile text %#', (filler) => {
    const started = performance.now();
    findByRules(`${keywords} ${filler}`, RULES);
    expect(performance.now() - started).toBeLessThan(5000);
  });
});

describe.each(RULES.map((rule) => [rule.id, rule] as const))('rule %s', (id, rule) => {
  it('covers most of a sample, not a small part of it', () => {
    const sample = sampleOf(parsePattern(sources.get(id) ?? ''));
    const found = findByRules(`${rule.keywords[0]} ${sample}`, [rule]);
    const longest = Math.max(...found.map((item) => item.end - item.start));
    expect(longest).toBeGreaterThanOrEqual(8);
  });
});
