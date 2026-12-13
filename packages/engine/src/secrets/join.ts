/** Text with line continuations removed, and the way back to the original offsets. */
export interface Joined {
  text: string;
  original(index: number): number;
}

// A backslash before a line break, or two string pieces joined with a plus.
const BREAKS = /\\\r?\n[ \t]{0,40}|["'`][ \t]{0,5}\+[ \t]{0,5}\r?\n[ \t]{0,40}["'`]/g;

export const joinSplitLines = (input: string): Joined => joinAt(input, BREAKS);

/** Removes every match of the pattern. */
export function joinAt(input: string, pattern: RegExp): Joined {
  const cuts: { at: number; removed: number }[] = [];
  let removed = 0;
  const text = input.replace(pattern, (match: string, offset: number) => {
    removed += match.length;
    cuts.push({ at: offset - (removed - match.length), removed });
    return '';
  });
  return {
    text,
    original(index) {
      let low = 0;
      let high = cuts.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if ((cuts[middle]?.at ?? 0) <= index) low = middle + 1;
        else high = middle;
      }
      return index + (cuts[low - 1]?.removed ?? 0);
    },
  };
}
