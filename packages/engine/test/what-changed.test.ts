import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { anchorFor, takeBack } from '../src/what-changed/take-back.ts';
import { whatChanged } from '../src/what-changed/what-changed.ts';

function compare(before: string, after: string, ignoreFormatting = false) {
  const out = whatChanged({
    text: before,
    second: after,
    options: { tool: 'whatChanged', ignoreFormatting },
  });
  if ('error' in out) throw new Error(out.detail);
  return out;
}

const BEFORE = `import { db } from './db';
import { audit } from './audit';

const TIMEOUT = 30000;

export function save(user) {
  try {
    validate(user);
    audit(user);
    return db.put(user);
  } catch (error) {
    report(error);
  }
}

export function remove(id) {
  return db.delete(id);
}

export function list() {
  return db.all();
}
`;

const AFTER = `import { db } from './db';

const TIMEOUT = 5000;

export function save(user) {
  // ... rest of the code unchanged
  return db.upsert(user);
}

export function list() {
  // TODO: add paging
  return db.all();
}
`;

describe('code', () => {
  const out = compare(BEFORE, AFTER);

  it('lists the flags in the order that matters', () => {
    const order = [
      'Code was skipped',
      'Function removed: remove',
      'Import removed',
      'Error handling removed',
      'Unfinished work',
      'Value changed',
    ];
    const found = order.map((start) =>
      out.warnings.findIndex((text) => text.startsWith(start)),
    );
    expect(found).not.toContain(-1);
    expect(found).toEqual([...found].sort((a, b) => a - b));
  });

  it('counts what was lost', () => {
    expect(out.stats).toMatchObject({
      functionsRemoved: 1,
      importsRemoved: 1,
      skipped: 1,
    });
  });

  it('shows every removed line', () => {
    const removed = out.changes.map((change) => change.before).join('\n');
    for (const line of ['audit(user);', 'report(error);', 'return db.delete(id);']) {
      expect(removed).toContain(line);
    }
  });

  it('writes a note asking for the lost pieces', () => {
    expect(out.text).toContain('remove');
    expect(out.text).toContain('complete file');
  });

  it('points each change at the right place in the first version', () => {
    for (const change of out.changes) {
      expect(BEFORE.slice(change.start, change.end)).toBe(change.before);
    }
  });
});

describe('what is and is not a skipped-code marker', () => {
  it.each([
    'a();\n// rest of the code\n',
    'a();\n# existing code\n',
    'a();\n/* omitted for brevity */\n',
    'a();\n...\n',
    'a();\n// same as before\n',
  ])('flags %j', (after) => {
    expect(compare('a();\nb();\n', after).stats.skipped).toBe(1);
  });

  it.each([
    ['const a = [...list];\n', 'const a = [...list, 1];\n'],
    ['def f():\n    ...\n', 'def f():\n    ...\n\ndef g():\n    return 1\n'],
    ['x\n', 'x\nconsole.log("the rest of the code is here");\n'],
  ])('leaves %j alone', (before, after) => {
    expect(compare(before, after).stats.skipped).toBe(0);
  });
});

describe('moves and renames', () => {
  const a = 'function first() {\n  one();\n  two();\n  three();\n}';
  const b = 'function second() {\n  four();\n  five();\n  six();\n}';

  it('shows a moved block as moved, not lost', () => {
    const out = compare(`${a}\n\n${b}\n`, `${b}\n\n${a}\n`);
    expect(out.changes.some((change) => change.reason === 'Moved.')).toBe(true);
    expect(out.stats.functionsRemoved).toBe(0);
    expect(out.stats.linesRemoved).toBe(0);
  });

  it('asks to confirm a likely rename', () => {
    const out = compare(`${a}\n`, `${a.replace('first', 'initial')}\n`);
    expect(out.stats.functionsRemoved).toBe(0);
    expect(out.warnings).toContain(
      'first looks renamed to initial. Check that nothing still calls first.',
    );
  });
});

describe('other languages', () => {
  it('reads Python by indentation', () => {
    const before =
      'import os\n\ndef load(p):\n    try:\n        return open(p)\n    except OSError:\n        return None\n\nclass Store:\n    def save(self):\n        pass\n';
    const after = 'class Store:\n    def save(self):\n        pass\n';
    const out = compare(before, after);
    expect(out.warnings).toContain('Function removed: load');
    expect(out.stats.importsRemoved).toBe(1);
  });

  it.each([
    'public class A {\n  public int total(List<Integer> x) {\n    return 1;\n  }\n}\n',
    '#include <vector>\nint total(const std::vector<int>& x) {\n  return 1;\n}\n',
  ])('finds a lost method in %j', (before) => {
    const after = before.replace(/(?:public )?int total[\s\S]*?\n {0,2}\}\n/, '');
    expect(compare(before, after).warnings).toContain('Function removed: total');
  });

  it('notices tests that were removed or skipped', () => {
    const before = "it('a', () => {});\nit('b', () => {});\n";
    const out = compare(before, "it.skip('a', () => {});\n");
    expect(out.warnings.some((text) => text.startsWith('Tests removed or skipped'))).toBe(
      true,
    );
  });

  it('notices new ignore comments', () => {
    const out = compare('const a = b();\n', '// @ts-ignore\nconst a = b();\n');
    expect(out.warnings.some((text) => text.startsWith('New ignore comment'))).toBe(true);
  });
});

