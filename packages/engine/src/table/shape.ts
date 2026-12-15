/** Changes to the shape of a table. Each returns a new one. */

const widthOf = (rows: string[][]) =>
  rows.reduce((width, row) => Math.max(width, row.length), 0);

/** Rows whose number of cells differs from most others. */
export function unevenRows(rows: string[][]): number[] {
  const seen = new Map<number, number>();
  for (const row of rows) seen.set(row.length, (seen.get(row.length) ?? 0) + 1);
  const usual = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  return rows.flatMap((row, i) => (row.length === usual ? [] : [i]));
}

export function swapRowsAndColumns(rows: string[][]): string[][] {
  return Array.from({ length: widthOf(rows) }, (_, column) =>
    rows.map((row) => row[column] ?? ''),
  );
}

export function dropColumn(rows: string[][], column: number): string[][] {
  return rows.map((row) => row.filter((_, i) => i !== column));
}

export function sortRows(
  rows: string[][],
  column: number,
  headings: boolean,
  descending: boolean,
): string[][] {
  const head = headings ? rows.slice(0, 1) : [];
  const order = new Intl.Collator(undefined, { numeric: true });
  const body = rows.slice(head.length).sort((a, b) => {
    const [x = '', y = ''] = [a[column], b[column]];
    // Empty cells stay at the end either way.
    if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1;
    return descending ? order.compare(y, x) : order.compare(x, y);
  });
  return [...head, ...body];
}
