import type { Block, Inline, Item } from './tree.ts';

export interface Style {
  strong(text: string): string;
  em(text: string): string;
  strike(text: string): string;
  code(text: string): string;
  codeBlock(text: string): string;
  heading(text: string): string;
  link(label: string, href: string): string;
  bullet: string;
  quote: string;
  maxDepth: number;
}

const same = (text: string) => text;
const fence = (text: string) => `\`\`\`\n${text}\n\`\`\``;
const withAddress = (label: string, href: string) => `${label} (${href})`;

export const PLAIN: Style = {
  strong: same,
  em: same,
  strike: same,
  code: same,
  codeBlock: same,
  heading: same,
  link: withAddress,
  bullet: '-',
  quote: '',
  maxDepth: 8,
};

export const STYLES: Record<'whatsapp' | 'slack' | 'linkedin' | 'plain', Style> = {
  plain: PLAIN,
  linkedin: { ...PLAIN, bullet: '•' },
  whatsapp: {
    ...PLAIN,
    strong: (text) => `*${text}*`,
    em: (text) => `_${text}_`,
    strike: (text) => `~${text}~`,
    code: (text) => `\`${text}\``,
    codeBlock: fence,
    heading: (text) => `*${text}*`,
    quote: '> ',
    maxDepth: 2,
  },
  slack: {
    ...PLAIN,
    strong: (text) => `*${text}*`,
    em: (text) => `_${text}_`,
    strike: (text) => `~${text}~`,
    code: (text) => `\`${text}\``,
    codeBlock: fence,
    heading: (text) => `*${text}*`,
    link: (label, href) => `<${href}|${label}>`,
    bullet: '•',
    quote: '> ',
  },
};

// Marks only work when they touch a letter, so outer spaces stay outside them.
function wrap(mark: (text: string) => string, text: string): string {
  const inner = text.trim();
  if (!inner) return text;
  const start = text.indexOf(inner);
  return text.slice(0, start) + mark(inner) + text.slice(start + inner.length);
}

function inlineText(items: Inline[], style: Style): string {
  return items
    .map((item) => {
      switch (item.kind) {
        case 'text':
          return item.text;
        case 'code':
          return style.code(item.text);
        case 'break':
          return '\n';
        case 'image':
          return item.alt && item.src
            ? `${item.alt} (${item.src})`
            : item.alt || item.src;
        case 'link': {
          const label = inlineText(item.children, style);
          const address = item.href.replace(/^mailto:/, '');
          if (!item.href) return label;
          return !label || label === item.href || label === address
            ? address
            : style.link(label, item.href);
        }
        default:
          return wrap(style[item.kind], inlineText(item.children, style));
      }
    })
    .join('');
}

const indent = (text: string, by: string) =>
  text
    .split('\n')
    .map((line) => (line ? by + line : line))
    .join('\n');

function listText(
  items: Item[],
  ordered: boolean,
  start: number,
  style: Style,
  depth: number,
) {
  return items
    .map((item, i) => {
      const mark = ordered ? `${start + i}.` : style.bullet;
      const box = item.checked === undefined ? '' : item.checked ? '☑ ' : '☐ ';
      const nested = depth + 1 < style.maxDepth;
      const parts = item.blocks.map((block, index) => {
        const text = blockText(block, style, block.kind === 'list' ? depth + 1 : depth);
        if (index === 0) return text;
        // Beyond the deepest level the destination shows, lists stop moving in.
        return block.kind === 'list' && !nested ? text : indent(text, '  ');
      });
      return `${mark} ${box}${parts.join('\n')}`;
    })
    .join('\n');
}

function tableText(block: Extract<Block, { kind: 'table' }>, style: Style): string {
  const head = block.head.map((cell) => inlineText(cell, style));
  if (block.rows.length === 0) return head.join(', ');
  return block.rows
    .map((row) =>
      row
        .map((cell, i) => {
          const value = inlineText(cell, style);
          return head[i] ? `${head[i]}: ${value}` : value;
        })
        .join('\n'),
    )
    .join('\n\n');
}

function blockText(block: Block, style: Style, depth: number): string {
  switch (block.kind) {
    case 'paragraph':
      return inlineText(block.children, style);
    case 'heading': {
      // A heading is already bold, so bold inside it would double the marks.
      const plain = { ...style, strong: same };
      return wrap(style.heading, inlineText(block.children, plain));
    }
    case 'code':
      return style.codeBlock(block.text);
    case 'list':
      return listText(block.items, block.ordered, block.start, style, depth);
    case 'quote':
      return indent(toText(block.blocks, style), style.quote);
    case 'table':
      return tableText(block, style);
    case 'rule':
      return '---';
  }
}

export const toText = (blocks: Block[], style: Style): string =>
  blocks
    .map((block) => blockText(block, style, 0))
    .filter(Boolean)
    .join('\n\n');
