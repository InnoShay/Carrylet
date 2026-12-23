import type { CleanCopyOptions, Destination } from '@carrylet/engine';
import { Icon, SegmentedControl, Toggle } from '@carrylet/ui';
import DOMPurify from 'dompurify';
import { useEffect, useMemo, useRef, useState } from 'react';
import { copy, download, selectAll } from '../clipboard.ts';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { local, read, write } from '../storage.ts';
import { strings, cleanCopyStrings as words } from '../strings.ts';
import { InputPane, type Source } from './InputPane.tsx';
import { PaneTabs, type Shown } from './PaneTabs.tsx';
import { Status } from './Status.tsx';
import { Suggestions } from './Suggestions.tsx';
import type { ToolProps } from './tool.ts';
import { useCopyShortcut } from './useShortcut.ts';

const DESTINATIONS = (Object.keys(words.destinations) as Destination[]).map((id) => ({
  id,
  name: words.destinations[id],
}));
const KEY = 'carrylet.destination';

const savedDestination = (): Destination =>
  DESTINATIONS.find((item) => item.id === read(local, KEY))?.id ?? 'whatsapp';

/** Pictures and styles are left out, so showing a preview can never fetch anything. */
const safeHtml = (html: string) =>
  DOMPurify.sanitize(html, { FORBID_TAGS: ['img', 'style'], FORBID_ATTR: ['style'] });

