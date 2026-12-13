import { type Block, plainText } from './tree.ts';

const OPENER =
  /^(?:sure|certainly|of course|absolutely|great question|good question|here(?:'s|’s| is| are| you go)|happy to help|no problem)\b/i;
const CLOSING =
  /(?:let me know|hope this helps|would you like|if you(?:'d|’d| would)? like|feel free to|anything else|happy to help)/i;

export interface Chatter {
  index: number;
  text: string;
}

/** Only the first and last paragraph are ever considered. */
export function findChatter(blocks: Block[]): Chatter[] {
  const at = (index: number, pattern: RegExp): Chatter[] => {
    const block = blocks[index];
    if (block?.kind !== 'paragraph') return [];
    const text = plainText(block.children);
    return text.length < 200 && pattern.test(text.trim()) ? [{ index, text }] : [];
  };
  // A message that is only one paragraph is the content itself.
  if (blocks.length < 2) return [];
  return [...at(0, OPENER), ...at(blocks.length - 1, CLOSING)];
}
