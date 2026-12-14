/** A forgiving reading of broken JSON, used to say what a repair changed. */
export interface Token {
  text: string;
  at: number;
  /** A string or comment that reaches the end without closing. */
  open?: boolean;
}

const CLOSERS: Record<string, string> = {
  '"': '"',
  "'": "'",
  '“': '”',
  '‘': '’',
  '`': '`',
};
const WORD = /[^\s{}[\]:,"'“”‘’`/]+/y;

export function tokens(text: string): Token[] {
  const out: Token[] = [];
  for (let at = 0; at < text.length; ) {
    const mark = text[at] ?? '';
    if (/\s/.test(mark)) {
      at++;
      continue;
    }
    const close = CLOSERS[mark];
    let end = at + 1;
    let open = false;
    if (close) {
      while (end < text.length && text[end] !== close) end += text[end] === '\\' ? 2 : 1;
      open = end >= text.length;
      end++;
    } else if (mark === '/' && text[at + 1] === '/') {
      const found = text.indexOf('\n', at);
      end = found < 0 ? text.length : found;
    } else if (mark === '/' && text[at + 1] === '*') {
      const found = text.indexOf('*/', at + 2);
      open = found < 0;
      end = found < 0 ? text.length : found + 2;
    } else if (!'{}[]:,/'.includes(mark)) {
      WORD.lastIndex = at;
      end = at + (WORD.exec(text)?.[0].length ?? 1);
    }
    end = Math.min(end, text.length);
    out.push({ text: text.slice(at, end), at, ...(open && { open }) });
    at = end;
  }
  return out;
}

/** Brackets still open at the end, outermost first. */
export function unclosed(list: Token[]): string[] {
  const open: string[] = [];
  for (const { text } of list) {
    if (text === '{' || text === '[') open.push(text);
    else if (text === '}' || text === ']') open.pop();
  }
  return open;
}

/**
 * Where a quote mark looks like it closes a string but a word follows on the
 * same line. It may be part of the text, or the text may really end there.
 */
export function innerQuote(text: string): { at: number; escaped: string } | undefined {
  let inside = '';
  let before = '';
  let first: number | undefined;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const mark = text[i] ?? '';
    if (inside && mark === '\\') {
      out += mark + (text[i + 1] ?? '');
      i++;
      continue;
    }
    if (inside && mark === '\n') inside = '';
    // A single quote only opens a string where a value or a key can start.
    const opens = mark === '"' || (mark === "'" && /^[{[,:]?$/.test(before));
    if (!inside && opens) inside = mark;
    else if (mark === inside) {
      let next = i + 1;
      while (text[next] === ' ') next++;
      // A closing quote is followed by punctuation or the end of the line.
      const closes = next >= text.length || /[,:}\]\n\r"/]/.test(text[next] ?? '');
      if (closes) inside = '';
      else {
        first ??= i;
        out += '\\';
      }
    }
    if (!/\s/.test(mark)) before = mark;
    out += mark;
  }
  return first === undefined ? undefined : { at: first, escaped: out };
}

/** Words that stand for no value become null. The library would quote them. */
export function withNulls(text: string): string {
  let out = '';
  let from = 0;
  for (const token of tokens(text)) {
    if (!/^(?:NaN|-?Infinity|undefined)$/.test(token.text)) continue;
    out += text.slice(from, token.at) + 'null';
    from = token.at + token.text.length;
  }
  return out + text.slice(from);
}
