/** Naming and layout for sets of screenshots. Drawing them is the caller's job. */

/** Most programs cannot open a picture with a longer side than this. */
export const MAX_SIDE = 16000;

export interface Size {
  width: number;
  height: number;
}
export interface Placed extends Size {
  index: number;
  x: number;
  y: number;
}
export interface Page extends Size {
  items: Placed[];
}

const slug = (name: string): string =>
  name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join('-')
    .slice(0, 60);

export const fileName = (set: string, index: number, extension: string): string =>
  `${slug(set) || 'screenshot'}-${String(index + 1).padStart(2, '0')}.${extension}`;

export const captionList = (shots: readonly { caption: string }[]): string =>
  shots
    .flatMap(({ caption }, i) => (caption.trim() ? [`${i + 1}. ${caption.trim()}`] : []))
    .join('\n');

export function reorder<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return next;
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

const fit = ({ width, height }: Size, maxWidth: number, maxHeight: number): Size => {
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

/** Shots one under another, in as many pictures as the limit calls for. */
export function tallPages(sizes: readonly Size[], max = MAX_SIDE): Page[] {
  const groups: (Size & { index: number })[][] = [];
  let height = 0;
  for (const [index, size] of sizes.entries()) {
    const fitted = { index, ...fit(size, max, max) };
    const group = groups.at(-1);
    if (!group || height + fitted.height > max) {
      groups.push([fitted]);
      height = fitted.height;
    } else {
      group.push(fitted);
      height += fitted.height;
    }
  }
  return groups.map((group) => {
    const width = Math.max(...group.map((item) => item.width));
    let y = 0;
    const items = group.map((item) => {
      const placed = { ...item, x: Math.round((width - item.width) / 2), y };
      y += item.height;
      return placed;
    });
    return { width, height: y, items };
  });
}

/** Shots in rows, all in equal cells, shrunk as far as the limit needs. */
export function gridPages(sizes: readonly Size[], max = MAX_SIDE): Page[] {
  if (sizes.length === 0) return [];
  const columns = Math.ceil(Math.sqrt(sizes.length));
  const rows = Math.ceil(sizes.length / columns);
  const widest = Math.max(...sizes.map((size) => size.width));
  const tallest = Math.max(...sizes.map((size) => size.height));
  const scale = Math.min(1, max / (columns * widest), max / (rows * tallest));
  const cell = { width: Math.floor(widest * scale), height: Math.floor(tallest * scale) };
  const items = sizes.map((size, index) => {
    const fitted = fit(size, cell.width, cell.height);
    return {
      index,
      x: (index % columns) * cell.width + Math.round((cell.width - fitted.width) / 2),
      y:
        Math.floor(index / columns) * cell.height +
        Math.round((cell.height - fitted.height) / 2),
      ...fitted,
    };
  });
  return [{ width: columns * cell.width, height: rows * cell.height, items }];
}
