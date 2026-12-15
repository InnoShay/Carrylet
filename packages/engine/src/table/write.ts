export type TableFormat = 'csv' | 'tsv' | 'markdown' | 'json' | 'html';

// A number with a minus sign is data, not a formula.
const NEGATIVE = /^-\d[\d,]*(?:\.\d+)?%?$/;

/** Stops a spreadsheet running a cell as a formula (OWASP guidance). */
export function neutralise(cell: string): string {
  return /^[=+\-@\t\r\n]/.test(cell) && !NEGATIVE.test(cell) ? `'${cell}` : cell;
}

const quoted = (cell: string, delimiter: string) =>
  cell.includes(delimiter) || /[";\r\n]/.test(cell) || cell !== cell.trim()
    ? `"${cell.replace(/"/g, '""')}"`
    : cell;

const separated = (rows: string[][], delimiter: string, end: string) =>
  rows
    .map((row) => row.map((cell) => quoted(neutralise(cell), delimiter)).join(delimiter))
    .join(end);

const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (mark) => escapes[mark] ?? mark);

function html(rows: string[][], headings: boolean): string {
  const cell = (tag: string, value: string) =>
    // The style keeps Excel from turning text into numbers or dates.
    `<${tag} style="mso-number-format:'\\@';border:1px solid #999;padding:4px 8px">${escapeHtml(neutralise(value)).replace(/\n/g, '<br>')}</${tag}>`;
  const body = rows
    .map(
      (row, i) =>
        `<tr>${row.map((value) => cell(headings && i === 0 ? 'th' : 'td', value)).join('')}</tr>`,
    )
    .join('');
  return `<table style="border-collapse:collapse">${body}</table>`;
}

function markdown(rows: string[][]): string {
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  const line = (row: string[]) =>
    `| ${Array.from({ length: width }, (_, i) => (row[i] ?? '').replace(/\\?\|/g, '\\|').replace(/\r?\n/g, '<br>')).join(' | ')} |`;
  const [head = [], ...rest] = rows;
  return [line(head), `|${' --- |'.repeat(width)}`, ...rest.map(line)].join('\n');
}

function json(rows: string[][], headings: boolean): string {
  if (!headings) return JSON.stringify(rows, null, 2);
  const [head = [], ...rest] = rows;
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  const used = new Set<string>();
  const names = Array.from({ length: width }, (_, i) => {
    const base = head[i] || `column_${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base}_${n}`;
    used.add(name);
    return name;
  });
  const records = rest.map((row) =>
    Object.fromEntries(names.map((name, i) => [name, row[i] ?? ''])),
  );
  return JSON.stringify(records, null, 2);
}

export function writeTable(
  rows: string[][],
  format: TableFormat,
  headings: boolean,
): string {
  if (format === 'csv') return separated(rows, ',', '\r\n');
  if (format === 'tsv') return separated(rows, '\t', '\n');
  if (format === 'html') return html(rows, headings);
  if (format === 'markdown') return markdown(rows);
  return json(rows, headings);
}
