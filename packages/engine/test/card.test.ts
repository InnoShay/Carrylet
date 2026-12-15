import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { colour } from '../src/card/colour.ts';
import { pack } from '../src/card/pack.ts';
import { cardParts as named } from '../src/card/parts.ts';
import { plainText } from '../src/clean-copy/tree.ts';

const cardParts = (...input: Parameters<typeof named>) =>
  named(...input).map((part) => part.block);

describe('parts of a card', () => {
  it('splits a list into items that keep their numbers', () => {
    const parts = cardParts('3. a\n4. b');
    expect(parts).toMatchObject([
      { kind: 'list', start: 3 },
      { kind: 'list', start: 4 },
    ]);
  });

  it('wraps long code lines with a mark and cuts long code into chunks', () => {
    const code = `\`\`\`js\n${'x'.repeat(100)}\n${Array.from({ length: 30 }, (_, i) => `l${i}`).join('\n')}\n\`\`\``;
    const parts = cardParts(code, { charsPerLine: 40 });
    const texts = parts.map((part) => (part.kind === 'code' ? part.text : ''));
    expect(parts.length).toBeGreaterThan(1);
    expect(texts[0]).toContain('↪ ');
    expect(
      texts
        .join('\n')
        .split('\n')
        .every((line) => line.length <= 40),
    ).toBe(true);
    expect(texts.join('').replace(/[\n↪ ]/g, '')).toContain('x'.repeat(100));
  });

  it('turns a wide table into lines', () => {
    const parts = cardParts('|a|b|c|d|e|\n|-|-|-|-|-|\n|1|2|3|4|5|');
    expect(parts.some((part) => part.kind === 'table')).toBe(false);
    expect(
      parts
        .map((part) => (part.kind === 'paragraph' ? plainText(part.children) : ''))
        .join(),
    ).toContain('a: 1');
  });

  it('keeps a narrow table', () => {
    expect(cardParts('|a|b|\n|-|-|\n|1|2|')[0]?.kind).toBe('table');
  });

  it('cuts a very long paragraph between sentences without losing any', () => {
    const text = Array.from(
      { length: 40 },
      (_, i) => `This is sentence number ${i}.`,
    ).join(' ');
    const parts = cardParts(text);
    expect(parts.length).toBeGreaterThan(1);
    const back = parts
      .map((part) => (part.kind === 'paragraph' ? plainText(part.children) : ''))
      .join(' ');
    expect(back.replace(/\s+/g, ' ').trim()).toBe(text);
  });
});

describe('slides', () => {
  it('fills each slide in order', () => {
    expect(pack([4, 4, 4, 10, 2], 10, 1)).toEqual([[0, 1], [2], [3], [4]]);
  });

  it('keeps every part, in order, whatever the heights', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 50 }), { maxLength: 30 }),
        (heights) => {
          const slides = pack(heights, 40, 2);
          expect(slides.flat()).toEqual(heights.map((_, i) => i));
          for (const slide of slides.filter((each) => each.length > 1)) {
            const used = slide.reduce((sum, i) => sum + (heights[i] ?? 0) + 2, -2);
            expect(used).toBeLessThanOrEqual(40);
          }
        },
      ),
    );
  });
});

describe('colouring code', () => {
  it('gives back the same text, with words, strings, numbers and notes marked', () => {
    const line = 'const a = "x // y" + 42; // note';
    const pieces = colour(line);
    expect(pieces.map((p) => p.text).join('')).toBe(line);
    expect(pieces.filter((p) => p.kind).map((p) => [p.kind, p.text])).toEqual([
      ['word', 'const'],
      ['text', '"x // y"'],
      ['number', '42'],
      ['note', '// note'],
    ]);
  });

  it('is quick on hostile input', () => {
    const started = performance.now();
    colour(`"${'\\'.repeat(100000)}`);
    colour('/'.repeat(100000));
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
