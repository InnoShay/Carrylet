import type { Change, Piece } from '@carrylet/engine';
import { takeBack } from '@carrylet/engine/take-back';
import { Toggle } from '@carrylet/ui';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { changedExample, strings, whatChangedStrings as words } from '../strings.ts';
import { InputPane } from './InputPane.tsx';
import { CopyButton, copyOrSelect, Head, Notes, ResultPane } from './parts.tsx';
import type { ToolProps } from './tool.ts';
import { useCopyShortcut } from './useShortcut.ts';
import { useSource } from './useSource.ts';

const SUMMED = [
  'functionsRemoved',
  'importsRemoved',
  'sentencesRemoved',
  'valuesChanged',
  'meaningsFlipped',
  'skipped',
] as const;

/** For example "2 functions removed, 1 value changed". */
const summaryOf = (stats: Record<string, number>) =>
  SUMMED.flatMap((key) => (stats[key] ? [words.summed[key](stats[key])] : [])).join(', ');

// The line break ending a block is not something to show.
const trimmed = (text: string) => text.replace(/\n$/, '');

const marked = (pieces: Piece[] | undefined, whole: string) =>
  pieces
    ? pieces.map((piece, i) =>
        // The pieces of one block never move about, so their place names them.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above
        piece.changed ? <mark key={i}>{piece.text}</mark> : piece.text,
      )
    : whole;

export function WhatChanged({ active, carried, onNotice }: ToolProps) {
  const before = useSource(carried, onNotice);
  const after = useSource(undefined, onNotice);
  const [ignoreFormatting, setIgnore] = useState(false);
  // The person's edits to the note, kept until the note itself changes.
  const [edited, setEdited] = useState<{ from: string; text: string }>();
  const [taking, setTaking] = useState<{ change: Change; line: number }>();
  const body = useRef<HTMLDivElement>(null);
  const first = before.source.text;
  const second = after.source.text;

  const job = useMemo((): Extract<Job, { kind: 'changed' }> | null => {
    if (first === '' && second === '') return null;
    const options = { tool: 'whatChanged' as const, ignoreFormatting };
    return { kind: 'changed', input: { text: first, second, options } };
  }, [first, second, ignoreFormatting]);
  const state = useJob<'changed'>(job);
  const out = job && state.data && !('error' in state.data) ? state.data : undefined;
  const error = state.data && 'error' in state.data ? state.data : undefined;
  const ready = out !== undefined && state.current;

  // A block taken from an older comparison must not be put into newer text.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a change to either text closes it.
  useEffect(() => setTaking(undefined), [first, second]);

  const note = out?.text ?? '';
  const asking = edited && edited.from === note ? edited.text : note;
  const take = async () => {
    if (ready && asking) await copyOrSelect(onNotice, body.current, asking);
  };
  useCopyShortcut(active, take);

  // The whole first version, with each change in its place.
  const lines: ReactNode[] = [];
  if (ready && out.changes.length > 0) {
    const base = first.replace(/\r\n?/g, '\n');
    let at = 0;
    out.changes.slice(0, 200).forEach((change, i) => {
      const detail = out.details[i];
      const moved = change.reason === 'Moved.';
      if (change.start > at) {
        lines.push(
          <div key={`same-${at}`} className="dl">
            {trimmed(base.slice(at, change.start))}
          </div>,
        );
      }
      if (change.before) {
        lines.push(
          <div key={`del-${change.start}`} className="dl del">
            <span className="sr-only">{moved ? words.movedFrom : words.removed}</span>
            <span className="grow">
              {marked(detail?.pieces?.before, trimmed(change.before))}
            </span>
            {/* Code swapped for a short note can be taken back too. */}
            {(change.kind === 'removed' || (out.stats.skipped ?? 0) > 0) && !moved && (
              <button
                type="button"
                className="chip"
                onClick={() => setTaking({ change, line: detail?.anchor ?? 0 })}
              >
                {words.takeBack}
              </button>
            )}
          </div>,
        );
      }
      if (change.after) {
        lines.push(
          <div key={`add-${change.start}`} className="dl add">
            <span className="sr-only">{moved ? words.movedTo : words.added}</span>
            <span className="grow">{marked(detail?.pieces?.after, change.after)}</span>
          </div>,
        );
      }
      at = change.end;
    });
    lines.push(
      <div key="rest" className="dl">
        {trimmed(base.slice(at))}
      </div>,
    );
  }

  const afterLines = second.split('\n');
  const putBack = () => {
    if (!taking) return;
    const done = takeBack(second, taking.change, taking.line);
    if ('error' in done) onNotice(strings.tooLarge);
    else after.change({ text: done.text });
    setTaking(undefined);
  };

  return (
    <>
      <Head title={words.title} line={words.line} />
      <div className="options">
        <Toggle label={words.ignore} checked={ignoreFormatting} onChange={setIgnore} />
      </div>
      <div className="panes">
        <InputPane
          {...before.pane}
          title={words.before}
          placeholder={words.beforePlaceholder}
          samples={[
            {
              name: words.example,
              text: () => {
                after.change({ text: changedExample.after });
                return changedExample.before;
              },
            },
          ]}
        />
        <InputPane
          {...after.pane}
          title={words.after}
          placeholder={words.afterPlaceholder}
          samples={[]}
        />
      </div>
      {taking && (
        <section className="pane glass take" aria-label={words.takeBack}>
          <div className="pane-h">
            <h2>{words.takeBack}</h2>
            <label className="field">
              {words.afterLine}
              <input
                type="number"
                min={0}
                max={afterLines.length}
                value={taking.line}
                onChange={(event) =>
                  setTaking({ ...taking, line: Number(event.target.value) })
                }
              />
            </label>
          </div>
          <div className="diff">
            <div className="dl">
              {afterLines.slice(Math.max(0, taking.line - 3), taking.line).join('\n')}
            </div>
            <div className="dl add">{taking.change.before}</div>
            <div className="dl">
              {afterLines.slice(taking.line, taking.line + 3).join('\n')}
            </div>
          </div>
          <div className="pane-f">
            <button type="button" className="btn btn-primary btn-sm" onClick={putBack}>
              {words.putItBack}
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => setTaking(undefined)}
            >
              {strings.cancel}
            </button>
          </div>
        </section>
      )}
      <ResultPane
        title={words.result}
        job={state}
        icon="diff"
        empty={words.empty}
        error={error}
        hasResult={out !== undefined}
        bodyRef={body}
        actionsFirst
        tag={
          ready && (
            <span className="tag">
              {summaryOf(out.stats) || words.count(out.changes.length)}
            </span>
          )
        }
        below={
          <>
            {note !== '' && (
              <label className="field ask">
                {words.askAgain}
                <textarea
                  rows={6}
                  value={asking}
                  onChange={(event) =>
                    setEdited({ from: note, text: event.target.value })
                  }
                />
              </label>
            )}
          </>
        }
        actions={
          <CopyButton
            label={words.copyNote}
            disabled={!ready || !asking}
            onClick={take}
          />
        }
      >
        {/* What was lost comes first, above the full comparison. */}
        {out && <Notes notes={out.warnings} />}
        {lines.length > 0 && <div className="diff">{lines}</div>}
        {ready && out.changes.length > 200 && (
          <p className="note">{strings.showingFirst(200, out.changes.length)}</p>
        )}
      </ResultPane>
    </>
  );
}