describe('writing', () => {
  const before =
    'The launch is on 4 March. Priya will lead it. We will spend 5000 rupees.';

  it('names removed sentences and changed facts', () => {
    const out = compare(before, 'The launch is on 14 March. We will spend 5000 rupees.');
    expect(out.warnings).toContain('Sentence removed: Priya will lead it.');
    expect(out.warnings.some((text) => text.includes('4') && text.includes('14'))).toBe(
      true,
    );
  });
});

describe('a single function sent back', () => {
  it('is compared with the matching part', () => {
    const after = 'export function remove(id) {\n  return db.destroy(id);\n}\n';
    const out = compare(BEFORE, after);
    expect(out.warnings[0]).toBe('Compared with the function remove only.');
    expect(out.stats.functionsRemoved).toBe(0);
    for (const change of out.changes) {
      expect(BEFORE.slice(change.start, change.end)).toBe(change.before);
    }
  });
});

describe('plain cases', () => {
  it('says when there are no differences, also across line endings', () => {
    expect(compare('a\nb\n', 'a\r\nb\r\n').warnings).toEqual(['No differences.']);
  });

  it('says when nothing was removed', () => {
    expect(compare('a = 1\n', 'a = 1\nb = 2\n').warnings).toContain(
      'Nothing was removed. 1 line added.',
    );
  });

  it('asks for the other version', () => {
    expect(compare('a', '').warnings).toEqual(['Paste the other version to compare.']);
  });

  it('ignores formatting when asked, but never for Python', () => {
    const js = ['const a = 1;\n', 'const  a   =   1;\n'] as const;
    expect(compare(...js, true).warnings).toEqual(['No differences.']);
    const python = 'def f():\n    a = 1\n';
    expect(
      compare(python, python.replace('    a', '        a'), true).changes,
    ).not.toEqual([]);
  });
});

describe('take back', () => {
  it('puts a removed block where it was', () => {
    const before = 'a\nb\nc\nd\n';
    const after = 'a\nd\n';
    const [change] = compare(before, after).changes;
    if (!change) throw new Error('no change');
    expect(takeBack(after, change, anchorFor(before, after, change))).toEqual({
      text: before,
    });
  });

  it('restores any removed lines exactly', () => {
    const line = fc.constantFrom('a();', 'b();', '  c();', '', 'd = 1;', '}');
    fc.assert(
      fc.property(
        fc.array(line, { minLength: 1, maxLength: 12 }),
        fc.nat(),
        fc.nat(),
        (lines, x, y) => {
          const from = x % lines.length;
          const to = from + 1 + (y % (lines.length - from));
          const before = `${['top', ...lines, 'end'].join('\n')}\n`;
          let after = `${['top', ...lines.slice(0, from), ...lines.slice(to), 'end'].join('\n')}\n`;
          const removals = compare(before, after).changes.filter(
            (c) => c.kind === 'removed' && c.reason === 'Removed.',
          );
          for (const change of [...removals].reverse()) {
            const put = takeBack(after, change, anchorFor(before, after, change));
            if ('error' in put) throw new Error(put.detail);
            after = put.text;
          }
          if (
            removals.length > 0 &&
            compare(before, after).changes.every((c) => c.reason !== 'Moved.')
          ) {
            expect(after).toBe(before);
          }
        },
      ),
      { numRuns: 300 },
    );
  });

  it('can be told another place', () => {
    const change = compare('x\ny\n', 'y\n').changes[0];
    if (!change) throw new Error('no change');
    expect(takeBack('y\nz\n', change, 2)).toEqual({ text: 'y\nz\nx\n' });
  });
});

describe('speed and safety', () => {
  it('handles two very different large files quickly', () => {
    const before = Array.from({ length: 30000 }, (_, i) => `const a${i} = ${i};`).join(
      '\n',
    );
    const after = Array.from({ length: 30000 }, (_, i) => `let b${i} = "${i}";`).join(
      '\n',
    );
    const started = performance.now();
    compare(before, after);
    expect(performance.now() - started).toBeLessThan(5000);
  });

  it.each([
    '{'.repeat(50000),
    '('.repeat(50000),
    'a.'.repeat(50000),
    '/*'.repeat(30000),
    '"'.repeat(50000),
    'x '.repeat(60000),
  ])('stays quick on hostile text %#', (text) => {
    const started = performance.now();
    compare(`function f() {\n${text}`, `${text}\n}`);
    expect(performance.now() - started).toBeLessThan(3000);
  });

  it('never throws', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 200 }),
        fc.string({ maxLength: 200 }),
        (a, b) => {
          expect(whatChanged({ text: a, second: b })).not.toHaveProperty('error');
        },
      ),
    );
  });
});

describe('a "not" that went missing', () => {
  const warnings = (text: string, second: string) => {
    const out = whatChanged({ text, second });
    if ('error' in out) throw new Error(out.detail);
    return out.warnings.join('\n');
  };

  it('is named, because it turns the sentence round', () => {
    expect(
      warnings(
        'Please note the plan. Do not share the link.',
        'Please note the plan. Share the link freely.',
      ),
    ).toContain(
      'A "no" or "not" may be lost: Do not share the link. Now: Share the link freely.',
    );
    expect(warnings('We never sell your data.', 'We sell your data.')).toContain(
      'may be lost',
    );
  });

  it('is left alone when another way of saying no remains', () => {
    expect(
      warnings("You can't refund this order.", 'You cannot refund this order.'),
    ).not.toContain('may be lost');
  });
});
