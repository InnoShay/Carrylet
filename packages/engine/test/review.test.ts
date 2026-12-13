import { describe, expect, it } from 'vitest';
import { cleanCopy } from '../src/clean-copy/clean-copy.ts';
import type { CleanCopyOptions, Destination, SafePasteOptions } from '../src/contract.ts';
import { mask } from '../src/safe-paste/mask.ts';
import { restore } from '../src/safe-paste/restore.ts';
import { fingerprint } from '../src/safe-paste/trusted.ts';
import { findSecrets } from '../src/secrets/find.ts';

// Fake values, built from pieces so that no key-shaped text is stored.
const P = `Zq9${'vTr4!mK2'}`;
const AWS = `AKIA${'Q7'.repeat(8)}`;
const RANDOM = 'h7Qp2Lm9Xv4Rt8Kd1Wz6Yb3N';
const EMPTY = { entries: [], counters: {} };

function masked(text: string, options: Partial<SafePasteOptions> = {}) {
  const out = mask({ text, options: { tool: 'safePaste', ...options } }, EMPTY);
  if ('error' in out) throw new Error(out.detail);
  return out;
}

function clean(
  text: string,
  destination: Destination,
  extra: Partial<CleanCopyOptions> = {},
  html?: string,
) {
  const options: CleanCopyOptions = { tool: 'cleanCopy', destination, ...extra };
  const out = cleanCopy({ text, options, ...(html ? { html } : {}) });
  if ('error' in out) throw new Error(out.detail);
  return out;
}

describe('secrets that must not get through', () => {
  it.each([
    `PGPASSWORD=${P}`,
    `MYSQLPASSWORD=${P}`,
    `dbPassword: "${P}"`,
    `{"adminPassword":"${P}"}`,
    `DB_PASS=${P}`,
    `'password' => '${P}'`,
    `password := "${P}"`,
    `if password == "${P}"`,
    `password:\n  ${P}`,
    `password:\r\n${P}`,
    `password: |\n  ${P}`,
    `<password>${P}</password>`,
    `tool --password ${P}`,
    `curl -u admin:${P} https://a.in`,
    `X-API-Key: ${RANDOM}`,
    `Authorization: ApiKey ${RANDOM}`,
    `Cookie: session=${RANDOM}`,
    `send Bearer ${RANDOM}`,
    `postgres://app:pa@ss${P}@db:5432/x`,
    `postgres://app:ab/cd${P}@db:5432/x`,
  ])('masks the value in %s', (text) => {
    const out = masked(text).result.text;
    expect(out).not.toContain(P);
    expect(out).not.toContain(RANDOM);
  });

  it.each([
    ['password=Zq9&vTr4mK2', 'vTr4mK2'],
    ['password=Zq9;vTr4mK2', 'vTr4mK2'],
    ['password: Tr0ub4dor horse staple', 'staple'],
    ['DB_PASSWORD=abc def ghi', 'ghi'],
    ['"password": "Zq9\\"vTr4mK2"', 'vTr4mK2'],
    [`password="${'k9'.repeat(150)}"`, 'k9k9'],
    [`password=${'k9'.repeat(150)}`, 'k9k9'],
    ['password=$ecretZq9vTr4', 'Zq9vTr4'],
    ['password=%Zq9vTr4mK2', 'vTr4mK2'],
    ['password={Zq9}vTr4', 'vTr4'],
  ])('masks all of %s', (text, rest) => {
    expect(masked(text).result.text).not.toContain(rest);
  });

  it.each([
    `{"log":"key\\n${AWS}"}`,
    `key=%3D${AWS}`,
    `see C:\\tmp\\\npassword=${AWS}`,
    `dir\\\n${AWS}`,
    `${AWS.slice(0, 10)}\n${AWS.slice(10)}`,
    `token AWS/wJalrXUtnFEMI/K7MDENG/bPxRfiCY ${AWS}`,
  ])('finds the key in %j', (text) => {
    const out = masked(text).result.text;
    expect(out).not.toContain(AWS.slice(10));
  });

  it('masks a private key whose end line is missing', () => {
    const body = 'MIIEvQIBADANBgkqhkiG9w0BAQEF';
    const out = masked(`-----BEGIN ${'PRIVATE KEY'}-----\n${body}\n${body}`).result.text;
    expect(out).not.toContain(body);
  });

  it('keeps masking a short finding under a longer one that is only shown', () => {
    const highlight = { personal: 'highlight' as const, words: ['acmecorp'] };
    expect(masked('mail ravi@acmecorp.in', highlight).result.text).not.toContain(
      'acmecorp',
    );
    const excluded = masked('mail ravi@acme.in', {
      words: ['ravi'],
      exclude: ['ravi@acme.in'],
    });
    expect(excluded.result.text).not.toContain('ravi');
    const inToken = masked(`token acmecorp-prod-9fK2mQ8vR4tY6uW1`, {
      words: ['acmecorp-prod'],
    });
    expect(inToken.result.text).not.toContain('acmecorp-prod');
  });

  it('finds the person’s words after letters that change length in lower case', () => {
    expect(
      masked('İstanbul: ask Ravi Kumar', { words: ['Ravi Kumar'] }).result.text,
    ).not.toContain('Ravi');
  });

  it('masks the whole value for rules whose groups are only parts of it', () => {
    const guid = '1a2b3c4d-1a2b-3c4d-5e6f-1a2b3c4d5e6f';
    const hook = '0f1e2d3c4b5a69788796a5b4c3d2e1f0';
    const url = `https://acme.webhook.office.com/webhookb2/${guid}@${guid}/IncomingWebhook/${hook}/${guid}`;
    expect(masked(url).result.text).not.toContain(hook);
    const jwt = `ZXlK${'aGJHY2lPaU'}${'JIUzI1NiIsImtpZCI6'.repeat(4)}`;
    expect(masked(`token ${jwt}`).result.text).not.toContain('JIUzI1Ni');
  });
});

