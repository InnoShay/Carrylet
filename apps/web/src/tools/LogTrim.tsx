import type { LogTrimOptions } from '@carrylet/engine';
import { SegmentedControl } from '@carrylet/ui';
import { useMemo, useRef, useState } from 'react';
import { download } from '../clipboard.ts';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { logExample, strings, logStrings as words } from '../strings.ts';
import { InputPane } from './InputPane.tsx';
import { LongText } from './LongText.tsx';
import { PaneTabs, type Shown } from './PaneTabs.tsx';
import { CopyButton, copyOrSelect, Head, QuietButton, ResultPane } from './parts.tsx';
import { Suggestions } from './Suggestions.tsx';
import type { ToolProps } from './tool.ts';
import { useCopyShortcut } from './useShortcut.ts';
import { useSource } from './useSource.ts';

type Size = NonNullable<LogTrimOptions['size']>;

export function LogTrim({ active, carried, onNotice, onSend }: ToolProps) {
  const input = useSource(carried, onNotice);
  const [size, setSize] = useState<Size>('medium');
  const [context, setContext] = useState<number>();
  const [question, setQuestion] = useState('');
  const [shown, setShown] = useState<Shown>('input');
  const preview = useRef<HTMLDivElement>(null);
  const text = input.source.text;
  const around = context ?? (size === 'short' ? 2 : 5);

  const job = useMemo((): Extract<Job, { kind: 'logs' }> | null => {
    if (text === '') return null;
    const options: LogTrimOptions = { tool: 'logTrim', size, context: around, question };
    return { kind: 'logs', input: { text, options } };
  }, [text, size, around, question]);
  const state = useJob<'logs'>(job);
  const out = job && state.data && !('error' in state.data) ? state.data : undefined;
  const error = state.data && 'error' in state.data ? state.data : undefined;
  const ready = out !== undefined && state.current;

  const take = async () => {
    if (!ready) return;
    setShown('result');
    await copyOrSelect(onNotice, preview.current, out.text);
  };
  useCopyShortcut(active, take);

  // The engine lists errors first and then anything it has to say.
  const sayings =
    out?.warnings.filter((w) => w.startsWith('No clear') || w.startsWith('This log')) ??
    [];
  const errors = out?.warnings.filter((w) => !sayings.includes(w)) ?? [];

  return (
    <>
      <Head title={words.title} line={words.line}>
        <SegmentedControl
          label={words.size}
          options={[
            { id: 'short', name: words.short },
            { id: 'medium', name: words.medium },
            { id: 'full', name: words.full },
          ]}
          value={size}
          onChange={(next) => {
            setSize(next);
            setContext(undefined);
          }}
        />
      </Head>
      <div className="options">
        <label className="field">
          {words.context(around)}
          <input
            type="range"
            min={0}
            max={20}
            value={around}
            onChange={(event) => setContext(Number(event.target.value))}
          />
        </label>
        <label className="field">
          {words.question}
          <input value={question} onChange={(event) => setQuestion(event.target.value)} />
        </label>
      </div>
      <Suggestions
        active={active}
        current="log-trim"
        text={text}
        onPick={(tool) => onSend(tool, text)}
      />
      <PaneTabs shown={shown} onShow={setShown} />
      <div className="panes" data-show={shown}>
        <InputPane
          {...input.pane}
          title={strings.input}
          placeholder={words.placeholder}
          samples={[{ name: words.example, text: () => logExample() }]}
        />
        <ResultPane
          title={words.result}
          job={state}
          icon="logs"
          empty={words.empty}
          error={error}
          hasResult={out !== undefined}
          bodyRef={preview}
          tag={
            ready && (
              <span className="tag ok">
                {words.lines(out.stats.before ?? 0, out.stats.after ?? 0)}
              </span>
            )
          }
          below={
            ready && (
              <>
                <div className="notes">
                  {sayings.map((note) => (
                    <p key={note} className="note">
                      {note}
                    </p>
                  ))}
                  {'secrets' in out && out.secrets > 0 && (
                    <p className="note">
                      {words.secrets(out.secrets)}{' '}
                      <button
                        type="button"
                        className="chip"
                        onClick={() => onSend('safe-paste', out.text)}
                      >
                        {strings.sendTo} Safe Paste
                      </button>
                    </p>
                  )}
                  <p className="pane-f">{words.tokens(out.stats.tokens ?? 0)}</p>
                </div>
                {errors.length > 0 && (
                  <details className="more">
                    <summary>{words.errors(errors.length)}</summary>
                    <ul className="list">
                      {errors.map((line) => (
                        <li key={line} className="row">
                          <code>{line}</code>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {out.changes.length > 0 && (
                  <details className="more">
                    <summary>{words.folds(out.changes.length)}</summary>
                    {out.changes.slice(0, 100).map((fold) => (
                      <details key={fold.start} className="more">
                        <summary>{words.fold(fold.line ?? 1, fold.after)}</summary>
                        <div className="out">{fold.before}</div>
                      </details>
                    ))}
                    {out.changes.length > 100 && (
                      <p>{strings.showingFirst(100, out.changes.length)}</p>
                    )}
                  </details>
                )}
              </>
            )
          }
          actions={
            <>
              <CopyButton label={strings.copy} disabled={!ready} onClick={take} />
              <span className="grow" />
              {ready && (
                <QuietButton
                  icon="down"
                  onClick={() => download('carrylet-log.txt', out.text, 'text/plain')}
                >
                  {strings.download}
                </QuietButton>
              )}
            </>
          }
        >
          {out && <LongText text={out.text} />}
        </ResultPane>
      </div>
    </>
  );
}
