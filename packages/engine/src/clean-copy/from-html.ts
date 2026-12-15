import { type DefaultTreeAdapterTypes, parseFragment } from 'parse5';
import type { Block, Inline, Item } from './tree.ts';

type Node = DefaultTreeAdapterTypes.ChildNode;
type Element = DefaultTreeAdapterTypes.Element;

const SKIPPED = new Set([
  'script',
  'style',
  'noscript',
  'template',
  'head',
  'meta',
  'title',
  'svg',
]);
const BLOCKS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'body',
  'dd',
  'div',
  'dl',
  'dt',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'html',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'ul',
]);
const CELLS = new Set(['caption', 'td', 'th', 'tr']);
// Deeper than any real page; beyond it only the words are kept.
const MAX_DEPTH = 100;

const isElement = (node: Node): node is Element => 'tagName' in node;
const attribute = (element: Element, name: string) =>
  element.attrs.find((item) => item.name === name)?.value ?? '';

const HIDDEN = /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)/i;
/** Not something the person saw on the page they copied from. */
const skipped = (element: Element) =>
  SKIPPED.has(element.tagName) ||
  element.attrs.some((item) => item.name === 'hidden') ||
  HIDDEN.test(attribute(element, 'style'));

/** The words of a piece of page, with each block on its own line. */
function textOf(nodes: Node[]): string {
  const parts: string[] = [];
  let atLineStart = true;
  const write = (text: string) => {
    if (!text) return;
    parts.push(text);
    atLineStart = text.endsWith('\n');
  };
  const newLine = () => {
    if (!atLineStart) write('\n');
  };
  // A null marks the end of a block. A list, not recursion, so depth costs nothing.
  const waiting: (Node | null)[] = [...nodes].reverse();
  while (waiting.length > 0) {
    const node = waiting.pop();
    if (!node) newLine();
    else if ('value' in node) write(node.value);
    else if (isElement(node) && node.tagName === 'br') write('\n');
    else if (isElement(node) && !skipped(node)) {
      if (BLOCKS.has(node.tagName) || CELLS.has(node.tagName)) {
        newLine();
        waiting.push(null);
      }
      for (let i = node.childNodes.length - 1; i >= 0; i--) {
        waiting.push(node.childNodes[i] as Node);
      }
    }
  }
  return parts.join('');
}

const STYLES: Record<string, 'strong' | 'em' | 'strike'> = {
  strong: 'strong',
  b: 'strong',
  em: 'em',
  i: 'em',
  s: 'strike',
  del: 'strike',
  strike: 'strike',
};

function inline(node: Node, depth: number): Inline[] {
  if ('value' in node)
    return [{ kind: 'text', text: node.value.replace(/[ \t\r\n]+/g, ' ') }];
  if (!isElement(node) || skipped(node)) return [];
  if (depth > MAX_DEPTH) return [{ kind: 'text', text: textOf([node]) }];
  const tag = node.tagName;
  if (tag === 'br') return [{ kind: 'break' }];
  if (tag === 'img') {
    return [{ kind: 'image', src: attribute(node, 'src'), alt: attribute(node, 'alt') }];
  }
  if (tag === 'code') return [{ kind: 'code', text: textOf(node.childNodes) }];
  const children = node.childNodes.flatMap((child) => inline(child, depth + 1));
  if (tag === 'a') return [{ kind: 'link', href: attribute(node, 'href'), children }];
  const style = STYLES[tag];
  if (style) return [{ kind: style, children }];
  // Inside a table cell or a heading, blocks still start on their own lines.
  return BLOCKS.has(tag) ? [{ kind: 'break' }, ...children, { kind: 'break' }] : children;
}

// Spaces and empty lines at the edges of a block are layout, not content.
function trimmed(children: Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const item of children) {
    if (item.kind === 'text' && item.text === '') continue;
    if (item.kind === 'break' && (out.length === 0 || out.at(-1)?.kind === 'break'))
      continue;
    out.push(item);
  }
  while (out.at(-1)?.kind === 'break') out.pop();
  const edge = (index: number, side: RegExp) => {
    const item = out[index];
    if (item?.kind === 'text')
      out[index] = { kind: 'text', text: item.text.replace(side, '') };
  };
  edge(0, /^ +/);
  edge(out.length - 1, / +$/);
  return out.filter((item) => item.kind !== 'text' || item.text !== '');
}

function paragraph(children: Inline[]): Block[] {
  const kept = trimmed(children);
  return kept.length > 0 ? [{ kind: 'paragraph', children: kept }] : [];
}

