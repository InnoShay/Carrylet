import { diffArrays } from 'diff';

const sentences = (text: string) =>
  text
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

// A number, a month, a weekday or a capitalised word that is not starting a sentence.
const FACT =
  /\b\d[\d,.:/-]*\d\b|\b\d\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b|(?<=[a-z,;] )[A-Z][a-z]{1,30}\b/g;

const factsIn = (sentence: string): string[] => sentence.match(FACT) ?? [];

const NO = /\b(?:not|no|never|none|nothing|nobody|without|cannot)\b|n['’]t\b/i;

const words = (sentence: string) =>
  new Set(sentence.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []);

function alike(a: string, b: string): number {
  const left = words(a);
  const right = words(b);
  let shared = 0;
  for (const word of left) if (right.has(word)) shared++;
  return shared / Math.max(1, left.size);
}

export interface Prose {
  removed: string[];
  facts: { from: string; to: string }[];
  /** Sentences that said no and no longer do. */
  flipped: { from: string; to: string }[];
  /** The two were too far apart to line up. */
  gaveUp: boolean;
}

export function compareProse(before: string, after: string): Prose {
  const result: Prose = { removed: [], facts: [], flipped: [], gaveUp: false };
  const found = diffArrays(sentences(before), sentences(after), { maxEditLength: 2000 });
  result.gaveUp = found === undefined;
  const parts = found ?? [];
  let gone: string[] = [];
  const settle = (added: string[]) => {
    const free = new Set(added.slice(0, 50));
    for (const sentence of gone) {
      const match = [...free].find((other) => alike(sentence, other) >= 0.6);
      if (match === undefined) {
        result.removed.push(sentence);
        continue;
      }
      free.delete(match);
      if (NO.test(sentence) && !NO.test(match))
        result.flipped.push({ from: sentence, to: match });
      const kept = factsIn(match);
      const lost = factsIn(sentence).filter((fact) => !kept.includes(fact));
      if (lost.length > 0) {
        const old = factsIn(sentence);
        const fresh = kept.filter((fact) => !old.includes(fact));
        result.facts.push({ from: lost.join(', '), to: fresh.join(', ') });
      }
    }
    gone = [];
  };
  for (const part of parts) {
    if (part.removed) gone.push(...part.value.slice(0, 2000));
    else settle(part.added ? part.value : []);
  }
  settle([]);
  return result;
}
