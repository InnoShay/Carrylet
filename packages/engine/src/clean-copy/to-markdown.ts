import type { Block, Inline } from './tree.ts';

// Only what would change the meaning is escaped, so tidy text stays readable.
function escapeText(text: string): string {
  return text
    .replace(/[\\`*[\]<~]|&(?=#?\w{1,32};)/g, '\\$&')
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_');
}

const escapeStart = (line: string) =>
  line
    .replace(/^([ \t]{0,3})(#{1,6}(?= )|>|[-+](?= )|[=-](?=[=\- \t]*$))/, '$1\\$2')
    .replace(/^(\d{1,9})([.)] )/, '$1\\$2');

function ticks(text: string, least: number): string {
  let longest = 0;
  for (const [run] of text.matchAll(/`+/g)) longest = Math.max(longest, run.length);
  return '`'.repeat(Math.max(least, longest + 1));
}

function inlineMarkdown(items: Inline[]): string {
  return items
    .map((item) => {
      switch (item.kind) {
        case 'text':
          return escapeText(item.text);
        case 'code': {
          const mark = ticks(item.text, 1);
          const pad = item.text.startsWith('`') || item.text.endsWith('`') ? ' ' : '';
          return `${mark}${pad}${item.text}${pad}${mark}`;
        }
        case 'break':
          return '\n';
        case 'image':
          return `![${escapeText(item.alt)}](${item.src})`;
        case 'link': {
          const label = inlineMarkdown(item.children);
          // Spaces and brackets would end the address early.
          const href = item.href.replace(
            /[\s()<>]/g,
            (mark) => `%${mark.charCodeAt(0).toString(16).padStart(2, '0')}`,
          );
          return href ? `[${label}](${href})` : label;
        }
        default: {
          const mark = { strong: '**', em: '_', strike: '~~' }[item.kind];
          return `${mark}${inlineMarkdown(item.children)}${mark}`;
        }
      }
    })
    .join('');
}

const lines = (text: string) => text.split('\n').map(escapeStart).join('\n');

function blockMarkdown(block: Block): string {
  switch (block.kind) {
    case 'paragraph':
      return lines(inlineMarkdown(block.children));
    case 'heading':
      return `${'#'.repeat(block.level)} ${inlineMarkdown(block.children)}`;
    case 'code': {
      const mark = ticks(block.text, 3);
      return `${mark}${block.language}\n${block.text}\n${mark}`;
    }
    case 'list': {
      // Two paragraphs in one item need a blank line between them to stay two.
      const loose = block.items.some(
        (item) => item.blocks.filter((each) => each.kind === 'paragraph').length > 1,
      );
      return block.items
        .map((item, i) => {
          const mark = block.ordered ? `${block.start + i}.` : '-';
          const box = item.checked === undefined ? '' : item.checked ? '[x] ' : '[ ] ';
          const body = item.blocks.map(blockMarkdown).join(loose ? '\n\n' : '\n');
          return `${mark} ${box}${body.replace(/\n(?!\n)/g, `\n${' '.repeat(mark.length + 1)}`)}`;
        })
        .join('\n');
    }
    case 'quote':
      return toMarkdown(block.blocks)
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n');
    case 'table': {
      const row = (cells: Inline[][]) =>
        `| ${cells.map((cell) => inlineMarkdown(cell).replaceAll('|', '\\|').replaceAll('\n', ' ')).join(' | ')} |`;
      const divider = `|${block.head.map(() => '---').join('|')}|`;
      return [row(block.head), divider, ...block.rows.map(row)].join('\n');
    }
    case 'rule':
      return '---';
  }
}

export const toMarkdown = (blocks: Block[]): string =>
  blocks.map(blockMarkdown).join('\n\n');
