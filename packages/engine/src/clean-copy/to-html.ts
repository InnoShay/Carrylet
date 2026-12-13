import type { Block, Inline } from './tree.ts';

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (mark) => `&#${mark.charCodeAt(0)};`);

// Anything else, such as a script address, is written out as words.
const SAFE_LINK = /^(?:https?:|mailto:)/i;

function inlineHtml(items: Inline[]): string {
  return items
    .map((item) => {
      switch (item.kind) {
        case 'text':
          return escapeHtml(item.text);
        case 'code':
          return `<code>${escapeHtml(item.text)}</code>`;
        case 'break':
          return '<br>';
        case 'image':
          // Never an image tag: that would load from another site.
          return escapeHtml(
            [item.alt, item.src && `(${item.src})`].filter(Boolean).join(' '),
          );
        case 'link': {
          const label = inlineHtml(item.children) || escapeHtml(item.href);
          return SAFE_LINK.test(item.href)
            ? `<a href="${escapeHtml(item.href)}">${label}</a>`
            : label;
        }
        default: {
          const tag = { strong: 'strong', em: 'em', strike: 's' }[item.kind];
          return `<${tag}>${inlineHtml(item.children)}</${tag}>`;
        }
      }
    })
    .join('');
}

function blockHtml(block: Block): string {
  switch (block.kind) {
    case 'paragraph':
      return `<p>${inlineHtml(block.children)}</p>`;
    case 'heading':
      return `<h${block.level}>${inlineHtml(block.children)}</h${block.level}>`;
    case 'code':
      return `<pre><code>${escapeHtml(block.text)}</code></pre>`;
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      const start = block.ordered && block.start !== 1 ? ` start="${block.start}"` : '';
      const items = block.items.map((item) => {
        const box = item.checked === undefined ? '' : item.checked ? '☑ ' : '☐ ';
        const [first, ...rest] = item.blocks;
        const head =
          first?.kind === 'paragraph'
            ? inlineHtml(first.children)
            : first
              ? blockHtml(first)
              : '';
        return `<li>${box}${head}${rest.map(blockHtml).join('')}</li>`;
      });
      return `<${tag}${start}>${items.join('')}</${tag}>`;
    }
    case 'quote':
      return `<blockquote>${toHtml(block.blocks)}</blockquote>`;
    case 'table': {
      const row = (cells: Inline[][], tag: string) =>
        `<tr>${cells.map((cell) => `<${tag}>${inlineHtml(cell)}</${tag}>`).join('')}</tr>`;
      return `<table>${row(block.head, 'th')}${block.rows.map((cells) => row(cells, 'td')).join('')}</table>`;
    }
    case 'rule':
      return '<hr>';
  }
}

export const toHtml = (blocks: Block[]): string => blocks.map(blockHtml).join('');
