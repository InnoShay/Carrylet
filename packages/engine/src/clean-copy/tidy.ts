import type { CleanCopyOptions } from '../contract.ts';
import type { Block, Inline } from './tree.ts';

// Zero-width space, word joiner, byte order mark, soft hyphen. Joiners that
// Hindi and emoji need, and direction marks, are deliberately not here.
export const HIDDEN = /[​⁠﻿­]/g;
const CITATION = /[ \t]?(?:【[^】\n]{0,100}】|\[\d{1,3}(?:[,–-] ?\d{1,3}){0,8}\])/g;

function tidyText(text: string, options: CleanCopyOptions): string {
  let out = text.replace(HIDDEN, '');
  if (options.removeCitations) out = out.replace(CITATION, '');
  if (options.removeEmoji) out = out.replace(/[ \t]?\p{RGI_Emoji}/gv, '');
  if (options.keyboardPunctuation) {
    out = out
      .replace(/[“”„]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[–—]/g, '-')
      .replaceAll('…', '...');
  }
  return out;
}

function inlines(items: Inline[], options: CleanCopyOptions): Inline[] {
  // Parsers split text at marks; rules such as citations need it whole.
  const merged: Inline[] = [];
  for (const item of items) {
    const last = merged.at(-1);
    if (item.kind === 'text' && last?.kind === 'text') {
      merged[merged.length - 1] = { kind: 'text', text: last.text + item.text };
    } else {
      merged.push(item);
    }
  }
  return merged.map((item) => {
    if (item.kind === 'text') return { kind: 'text', text: tidyText(item.text, options) };
    if ('children' in item) return { ...item, children: inlines(item.children, options) };
    return item;
  });
}

export function tidy(blocks: Block[], options: CleanCopyOptions): Block[] {
  return blocks.map((block): Block => {
    switch (block.kind) {
      case 'paragraph':
      case 'heading':
        return { ...block, children: inlines(block.children, options) };
      case 'list':
        return {
          ...block,
          items: block.items.map((item) => ({
            ...item,
            blocks: tidy(item.blocks, options),
          })),
        };
      case 'quote':
        return { ...block, blocks: tidy(block.blocks, options) };
      case 'table': {
        const cell = (items: Inline[]) => inlines(items, options);
        return {
          ...block,
          head: block.head.map(cell),
          rows: block.rows.map((row) => row.map(cell)),
        };
      }
      default:
        return block;
    }
  });
}
