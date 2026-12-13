export interface Coloured {
  text: string;
  kind?: 'note' | 'text' | 'number' | 'word';
}

// A light colouring that suits most languages. No part repeats inside a repeat.
const PARTS =
  /(\/\/.*|^\s*#.*|--\s.*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`[^`\n]*`?)|\b(\d+(?:\.\d+)?)\b|\b(const|let|var|function|return|if|else|for|while|class|import|export|from|def|async|await|try|catch|except|finally|throw|new|public|private|static|void|int|true|false|null|None|True|False|select|where)\b/g;
const KINDS = ['note', 'text', 'number', 'word'] as const;

export function colour(line: string): Coloured[] {
  const pieces: Coloured[] = [];
  let at = 0;
  for (const match of line.matchAll(PARTS)) {
    if (match.index > at) pieces.push({ text: line.slice(at, match.index) });
    const kind = KINDS.find((_, i) => match[i + 1] !== undefined);
    pieces.push({ text: match[0], ...(kind && { kind }) });
    at = match.index + match[0].length;
  }
  if (at < line.length) pieces.push({ text: line.slice(at) });
  return pieces;
}
