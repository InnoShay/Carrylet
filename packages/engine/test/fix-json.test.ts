import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { FixJsonOptions } from '../src/contract.ts';
import { findJsonBlocks, fixJson } from '../src/json/fix-json.ts';

function fix(text: string, options: Omit<FixJsonOptions, 'tool'> = {}) {
  const out = fixJson({ text, options: { tool: 'fixJson', ...options } });
  if ('error' in out) throw new Error(out.detail);
  return out;
}

describe('valid JSON', () => {
  it('is only formatted, with every digit kept', () => {
    const out = fix('{"id":12345678901234567890,"price":1.50,"e":1E+3,"s":"a\\u0041"}');
    expect(out.text).toBe(
      '{\n  "id": 12345678901234567890,\n  "price": 1.50,\n  "e": 1E+3,\n  "s": "a\\u0041"\n}',
    );
    expect(out.warnings).toEqual(['Valid JSON. Formatted, data unchanged.']);
    expect(out.changes).toEqual([]);
  });

  it('shrinks and sorts keys', () => {
    expect(fix('{ "b": [ 1, {} ], "a": [] }', { indent: 0, sortKeys: true }).text).toBe(
      '{"a":[],"b":[1,{}]}',
    );
  });

  it('keeps both of two keys with the same name, and says so', () => {
    const out = fix('{"a":1,"a":2}', { indent: 0 });
    expect(out.text).toBe('{"a":1,"a":2}');
    expect(out.warnings).toContain(
      'The key "a" appears twice in one object. Both are kept.',
    );
  });

  it('gives back the same data for any JSON', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        const text = JSON.stringify([value]);
        const out = fix(text);
        expect(JSON.parse(out.text)).toEqual(JSON.parse(text));
        expect(fix(out.text, { indent: 0 }).text).toBe(text);
      }),
    );
  });

  it('handles very deep nesting', () => {
    const deep = `${'['.repeat(100000)}${']'.repeat(100000)}`;
    expect(fix(deep, { indent: 0 }).text).toBe(deep);
  });
});

describe('repairs', () => {
  const reasons = (text: string) =>
    fix(text).changes.map((c) => `${c.certain ? 'safe' : 'guess'}: ${c.reason}`);

  it.each([
    ['{"a":1,}', '{"a":1}', 'safe: Extra comma removed.'],
    ['{"a":1 "b":2}', '{"a":1,"b":2}', 'safe: Missing comma added.'],
    ["{'a':'x'}", '{"a":"x"}', 'safe: Quotes fixed.'],
    ['{a:1}', '{"a":1}', 'safe: Quotes fixed.'],
    ['{"a":True,"b":None}', '{"a":true,"b":null}', 'safe: Python value written as JSON.'],
    ['{"a":1 // one\n}', '{"a":1}', 'safe: Comment removed.'],
    ['{"a":NaN}', '{"a":null}', 'guess: NaN changed to null.'],
    ['{"a":[1,2', '{"a":[1,2]}', 'guess: Cut-off ending closed.'],
    ['{"a":"hel', '{"a":"hel"}', 'guess: Cut-off ending closed.'],
  ])('%j', (broken, fixed, reason) => {
    expect(fix(broken, { indent: 0 }).text).toBe(fixed);
    expect(reasons(broken)).toContain(reason);
  });

  it('names two repairs that sit side by side', () => {
    expect(reasons('{"ok":True,}')).toEqual([
      'safe: Python value written as JSON.',
      'safe: Extra comma removed.',
    ]);
  });

  it('counts safe fixes and guesses', () => {
    expect(fix("{'a':1,'b':NaN,}").warnings[0]).toMatch(
      /^Repaired: \d+ safe fix(es)?, 1 guess\. Check the guess\.$/,
    );
  });

  it('gives the line of each repair', () => {
    const [change] = fix('{\n  "a": 1,\n}').changes;
    expect(change?.start).toBeGreaterThan(0);
    expect(change?.line).toBe(2);
  });

  it('keeps big numbers through a repair', () => {
    expect(fix('{id: 12345678901234567890,}', { indent: 0 }).text).toBe(
      '{"id":12345678901234567890}',
    );
  });

  it('joins JSON lines into a list', () => {
    const out = fix('{"a":1}\n{"a":2}\n', { indent: 0 });
    expect(out.text).toBe('[{"a":1},{"a":2}]');
    expect(out.warnings[0]).toMatch(/^Repaired/);
  });

  it('warns about a cut-off ending and can drop the unfinished item', () => {
    const cut = '{"items":[{"id":1,"n":"a"},{"id":2,"n":"b';
    expect(fix(cut).warnings).toContain('The input was cut off. Check the last item.');
    expect(fix(cut, { indent: 0, dropLast: true }).text).toBe(
      '{"items":[{"id":1,"n":"a"}]}',
    );
  });
});

describe('two readings', () => {
  const text = '{\n "a": "say "hi" now"\n}';

  it('asks which one is meant', () => {
    const out = fix(text);
    expect(out.text).toBe('');
    expect(out.warnings).toEqual([
      'Stopped at line 2: two readings are possible. Pick one.',
    ]);
    expect(out.changes).toHaveLength(2);
  });

  it('keeps the quotes inside the text when chosen', () => {
    expect(fix(text, { indent: 0, reading: 'inside' }).text).toBe(
      '{"a":"say \\"hi\\" now"}',
    );
  });

  it('ends the text early when chosen', () => {
    expect(fix(text, { reading: 'ends' }).text).not.toBe('');
  });
});

describe('finding JSON in an answer', () => {
  const answer = 'Here you go:\n```json\n{"a":1}\n```\nand also [2, 3] works.';

  it('lists every block', () => {
    expect(findJsonBlocks(answer).map((b) => b.text)).toEqual(['{"a":1}', '[2, 3]']);
  });

  it('works on the chosen one', () => {
    expect(fix(answer, { indent: 0, block: 1 }).text).toBe('[2,3]');
    expect(fix(answer).warnings).toContain('2 JSON blocks found.');
  });

  it.each(['hello there', 'see [the docs] for more', ''])(
    'says %j is not JSON',
    (text) => {
      expect(fix(text).warnings).toEqual(['This does not look like JSON.']);
    },
  );
});

describe('safety', () => {
  it.each([
    '{'.repeat(20000),
    '['.repeat(20000),
    '"'.repeat(20000),
    '{"a":'.repeat(5000),
    '/*'.repeat(20000),
  ])('answers quickly on hostile text %#', (text) => {
    const started = performance.now();
    fixJson({ text });
    expect(performance.now() - started).toBeLessThan(3000);
  });

  it('never throws', () => {
    fc.assert(
      fc.property(
        fc.string({ unit: fc.constantFrom(...'{}[]":,\' \nab1.-\\/*'), maxLength: 40 }),
        (text) => {
          const out = fixJson({ text });
          if (!('error' in out) && out.text) JSON.parse(out.text);
        },
      ),
      { numRuns: 1000 },
    );
  });
});
