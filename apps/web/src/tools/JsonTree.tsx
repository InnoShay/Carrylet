import { type Node as JsonNode, readJson } from '@carrylet/engine/json';
import { useMemo, useState } from 'react';
import { copy } from '../clipboard.ts';
import { strings, fixJsonStrings as words } from '../strings.ts';
import type { ToolProps } from './tool.ts';

const ROW = 24;
const VIEW = 420;

interface Row {
  path: string;
  key: string;
  depth: number;
  node: JsonNode;
}

const childrenOf = (node: JsonNode, path: string): [string, string, JsonNode][] => {
  if (node.kind === 'list')
    return node.items.map((item, i) => [String(i), `${path}[${i}]`, item]);
  if (node.kind !== 'object') return [];
  return node.entries.map(([raw, value]) => {
    const name = JSON.parse(raw) as string;
    const next = /^[A-Za-z_$][\w$]*$/.test(name) ? `${path}.${name}` : `${path}[${raw}]`;
    return [name, next, value];
  });
};

/** The rows to show: everything opened, or everything that matches the search. */
function rowsOf(root: JsonNode, closed: ReadonlySet<string>, query: string): Row[] {
  const rows: Row[] = [];
  const todo: Row[] = [{ path: '$', key: '$', depth: 0, node: root }];
  const wanted = query.toLowerCase();
  for (let row = todo.pop(); row; row = todo.pop()) {
    const text = row.node.kind === 'value' ? row.node.raw : '';
    if (!wanted || `${row.key} ${text}`.toLowerCase().includes(wanted)) rows.push(row);
    if (!wanted && closed.has(row.path)) continue;
    const children = childrenOf(row.node, row.path);
    for (let i = children.length - 1; i >= 0; i--) {
      const [key, path, node] = children[i] ?? ['', '', root];
      todo.push({ key, path, node, depth: row.depth + 1 });
    }
  }
  return rows;
}

const summary = (node: JsonNode) =>
  node.kind === 'list'
    ? `[ ${node.items.length} ]`
    : node.kind === 'object'
      ? `{ ${node.entries.length} }`
      : node.raw;

/** A folding view that draws only the rows in sight. */
export function JsonTree({
  text,
  onNotice,
}: {
  text: string;
  onNotice: ToolProps['onNotice'];
}) {
  const root = useMemo(() => readJson(text), [text]);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState('');
  const [top, setTop] = useState(0);
  const rows = useMemo(
    () => (root ? rowsOf(root, closed, query) : []),
    [root, closed, query],
  );
  const from = Math.max(0, Math.floor(top / ROW) - 10);

  return (
    <div className="tree">
      <input
        className="search"
        aria-label={words.search}
        placeholder={words.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div
        className="scroll"
        style={{ height: VIEW }}
        onScroll={(event) => setTop(event.currentTarget.scrollTop)}
      >
        <div style={{ height: rows.length * ROW, position: 'relative' }}>
          {rows.slice(from, from + Math.ceil(VIEW / ROW) + 20).map((row, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: these have no identity beyond their place
              key={`${row.path}-${from + i}`}
              className="node"
              style={{ top: (from + i) * ROW, paddingLeft: Math.min(row.depth, 20) * 16 }}
            >
              {row.node.kind === 'value' ? (
                <span className="leaf" />
              ) : (
                <button
                  type="button"
                  className="fold"
                  aria-expanded={!closed.has(row.path)}
                  aria-label={`${words.fold} ${row.path}`}
                  onClick={() => {
                    const next = new Set(closed);
                    if (!next.delete(row.path)) next.add(row.path);
                    setClosed(next);
                  }}
                >
                  {closed.has(row.path) ? '▸' : '▾'}
                </button>
              )}
              <b>{row.key}</b>
              <span>{summary(row.node)}</span>
              <button
                type="button"
                className="path"
                aria-label={`${words.copyPath} ${row.path}`}
                onClick={async () =>
                  onNotice(
                    (await copy(row.path, undefined, true))
                      ? strings.copied
                      : strings.copyByHand,
                  )
                }
              >
                {words.copyPath}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
