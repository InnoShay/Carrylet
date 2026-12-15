import type { Destination } from '@carrylet/engine';

export const COPY_FOR: [Destination, string][] = [
  ['whatsapp', 'Copy for WhatsApp'],
  ['docs', 'Copy for Docs'],
  ['linkedin', 'Copy for LinkedIn'],
  ['plain', 'Copy as plain text'],
];

/** Runs inside the page: reads the selected words with their formatting. */
export function readSelection(): { text: string; html: string } {
  const selection = getSelection();
  if (!selection || selection.rangeCount === 0) return { text: '', html: '' };
  const holder = document.createElement('div');
  holder.append(selection.getRangeAt(0).cloneContents());
  return { text: selection.toString(), html: holder.innerHTML };
}

/** Runs inside the page: puts the cleaned text on the clipboard. */
export async function writeClipboard(
  text: string,
  html: string | null,
): Promise<boolean> {
  try {
    if (html === null) await navigator.clipboard.writeText(text);
    else {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' }),
        }),
      ]);
    }
    return true;
  } catch {
    return false;
  }
}
