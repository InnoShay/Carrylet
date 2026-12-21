import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readTables } from '../src/table/read.ts';
import { sortRows, swapRowsAndColumns, unevenRows } from '../src/table/shape.ts';
import { neutralise, writeTable } from '../src/table/write.ts';

const first = (text: string, html?: string) => {
  const table = readTables(text, html ? { html } : {})[0];
  if (!table) throw new Error('no table');
  return table;
};

describe('reading', () => {
  const rows = [
    ['id', 'name'],
    ['007', 'Ravi, K'],
  ];

  it.each([
    ['Markdown', '| id | name |\n|----|:----:|\n| 007 | Ravi, K |'],
    ['TSV', 'id\tname\n007\tRavi, K'],
    ['CSV', 'id,name\n007,"Ravi, K"'],
    ['semicolons', 'id;name\n007;Ravi, K'],
    ['JSON', '[{"id":"007","name":"Ravi, K"}]'],
  ])('reads %s', (_, text) => {
    expect(first(text).rows).toEqual(rows);
  });

  it('reads a web table', () => {
    const html =
      '<table><tr><th>id</th><th>name</th></tr><tr><td>007</td><td> Ravi,\n K </td></tr></table>';
    expect(first('', html).rows).toEqual(rows);
  });

  it('keeps commas, quotes and line breaks inside quoted cells', () => {
    expect(first('a,b\n"x ""y""","1\n2"').rows[1]).toEqual(['x "y"', '1\n2']);
  });

  it('keeps every digit of JSON numbers and names nested values with dots', () => {
    const table = first(
      '[{"id":12345678901234567890,"at":{"city":"Pune"}},{"id":2,"tags":[1,2]}]',
    );
    expect(table.rows).toEqual([
      ['id', 'at.city', 'tags'],
      ['12345678901234567890', 'Pune', ''],
      ['2', '', '[1,2]'],
    ]);
  });

  it('keeps escaped pipes in Markdown', () => {
    expect(first('| a |\n|---|\n| x \\| y |').rows[1]).toEqual(['x | y']);
  });

  it('lists every table', () => {
    const text = 'One:\n|a|b|\n|-|-|\n|1|2|\n\nTwo:\n|c|d|\n|-|-|\n|3|4|\n';
    expect(readTables(text)).toHaveLength(2);
  });

  it('uses the separator chosen by the person', () => {
    expect(readTables('a|b;c\nd|e;f', { delimiter: ';' })[0]?.rows[0]).toEqual([
      'a|b',
      'c',
    ]);
  });

  it('finds no table in ordinary writing', () => {
    expect(readTables('Hello there.\nI hope you are well.')).toEqual([]);
  });

  it('marks rows with a different number of cells', () => {
    expect(unevenRows(first('a,b,c\n1,2,3\n4,5\n6,7,8').rows)).toEqual([2]);
  });
});

describe('writing', () => {
  const hostile = ['=HYPERLINK("x")', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '\n=1'];

  it.each(hostile)('stops %j running as a formula', (cell) => {
    expect(neutralise(cell)).toBe(`'${cell}`);
    for (const format of ['csv', 'tsv', 'html'] as const) {
      expect(writeTable([[cell]], format, false)).toContain(
        format === 'html' ? '&#39;' : "'",
      );
    }
  });

  it.each(['-5', '-3.25', '-1,200', '-12%', '007', '98765 43210', 'a=b'])(
    'leaves %j alone',
    (cell) => {
      expect(neutralise(cell)).toBe(cell);
    },
  );

  it('writes CSV that reads back cell for cell', () => {
    const cell = fc.string({ unit: fc.constantFrom(...'ab 1,";\t\n|é'), maxLength: 8 });
    fc.assert(
      fc.property(
        fc.array(fc.array(cell, { minLength: 3, maxLength: 3 }), {
          minLength: 2,
          maxLength: 6,
        }),
        (rows) => {
          const safe = rows.map((row) => row.map(neutralise));
          const back = readTables(writeTable(rows, 'csv', true), { delimiter: ',' })[0];
          expect(back?.rows).toEqual(safe);
        },
      ),
    );
  });

  it('escapes pipes and breaks in Markdown', () => {
    expect(writeTable([['a|b'], ['1\n2']], 'markdown', true)).toBe(
      '| a\\|b |\n| --- |\n| 1<br>2 |',
    );
  });

  it('writes JSON with text kept as text', () => {
    const out = writeTable(
      [
        ['id', 'id'],
        ['007', '1'],
      ],
      'json',
      true,
    );
    expect(JSON.parse(out)).toEqual([{ id: '007', id_2: '1' }]);
  });

  it('asks a spreadsheet to keep HTML cells as text, and escapes them', () => {
    const out = writeTable([['<img src=x onerror=1>', '007']], 'html', false);
    expect(out).not.toContain('<img');
    expect(out).toContain('mso-number-format');
  });
});

describe('shape', () => {
  it('swaps rows and columns', () => {
    expect(
      swapRowsAndColumns([
        ['a', 'b', 'c'],
        ['1', '2'],
      ]),
    ).toEqual([
      ['a', '1'],
      ['b', '2'],
      ['c', ''],
    ]);
  });

  it('sorts numbers as numbers and keeps the headings first', () => {
    const rows = [['n'], ['10'], ['9'], [''], ['1']];
    expect(sortRows(rows, 0, true, false)).toEqual([['n'], ['1'], ['9'], ['10'], ['']]);
    expect(sortRows(rows, 0, true, true)).toEqual([['n'], ['10'], ['9'], ['1'], ['']]);
  });
});

describe('safety', () => {
  it.each([
    '|'.repeat(100000),
    ',"'.repeat(50000),
    '<table>'.repeat(5000),
    '['.repeat(50000),
    `|a|\n|${'-'.repeat(100000)}x`,
  ])('answers quickly on hostile text %#', (text) => {
    const started = performance.now();
    readTables(text, text.startsWith('<') ? { html: text } : {});
    expect(performance.now() - started).toBeLessThan(3000);
  });
});

describe('dates', () => {
  const rows = [
    ['id', 'when', 'other'],
    ['007', '2026-03-01', '03/04/2026'],
    ['008', '2026-13-45', '2026-02-30'],
  ];
  const cellsAsText = (html: string) =>
    [...html.matchAll(/<t[dh] style="mso-number-format[^>]*>([^<]*)</g)].map((m) => m[1]);

  it('stay text unless asked', () => {
    expect(cellsAsText(writeTable(rows, 'html', true))).toContain('2026-03-01');
  });

  it('lets only real, unambiguous dates become dates', () => {
    const asText = cellsAsText(writeTable(rows, 'html', true, { dates: true }));
    expect(asText).not.toContain('2026-03-01');
    for (const kept of ['007', '03/04/2026', '2026-13-45', '2026-02-30'])
      expect(asText).toContain(kept);
  });
});