describe('ordinary text that must stay', () => {
  it.each([
    'self.password = password',
    '  password: req.body.password,',
    '  password: z.string().min(8),',
    'const password = getPassword(user);',
    'password = os.environ["DB_PASSWORD"]',
    'password: str',
    'Password: Required',
    'password: it must be long',
    'PWD=/Users/bob/project',
    'Sourcegraph commit 3f786850e387550fdab836ed7e6dc881de23001b',
    'see Section 4.2.1.3',
    '+2023 2024 2025',
    'git clone git@github.com:org/repo.git',
    'docker run -u 1000:1000 image',
    'https://host.in:8080/path?mail=a',
    'bypass: enabled',
  ])('leaves %s alone', (text) => {
    expect(masked(text).result.text).toBe(text);
  });
});

describe('putting values back', () => {
  it.each([
    `C:\\${AWS}`,
    'see \\a@acme.in',
    `1Password ops_${'eyJ'}${'a1B2'.repeat(70)}`,
  ])('returns exactly %j', (text) => {
    const out = masked(text);
    const back = restore(out.result.text, out.vault);
    expect(back).toMatchObject({ result: { text } });
  });

  it('still reads stand-ins a chat has escaped', () => {
    const out = masked('mail a@acme.in');
    const back = restore('to \\[\\[EMAIL\\_1\\]\\]', out.vault);
    expect(back).toMatchObject({ result: { text: 'to a@acme.in' } });
  });
});

