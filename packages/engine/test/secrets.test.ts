import { describe, expect, it } from 'vitest';
import { findSecrets } from '../src/secrets/find.ts';
import { fakes } from './fakes.ts';

const values = (text: string, words: string[] = []) =>
  findSecrets(text, { words }).map((found) => found.value);

describe('known key shapes', () => {
  it.each(Object.entries(fakes))('finds %s', (_name, secret) => {
    const found = findSecrets(`before ${secret} after`);
    expect(found.map((item) => item.value)).toEqual([secret]);
    expect(found[0]?.certainty).toBe('sure');
  });

  it.each([
    'sk-learn is a library',
    'AKIA is a prefix',
    'ghp_short',
    'npm_config_cache=/tmp/x',
    'the hf_ prefix',
    'xoxo and hugs',
  ])('ignores "%s"', (text) => {
    expect(values(text)).toEqual([]);
  });

  it('gives offsets into the input', () => {
    const text = `key: ${fakes.aws}.`;
    const [found] = findSecrets(text);
    expect(text.slice(found?.start, found?.end)).toBe(fakes.aws);
  });

  it('joins a key split with a backslash before checking', () => {
    const split = `${fakes.aws.slice(0, 9)}\\\n${fakes.aws.slice(9)}`;
    const [found] = findSecrets(`export K=${split}`);
    expect(found?.value).toBe(split);
    expect(found?.type).toBe('AWS_KEY');
  });

  it('joins a key split across joined strings', () => {
    const split = `${fakes.aws.slice(0, 9)}" +\n  "${fakes.aws.slice(9)}`;
    expect(findSecrets(`const k = "${split}";`)[0]?.type).toBe('AWS_KEY');
  });
});

describe('passwords in context', () => {
  it.each([
    ['password=hunter2horse', 'hunter2horse'],
    ['password=swordfish', 'swordfish'],
    ['password: swordfish', 'swordfish'],
    ['PASSWORD: "open sesame 12"', 'open sesame 12'],
    ['"password": "s3cretValue!"', 's3cretValue!'],
    ['DB_PASSWORD=Tr4ctor-Blue', 'Tr4ctor-Blue'],
    ['Authorization: Bearer abc123def456ghi789', 'abc123def456ghi789'],
    ['postgres://app:Fr0stByte@db.internal:5432/shop', 'Fr0stByte'],
  ])('finds the secret in %s', (text, secret) => {
    expect(values(text)).toContain(secret);
  });

  it.each([
    'password=<your password>',
    'password=********',
    'password=${DB_PASSWORD}',
    'password: string',
    'const password = input.value;',
    'Enter your password: it must be long.',
    'https://example.org/path@2x.png',
  ])('leaves "%s" alone', (text) => {
    expect(values(text).filter((value) => !value.includes('@'))).toEqual([]);
  });
});

describe('random strings near secret words', () => {
  it('marks them maybe', () => {
    const found = findSecrets('client_secret = 9fK2mQ8vR4tY6uW1zX3cB5nL');
    expect(found).toMatchObject([{ certainty: 'maybe' }]);
  });

  it('leaves hashes and commit ids alone', () => {
    expect(values('token commit 4f2a9c1e8b7d6a5f4e3c2b1a0f9e8d7c6b5a4f3e')).toEqual([]);
  });

  it('is quiet in a lock file', () => {
    const lock =
      'integrity: sha512-9fK2mQ8vR4tY6uW1zX3cB5nL\ntoken 9fK2mQ8vR4tY6uW1zX3cB5nL';
    expect(values(lock)).toEqual([]);
  });
});

describe('personal details', () => {
  it.each([
    ['EMAIL', 'write to asha.rao@example.org today', 'asha.rao@example.org'],
    ['PHONE', 'call +91 98765 43210 now', '+91 98765 43210'],
    ['CARD', 'card 4111 1111 1111 1111 ok', '4111 1111 1111 1111'],
    ['AADHAAR', 'id 2341 2341 2346 ok', '2341 2341 2346'],
    ['PAN', 'pan ABCPE1234F ok', 'ABCPE1234F'],
    ['UPI', 'pay asha@okaxis today', 'asha@okaxis'],
    ['IP', 'host 10.20.30.40 up', '10.20.30.40'],
  ])('finds %s', (type, text, value) => {
    expect(findSecrets(text)).toMatchObject([{ type, value, category: 'personal' }]);
  });

  it.each([
    'order 4111 1111 1111 1112',
    'ref 2341 2341 2345',
    'version 1.2.3',
    'build 20261213 took 1234567 ms',
    '999.1.1.1',
  ])('rejects "%s"', (text) => {
    expect(values(text)).toEqual([]);
  });

  it('labels test values as likely harmless', () => {
    expect(findSecrets('a@example.com')[0]?.likelyHarmless).toBe(true);
    expect(findSecrets('4111111111111111')[0]?.likelyHarmless).toBe(true);
    expect(findSecrets('a@real-company.in')[0]?.likelyHarmless).toBe(false);
  });
});

describe("the user's own words", () => {
  it('finds whole words in any case', () => {
    expect(values('Bluefin ships; bluefins swim.', ['bluefin'])).toEqual(['Bluefin']);
  });
});

describe('overlaps and hostile input', () => {
  it('keeps the longer of two findings', () => {
    const text = `postgres://app:${fakes.aws}xyz@db`;
    expect(values(text)).toEqual([`${fakes.aws}xyz`]);
  });

  it.each([
    'eyJ'.repeat(60000),
    'a@'.repeat(60000),
    '1 '.repeat(60000),
    'password='.repeat(20000),
    '-----BEGIN PRIVATE KEY-----'.repeat(5000),
    'a.'.repeat(60000),
    'secret '.repeat(30000),
  ])('stays fast on hostile text %#', (text) => {
    const started = performance.now();
    findSecrets(text);
    expect(performance.now() - started).toBeLessThan(1500);
  });

  it('allows fewer than one false alarm in a thousand ordinary lines', () => {
    const lines = Array.from(
      { length: 2000 },
      (_, i) =>
        `2026-12-13 10:${i % 60} INFO request ${i} served /api/items/${i} in ${i % 90} ms`,
    );
    expect(values(lines.join('\n'))).toEqual([]);
  });
});