export function CleanCopy({ active, carried, onNotice, onSend }: ToolProps) {
  const [source, setSource] = useState<Source>({ text: '' });
  const [before, setBefore] = useState<Source>();
  const [destination, setDestination] = useState(savedDestination);
  const [switches, setSwitches] = useState({
    slackMarkup: false,
    removeChatter: false,
    keyboardPunctuation: false,
    removeCitations: false,
    removeEmoji: false,
  });
  const [listed, setListed] = useState(false);
  const [shown, setShown] = useState<Shown>('input');
  const preview = useRef<HTMLDivElement>(null);

  const draft = useRef(source);
  draft.current = source;

  useEffect(() => {
    if (!carried) return;
    if (draft.current.text && draft.current.text !== carried.text)
      setBefore(draft.current);
    setSource({ text: carried.text });
  }, [carried]);

  const job = useMemo((): Extract<Job, { kind: 'clean' }> | null => {
    if (source.text === '' && !source.html) return null;
    const options: CleanCopyOptions = { tool: 'cleanCopy', destination, ...switches };
    return { kind: 'clean', input: { ...source, options } };
  }, [source, destination, switches]);
  const state = useJob<'clean'>(job);

  const out = job && state.data && !('error' in state.data) ? state.data : undefined;
  const error = state.data && 'error' in state.data ? state.data : undefined;
  const ready = out !== undefined && state.current;
  const missing =
    out?.warnings.some((warning) => warning.startsWith('Some words')) ?? false;

  const change = (next: Source) => {
    // A whole new text can be taken back; ordinary typing has the box's own undo.
    if (Math.abs(next.text.length - source.text.length) > 1) setBefore(source);
    setSource(next);
  };

  const take = async () => {
    if (!ready) return;
    setShown('result');
    if (await copy(out.text, out.html)) onNotice(strings.copied);
    else {
      selectAll(preview.current);
      onNotice(strings.copyByHand);
    }
  };
  useCopyShortcut(active, take);

  const flip = (name: keyof typeof switches, label: string) => (
    <Toggle
      label={label}
      checked={switches[name]}
      onChange={(checked) => setSwitches({ ...switches, [name]: checked })}
    />
  );

  return (
    <>
      <div className="work-head">
        <div>
          <h1>{words.title}</h1>
          <p>{words.line}</p>
        </div>
        <SegmentedControl
          label={words.destination}
          options={DESTINATIONS}
          value={destination}
          onChange={(id) => {
            setDestination(id);
            write(local, KEY, id);
          }}
        />
      </div>
      <div className="options">
        {destination === 'slack' && flip('slackMarkup', words.slackMarkup)}
        {flip('removeChatter', words.chatter)}
        {flip('keyboardPunctuation', words.punctuation)}
        {flip('removeCitations', words.citations)}
        {flip('removeEmoji', words.emoji)}
      </div>
      <Suggestions
        active={active}
        current="clean-copy"
        text={source.text}
        onPick={(tool) => onSend(tool, source.text)}
      />
      <PaneTabs shown={shown} onShow={setShown} />
      <div className="panes" data-show={shown}>
        <InputPane
          title={strings.input}
          placeholder={words.placeholder}
          source={source}
          samples={[{ name: words.example, text: () => words.exampleText }]}
          onChange={change}
          onClear={() => {
            setBefore(source);
            setSource({ text: '' });
            onNotice({
              text: strings.cleared,
              action: { label: strings.undo, run: () => setSource(source) },
            });
          }}
          onNotice={onNotice}
          canUndo={before !== undefined}
          onUndo={() => {
            if (before) setSource(before);
            setBefore(undefined);
          }}
        />
        <section className="pane glass" aria-label={strings.result}>
          <div className="pane-h">
            <h2>{strings.result}</h2>
            <span aria-live="polite">
              {ready && (
                <>
                  <span className="tag">{words.changes(out.stats.changes ?? 0)}</span>{' '}
                  {destination === 'linkedin' && (
                    <span className="tag">
                      {words.characters(out.stats.characters ?? 0)}
                    </span>
                  )}{' '}
                  {(out.stats.chatter ?? 0) > 0 && !switches.removeChatter && (
                    <span className="tag">
                      {words.chatterFound(out.stats.chatter ?? 0)}
                    </span>
                  )}
                </>
              )}
            </span>
          </div>
          <div className="pane-b">
            <Status
              job={state}
              icon="clean"
              empty={words.empty}
              errorDetail={
                error &&
                (error.error === 'TOO_LARGE' ? strings.inputTooLarge : strings.failed)
              }
              hasResult={out !== undefined}
            />
            {out && !state.slow && (
              <div ref={preview}>
                {out.html === undefined ? (
                  <div className="out">{out.text}</div>
                ) : (
                  // The engine escapes all text in this HTML; it is cleaned again before being shown.
                  // biome-ignore lint/a11y/useKeyWithClickEvents: only stops a preview link from leaving the page
                  // biome-ignore lint/a11y/noStaticElementInteractions: as above
                  <div
                    className="out prose"
                    onClick={(event) => event.preventDefault()}
                    // biome-ignore lint/security/noDangerouslySetInnerHtml: as above
                    dangerouslySetInnerHTML={{ __html: safeHtml(out.html) }}
                  />
                )}
              </div>
            )}
          </div>
          {out && out.warnings.length > 0 && (
            <div className="notes">
              {out.warnings.map((warning) => (
                <p key={warning} className="note">
                  {warning}
                </p>
              ))}
              {missing && (
                <button
                  type="button"
                  className="btn btn-glass btn-sm"
                  onClick={async () => {
                    onNotice(
                      (await copy(source.text, undefined, true))
                        ? strings.copied
                        : strings.copyByHand,
                    );
                  }}
                >
                  {words.copyOriginal}
                </button>
              )}
            </div>
          )}
          {listed && out && (
            <ul className="list">
              {out.changes.length > 200 && (
                <li className="row">{strings.showingFirst(200, out.changes.length)}</li>
              )}
              {out.changes.slice(0, 200).map((item) => (
                <li
                  key={`${item.start}-${item.end}-${item.kind}-${item.after}`}
                  className="row"
                >
                  <span>{item.reason}</span>
                  <code>
                    <del>{item.before}</del> {item.certain && <ins>{item.after}</ins>}
                  </code>
                </li>
              ))}
            </ul>
          )}
          <div className="pane-f acts">
            <span className="primary-slot">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!ready}
                onClick={take}
              >
                <Icon name="copy" />
                {words.copyFor(words.destinations[destination])}
              </button>
            </span>
            <span className="grow" />
            {ready && out.changes.length > 0 && (
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                aria-expanded={listed}
                onClick={() => setListed(!listed)}
              >
                {listed ? strings.hideList : strings.showList}
              </button>
            )}
            {ready && (
              <>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() =>
                    download(
                      destination === 'github' ? 'carrylet.md' : 'carrylet.txt',
                      out.text,
                      'text/plain',
                    )
                  }
                >
                  <Icon name="down" />
                  {strings.download}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => onSend('safe-paste', out.text)}
                >
                  <Icon name="safe" />
                  {strings.sendTo} Safe Paste
                </button>
              </>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
