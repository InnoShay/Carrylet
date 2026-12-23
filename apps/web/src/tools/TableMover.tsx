import type { Delimiter } from '@carrylet/engine';
import {
  dropColumn,
  sortRows,
  swapRowsAndColumns,
  unevenRows,
} from '@carrylet/engine/table-shape';
import { isDate, neutralise, writeTable } from '@carrylet/engine/table-write';
import { Toggle } from '@carrylet/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { download } from '../clipboard.ts';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { strings, tableExample, tableStrings as words } from '../strings.ts';
import { InputPane } from './InputPane.tsx';
import {
  CopyButton,
  copyOrSelect,
  Head,
  Notes,
  QuietButton,
  ResultPane,
} from './parts.tsx';
import { Suggestions } from './Suggestions.tsx';
import type { ToolProps } from './tool.ts';
import { useCopyShortcut } from './useShortcut.ts';
import { useSource } from './useSource.ts';

const SHOWN_ROWS = 200;
const SHOWN_WHEN_HUGE = 5000;
const SHOWN_COLUMNS = 60;
const SEPARATORS: [string, Delimiter | undefined][] = [
  [words.auto, undefined],
  [words.comma, ','],
  [words.semicolon, ';'],
  [words.tab, '\t'],
  [words.pipe, '|'],
];

