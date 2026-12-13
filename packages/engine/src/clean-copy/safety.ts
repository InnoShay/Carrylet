import { HIDDEN } from './tidy.ts';

// Marks are dropped first, so "un**bold**" and "unbold" count as the same word.
const words = (text: string) =>
  text
    .replace(HIDDEN, '')
    .replace(/[*_~`\\]/g, '')
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

// Parts of Markdown that are syntax rather than words.
const syntax = (markdown: string) =>
  markdown
    .replace(/^[ \t]{0,3}(?:```|~~~)[^\n]*$/gm, ' ')
    .replace(/&#?\w{1,12};/g, ' ')
    .replace(/\[\^[^\]\s]{1,40}\]/g, ' ')
    .replace(/^([ \t]{0,40}(?:[-*+]|\d{1,9}[.)]) {1,4})\[[ xX]\]/gm, '$1')
    .replace(/^[ \t]{0,3}\d{1,9}[.)] /gm, ' ');

/** Words that were in the source and are nowhere in the result. */
export function missingWords(source: string, result: string, chosen: string[]): string[] {
  const left = new Map<string, number>();
  for (const word of words(`${result} ${chosen.join(' ')}`)) {
    left.set(word, (left.get(word) ?? 0) + 1);
  }
  return words(syntax(source)).filter((word) => {
    const count = left.get(word) ?? 0;
    left.set(word, count - 1);
    return count <= 0;
  });
}
