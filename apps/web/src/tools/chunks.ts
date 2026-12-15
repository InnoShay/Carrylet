/** Splits a long text into blocks of whole lines. Joined together they are the text again. */
export function chunksOf(
  text: string,
  linesEach: number,
): { at: number; text: string; lines: number }[] {
  const chunks: { at: number; text: string; lines: number }[] = [];
  let from = 0;
  while (from < text.length) {
    let to = from;
    let lines = 0;
    while (lines < linesEach && to < text.length) {
      const end = text.indexOf('\n', to);
      to = end === -1 ? text.length : end + 1;
      lines += 1;
    }
    chunks.push({ at: from, text: text.slice(from, to), lines });
    from = to;
  }
  return chunks;
}
