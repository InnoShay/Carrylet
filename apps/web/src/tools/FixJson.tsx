import type { FixJsonOptions } from '@carrylet/engine';
import { SegmentedControl, Toggle } from '@carrylet/ui';
import { useMemo, useRef, useState } from 'react';
import { download } from '../clipboard.ts';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { jsonExample, strings, fixJsonStrings as words } from '../strings.ts';
import { InputPane } from './InputPane.tsx';
import { JsonTree } from './JsonTree.tsx';
import { PaneTabs, type Shown } from './PaneTabs.tsx';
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

// Drawing megabytes of text freezes a page, so only the start is shown.
const SHOWN = 100_000;

export function FixJson({ active, carried, onNotice, onSend }: ToolProps) {
  const input = useSource(carried, onNotice);
  const [layout, setLayout] = useState<'format' | 'shrink'>('format');
  const [view, setView] = useState<'text' | 'tree' | 'repairs'>('text');
  const [switches, setSwitches] = useState({ sortKeys: false, dropLast: false });
  const [block, setBlock] = useState(0);
  const [reading, setReading] = useState<FixJsonOptions['reading']>();
  const [shown, setShown] = useState<Shown>('input');
  const preview = useRef<HTMLDivElement>(null);
  const text = input.source.text;

  const job = useMemo((): Extract<Job, { kind: 'json' }> | null => {
    if (text === '') return null;
    const options: FixJsonOptions = {
      tool: 'fixJson',
      indent: layout === 'format' ? 2 : 0,
      block,
      ...(reading && { reading }),
      ...switches,
    };
    return { kind: 'json', input: { text, options } };
  }, [text, layout, block, reading, switches]);
  const state = useJob<'json'>(job);
  const out = job && state.data && !('error' in state.data) ? state.data : undefined;
  const error = state.data && 'error' in state.data ? state.data : undefined;
  const ready = out !== undefined && state.current && out.text !== '';
  const asking = out !== undefined && out.text === '' && out.changes.length === 2;

  const take = async () => {
    if (!ready) return;
    setShown('result');
    await copyOrSelect(onNotice, preview.current, out.text);
  };
  useCopyShortcut(active, take);

  const pane = {
    ...input.pane,
    onChange: (next: { text: string }) => {
      // Choices made about one text do not carry to another.
      setReading(undefined);
      setBlock(0);
      input.change(next);
    },
  };
  const blocks = out?.stats.blocks ?? 1;

  return (
    <>
      <Head title={words.title} line={words.line}>
        <SegmentedControl
          label={words.layout}
          options={[
            { id: 'format', name: words.format },
            { id: 'shrink', name: words.shrink },
          ]}
          value={layout}
          onChange={setLayout}
        />
      </Head>
      <div className="options">
        <Toggle
          label={words.sortKeys}
          checked={switches.sortKeys}
          onChange={(sortKeys) => setSwitches({ ...switches, sortKeys })}
        />
        <Toggle
          label={words.dropLast}
          checked={switches.dropLast}
          onChange={(dropLast) => setSwitches({ ...switches, dropLast })}
        />
        {blocks > 1 && (
          <label className="field">
            {words.block}
            <select
              value={block}
              onChange={(event) => setBlock(Number(event.target.value))}
            >
              {Array.from({ length: blocks }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: these have no identity beyond their place
                <option key={i} value={i}>
                  {words.blockNumber(i + 1)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <Suggestions
        active={active}
        current="fix-json"
        text={text}
        onPick={(tool) => onSend(tool, text)}
      />
      <PaneTabs shown={shown} onShow={setShown} />
      <div className="panes" data-show={shown}>
        <InputPane
          {...pane}
          title={strings.input}
          placeholder={words.placeholder}
          samples={[{ name: words.example, text: () => jsonExample }]}
        />
        <ResultPane
          title={strings.result}
          job={state}
          icon="json"
          empty={words.empty}
          error={error}
          hasResult={out !== undefined}
          bodyRef={preview}
          tag={
            ready && (
              <span className={out.stats.guesses ? 'tag' : 'tag ok'}>
                {out.changes.length === 0
                  ? words.valid
                  : words.repairs(out.changes.length)}
              </span>
            )
          }
          below={out && <Notes notes={out.warnings} />}
          actions={
            <>
              <CopyButton label={strings.copy} disabled={!ready} onClick={take} />
              <span className="grow" />
              {ready && (
                <>
                  <QuietButton
                    icon="down"
                    onClick={() =>
                      download('carrylet.json', out.text, 'application/json')
                    }
                  >
                    {strings.download}
                  </QuietButton>
                  <SegmentedControl
                    label={words.view}
                    options={[
                      { id: 'text', name: words.textView },
                      { id: 'tree', name: words.treeView },
                      { id: 'repairs', name: words.repairView },
                    ]}
                    value={view}
                    onChange={setView}
                  />
                </>
              )}
            </>
          }
        >
          {asking && (
            <div className="choices">
              {out.changes.map((change, i) => (
                <button
                  key={change.reason}
                  type="button"
                  className="btn btn-glass btn-sm"
                  onClick={() => setReading(i === 0 ? 'inside' : 'ends')}
                >
                  {change.reason}
                </button>
              ))}
            </div>
          )}
          {out && out.text !== '' && view === 'text' && (
            <>
              <div className="out">{out.text.slice(0, SHOWN)}</div>
              {out.text.length > SHOWN && <p className="note">{words.startOnly}</p>}
            </>
          )}
          {out && out.text !== '' && view === 'tree' && (
            <JsonTree text={out.text} onNotice={onNotice} />
          )}
          {out && out.text !== '' && view === 'repairs' && (
            <ul className="list">
              {out.changes.length === 0 && <li className="row">{words.noRepairs}</li>}
              {out.changes.length > 200 && (
                <li className="row">{strings.showingFirst(200, out.changes.length)}</li>
              )}
              {out.changes.slice(0, 200).map((change) => (
                <li
                  key={`${change.start}-${change.reason}-${change.after}`}
                  className="row"
                >
                  <span className={change.certain ? 'tag ok' : 'tag'}>
                    {change.certain ? words.safe : words.guess}
                  </span>
                  <span>{words.lineNumber(change.line ?? 1)}</span>
                  <span>{change.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </ResultPane>
      </div>
    </>
  );
}
