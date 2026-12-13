import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cleanCopy } from '../src/clean-copy/clean-copy.ts';
import type { CleanCopyOptions, Destination } from '../src/contract.ts';

function clean(
  text: string,
  destination: Destination,
  extra: Partial<CleanCopyOptions> = {},
) {
  const out = cleanCopy({ text, options: { tool: 'cleanCopy', destination, ...extra } });
  if ('error' in out) throw new Error(out.detail);
  return out;
}

const answer = `## Deploy steps

**Run** the \`build\` script:

- set the *env* file
- push to ~~master~~ main
- check [the logs](https://example.org/logs)

\`\`\`sh
pnpm build  # a * b
\`\`\`
`;

describe('destinations', () => {
  it('writes WhatsApp marks', () => {
    expect(clean(answer, 'whatsapp').text).toBe(
      '*Deploy steps*\n\n*Run* the `build` script:\n\n- set the _env_ file\n- push to ~master~ main\n- check the logs (https://example.org/logs)\n\n```\npnpm build  # a * b\n```',
    );
  });

  it('writes Slack markup when asked', () => {
    expect(clean(answer, 'slack', { slackMarkup: true }).text).toContain(
      'check <https://example.org/logs|the logs>',
    );
  });

  it('writes plain text with dots for LinkedIn and counts characters', () => {
    const out = clean(answer, 'linkedin');
    expect(out.text).toContain(
      'Deploy steps\n\nRun the build script:\n\n• set the env file',
    );
    expect(out.stats.characters).toBe([...out.text].length);
    expect(out.html).toBeUndefined();
  });

  it('removes all marks for plain', () => {
    expect(clean('# A\n\n**b** _c_ `d`\n\n> e', 'plain').text).toBe('A\n\nb c d\n\ne');
  });

  it.each(['email', 'docs', 'slack'] as const)(
    'gives %s formatted text and a fallback',
    (to) => {
      const out = clean(answer, to);
      expect(out.html).toContain('<h2>Deploy steps</h2>');
      expect(out.html).toContain('<a href="https://example.org/logs">the logs</a>');
      expect(out.text).not.toContain('**');
    },
  );

  it('tidies Markdown for GitHub and Notion', () => {
    expect(clean('*   one\n*   two\n\nHeading\n=======', 'github').text).toBe(
      '- one\n- two\n\n# Heading',
    );
  });
});

describe('hard cases', () => {
  it('keeps stars used for multiplication and underscores in names', () => {
    expect(clean('2 * 3 * 4 and max_retry_count', 'whatsapp').text).toBe(
      '2 * 3 * 4 and max_retry_count',
    );
  });

  it('flattens deep lists for WhatsApp and says so', () => {
    const out = clean('- a\n  - b\n    - c', 'whatsapp');
    expect(out.text).toBe('- a\n  - b\n  - c');
    expect(out.warnings).toContain('Lists deeper than two levels were flattened.');
  });

  it('turns tables into labelled lines where tables do not work', () => {
    const out = clean('| Name | Qty |\n|---|---|\n| Tea | 2 |\n| Rice | 5 |', 'whatsapp');
    expect(out.text).toBe('Name: Tea\nQty: 2\n\nName: Rice\nQty: 5');
    expect(out.warnings).toContain(
      'Tables are not supported there, so each row became lines.',
    );
  });

  it('keeps the headings of a table with no rows', () => {
    expect(clean('| Name | Qty |\n|---|---|', 'plain').text).toBe('Name, Qty');
  });

  it('reads an unclosed code fence as code to the end, with a warning', () => {
    const out = clean('```js\nconst a = 1;\n**x**', 'plain');
    expect(out.text).toBe('const a = 1;\n**x**');
    expect(out.warnings).toContain('A code block was not closed, so it runs to the end.');
  });

  it('numbers footnotes and lists them', () => {
    const out = clean(
      'Fast[^a] and small[^b].\n\n[^a]: Measured.\n[^b]: Guessed.',
      'plain',
    );
    expect(out.text).toBe('Fast[1] and small[2].\n\n[1] Measured.\n[2] Guessed.');
  });

  it('draws task boxes', () => {
    expect(clean('- [ ] one\n- [x] two', 'whatsapp').text).toBe('- ☐ one\n- ☑ two');
  });

  it('shows a link once when its text is its address, and images as words', () => {
    expect(
      clean('[https://a.in](https://a.in) ![a cat](https://a.in/c.png)', 'plain').text,
    ).toBe('https://a.in a cat (https://a.in/c.png)');
  });

  it('never writes a script address into a link', () => {
    const out = clean('[x](javascript:alert(1)) <img src=y onerror=z>', 'email');
    expect(out.html).not.toContain('href="javascript');
    expect(out.html).not.toContain('<img');
  });

  it('warns when a literal star would turn bold', () => {
    expect(clean('press \\*now\\* please', 'whatsapp').warnings).toContain(
      'Some stars in your text will look bold on WhatsApp.',
    );
  });

  it('notes maths and leaves it as written', () => {
    const out = clean('$$x^2$$', 'plain');
    expect(out.text).toBe('$$x^2$$');
    expect(out.warnings).toContain('Maths is left as written.');
  });

  it('says when there was nothing to do', () => {
    const out = clean('see you at five', 'whatsapp');
    expect(out.warnings).toEqual(['Already clean. Copied as it is.']);
    expect(out.changes).toEqual([]);
  });
});

