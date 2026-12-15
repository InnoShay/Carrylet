import { type KeyboardEvent, type ReactNode, useState } from 'react';
import { strings, safePasteStrings as words } from '../strings.ts';

// Beyond this, a button for every word would slow the page down.
const CLICKABLE_LIMIT = 4000;
const PART = /(\[\[[A-Z0-9_]+\]\])|([\p{L}\p{M}\p{N}_'’-]{2,})/gu;
const STEPS: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/** The safe text, with stand-ins marked and every other word open to masking. */
export function MaskedText({
  text,
  onMask,
}: {
  text: string;
  onMask: (word: string) => void;
}) {
  // Tab reaches one word; the arrow keys move between them.
  const [stop, setStop] = useState(0);
  const parts: ReactNode[] = [];
  let at = 0;
  let count = 0;
  let cut = false;
  for (const match of text.matchAll(PART)) {
    if (count >= CLICKABLE_LIMIT) {
      cut = true;
      break;
    }
    const [whole, standIn] = match;
    parts.push(text.slice(at, match.index));
    at = match.index + whole.length;
    if (standIn) {
      parts.push(<mark key={match.index}>{whole}</mark>);
      continue;
    }
    const place = count++;
    parts.push(
      <button
        key={match.index}
        type="button"
        className="word"
        tabIndex={place === stop ? 0 : -1}
        title={words.maskWord(whole)}
        onFocus={() => setStop(place)}
        onClick={() => onMask(whole)}
      >
        {whole}
      </button>,
    );
  }
  parts.push(text.slice(at));

  const move = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    const step = STEPS[event.key];
    if (!step) return;
    const all = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('.word')];
    const next = all[all.indexOf(event.target as HTMLButtonElement) + step];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <>
      <fieldset className="out" aria-label={words.wordsToMask} onKeyDown={move}>
        {parts}
      </fieldset>
      {cut && <p className="note">{strings.wordLimit}</p>}
    </>
  );
}