function hasCheckbox(node: Node, depth: number): boolean | undefined {
  if (!isElement(node) || depth > 3) return undefined;
  if (node.tagName === 'input' && attribute(node, 'type') === 'checkbox') {
    return node.attrs.some((item) => item.name === 'checked');
  }
  for (const child of node.childNodes) {
    const found = hasCheckbox(child, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

function cells(row: Element, depth: number): Inline[][] {
  return row.childNodes
    .filter(isElement)
    .filter((cell) => cell.tagName === 'td' || cell.tagName === 'th')
    .map((cell) => trimmed(cell.childNodes.flatMap((child) => inline(child, depth + 1))));
}

function table(element: Element, depth: number): Block {
  const rows: Element[] = [];
  const waiting = [...element.childNodes].reverse();
  for (let node = waiting.pop(); node; node = waiting.pop()) {
    if (!isElement(node)) continue;
    if (node.tagName === 'tr') rows.push(node);
    else if (node.tagName !== 'table') {
      for (let i = node.childNodes.length - 1; i >= 0; i--) {
        waiting.push(node.childNodes[i] as Node);
      }
    }
  }
  const [first, ...rest] = rows;
  return {
    kind: 'table',
    head: first ? cells(first, depth) : [],
    rows: rest.map((row) => cells(row, depth)),
  };
}

// Word processors put nested lists and stray text straight inside a list.
function listItems(list: Element, depth: number): Item[] {
  const items: Item[] = [];
  for (const child of list.childNodes) {
    if (isElement(child) && child.tagName === 'li') {
      const checked = hasCheckbox(child, 0);
      const blocks = walk(child.childNodes, depth + 1);
      items.push(checked === undefined ? { blocks } : { blocks, checked });
      continue;
    }
    const blocks = walk([child], depth + 1);
    if (blocks.length === 0) continue;
    const last = items.at(-1);
    if (last && blocks[0]?.kind === 'list') {
      for (const each of blocks) last.blocks.push(each);
    } else {
      items.push({ blocks });
    }
  }
  return items;
}

function block(element: Element, depth: number): Block[] {
  const tag = element.tagName;
  if (/^h[1-6]$/.test(tag)) {
    const children = element.childNodes.flatMap((child) => inline(child, depth + 1));
    return [{ kind: 'heading', level: Number(tag[1]), children: trimmed(children) }];
  }
  if (tag === 'pre') {
    const code = element.childNodes
      .filter(isElement)
      .find((child) => child.tagName === 'code');
    const language = /language-([\w+-]{1,30})/.exec(
      code ? attribute(code, 'class') : '',
    )?.[1];
    const text = textOf(element.childNodes).replace(/\n$/, '');
    return [{ kind: 'code', language: language ?? '', text }];
  }
  if (tag === 'ul' || tag === 'ol') {
    const start = Number(attribute(element, 'start') || 1);
    return [
      { kind: 'list', ordered: tag === 'ol', start, items: listItems(element, depth) },
    ];
  }
  if (tag === 'blockquote')
    return [{ kind: 'quote', blocks: walk(element.childNodes, depth + 1) }];
  if (tag === 'table') {
    const caption = element.childNodes
      .filter(isElement)
      .find((child) => child.tagName === 'caption');
    const title = caption
      ? paragraph([{ kind: 'text', text: textOf([caption]).trim() }])
      : [];
    return [...title, table(element, depth)];
  }
  if (tag === 'hr') return [{ kind: 'rule' }];
  return walk(element.childNodes, depth + 1);
}

const holding = new WeakMap<Element, boolean>();

// Some editors wrap a whole page in inline tags, so look all the way down.
function holdsBlocks(element: Element, depth: number): boolean {
  if (BLOCKS.has(element.tagName)) return true;
  if (depth > MAX_DEPTH) return false;
  let found = holding.get(element);
  if (found === undefined) {
    found = element.childNodes.some(
      (child) => isElement(child) && holdsBlocks(child, depth + 1),
    );
    holding.set(element, found);
  }
  return found;
}

function walk(nodes: Node[], depth: number): Block[] {
  if (depth > MAX_DEPTH) {
    return paragraph([{ kind: 'text', text: textOf(nodes).trim() }]);
  }
  const found: Block[] = [];
  let loose: Inline[] = [];
  // Added one at a time: spreading a very long list into push overflows the stack.
  const add = (blocks: Block[]) => {
    for (const each of blocks) found.push(each);
  };
  const flush = () => {
    add(paragraph(loose));
    loose = [];
  };
  for (const node of nodes) {
    if (isElement(node) && skipped(node)) continue;
    if (isElement(node) && holdsBlocks(node, depth)) {
      flush();
      add(block(node, depth));
    } else {
      for (const each of inline(node, depth)) loose.push(each);
    }
  }
  flush();
  return found;
}

/** Everything read from the page, and separately every word that was on it. */
export function fromHtml(html: string): { blocks: Block[]; words: string } {
  const nodes = parseFragment(html).childNodes;
  return { blocks: walk(nodes, 0), words: textOf(nodes) };
}
