const FENCE = /^[ \t]{0,3}(?:```|~~~)/;
const DEFINITION = /^\[\^([^\]\s]{1,40})\]:[ \t]{0,5}(.*)$/;
const REFERENCE = /\[\^([^\]\s]{1,40})\]/g;

/** Writes footnotes as numbers in the text and a list at the end. */
export function numberFootnotes(markdown: string): string {
  const notes = new Map<string, string>();
  const numbers = new Map<string, number>();
  const body: string[] = [];
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (FENCE.test(line)) fenced = !fenced;
    const definition = fenced ? null : DEFINITION.exec(line);
    if (definition) notes.set(definition[1] ?? '', definition[2] ?? '');
    else body.push(line);
  }
  if (notes.size === 0) return markdown;
  fenced = false;
  const numbered = body.map((line) => {
    if (FENCE.test(line)) fenced = !fenced;
    if (fenced) return line;
    return line.replace(REFERENCE, (match, label: string) => {
      if (!notes.has(label)) return match;
      const number = numbers.get(label) ?? numbers.size + 1;
      numbers.set(label, number);
      return `\\[${number}\\]`;
    });
  });
  const list = [...notes].map(
    ([label, note], i) => `\\[${numbers.get(label) ?? numbers.size + i + 1}\\] ${note}`,
  );
  return `${numbered.join('\n').trimEnd()}\n\n${list.join('\n')}`;
}

export function hasOpenFence(markdown: string): boolean {
  let open = '';
  for (const line of markdown.split('\n')) {
    const fence = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!fence) continue;
    const [, marks = '', rest = ''] = fence;
    if (!open) open = marks;
    else if (marks.startsWith(open) && !rest.trim()) open = '';
  }
  return open !== '';
}
