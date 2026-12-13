import type { EngineError } from './contract.ts';

export const MAX_INPUT_BYTES = 20 * 1024 * 1024;

function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // Each half of a surrogate pair counts for two of its four bytes.
    bytes += code < 0x80 ? 1 : code < 0x800 || (code >= 0xd800 && code <= 0xdfff) ? 2 : 3;
  }
  return bytes;
}

export function tooLarge(...texts: (string | undefined)[]): EngineError | undefined {
  const bytes = texts.reduce((sum, text) => sum + utf8Bytes(text ?? ''), 0);
  return bytes > MAX_INPUT_BYTES
    ? { error: 'TOO_LARGE', detail: 'This is over 20 MB. Try a smaller piece.' }
    : undefined;
}
