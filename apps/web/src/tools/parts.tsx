import { Icon, type IconName } from '@carrylet/ui';
import type { ReactNode, Ref } from 'react';
import { copy } from '../clipboard.ts';
import type { JobState } from '../engine/useJob.ts';
import { strings } from '../strings.ts';
import { Status } from './Status.tsx';
import type { ToolProps } from './tool.ts';

export function Head({
  title,
  line,
  children,
}: {
  title: string;
  line: string;
  children?: ReactNode;
}) {
  return (
    <div className="work-head">
      <div>
        <h1>{title}</h1>
        <p>{line}</p>
      </div>
      {children}
    </div>
  );
}

/** The result side of a tool, with the states every tool shares. */
export function ResultPane({
  title,
  job,
  icon,
  empty,
  error,
  hasResult,
  tag,
  bodyRef,
  children,
  below,
  actions,
  actionsFirst = false,
}: {
  title: string;
  job: Parameters<typeof Status>[0]['job'] & Pick<JobState<unknown>, 'current'>;
  icon: IconName;
  empty: string;
  error: { error: string } | undefined;
  hasResult: boolean;
  tag?: ReactNode;
  bodyRef?: Ref<HTMLDivElement>;
  children?: ReactNode;
  below?: ReactNode;
  actions?: ReactNode;
  /** For a result longer than the screen: the actions sit above it, not over it. */
  actionsFirst?: boolean;
}) {
  return (
    <section className="pane glass" aria-label={title}>
      <div className="pane-h">
        <h2>{title}</h2>
        <span aria-live="polite">{job.current && tag}</span>
      </div>
      {actionsFirst && <div className="pane-f acts top">{actions}</div>}
      {/* A result can be taller than its box, so the keyboard must be able to scroll it. */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: see above */}
      <div className="pane-b" ref={bodyRef} tabIndex={0}>
        <Status
          job={job}
          icon={icon}
          empty={empty}
          errorDetail={
            error &&
            (error.error === 'TOO_LARGE' ? strings.inputTooLarge : strings.failed)
          }
          hasResult={hasResult}
        />
        {!job.slow && children}
      </div>
      {!actionsFirst && <div className="pane-f acts">{actions}</div>}
      {below}
    </section>
  );
}

export function Notes({ notes }: { notes: readonly string[] }) {
  if (notes.length === 0) return null;
  return (
    <div className="notes">
      {notes.map((note) => (
        <p key={note} className="note">
          {note}
        </p>
      ))}
    </div>
  );
}

/**
 * For when the browser will not copy: exactly what would have been copied is put
 * in a box, selected, for the person to copy themselves.
 */
function offer(near: HTMLElement | null, text: string): void {
  const box = document.createElement('textarea');
  box.className = 'by-hand';
  box.readOnly = true;
  box.value = text;
  box.setAttribute('aria-label', strings.copyByHand);
  box.addEventListener('blur', () => box.remove());
  near?.closest('.pane')?.append(box);
  box.select();
  box.focus();
}

export async function copyOrSelect(
  onNotice: ToolProps['onNotice'],
  near: HTMLElement | null,
  text: string,
  html?: string,
) {
  if (await copy(text, html)) onNotice(strings.copied);
  else {
    offer(near, text);
    onNotice(strings.copyByHand);
  }
}

export function CopyButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <span className="primary-slot">
      <button
        type="button"
        className="btn btn-primary"
        disabled={disabled}
        onClick={onClick}
      >
        <Icon name="copy" />
        {label}
      </button>
    </span>
  );
}

export function QuietButton({
  icon,
  onClick,
  children,
}: {
  icon?: IconName;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="btn btn-quiet btn-sm" onClick={onClick}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
