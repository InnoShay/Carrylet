import type { Block } from './lines.ts';

/**
 * A removed run of three or more lines that turns up elsewhere, at least four in
 * five the same, was moved rather than lost. Its missing lines are still given.
 */
export function movedBlocks(
  before: string[],
  after: string[],
  blocks: Block[],
): Map<Block, string[]> {
  const clean = (lines: string[]) => lines.map((line) => line.trim()).filter(Boolean);
  const added = blocks.map((block) => clean(after.slice(block.newFrom, block.newTo)));
  // Which added blocks hold each line, so each removal only looks at likely ones.
  const holders = new Map<string, number[]>();
  added.forEach((lines, i) => {
    for (const line of new Set(lines)) {
      const list = holders.get(line);
      if (list) list.push(i);
      else holders.set(line, [i]);
    }
  });
  const moved = new Map<Block, string[]>();
  for (const [own, block] of blocks.entries()) {
    const gone = clean(before.slice(block.from, block.to));
    if (gone.length < 3) continue;
    const shared = new Map<number, number>();
    for (const line of gone) {
      // Very common lines, such as a lone brace, say nothing about where a block went.
      const places = holders.get(line) ?? [];
      if (places.length > 20) continue;
      // Changed where it stands is not moved.
      for (const i of places) if (i !== own) shared.set(i, (shared.get(i) ?? 0) + 1);
    }
    for (const [i, count] of shared) {
      if (count / gone.length >= 0.8) {
        const there = new Set(added[i]);
        moved.set(
          block,
          gone.filter((line) => !there.has(line)),
        );
        break;
      }
    }
  }
  return moved;
}
