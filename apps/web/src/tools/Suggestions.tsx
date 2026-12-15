import type { ToolId } from '@carrylet/engine';
import { useEffect, useMemo } from 'react';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { TOOL_ROUTES, type ToolName } from '../routes.ts';
import { strings } from '../strings.ts';

// Only tools that work are ever offered.
const BUILT: Partial<Record<ToolId, ToolName>> = {
  cleanCopy: 'clean-copy',
  safePaste: 'safe-paste',
};
const NAMES: Record<ToolName, string> = {
  'clean-copy': TOOL_ROUTES['clean-copy'].title.split(' · ')[0] ?? '',
  'safe-paste': TOOL_ROUTES['safe-paste'].title.split(' · ')[0] ?? '',
};

/** Offers the other tools that suit this text. Alt and a number picks one. */
export function Suggestions({
  active,
  current,
  text,
  onPick,
}: {
  active: boolean;
  current: ToolName;
  text: string;
  onPick: (tool: ToolName) => void;
}) {
  const job = useMemo(
    (): Extract<Job, { kind: 'detect' }> | null =>
      text === '' ? null : { kind: 'detect', input: { text } },
    [text],
  );
  const { data } = useJob<'detect'>(job);
  const offered = (job ? (data ?? []) : []).flatMap((item) => {
    const tool = BUILT[item.tool];
    return tool && tool !== current ? [{ tool, reason: item.reason }] : [];
  });

  useEffect(() => {
    if (!active) return;
    const press = (event: KeyboardEvent) => {
      // The key's place is read, because Alt changes the character on a Mac.
      const number = /^Digit([1-3])$/.exec(event.code)?.[1];
      const choice = event.altKey && number ? offered[Number(number) - 1] : undefined;
      if (!choice) return;
      event.preventDefault();
      onPick(choice.tool);
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  });

  if (offered.length === 0) return null;
  return (
    <div className="options">
      <span>{strings.suggestions}</span>
      {offered.map((item, i) => (
        <button
          key={item.tool}
          type="button"
          className="chip"
          title={item.reason}
          onClick={() => onPick(item.tool)}
        >
          <kbd>{i + 1}</kbd>
          {NAMES[item.tool]}
        </button>
      ))}
    </div>
  );
}
