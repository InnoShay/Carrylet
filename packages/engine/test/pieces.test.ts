import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fromMarkdown, pieces } from '../src/clean-copy/from-markdown.ts';

const LINES = [
  '',
  '',
  'words here',
  'more words',
  '# Title',
  '- item',
  '1. first',
  '  indented',
  '    four in',
  '> quoted',
  '```',
  '```js',
  '````',
  '~~~',
  '``` not ` a fence',
  '  ```',
  '- ```',
  '| a | b |',
  '|---|---|',
  '---',
  '===',
  '<!-- note -->',
  '[ref]: https://example.com',
  'see [ref] and [a b]',
  '> [ref]: https://example.com',
  '- [ref]: https://example.com',
  '[a',
  'b]: https://example.com',
  '\u00a0',
  '\u3000',
  '> ```',
  '**bold** and `code`',
];

describe('reading long text in pieces', () => {
  it('gives exactly what reading it whole gives', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...LINES), { maxLength: 30 }), (lines) => {
        const text = lines.join('\n');
        const parts = pieces(text, 1);
        expect(parts.join('')).toBe(text);
        expect(parts.flatMap((part) => fromMarkdown(part))).toEqual(fromMarkdown(text));
      }),
      { numRuns: 5000 },
    );
  });

  it('reads Windows line endings the same way', () => {
    const text = 'intro\n\nwords\n\n```\nfirst\n\nsecond\n```\n\nafter **bold**\n';
    const windows = text.replaceAll('\n', '\r\n');
    expect(pieces(windows, 1).flatMap((part) => fromMarkdown(part))).toEqual(
      fromMarkdown(text),
    );
  });

  it('does cut ordinary long text', () => {
    expect(pieces('words\n\n# Title\n\nmore\n', 1).length).toBeGreaterThan(1);
  });
});
