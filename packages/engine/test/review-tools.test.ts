import { describe, expect, it } from 'vitest';
import { cardParts, cardText } from '../src/card/parts.ts';
import { fixJson } from '../src/json/fix-json.ts';
import { logTrim } from '../src/log-trim/log-trim.ts';
import { findSecrets } from '../src/secrets/find.ts';
import { readTables } from '../src/table/read.ts';
import { writeTable } from '../src/table/write.ts';
import { whatChanged } from '../src/what-changed/what-changed.ts';

const key = `AKIA${'Q7'.repeat(8)}`;
const ok = <T extends object>(value: T) => {
  if ('error' in value) throw new Error('failed');
  return value as Exclude<T, { error: string }>;
};
const compare = (text: string, second: string) => ok(whatChanged({ text, second }));

describe('card', () => {
  const found = (text: string, html?: string) =>
    findSecrets(cardText(text, html)).map((item) => item.value);

  it('checks what is drawn, not only what was typed', () => {
    expect(found(`ghp\\_${'aB3'.repeat(12)}`)).toEqual([`ghp_${'aB3'.repeat(12)}`]);
    expect(found(`AKIA**${'Q7'.repeat(8)}**`)).toEqual([key]);
    expect(found(`AKIA&#81;7${'Q7'.repeat(7)}`)).toEqual([key]);
  });

  it('does not draw what the copied page had hidden', () => {
    const html = `<p>Hello team</p><div style="display: none">token ${key}</div><p hidden>x</p>`;
    expect(JSON.stringify(cardParts('Hello team', { html }))).not.toContain(key);
  });

  it('keeps the same names for parts at every width', () => {
    const code = `\`\`\`\n${Array.from({ length: 11 }, () => 'a'.repeat(70)).join('\n')}\n\`\`\`\n\nPRIVATE\n\nPublic`;
    const names = (width: number) => [
      ...new Set(cardParts(code, { charsPerLine: width }).map((part) => part.key)),
    ];
    expect(names(40)).toEqual(names(90));
  });

  it('never cuts an emoji in half', () => {
    const parts = cardParts(`\`\`\`\nx${'😀'.repeat(60)}\n\`\`\``, { charsPerLine: 20 });
    expect(JSON.stringify(parts)).not.toMatch(/\\ud[89a-f]/i);
    expect(parts.length).toBeGreaterThan(0);
  });

  it.each([
    ['a paragraph with no full stops', 'and then '.repeat(600)],
    ['a long quote', `> ${'and then '.repeat(600)}`],
    ['a long list item', `- ${'and then '.repeat(600)}`],
    ['a long table', `|a|b|\n|-|-|\n${'|1|2|\n'.repeat(60)}`],
  ])('cuts %s into parts that fit', (_, text) => {
    const parts = cardParts(text);
    expect(parts.length).toBeGreaterThan(3);
    for (const part of parts)
      expect(JSON.stringify(part.block).length).toBeLessThan(1500);
  });
});

describe('secrets', () => {
  it.each(['MyGreatest#Pass99', 'Latest!Contest42'])(
    'does not call %s harmless',
    (value) => {
      const [found] = findSecrets(`password: ${value}`);
      expect(found?.likelyHarmless).toBe(false);
    },
  );
});

describe('what changed', () => {
  it('reports a line deleted from a re-indented function', () => {
    const lines = [
      'a();',
      'b();',
      'c();',
      'checkPermission(user);',
      'd();',
      'e();',
      'f();',
    ];
    const body = (list: string[], pad: string) =>
      `function run(user) {\n${list.map((line) => pad + line).join('\n')}\n}`;
    const out = compare(
      body(lines, '  '),
      body(
        lines.filter((l) => !l.startsWith('check')),
        '    ',
      ),
    );
    expect(out.stats.linesRemoved).toBe(1);
    expect(out.warnings.join()).not.toContain('Nothing was removed');
  });

  it.each([
    ['replaced settings', 'RETRIES=5\nVERIFY_TLS=true', '# config\nDEBUG=1'],
    [
      'a shortened warning',
      'You must not delete the backup before the migration has completed successfully.',
      'Delete the backup.',
    ],
    [
      'two wholly different texts',
      Array.from({ length: 2500 }, (_, i) => `Old sentence ${i}.`).join('\n'),
      Array.from({ length: 2500 }, (_, i) => `New words ${i}.`).join('\n'),
    ],
  ])('does not say nothing was removed for %s', (_, before, after) => {
    expect(compare(before, after).warnings.join()).not.toContain('Nothing was removed');
  });

  it.each([
    '// Same as above',
    '# (other methods stay the same)',
    '// The rest stays the same',
    '/* previous methods here */',
    '// Add the remaining cases here',
    '// (no changes to the functions below)',
    '# rest unchanged',
    '{/* keep the rest */}',
    '// Rest of implementation',
    '// Other code remains',
  ])('spots %s', (marker) => {
    const out = compare(
      'function a() {\n  one();\n  two();\n}',
      `function a() {\n  ${marker}\n}`,
    );
    expect(out.stats.skipped).toBe(1);
  });
});

