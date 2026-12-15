import { diffWordsWithSpace } from 'diff';

export interface Piece {
  text: string;
  changed: boolean;
}

const MOST_CHARACTERS = 4000;

/** The two sides of a changed block, split into the words that differ and the rest. */
export function wordPieces(
  before: string,
  after: string,
): { before: Piece[]; after: Piece[] } {
  const whole = {
    before: [{ text: before, changed: false }],
    after: [{ text: after, changed: false }],
  };
  // Very long blocks are shown whole: marking every word there helps nobody.
  if (before.length + after.length > MOST_CHARACTERS) return whole;
  const parts = diffWordsWithSpace(before, after);
  return {
    before: parts
      .filter((p) => !p.added)
      .map((p) => ({ text: p.value, changed: p.removed })),
    after: parts
      .filter((p) => !p.removed)
      .map((p) => ({ text: p.value, changed: p.added })),
  };
}
