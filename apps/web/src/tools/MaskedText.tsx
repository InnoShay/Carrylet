import type { ReactNode } from 'react';
import { safePasteStrings as words } from '../strings.ts';

// Beyond this, a button for every word would slow the page down.
const CLICKABLE_LIMIT = 4000;
const PART = /(\[\[[A-Z0-9_]+\]\])|([\p{L}\p{M}\p{N}_'’-]{2,})/gu;

/** The safe text, with stand-ins marked and every other word open to masking. */
export function MaskedText({
  text,
  onMask,
}: {
  text: string;
  onMask: (word: string) => void;
}) {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const match of text.slice(0, CLICKABLE_LIMIT * 4).matchAll(PART)) {
    if (parts.length > CLICKABLE_LIMIT) break;
    const [whole, standIn] = match;
    parts.push(text.slice(at, match.index));
    at = match.index + whole.length;
    parts.push(
      standIn ? (
        <mark key={match.index}>{whole}</mark>
      ) : (
        <button
          key={match.index}
          type="button"
          className="word"
          // Reaching every word with Tab would be unusable; the list above is keyboard friendly.
          tabIndex={-1}
          title={words.maskWord(whole)}
          onClick={() => onMask(whole)}
        >
          {whole}
        </button>
      ),
    );
  }
  parts.push(text.slice(at));
  return <div className="out">{parts}</div>;
}