describe('switches', () => {
  it('removes hidden characters but keeps the joiners Hindi and emoji need', () => {
    const hindi = 'क्‍ष 👩‍💻';
    const out = clean(`a​b⁠c﻿d­e ${hindi}`, 'plain');
    expect(out.text).toBe(`abcde ${hindi}`);
    expect(out.changes[0]?.reason).toBe('Hidden character removed.');
  });

  it('types punctuation only when asked', () => {
    const text = '“Yes” — it’s done…';
    expect(clean(text, 'plain').text).toBe(text);
    expect(clean(text, 'plain', { keyboardPunctuation: true }).text).toBe(
      '"Yes" - it\'s done...',
    );
  });

  it('removes citations and emoji when asked, not from code', () => {
    const out = clean('True【12†source】 [3] done ✅ © 2026 `a[1] ✅`', 'plain', {
      removeCitations: true,
      removeEmoji: true,
    });
    expect(out.text).toBe('True done © 2026 a[1] ✅');
  });

  it('only points at chatter until told to remove it', () => {
    const text =
      'Sure, here you go:\n\nThe answer is 4.\n\nLet me know if you need more.';
    const shown = clean(text, 'plain');
    expect(shown.text).toBe(text);
    expect(shown.stats.chatter).toBe(2);
    expect(shown.changes.filter((change) => !change.certain)).toHaveLength(2);
    const removed = clean(text, 'plain', { removeChatter: true });
    expect(removed.text).toBe('The answer is 4.');
    expect(removed.warnings).toEqual([]);
  });
});

describe('web formatting as input', () => {
  const html =
    '<h1>Title</h1><p>Some <b>bold</b> and <a href="https://a.in">a link</a></p><ul><li>one</li><li>two<ul><li>three</li></ul></li></ul><table><tr><th>A</th></tr><tr><td>1</td></tr></table><script>bad()</script>';

  it('reads it into the same shapes', () => {
    const out = cleanCopy({
      text: 'Title Some bold and a link one two three A 1',
      html,
      options: { tool: 'cleanCopy', destination: 'whatsapp' },
    });
    expect(out).toMatchObject({
      text: '*Title*\n\nSome *bold* and a link (https://a.in)\n\n- one\n- two\n  - three\n\nA: 1',
    });
  });

  it('survives very deep nesting', () => {
    const out = cleanCopy({ text: 'x', html: `${'<div>'.repeat(20000)}x` });
    expect(out).toMatchObject({ text: 'x' });
  });
});

describe('words are never lost', () => {
  const piece = fc.constantFrom(
    'alpha',
    'beta_two',
    '**gamma**',
    '*delta*',
    '`eps`',
    '# zeta',
    '- eta',
    '1. theta',
    '> iota',
    '| kappa | lambda |\n|---|---|\n| mu | nu |',
    '```\nxi\n```',
    '[omicron](https://a.in/pi)',
    '2 * 3',
    '\n',
  );

  it('for any mix of marks and any destination', () => {
    fc.assert(
      fc.property(
        fc.array(piece, { maxLength: 8 }),
        fc.constantFrom<Destination>(
          'whatsapp',
          'slack',
          'linkedin',
          'email',
          'github',
          'plain',
        ),
        (pieces, destination) => {
          const out = clean(pieces.join('\n\n'), destination);
          expect(
            out.warnings.filter((warning) => warning.startsWith('Some words')),
          ).toEqual([]);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('never throws on random text, and is quick on hostile text', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), (text) => {
        expect(cleanCopy({ text })).not.toHaveProperty('error');
      }),
    );
    const started = performance.now();
    for (const text of [
      '*'.repeat(20000),
      '['.repeat(20000),
      '> '.repeat(5000),
      '`'.repeat(20000),
    ]) {
      cleanCopy({ text });
    }
    expect(performance.now() - started).toBeLessThan(4000);
  });
});
