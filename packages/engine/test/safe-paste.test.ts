import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { SafePasteOptions, Vault } from '../src/contract.ts';
import { mask } from '../src/safe-paste/mask.ts';
import { restore } from '../src/safe-paste/restore.ts';
import { fingerprint } from '../src/safe-paste/trusted.ts';
import { fakes } from './fakes.ts';

const empty = (): Vault => ({ entries: [], counters: {} });

function masked(text: string, vault = empty(), options: Partial<SafePasteOptions> = {}) {
  const out = mask({ text, options: { tool: 'safePaste', ...options } }, vault);
  if ('error' in out) throw new Error(out.detail);
  return out;
}

function restored(reply: string, vault: Vault) {
  const out = restore(reply, vault);
  if ('error' in out) throw new Error(out.detail);
  return out;
}

describe('mask', () => {
  it('swaps a secret for a stand-in and lists the change', () => {
    const { result, vault } = masked(`key ${fakes.aws} end`);
    expect(result.text).toBe('key [[AWS_KEY_1]] end');
    expect(result.changes).toMatchObject([
      { kind: 'masked', before: fakes.aws, after: '[[AWS_KEY_1]]', start: 4 },
    ]);
    expect(vault.entries).toEqual([
      { standIn: 'AWS_KEY_1', value: fakes.aws, type: 'AWS_KEY' },
    ]);
    expect(result.stats.masked).toBe(1);
  });

  it('gives one value one stand-in and never reuses a number', () => {
    const first = masked('a@acme.in b@acme.in a@acme.in');
    expect(first.result.text).toBe('[[EMAIL_1]] [[EMAIL_2]] [[EMAIL_1]]');
    const next = masked('c@acme.in a@acme.in', first.vault);
    expect(next.result.text).toBe('[[EMAIL_3]] [[EMAIL_1]]');
  });

  it('starts above stand-in shapes already in the text', () => {
    expect(masked('[[EMAIL_4]] and EMAIL\\_7 then a@acme.in').result.text).toContain(
      '[[EMAIL_8]]',
    );
  });

  it('leaves "maybe" findings until they are chosen', () => {
    const text = 'client_secret = 9fK2mQ8vR4tY6uW1zX3cB5nL';
    const before = masked(text);
    expect(before.result.text).toBe(text);
    expect(before.result.stats.maybe).toBe(1);
    const after = masked(text, empty(), { include: ['9fK2mQ8vR4tY6uW1zX3cB5nL'] });
    expect(after.result.text).toBe('client_secret = [[SECRET_1]]');
  });

  it('only highlights personal details when asked', () => {
    expect(masked('a@acme.in', empty(), { personal: 'highlight' }).result.text).toBe(
      'a@acme.in',
    );
  });

  it('masks a chosen word the checks cannot know', () => {
    expect(masked('ask Ravi today', empty(), { include: ['Ravi'] }).result.text).toBe(
      'ask [[WORD_1]] today',
    );
  });

  it('respects unticked and trusted values', () => {
    expect(masked('a@acme.in', empty(), { exclude: ['a@acme.in'] }).result.text).toBe(
      'a@acme.in',
    );
    const trusted = { salt: 's1', fingerprints: [fingerprint('a@acme.in', 's1')] };
    expect(masked('a@acme.in', empty(), { trusted }).result.text).toBe('a@acme.in');
  });

  it('says so when nothing is found, without calling the text safe', () => {
    expect(masked('see you friday').result.warnings).toEqual([
      'Nothing found by these checks. Read it before you send it.',
    ]);
  });

  it('refuses very large input', () => {
    const out = mask({ text: 'x'.repeat(21 * 1024 * 1024) }, empty());
    expect(out).toMatchObject({ error: 'TOO_LARGE' });
  });
});

describe('restore', () => {
  const { vault } = masked(`mail a@acme.in with ${fakes.aws}`);

  it.each([
    'Send [[EMAIL_1]] the key [[AWS_KEY_1]].',
    'Send [EMAIL_1] the key [AWS_KEY_1].',
    'Send [[EMAIL\\_1]] the key \\[\\[AWS\\_KEY\\_1\\]\\].',
  ])('puts values back in "%s"', (reply) => {
    expect(restored(reply, vault).result.text).toBe(
      `Send a@acme.in the key ${fakes.aws}.`,
    );
  });

  it('reports what came back, what was lost and what was invented', () => {
    const out = restored('only [[EMAIL_1]] and [[PHONE_9]]', vault);
    expect(out.returned).toEqual(['EMAIL_1']);
    expect(out.lost).toEqual(['AWS_KEY_1']);
    expect(out.invented).toEqual(['PHONE_9']);
    expect(out.result.warnings).toContain(
      'The reply no longer has AWS_KEY_1. Check that part yourself.',
    );
  });

  it('offers a bare name instead of replacing it', () => {
    const out = restored('use EMAIL_1 here', vault);
    expect(out.result.text).toBe('use EMAIL_1 here');
    expect(out.result.changes).toMatchObject([
      { before: 'EMAIL_1', after: 'a@acme.in', certain: false, start: 4, end: 11 },
    ]);
  });

  it('explains an empty vault', () => {
    expect(restored('[[EMAIL_1]]', empty()).result.warnings).toContain(
      'No saved values for this session. They may have expired.',
    );
  });
});

describe('mask then restore', () => {
  const piece = fc.oneof(
    fc.string(),
    fc.constantFrom(
      fakes.aws,
      fakes.jwt,
      'a@acme.in',
      '+91 98765 43210',
      'password=Tr4ctor-Blue',
      '[[EMAIL_1]]',
      '[AWS_KEY_2]',
      'EMAIL_3',
      '[',
      ']',
      '\\',
      '\n',
      ' ',
    ),
  );

  it('gives back exactly the input', () => {
    fc.assert(
      fc.property(fc.array(piece, { maxLength: 20 }), (pieces) => {
        const text = pieces.join(' ');
        const out = masked(text);
        expect(restored(out.result.text, out.vault).result.text).toBe(text);
      }),
      { numRuns: 500 },
    );
  });
});
