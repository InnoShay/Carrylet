// Editors turn line breaks into paragraphs, so compare without white space.
const squash = (text: string) => text.replace(/\s/g, '');

const read = (box: HTMLElement): string =>
  box instanceof HTMLTextAreaElement || box instanceof HTMLInputElement
    ? box.value
    : box.innerText;

/** Where the person was typing, remembered while the question is on screen. */
export function rememberPlace(box: HTMLElement): () => void {
  if (box instanceof HTMLTextAreaElement || box instanceof HTMLInputElement) {
    const { selectionStart, selectionEnd } = box;
    return () => {
      box.focus();
      box.setSelectionRange(selectionStart, selectionEnd);
    };
  }
  const selection = getSelection();
  const range =
    selection && selection.rangeCount > 0
      ? selection.getRangeAt(0).cloneRange()
      : undefined;
  return () => {
    box.focus();
    if (!range) return;
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);
  };
}

/** Types the text in the way the editor accepts typing, then checks it arrived. */
export async function insert(box: HTMLElement, text: string): Promise<boolean> {
  // The only insert that goes through an editor's own typing path.
  if (!document.execCommand('insertText', false, text)) return false;
  await new Promise((done) => setTimeout(done, 100));
  return squash(read(box)).includes(squash(text));
}
