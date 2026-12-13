import type { Finding } from '@carrylet/engine';
import { useState } from 'react';
import { safePasteStrings as words } from '../strings.ts';

const hidden = (value: string) =>
  value.length <= 6 ? '••••' : `${value.slice(0, 2)}••••${value.slice(-2)}`;

function lineNumbers(text: string, findings: Finding[]): number[] {
  let line = 1;
  let at = 0;
  // Findings arrive in order of position, so one pass is enough.
  return findings.map((finding) => {
    for (let next = text.indexOf('\n', at); next >= 0 && next < finding.start; ) {
      line++;
      at = next + 1;
      next = text.indexOf('\n', at);
    }
    return line;
  });
}

export function Findings({
  text,
  findings,
  isMasked,
  onTick,
  onTrust,
}: {
  text: string;
  findings: Finding[];
  isMasked: (finding: Finding) => boolean;
  onTick: (finding: Finding, masked: boolean) => void;
  onTrust: (finding: Finding) => void;
}) {
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());
  const lines = lineNumbers(text, findings);
  return (
    <ul className="list">
      {findings.slice(0, 300).map((finding, i) => {
        const open = revealed.has(finding.start);
        return (
          <li key={finding.start} className="row">
            <label>
              <input
                type="checkbox"
                checked={isMasked(finding)}
                onChange={(event) => onTick(finding, event.target.checked)}
              />
              {words.kinds[finding.category]}
            </label>
            <span>{words.lineNumber(lines[i] ?? 1)}</span>
            {finding.certainty === 'maybe' && <span className="tag">{words.unsure}</span>}
            {finding.likelyHarmless && <span className="tag ok">{words.harmless}</span>}
            <code>{open ? finding.value : hidden(finding.value)}</code>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              aria-pressed={open}
              onClick={() => {
                const next = new Set(revealed);
                if (!next.delete(finding.start)) next.add(finding.start);
                setRevealed(next);
              }}
            >
              {open ? words.hide : words.show}
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => onTrust(finding)}
            >
              {words.trust}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
