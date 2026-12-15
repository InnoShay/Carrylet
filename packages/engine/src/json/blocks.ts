export interface Block {
  text: string;
  start: number;
}

// What may follow an opening bracket in something meant as JSON.
const LIKELY =
  /^(?:\{\s*(?:["'“}/]|[A-Za-z_$][\w$]*\s*:|$)|\[\s*(?:["'“{[\]\d/-]|(?:true|false|null|True|False|None|NaN)\b|$))/;

/** The end of the bracketed span that starts here, or the end of the text. */
function spanEnd(text: string, from: number): number {
  let depth = 0;
  let quote = '';
  for (let i = from; i < text.length; i++) {
    const mark = text[i];
    if (quote) {
      if (mark === '\\') i++;
      // A line break ends a single quoted run, so an apostrophe cannot swallow the rest.
      else if (mark === quote || (quote === "'" && mark === '\n')) quote = '';
    } else if (mark === '"' || mark === "'") quote = mark;
    else if (mark === '{' || mark === '[') depth++;
    else if ((mark === '}' || mark === ']') && --depth === 0) return i + 1;
  }
  return text.length;
}

function spans(text: string, offset: number, found: Block[]) {
  for (let i = 0; i < text.length; i++) {
    const mark = text[i];
    if ((mark !== '{' && mark !== '[') || !LIKELY.test(text.slice(i, i + 80))) continue;
    const end = spanEnd(text, i);
    found.push({ text: text.slice(i, end).trimEnd(), start: offset + i });
    i = end - 1;
  }
}

/** Every piece of an answer, log or chat that looks like JSON. */
export function findJsonBlocks(text: string): Block[] {
  const found: Block[] = [];
  const fence = /^```[\w-]*[ \t]*\n/gm;
  let from = 0;
  for (let open = fence.exec(text); open; open = fence.exec(text)) {
    spans(text.slice(from, open.index), from, found);
    const start = open.index + open[0].length;
    const close = text.indexOf('\n```', start - 1);
    const end = close < 0 ? text.length : close;
    spans(text.slice(start, Math.max(start, end)), start, found);
    from = close < 0 ? text.length : close + 4;
    fence.lastIndex = from;
  }
  spans(text.slice(from), from, found);
  return found;
}
