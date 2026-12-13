import { Icon, type IconName } from '@carrylet/ui';
import type { ReactNode, Ref } from 'react';
import { copy, selectAll } from '../clipboard.ts';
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
}) {
  return (
    <section className="pane glass" aria-label={title}>
      <div className="pane-h">
        <h2>{title}</h2>
        <span aria-live="polite">{job.current && tag}</span>
      </div>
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
      {below}
      <div className="pane-f">{actions}</div>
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

/** Copies, and if the browser will not, selects the result for the person. */
export async function copyOrSelect(
  onNotice: ToolProps['onNotice'],
  element: HTMLElement | null,
  text: string,
  html?: string,
) {
  if (await copy(text, html)) onNotice(strings.copied);
  else {
    selectAll(element);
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
