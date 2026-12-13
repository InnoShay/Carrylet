// Throwaway. Each cell is something spreadsheets like to change.
const ROWS = [
  ['What', 'Value'],
  ['Leading zeros', '00123'],
  ['Long ID', '1234567890123456789'],
  ['Phone', '+91 90000 00000'],
  ['Looks like a date', '1-2'],
  ['Looks like a formula', '=1+1'],
  ['Negative number', '-5'],
];

const escapeHtml = (text) =>
  text.replace(/[&<>"]/g, (mark) => `&#${mark.charCodeAt(0)};`);

const tsv = ROWS.map((row) => row.join('\t')).join('\n');
const csv = ROWS.map((row) =>
  row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','),
).join('\r\n');

function html(cellAttributes) {
  const rows = ROWS.map(
    (row) =>
      `<tr>${row.map((cell) => `<td ${cellAttributes(cell)}>${escapeHtml(cell)}</td>`).join('')}</tr>`,
  );
  return `<table>${rows.join('')}</table>`;
}

const WAYS = {
  style: () => html(() => `style="mso-number-format:'\\@'"`),
  sheets: () =>
    html(
      (cell) =>
        `data-sheets-value="${escapeHtml(JSON.stringify({ 1: 2, 2: cell }))}" ` +
        `data-sheets-numberformat="${escapeHtml(JSON.stringify({ 1: 1 }))}"`,
    ),
};

async function run(way) {
  if (way === 'csv') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = 'table-text-test.csv';
    link.click();
    URL.revokeObjectURL(link.href);
    return 'CSV saved. Import it with "convert text to numbers and dates" turned off.';
  }
  await navigator.clipboard.write([
    new ClipboardItem({
      'text/html': new Blob([WAYS[way]()], { type: 'text/html' }),
      'text/plain': new Blob([tsv], { type: 'text/plain' }),
    }),
  ]);
  return 'Copied. Paste into an empty sheet.';
}

const status = document.querySelector('[role="status"]');
document.querySelector('pre').textContent = tsv;
for (const button of document.querySelectorAll('button')) {
  button.addEventListener('click', async () => {
    try {
      status.textContent = await run(button.dataset.way);
    } catch {
      status.textContent = 'Could not copy. Select the list below and copy it by hand.';
    }
  });
}
