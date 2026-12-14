import { describe, expect, it } from 'vitest';
import { chunksOf } from './chunks.ts';

describe('chunksOf', () => {
  it('keeps every character, in whole lines', () => {
    for (const text of ['', 'one', 'a\nb\nc\n', 'a\n\n\nb', '\n\n']) {
      const chunks = chunksOf(text, 2);
      expect(chunks.map((chunk) => chunk.text).join('')).toBe(text);
      expect(chunks.every((chunk) => chunk.lines <= 2)).toBe(true);
    }
  });

  it('cuts after line breaks only', () => {
    expect(chunksOf('a\nb\nc', 2).map((chunk) => chunk.text)).toEqual(['a\nb\n', 'c']);
  });
});
