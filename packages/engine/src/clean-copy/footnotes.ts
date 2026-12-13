const DEFINITION = /^\[\^([^\]\s]{1,40})\]:[ \t]{0,5}(.*)$/;
const REFERENCE = /\[\^([^\]\s]{1,40})\]/g;
// "[Update]: shipped" reads to Markdown as a hidden link definition. Without an
// address after it, it is a line someone wrote.
const NOT_A_LINK =
  /^([ \t]{0,3})\[(?=[^\]^\n]{1,200}\]:(?![ \t]{0,5}<?(?:[a-z][a-z0-9+.-]{1,30}:|\/|#|www\.)))/i;

/** Says for each line in turn whether it belongs to a fenced code block. */
function fences() {
  let open = '';
  const read = (line: string): boolean => {
    const [, marks = '', rest = ''] = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/.exec(line) ?? [];
    if (!marks) return open !== '';
    if (!open) open = marks;
    else if (marks.startsWith(open) && !rest.trim()) open = '';
    return true;
  };
  return { read, open: () => open !== '' };
}

/** Writes footnotes as numbers in the text, and keeps plain "[word]:" lines. */
export function prepareMarkdown(markdown: string): string {
  const notes = new Map<string, string>();
  const body: { line: string; code: boolean }[] = [];
  const fence = fences();
  let note = '';
  for (const line of markdown.split('\n')) {
    const code = fence.read(line);
    const definition = code ? null : DEFINITION.exec(line);
    if (definition) {
      note = definition[1] ?? '';
      notes.set(note, definition[2] ?? '');
    } else if (note && !code && /^(?: {2,}|\t)[ \t]{0,40}\S/.test(line)) {
      notes.set(note, `${notes.get(note)} ${line.trim()}`);
    } else {
      note = '';
      body.push({ line: code ? line : line.replace(NOT_A_LINK, '$1\\['), code });
    }
  }
  const numbers = new Map<string, number>();
  const numbered = body.map(({ line, code }) => {
    if (code || notes.size === 0) return line;
    return line.replace(REFERENCE, (match, label: string) => {
      if (!notes.has(label)) return match;
      const number = numbers.get(label) ?? numbers.size + 1;
      numbers.set(label, number);
      return `\\[${number}\\]`;
    });
  });
  if (notes.size === 0) return numbered.join('\n');
  const list = [...notes].map(
    ([label, text], i) => `\\[${numbers.get(label) ?? numbers.size + i + 1}\\] ${text}`,
  );
  return `${numbered.join('\n').trimEnd()}\n\n${list.join('\n')}`;
}

export function hasOpenFence(markdown: string): boolean {
  const fence = fences();
  for (const line of markdown.split('\n')) fence.read(line);
  return fence.open();
}