describe('clean copy keeps everything', () => {
  it.each([
    ['<ul><li>one</li><ul><li>nested words</li></ul></ul>', ['one', 'nested words']],
    [
      '<table><caption>Quarterly revenue</caption><tr><th>A</th></tr></table>',
      ['Quarterly revenue'],
    ],
    ['<ol><div>orphan text</div><li>b</li></ol>', ['orphan text', 'b']],
    ['<span><span><p>first</p><p>second</p></span></span>', ['first\n\nsecond']],
    ['<pre><div>line one</div><div>line two</div></pre>', ['line one\nline two']],
    [
      '<table><tr><th>A</th></tr><tr><td><ul><li>one</li><li>two</li></ul></td></tr></table>',
      ['one\ntwo'],
    ],
  ])('reads %s', (html, expected) => {
    const out = clean('x', 'plain', {}, html);
    for (const words of expected) expect(out.text).toContain(words);
    expect(out.warnings.filter((warning) => warning.startsWith('Some words'))).toEqual(
      [],
    );
  });

  it('keeps a footnote-like line inside a longer code fence', () => {
    const text = '````md\n```\n[^1]: inside code\n```\n````\n\nText[^1]\n\n[^1]: note';
    expect(clean(text, 'plain').text).toContain('[^1]: inside code');
  });

  it('keeps the second line of a footnote with it', () => {
    const out = clean('a[^1]\n\n[^1]: first\n    second line', 'plain');
    expect(out.text).toBe('a[1]\n\n[1] first second line');
  });

  it.each(['3*4*5 = 60', '3_4_5 = 60', 'a*b*c', '__init__ runs'])('keeps %s', (text) => {
    expect(clean(text, 'plain').text).toBe(text);
    expect(clean(text, 'github').text.replaceAll('\\', '')).toBe(text);
  });

  it('does not eat a line that only looks like a link definition', () => {
    for (const to of ['plain', 'email'] as const) {
      expect(clean('Please ship.\n\n[Update]: shipped', to).text).toContain('shipped');
    }
  });

  it.each(['word\n'.repeat(62200), `<div>${'<p>a</p>'.repeat(150000)}`])(
    'handles very large input %#',
    (text) => {
      const isHtml = text.startsWith('<');
      expect(
        cleanCopy({ text: isHtml ? 'a' : text, ...(isHtml ? { html: text } : {}) }),
      ).not.toHaveProperty('error');
    },
  );

  it('keeps the meaning in GitHub output', () => {
    expect(clean('\\&copy; and \\~\\~x\\~\\~', 'github').text).toBe(
      '\\&copy; and \\~\\~x\\~\\~',
    );
    expect(clean('Title\n\\=\\=\\=', 'github').text).toBe('Title\n\\===');
    expect(clean('- first\n\n  second para', 'github').text).toBe(
      '- first\n\n  second para',
    );
  });

  it('points changes at the right places in the input', () => {
    const windows = '# A\r\n\r\n**b** x';
    for (const change of clean(windows, 'plain').changes) {
      expect(windows.slice(change.start, change.end)).toBe(
        change.before.replaceAll('\n', '\r\n'),
      );
    }
    const chat = 'The answer is 4.\n\nLet me know if **this** helps.';
    const [chatter] = clean(chat, 'github').changes.filter((change) => !change.certain);
    expect(chat.slice(chatter?.start, chatter?.end)).toBe(
      'Let me know if **this** helps.',
    );
  });
});

describe('speed', () => {
  const vendors = 'sumo okta meraki cohere privateai adobe asana discord twitter';

  it.each([
    'sumo.okta.meraki.cohere.privateai.'.repeat(3000),
    `${vendors}\n${`${'a'.repeat(79)}\n`.repeat(13000)}`,
    Array.from({ length: 20000 }, (_, i) => `password=Zq${i}x u${i}@acme.in`).join('\n'),
  ])('finds secrets quickly in hostile text %#', (text) => {
    const started = performance.now();
    findSecrets(text);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

it('masks a value the person ticked, even one trusted before', () => {
  const value = `AKIA${'Q7'.repeat(8)}`;
  const trusted = { salt: 's', fingerprints: [fingerprint(value, 's')] };
  const options = { tool: 'safePaste' as const, trusted, include: [value] };
  const out = mask({ text: `key ${value}`, options }, { entries: [], counters: {} });
  expect('error' in out ? '' : out.result.text).not.toContain(value);
});
