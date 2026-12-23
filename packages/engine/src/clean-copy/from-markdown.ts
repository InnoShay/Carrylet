import MarkdownIt from 'markdown-it';
import type { Block, Inline, Item } from './tree.ts';

type Token = ReturnType<ReturnType<typeof MarkdownIt>['parse']>[number];

// Raw HTML stays text, so nothing pasted is ever treated as markup.
const parser = MarkdownIt({ html: false, linkify: false });
parser.validateLink = () => true;

// "3*4*5", "a*b" and "__init__" are written as they look, not as emphasis. This
// runs only on ordinary text, never inside code.
const WORD_MARK = /[\p{L}\p{N}]/u;
const DUNDER = /__[A-Za-z0-9_]{1,80}?__(?![A-Za-z0-9_])/y;
parser.inline.ruler.before('emphasis', 'literal', (state, silent) => {
  const { src, pos } = state;
  const before = src[pos - 1] ?? '';
  let text = '';
  if (src[pos] === '*' && WORD_MARK.test(before) && WORD_MARK.test(src[pos + 1] ?? '')) {
    text = '*';
  } else if (src[pos] === '_' && !/[A-Za-z0-9_]/.test(before)) {
    DUNDER.lastIndex = pos;
    text = DUNDER.exec(src)?.[0] ?? '';
  }
  if (!text) return false;
  if (!silent) state.pending += text;
  state.pos += text.length;
  return true;
});

function inlines(tokens: Token[]): Inline[] {
  const root: Inline[] = [];
  const open: Inline[][] = [root];
  const add = (inline: Inline) => open.at(-1)?.push(inline);
  for (const token of tokens) {
    if (token.nesting === -1) {
      open.pop();
    } else if (token.nesting === 1) {
      const children: Inline[] = [];
      if (token.type === 'link_open') {
        add({ kind: 'link', href: String(token.attrGet('href') ?? ''), children });
      } else {
        const kind =
          token.type === 'strong_open'
            ? 'strong'
            : token.type === 'em_open'
              ? 'em'
              : 'strike';
        add({ kind, children });
      }
      open.push(children);
    } else if (token.type === 'code_inline') {
      add({ kind: 'code', text: token.content });
    } else if (token.type === 'softbreak' || token.type === 'hardbreak') {
      add({ kind: 'break' });
    } else if (token.type === 'image') {
      add({ kind: 'image', src: String(token.attrGet('src') ?? ''), alt: token.content });
    } else if (token.content) {
      add({ kind: 'text', text: token.content });
    }
  }
  return root;
}

function taskItem(blocks: Block[]): Item {
  const [first] = blocks;
  if (first?.kind !== 'paragraph') return { blocks };
  const [start, ...rest] = first.children;
  const box = start?.kind === 'text' ? /^\[([ xX])\][ \t]+/.exec(start.text) : null;
  if (!box || start?.kind !== 'text') return { blocks };
  const text = { kind: 'text' as const, text: start.text.slice(box[0].length) };
  return {
    checked: box[1] !== ' ',
    blocks: [{ kind: 'paragraph', children: [text, ...rest] }, ...blocks.slice(1)],
  };
}