export function TableMover({ active, carried, onNotice, onSend }: ToolProps) {
  const input = useSource(carried, onNotice);
  const [separator, setSeparator] = useState(0);
  const [headings, setHeadings] = useState(true);
  const [which, setWhich] = useState(0);
  const [dates, setDates] = useState(false);
  // The grid as the person has changed it, and what it was before.
  const [rows, setRows] = useState<string[][]>([]);
  const [past, setPast] = useState<string[][][]>([]);
  const [sorted, setSorted] = useState<{ column: number; descending: boolean }>();
  const grid = useRef<HTMLDivElement>(null);
  const { text, html } = input.source;

  const job = useMemo((): Extract<Job, { kind: 'table' }> | null => {
    if (text === '' && !html) return null;
    const delimiter = SEPARATORS[separator]?.[1];
    const options = { ...(html && { html }), ...(delimiter && { delimiter }) };
    return { kind: 'table', text, options };
  }, [text, html, separator]);
  const state = useJob<'table'>(job);
  const tables = job && state.data && Array.isArray(state.data) ? state.data : undefined;
  const table = tables?.[which] ?? tables?.[0];

  useEffect(() => {
    setRows(table?.rows ?? []);
    setPast([]);
    setSorted(undefined);
  }, [table]);

  const ready = state.current && rows.length > 0;
  const edit = (next: string[][]) => {
    setPast([...past.slice(-20), rows]);
    setRows(next);
  };

  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  // Thousands of columns would freeze the page; all of them are still copied.
  const shownWidth = Math.min(width, SHOWN_COLUMNS);
  const uneven = useMemo(() => new Set(unevenRows(rows)), [rows]);
  const guarded = useMemo(
    () =>
      rows.reduce(
        (sum, row) => sum + row.filter((cell) => neutralise(cell) !== cell).length,
        0,
      ),
    [rows],
  );

  const copyAs = async (format: 'sheet' | 'csv' | 'markdown' | 'json') => {
    if (!ready) return;
    if (format === 'sheet') {
      await copyOrSelect(
        onNotice,
        grid.current,
        writeTable(rows, 'tsv', headings),
        writeTable(rows, 'html', headings, { dates }),
      );
    } else await copyOrSelect(onNotice, grid.current, writeTable(rows, format, headings));
  };
  useCopyShortcut(active, () => copyAs('sheet'));

  const notes = [
    ...(tables && tables.length === 0 ? [words.none] : []),
    ...(uneven.size > 0 ? [words.uneven(uneven.size)] : []),
    ...(rows.length > SHOWN_WHEN_HUGE ? [words.huge] : []),
    ...(width > SHOWN_COLUMNS ? [words.wide(SHOWN_COLUMNS, width)] : []),
    ...(rows.length > SHOWN_ROWS && rows.length <= SHOWN_WHEN_HUGE
      ? [strings.showingFirst(SHOWN_ROWS, rows.length)]
      : []),
    ...(guarded > 0 ? [words.guarded(guarded)] : []),
    ...(ready ? [words.excel] : []),
  ];
  const dated = useMemo(() => rows.some((row) => row.some(isDate)), [rows]);
  const head = headings ? rows[0] : undefined;
  // The headings are shown once, at the top of their columns.
  const first = headings ? 1 : 0;

  return (
    <>
      <Head title={words.title} line={words.line} />
      <div className="options">
        <label className="field">
          {words.separator}
          <select
            value={separator}
            onChange={(event) => setSeparator(Number(event.target.value))}
          >
            {SEPARATORS.map(([name], i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Toggle label={words.headings} checked={headings} onChange={setHeadings} />
        {dated && <Toggle label={words.dates} checked={dates} onChange={setDates} />}
        {tables && tables.length > 1 && (
          <label className="field">
            {words.table}
            <select
              value={which}
              onChange={(event) => setWhich(Number(event.target.value))}
            >
              {tables.map((each, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: these have no identity beyond their place
                <option key={`${i}-${each.rows.length}`} value={i}>
                  {words.tableNumber(i + 1)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <Suggestions
        active={active}
        current="table-mover"
        text={text}
        onPick={(tool) => onSend(tool, text)}
      />
      <div className="stack table-stack">
        <InputPane
          {...input.pane}
          title={strings.input}
          placeholder={words.placeholder}
          samples={[{ name: words.example, text: () => tableExample }]}
        />
        <ResultPane
          actionsFirst
          title={words.result}
          job={state}
          icon="table"
          empty={words.empty}
          error={undefined}
          hasResult={tables !== undefined}
          tag={
            ready && (
              <span className="tag ok">
                {words.size(rows.length - (headings ? 1 : 0), width)}
              </span>
            )
          }
          below={<Notes notes={notes} />}
          actions={
            <>
              <CopyButton
                label={words.copySheet}
                disabled={!ready}
                onClick={() => copyAs('sheet')}
              />
              <span className="grow" />
              {ready && (
                <>
                  <QuietButton onClick={() => copyAs('csv')}>{words.copyCsv}</QuietButton>
                  <QuietButton onClick={() => copyAs('markdown')}>
                    {words.copyMarkdown}
                  </QuietButton>
                  <QuietButton onClick={() => copyAs('json')}>
                    {words.copyJson}
                  </QuietButton>
                  <QuietButton
                    icon="down"
                    onClick={() =>
                      download(
                        'carrylet.csv',
                        writeTable(rows, 'csv', headings),
                        'text/csv',
                      )
                    }
                  >
                    {words.downloadCsv}
                  </QuietButton>
                  <QuietButton onClick={() => edit(swapRowsAndColumns(rows))}>
                    {words.swap}
                  </QuietButton>
                  {past.length > 0 && (
                    <QuietButton
                      icon="undo"
                      onClick={() => {
                        setRows(past.at(-1) ?? rows);
                        setPast(past.slice(0, -1));
                      }}
                    >
                      {words.undoEdit}
                    </QuietButton>
                  )}
                </>
              )}
            </>
          }
        >
          {rows.length > 0 && (
            <div className="grid-wrap" ref={grid}>
              <table className="grid-t">
                <thead>
                  <tr>
                    {Array.from({ length: shownWidth }, (_, column) => {
                      const name = head?.[column] || words.column(column + 1);
                      return (
                        // Columns have no identity of their own beyond their place.
                        // biome-ignore lint/suspicious/noArrayIndexKey: see above
                        <th key={column} scope="col">
                          <button
                            type="button"
                            className="sort"
                            aria-label={words.sort(name)}
                            onClick={() => {
                              const descending =
                                sorted?.column === column && !sorted.descending;
                              setSorted({ column, descending });
                              edit(sortRows(rows, column, headings, descending));
                            }}
                          >
                            {name}
                          </button>
                          <button
                            type="button"
                            className="drop"
                            aria-label={words.drop(name)}
                            onClick={() => edit(dropColumn(rows, column))}
                          >
                            ×
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(first, first + SHOWN_ROWS).map((row, at) => {
                    const r = first + at;
                    return (
                      // Rows are replaced whole after every change.
                      // biome-ignore lint/suspicious/noArrayIndexKey: see above
                      <tr key={r} className={uneven.has(r) ? 'odd' : undefined}>
                        {Array.from({ length: shownWidth }, (_, c) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: see above
                          <td key={c}>
                            <Cell
                              label={words.cell(r + 1, c + 1)}
                              value={row[c] ?? ''}
                              onChange={(value) =>
                                edit(
                                  rows.map((each, i) =>
                                    i === r
                                      ? Array.from(
                                          { length: Math.max(each.length, c + 1) },
                                          (_, j) => (j === c ? value : (each[j] ?? '')),
                                        )
                                      : each,
                                  ),
                                )
                              }
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </ResultPane>
      </div>
    </>
  );
}

/** A cell with line breaks needs a box that keeps them. */
function Cell({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const shared = {
    'aria-label': label,
    value,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return value.includes('\n') ? (
    <textarea rows={value.split('\n').length} {...shared} />
  ) : (
    <input size={Math.min(Math.max(value.length, 4), 40)} {...shared} />
  );
}
