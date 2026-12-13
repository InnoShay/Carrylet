import type { Finding, SafePasteOptions, Vault } from '@carrylet/engine';
import { Icon, SegmentedControl, Toggle } from '@carrylet/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { copy, download, selectAll } from '../clipboard.ts';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { local, read, write } from '../storage.ts';
import { safePasteExample, strings, safePasteStrings as words } from '../strings.ts';
import { Findings } from './Findings.tsx';
import { InputPane, type Source } from './InputPane.tsx';
import { MaskedText } from './MaskedText.tsx';
import { PaneTabs, type Shown } from './PaneTabs.tsx';
import { Restore } from './Restore.tsx';
import { Status } from './Status.tsx';
import { Suggestions } from './Suggestions.tsx';
import type { ToolProps } from './tool.ts';
import { loadTrusted, trust, untrust } from './trust.ts';
import { useCopyShortcut } from './useShortcut.ts';
import { emptied, loadVault, saveVault, touchVault } from './vault.ts';

const WORDS_KEY = 'carrylet.words';
const savedWords = () => {
  const saved = read(local, WORDS_KEY);
  return typeof saved === 'string' ? saved : '';
};

export function SafePaste({ active, carried, onNotice, onSend }: ToolProps) {
  const [step, setStep] = useState<'mask' | 'restore'>('mask');
  const [source, setSource] = useState<Source>({ text: '' });
  const [before, setBefore] = useState<Source>();
  const [vault, setVault] = useState<Vault>(() => loadVault());
  const [personal, setPersonal] = useState(true);
  const [myWords, setMyWords] = useState(savedWords);
  const [include, setInclude] = useState<string[]>([]);
  const [exclude, setExclude] = useState<string[]>([]);
  const [trusted, setTrusted] = useState(loadTrusted);
  const [shown, setShown] = useState<Shown>('input');
  const [reply, setReply] = useState<Source>({ text: '' });
  const preview = useRef<HTMLDivElement>(null);
  // Stand-ins already handed out are read when a job starts, without restarting it.
  const latest = useRef(vault);
  latest.current = vault;
  const draft = useRef(source);
  draft.current = source;

  useEffect(() => {
    if (!carried) return;
    if (draft.current.text && draft.current.text !== carried.text)
      setBefore(draft.current);
    setSource({ text: carried.text });
    // Choices made about the old text say nothing about this one.
    setInclude([]);
    setExclude([]);
    setStep('mask');
  }, [carried]);

  const job = useMemo((): Extract<Job, { kind: 'mask' }> | null => {
    if (source.text === '') return null;
    const options: SafePasteOptions = {
      tool: 'safePaste',
      personal: personal ? 'mask' : 'highlight',
      words: myWords
        .split(',')
        .map((word) => word.trim())
        .filter(Boolean),
      include,
      exclude,
      trusted,
    };
    return { kind: 'mask', input: { text: source.text, options }, vault: latest.current };
  }, [source, personal, myWords, include, exclude, trusted]);
  const state = useJob<'mask'>(job);

  const out = job && state.data && !('error' in state.data) ? state.data : undefined;
  const error = state.data && 'error' in state.data ? state.data : undefined;
  const ready = out !== undefined && state.current;

  const keep = (next: Vault) => {
    saveVault(next);
    setVault(next);
  };
  // Values are only saved once the safe text is used, so half typed ones never are.
  const commit = () => {
    if (ready) keep(out.vault);
  };

  useEffect(() => {
    const check = () => {
      const fresh = loadVault();
      if (latest.current.entries.length === 0 || fresh.entries.length > 0) return;
      setVault(fresh);
      setSource({ text: '' });
      setReply({ text: '' });
      setBefore(undefined);
      setInclude([]);
      setExclude([]);
    };
    const timer = setInterval(check, 15_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  const masked = new Set(out?.result.changes.map((item) => item.before));
  const without = (list: string[], value: string) =>
    list.filter((item) => item !== value);
  const tick = (finding: Finding, on: boolean) => {
    setInclude((list) =>
      on
        ? [...without(list, finding.value), finding.value]
        : without(list, finding.value),
    );
    setExclude((list) =>
      on
        ? without(list, finding.value)
        : [...without(list, finding.value), finding.value],
    );
  };
  const maskWord = (word: string) => {
    setInclude((list) => [...without(list, word), word]);
    setExclude((list) => without(list, word));
  };
  const trustValue = (value: string) => {
    setInclude((list) => without(list, value));
    setExclude((list) => without(list, value));
    setTrusted(trust(trusted, value));
    onNotice({
      text: words.trusted,
      action: {
        label: strings.undo,
        run: () => setTrusted((now) => untrust(now, value)),
      },
    });
  };

  const take = async () => {
    if (!ready || step !== 'mask') return;
    commit();
    setShown('result');
    if (await copy(out.result.text)) onNotice(strings.copied);
    else {
      selectAll(preview.current);
      onNotice(strings.copyByHand);
    }
  };
  useCopyShortcut(active && step === 'mask', take);

  /** Erases the text and the real values, with a way back. */
  const erase = (message: string) => {
    const kept = { vault, source, reply, include, exclude };
    keep(emptied(vault));
    setSource({ text: '' });
    setReply({ text: '' });
    setBefore(undefined);
    setInclude([]);
    setExclude([]);
    onNotice({
      text: message,
      action: {
        label: strings.undo,
        run: () => {
          keep(kept.vault);
          setSource(kept.source);
          setReply(kept.reply);
          setInclude(kept.include);
          setExclude(kept.exclude);
        },
      },
    });
  };

  return (
    <>
      <div className="work-head">
        <div>
          <h1>{words.title}</h1>
          <p>{words.line}</p>
        </div>
        <SegmentedControl
          label={words.tabs}
          options={[
            { id: 'mask', name: words.mask },
            { id: 'restore', name: words.restore },
          ]}
          value={step}
          onChange={(next) => {
            // Restoring needs the values behind what is on screen now.
            if (next === 'restore') commit();
            setStep(next);
          }}
        />
      </div>
      {step === 'restore' ? (
        <Restore
          active={active}
          vault={vault}
          reply={reply}
          onReply={setReply}
          onNotice={onNotice}
        />
      ) : (
        <>
          <div className="options">
            <Toggle label={words.personal} checked={personal} onChange={setPersonal} />
            <label className="field">
              {words.words}
              <input
                value={myWords}
                onChange={(event) => {
                  setMyWords(event.target.value);
                  write(local, WORDS_KEY, event.target.value);
                }}
              />
            </label>
            {vault.entries.length > 0 && (
              <button
                type="button"
                className="btn btn-glass btn-sm"
                onClick={() => erase(words.forgotten)}
              >
                {words.clearSession}
              </button>
            )}
          </div>
          <Suggestions
            active={active}
            current="safe-paste"
            text={source.text}
            onPick={(tool) => onSend(tool, source.text)}
          />
          <PaneTabs shown={shown} onShow={setShown} />
          <div className="panes" data-show={shown}>
            <InputPane
              title={strings.input}
              placeholder={words.placeholder}
              source={source}
              samples={[{ name: words.example, text: safePasteExample }]}
              onChange={(next) => {
                if (Math.abs(next.text.length - source.text.length) > 1) {
                  setBefore(source);
                  setExclude([]);
                } else {
                  setExclude((list) => list.filter((value) => next.text.includes(value)));
                }
                touchVault();
                setSource(next);
              }}
              onClear={() => erase(strings.cleared)}
              onNotice={onNotice}
              canUndo={before !== undefined}
              onUndo={() => {
                if (before) setSource(before);
                setBefore(undefined);
              }}
            />
            <section className="pane glass" aria-label={words.safe}>
              <div className="pane-h">
                <h2>{words.safe}</h2>
                <span aria-live="polite">
                  {ready && (
                    <>
                      <span className="tag ok">
                        {words.summary(out.result.stats.masked ?? 0)}
                      </span>{' '}
                      {(out.result.stats.maybe ?? 0) > 0 && (
                        <span className="tag">
                          {words.maybe(out.result.stats.maybe ?? 0)}
                        </span>
                      )}
                    </>
                  )}
                </span>
              </div>
              <div className="pane-b">
                <Status
                  job={state}
                  icon="safe"
                  empty={words.empty}
                  errorDetail={
                    error &&
                    (error.error === 'TOO_LARGE' ? strings.inputTooLarge : strings.failed)
                  }
                  hasResult={out !== undefined}
                />
                {out && !state.slow && (
                  <div ref={preview} onCopy={commit}>
                    <MaskedText text={out.result.text} onMask={maskWord} />
                  </div>
                )}
              </div>
              {out && (
                <>
                  <div className="notes">
                    {out.result.warnings.map((warning) => (
                      <p key={warning} className="note">
                        {warning}
                      </p>
                    ))}
                    {out.findings.some(
                      (item) => item.category === 'key' && !item.likelyHarmless,
                    ) && <p className="note">{words.exposed}</p>}
                  </div>
                  <Findings
                    text={source.text}
                    findings={out.findings}
                    isMasked={(finding) => {
                      if (!state.current) {
                        // The person's own tick shows at once, before the text is redone.
                        if (exclude.includes(finding.value)) return false;
                        if (include.includes(finding.value)) return true;
                      }
                      return masked.has(finding.value);
                    }}
                    onTick={tick}
                    onTrust={(finding) => trustValue(finding.value)}
                  />
                  <p className="pane-f">{words.clickWords}</p>
                </>
              )}
              <div className="pane-f">
                <span className="primary-slot">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!ready}
                    onClick={take}
                  >
                    <Icon name="copy" />
                    {words.copy}
                  </button>
                </span>
                <span className="grow" />
                {ready && (
                  <>
                    <button
                      type="button"
                      className="btn btn-quiet btn-sm"
                      onClick={() => {
                        commit();
                        download('carrylet-masked.txt', out.result.text, 'text/plain');
                      }}
                    >
                      <Icon name="down" />
                      {strings.download}
                    </button>
                    <button
                      type="button"
                      className="btn btn-quiet btn-sm"
                      // Only the masked text is carried on.
                      onClick={() => {
                        commit();
                        onSend('clean-copy', out.result.text);
                      }}
                    >
                      <Icon name="clean" />
                      {strings.sendTo} Clean Copy
                    </button>
                  </>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