const PIECE = 100_000;
// What the parser counts as blank; other kinds of space are ordinary characters to it.
const SPACES = /^[ \t]*$/;
// A code fence that is indented or inside a list or quote can end with its container, and a
// link definition (anything holding "]:") may be used anywhere. Such text is read in one go.
const KEEP_WHOLE = /^(?=[ \t\-*+>0-9])[ \t\-*+>0-9.)]{1,40}(?:```|~~~)|\]:/m;

/**
 * Cuts a long text before a heading or a plain paragraph that follows a blank line, where
 * no list, quote or table can still be open. Each part's tokens can then be thrown away
 * before the next part is read.
 */
export function pieces(input: string, size = PIECE): string[] {
  const markdown = input.includes('\r') ? input.replace(/\r\n?/g, '\n') : input;
  if (markdown.length <= size || KEEP_WHOLE.test(markdown)) return [markdown];
  const found: string[] = [];
  let from = 0;
  let fence = '';
  let blank = false;
  for (let at = 0; at < markdown.length; ) {
    const end = markdown.indexOf('\n', at);
    const next = end < 0 ? markdown.length : end + 1;
    const line = markdown.slice(at, end < 0 ? markdown.length : end);
    const [, mark = '', rest = ''] = /^(`{3,}|~{3,})(.*)$/.exec(line) ?? [];
    if (fence) {
      if (mark.startsWith(fence) && SPACES.test(rest)) fence = '';
    } else if (mark && !(mark.startsWith('`') && rest.includes('`'))) {
      fence = mark;
    } else if (blank && at - from >= size && /^(?:#{1,6}[ \t]|\p{L})/u.test(line)) {
      found.push(markdown.slice(from, at));
      from = at;
    }
    blank = !fence && SPACES.test(line);
    at = next;
  }
  found.push(markdown.slice(from));
  return found;
}

export function fromMarkdown(markdown: string): Block[] {
  const all: Block[] = [];
  for (const piece of pieces(markdown))
    for (const block of parsePiece(piece)) all.push(block);
  return all;
}

function parsePiece(markdown: string): Block[] {
  const tokens = parser.parse(markdown, {});
  let at = 0;

  function blocks(until?: string): Block[] {
    const found: Block[] = [];
    for (let token = tokens[at++]; token && token.type !== until; token = tokens[at++]) {
      const block = one(token);
      if (block) found.push(block);
    }
    return found;
  }

  const inlineUntil = (close: string): Inline[] => {
    const found: Inline[] = [];
    for (let token = tokens[at++]; token && token.type !== close; token = tokens[at++]) {
      for (const each of inlines(token.children ?? [])) found.push(each);
    }
    return found;
  };

  function list(ordered: boolean, opening: Token): Block {
    const close = ordered ? 'ordered_list_close' : 'bullet_list_close';
    const items: Item[] = [];
    for (let token = tokens[at++]; token && token.type !== close; token = tokens[at++]) {
      if (token.type === 'list_item_open')
        items.push(taskItem(blocks('list_item_close')));
    }
    return { kind: 'list', ordered, start: Number(opening.attrGet('start') ?? 1), items };
  }

  function table(): Block {
    const head: Inline[][] = [];
    const rows: Inline[][][] = [];
    let inHead = false;
    for (
      let token = tokens[at++];
      token && token.type !== 'table_close';
      token = tokens[at++]
    ) {
      if (token.type === 'thead_open') inHead = true;
      else if (token.type === 'thead_close') inHead = false;
      else if (token.type === 'tr_open' && !inHead) rows.push([]);
      else if (token.type === 'th_open') head.push(inlineUntil('th_close'));
      else if (token.type === 'td_open') rows.at(-1)?.push(inlineUntil('td_close'));
    }
    return { kind: 'table', head, rows };
  }

  function one(token: Token): Block | undefined {
    switch (token.type) {
      case 'paragraph_open':
        return { kind: 'paragraph', children: inlineUntil('paragraph_close') };
      case 'heading_open':
        return {
          kind: 'heading',
          level: Number(token.tag.slice(1)),
          children: inlineUntil('heading_close'),
        };
      case 'fence':
      case 'code_block':
        return {
          kind: 'code',
          language: token.info.trim().split(/\s/)[0] ?? '',
          text: token.content.replace(/\n$/, ''),
        };
      case 'bullet_list_open':
        return list(false, token);
      case 'ordered_list_open':
        return list(true, token);
      case 'blockquote_open':
        return { kind: 'quote', blocks: blocks('blockquote_close') };
      case 'table_open':
        return table();
      case 'hr':
        return { kind: 'rule' };
      default:
        return undefined;
    }
  }

  return blocks();
}
