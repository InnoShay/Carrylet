// biome-ignore-all lint/suspicious/noArrayIndexKey: parts never move within one drawing, so their place names them.
import {
  type Block,
  type CardPart,
  colour,
  type Inline,
  plainText,
} from '@carrylet/engine/card-layout';
import type { ReactNode, Ref } from 'react';
import { cardStrings as words } from '../../strings.ts';
import { SIZES, type SizeName, type Theme } from './layout.ts';

const marked = (text: string, highlight: string): ReactNode => {
  const at = highlight ? text.indexOf(highlight) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark>{highlight}</mark>
      {text.slice(at + highlight.length)}
    </>
  );
};

function inline(items: Inline[], highlight: string): ReactNode {
  return items.map((item, i) => {
    if ('text' in item) {
      if (item.kind === 'code') return <code key={i}>{item.text}</code>;
      return <span key={i}>{marked(item.text, highlight)}</span>;
    }
    if (item.kind === 'break') return <br key={i} />;
    // Pictures are never loaded from anywhere.
    if (item.kind === 'image') return <em key={i}>[{item.alt || words.image}]</em>;
    const inside = inline(item.children, highlight);
    if (item.kind === 'strong') return <b key={i}>{inside}</b>;
    if (item.kind === 'em') return <i key={i}>{inside}</i>;
    if (item.kind === 'strike') return <s key={i}>{inside}</s>;
    return <u key={i}>{inside}</u>;
  });
}

export function Part({ block, highlight }: { block: Block; highlight: string }) {
  if (block.kind === 'paragraph') return <p>{inline(block.children, highlight)}</p>;
  if (block.kind === 'heading') return <h3>{inline(block.children, highlight)}</h3>;
  if (block.kind === 'rule') return <hr />;
  if (block.kind === 'code') {
    return (
      <pre>
        {block.text.split('\n').map((line, i) => (
          <div key={i}>
            {colour(line).map((piece, j) => (
              <span key={j} className={piece.kind}>
                {piece.text}
              </span>
            ))}
            {line === '' && ' '}
          </div>
        ))}
      </pre>
    );
  }
  if (block.kind === 'quote') {
    return (
      <blockquote>
        {block.blocks.map((each, i) => (
          <Part key={i} block={each} highlight={highlight} />
        ))}
      </blockquote>
    );
  }
  if (block.kind === 'table') {
    return (
      <table>
        <thead>
          <tr>
            {block.head.map((cell, i) => (
              <th key={i}>{inline(cell, highlight)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c}>{inline(cell, highlight)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  const List = block.ordered ? 'ol' : 'ul';
  return (
    <List start={block.ordered ? block.start : undefined}>
      {block.items.map((item, i) => (
        <li key={i}>
          {item.checked !== undefined && (item.checked ? '☑ ' : '☐ ')}
          {item.blocks.map((each, j) => (
            <Part key={j} block={each} highlight={highlight} />
          ))}
        </li>
      ))}
    </List>
  );
}

/** A short name for a part, to choose it by. */
export function nameOfPart(block: Block): string {
  const of = (each: Block): string => {
    if (each.kind === 'paragraph' || each.kind === 'heading')
      return plainText(each.children);
    if (each.kind === 'code') return each.text;
    if (each.kind === 'list')
      return each.items.flatMap((item) => item.blocks.map(of)).join(' ');
    if (each.kind === 'quote') return each.blocks.map(of).join(' ');
    return each.kind === 'table' ? each.head.map(plainText).join(', ') : '—';
  };
  return of(block).replace(/\s+/g, ' ').slice(0, 60);
}

export function Slide({
  refTo,
  theme,
  size,
  textSize,
  parts,
  highlight,
  shrink,
  mark,
  number,
}: {
  refTo?: Ref<HTMLDivElement>;
  theme: Theme;
  size: SizeName;
  textSize: number;
  parts: CardPart[];
  highlight: string;
  /** Less than 1 only when a single part is taller than a slide. */
  shrink: number;
  mark: boolean;
  /** "2 / 4" when there is more than one slide. */
  number?: string | undefined;
}) {
  return (
    <div
      ref={refTo}
      className="card"
      data-theme-card={theme}
      style={{ ...SIZES[size], fontSize: textSize }}
    >
      <div className="card-panel">
        <div className="card-body" style={shrink < 1 ? { zoom: shrink } : undefined}>
          {parts.map(({ block, asked, continued }, i) => (
            <div
              key={i}
              className={[asked && 'card-q', continued && 'card-more']
                .filter(Boolean)
                .join(' ')}
            >
              <Part block={block} highlight={highlight} />
            </div>
          ))}
        </div>
        {(mark || number) && (
          <div className="card-mark">
            {[number, mark && 'carrylet'].filter(Boolean).join('  ·  ')}
          </div>
        )}
      </div>
    </div>
  );
}
