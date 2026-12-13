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
// Deeper than any real page; beyond it only the words are kept.
const MAX_DEPTH = 100;

const isElement = (node: Node): node is Element => 'tagName' in node;
const childrenOf = (node: Node): Node[] => ('childNodes' in node ? node.childNodes : []);
const attribute = (element: Element, name: string) =>
  element.attrs.find((item) => item.name === name)?.value ?? '';

function textOf(nodes: Node[]): string {
  const parts: string[] = [];
  const waiting = [...nodes].reverse();
  for (let node = waiting.pop(); node; node = waiting.pop()) {
    if ('value' in node) parts.push(node.value);
    else if (isElement(node) && node.tagName === 'br') parts.push('\n');
    else if (!isElement(node) || !SKIPPED.has(node.tagName)) {
      for (const child of [...childrenOf(node)].reverse()) waiting.push(child);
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
  if (!isElement(node) || SKIPPED.has(node.tagName)) return [];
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
  return style ? [{ kind: style, children }] : children;
}

// Spaces at the edges of a block are layout, not content.
function trimmed(children: Inline[]): Inline[] {
  const out = [...children];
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
    else if (node.tagName !== 'table') waiting.push(...[...node.childNodes].reverse());
  }
  const [first, ...rest] = rows;
  return {
    kind: 'table',
    head: first ? cells(first, depth) : [],
    rows: rest.map((row) => cells(row, depth)),
  };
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
    const items: Item[] = element.childNodes
      .filter(isElement)
      .filter((child) => child.tagName === 'li')
      .map((li) => {
        const checked = hasCheckbox(li, 0);
        const blocks = walk(li.childNodes, depth + 1);
        return checked === undefined ? { blocks } : { blocks, checked };
      });
    const start = Number(attribute(element, 'start') || 1);
    return [{ kind: 'list', ordered: tag === 'ol', start, items }];
  }
  if (tag === 'blockquote')
    return [{ kind: 'quote', blocks: walk(element.childNodes, depth + 1) }];
  if (tag === 'table') return [table(element, depth)];
  if (tag === 'hr') return [{ kind: 'rule' }];
  return walk(element.childNodes, depth + 1);
}

function walk(nodes: Node[], depth: number): Block[] {
  if (depth > MAX_DEPTH) {
    return paragraph([{ kind: 'text', text: textOf(nodes).trim() }]);
  }
  const found: Block[] = [];
  let loose: Inline[] = [];
  const flush = () => {
    found.push(...paragraph(loose));
    loose = [];
  };
  for (const node of nodes) {
    // Some editors wrap a whole page in an inline tag, so look inside those too.
    const holdsBlocks =
      isElement(node) &&
      (BLOCKS.has(node.tagName) ||
        node.childNodes.some((child) => isElement(child) && BLOCKS.has(child.tagName)));
    if (holdsBlocks && isElement(node)) {
      flush();
      found.push(...block(node, depth));
    } else {
      loose.push(...inline(node, depth));
    }
  }
  flush();
  return found;
}

export function fromHtml(html: string): Block[] {
  return walk(parseFragment(html).childNodes, 0);
}
