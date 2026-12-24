import type { Vault } from '@carrylet/engine';
import { Icon } from '@carrylet/ui';
import { useMemo, useRef, useState } from 'react';
import { copy, selectAll } from '../clipboard.ts';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { strings, safePasteStrings as words } from '../strings.ts';
import { InputPane, type Source } from './InputPane.tsx';
import { PaneTabs, type Shown } from './PaneTabs.tsx';
import { Status } from './Status.tsx';
import type { ToolProps } from './tool.ts';
import { useCopyShortcut } from './useShortcut.ts';
import { touchVault } from './vault.ts';

export function Restore({
  active,
  vault,
  reply,
  onReply,
  onNotice,
}: {
  active: boolean;
  vault: Vault;
  reply: Source;
  onReply: (reply: Source) => void;
  onNotice: ToolProps['onNotice'];
}) {
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const [shown, setShown] = useState<Shown>('input');
  const preview = useRef<HTMLDivElement>(null);

  const job = useMemo(
    (): Extract<Job, { kind: 'restore' }> | null =>
      reply.text === '' ? null : { kind: 'restore', reply: reply.text, vault },
    [reply, vault],
  );
  const state = useJob<'restore'>(job);
  const out = job && state.data && !('error' in state.data) ? state.data : undefined;
  const ready = out !== undefined && state.current;
  const error = state.data && 'error' in state.data ? state.data : undefined;

  // Bare names are only offered, and go back once the person says so.
  const offered = (out?.result.changes ?? []).filter((item) => !item.certain);
  let text = out?.result.text ?? '';
  for (const item of offered.filter((change) => confirmed.includes(change.before))) {
    text = text.replace(
      new RegExp(
        `(?<![A-Za-z0-9_\\[])${item.before.replaceAll('\\', '\\\\')}(?![A-Za-z0-9_\\]])`,
        'g',
      ),
      () => item.after,
    );
  }

  const take = async () => {
    if (!ready) return;
    touchVault();
    setShown('result');
    if (await copy(text)) onNotice(strings.copied);
    else {
      selectAll(preview.current);
      onNotice(strings.copyByHand);
    }
  };
  useCopyShortcut(active, take);

  return (
    <>
      <PaneTabs shown={shown} onShow={setShown} />
      <div className="panes" data-show={shown}>
        <InputPane
          title={words.replyInput}
          placeholder={words.replyPlaceholder}
          source={reply}
          samples={[]}
          onChange={(next) => {
            touchVault();
            onReply(next);
            setConfirmed([]);
          }}
          onClear={() => {
            onReply({ text: '' });
            onNotice({
              text: strings.cleared,
              action: { label: strings.undo, run: () => onReply(reply) },
            });
          }}
          onNotice={onNotice}
        />
        <section className="pane glass" aria-label={words.restored}>
          <div className="pane-h">
            <h2>{words.restored}</h2>
            <span aria-live="polite">
              {ready && (
                <span className="tag ok">{words.returned(out.returned.length)}</span>
              )}
            </span>
          </div>
          <div className="pane-b">
            <Status
              job={state}
              icon="safe"
              empty={words.restoreEmpty}
              errorDetail={
                error &&
                (error.error === 'TOO_LARGE' ? strings.inputTooLarge : strings.failed)
              }
              hasResult={out !== undefined}
            />
            {out && !state.slow && (
              <div className="out" ref={preview}>
                {text}
              </div>
            )}
          </div>
          {out && (
            <div className="notes">
              {out.result.warnings.map((warning) => (
                <p key={warning} className="note">
                  {warning}
                </p>
              ))}
              {out.invented.length > 0 && (
                <p className="note">{words.invented(out.invented.join(', '))}</p>
              )}
              {[...new Set(offered.map((item) => item.before))]
                .filter((name) => !confirmed.includes(name))
                .map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="btn btn-glass btn-sm"
                    onClick={() => setConfirmed([...confirmed, name])}
                  >
                    {words.putBack(name)}
                  </button>
                ))}
            </div>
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
                {words.copyRestored}
              </button>
            </span>
          </div>
        </section>
      </div>
    </>
  );
}