describe('fix JSON', () => {
  it('asks about an apostrophe inside single quotes', () => {
    const out = ok(fixJson({ text: "{'name': 'O'Brien', 'ok': True}" }));
    expect(out.warnings[0]).toContain('two readings');
    const inside = ok(
      fixJson({
        text: "{'name': 'O'Brien', 'ok': True}",
        options: { tool: 'fixJson', reading: 'inside' },
      }),
    );
    expect(JSON.parse(inside.text)).toEqual({ name: "O'Brien", ok: true });
  });

  it('calls a number turned into text a guess', () => {
    const out = ok(fixJson({ text: '{"a": 007}' }));
    expect(out.stats.guesses).toBe(1);
  });
});

describe('tables', () => {
  const rows = (text: string) => readTables(text)[0]?.rows;

  it('keeps quote marks that do not wrap the whole cell', () => {
    expect(rows('a\tb\n"Big" Bob\t1')).toEqual([
      ['a', 'b'],
      ['"Big" Bob', '1'],
    ]);
    expect(rows('a,b\n"Acme" Ltd,1')).toEqual([
      ['a', 'b'],
      ['"Acme" Ltd', '1'],
    ]);
    expect(rows('item\tsize\n"wide\t12\nbolt\t3\nnut\t4')?.[1]).toEqual(['"wide', '12']);
    expect(rows('a,b\n"x, y",1')).toEqual([
      ['a', 'b'],
      ['x, y', '1'],
    ]);
  });

  it('keeps every value from JSON', () => {
    const table = rows('[{"a.b":1,"a":{"b":2},"e":{},"d":1,"d":2}]');
    expect(table?.[1]).toEqual(['1', '2', '{}', '1', '2']);
  });

  it('keeps every value going to JSON', () => {
    const out = writeTable(
      [
        ['a', 'a', 'a_2'],
        ['1', '2', '3', '4'],
      ],
      'json',
      true,
    );
    expect(Object.values(JSON.parse(out)[0])).toEqual(['1', '2', '3', '4']);
  });

  it('quotes a semicolon in CSV', () => {
    expect(writeTable([['x;=cmd|calc']], 'csv', false)).toBe('"x;=cmd|calc"');
  });

  it('is quick on a long run of spaces', () => {
    const started = performance.now();
    readTables(`a,b\n${' '.repeat(200000)}x,y`);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});

describe('log trim', () => {
  const filler = Array.from({ length: 60 }, (_, i) => `INFO step ${i}`);

  it('keeps the last error even when it looks like the first', () => {
    const log = [
      'ERROR payment failed for order 1001 user 7',
      ...filler,
      'ERROR payment failed for order 2002 user 9',
    ].join('\n');
    expect(ok(logTrim({ text: log })).text).toContain('order 2002');
  });

  it('keeps a Python stack whole', () => {
    const stack = [
      'Traceback (most recent call last):',
      ...Array.from({ length: 5 }, (_, i) => [
        `  File "/app/part${i}.py", line ${i}, in f${i}`,
        `    call_${i}()`,
      ]).flat(),
      'ValueError: bad',
    ];
    const out = ok(
      logTrim({
        text: [...filler, ...stack].join('\n'),
        options: { tool: 'logTrim', size: 'short' },
      }),
    );
    for (const i of [0, 2, 4]) expect(out.text).toContain(`part${i}.py`);
  });
});
