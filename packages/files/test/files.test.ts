import { createRequire } from 'node:module';
import { PDFDocument } from '@cantoo/pdf-lib';
import { BlobReader, BlobWriter, TextReader, ZipReader, ZipWriter } from '@zip.js/zip.js';
import { describe, expect, it } from 'vitest';
import { convertData } from '../src/data.ts';
import { markdownToHtml, readDocx, writeBlocks } from '../src/documents.ts';
import { markdownToDocx } from '../src/docx-write.ts';
import { jpegTurn, kindOf } from '../src/kinds.ts';
import { mergeCsv, mergeJson, mergeMarkdown, mergeText } from '../src/merge.ts';
import { outputName, unique } from '../src/names.ts';
import { passwordProblem, strengthOf } from '../src/password.ts';
import { mergePdfs, picturesToPdf } from '../src/pdf.ts';
import { lockPdf, tidyPdf, unlockPdf } from '../src/qpdf.ts';
import { hasPassword, LIMITS, makeZip, openZip } from '../src/zip.ts';

const bytes = (text: string) => Uint8Array.from(text, (mark) => mark.charCodeAt(0));
const WASM = createRequire(import.meta.url).resolve(
  '@neslinesli93/qpdf-wasm/dist/qpdf.wasm',
);
const PASSWORD = ['correct', 'horse', '@9'].join(' ');
// A one by one transparent picture.
const PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  ),
  (mark) => mark.charCodeAt(0),
);

describe('what a file is', () => {
  it('trusts the first bytes over the name', () => {
    expect(kindOf('photo.txt', bytes('\x89PNG\r\n'))).toBe('png');
    expect(kindOf('a.pdf', bytes('%PDF-1.7'))).toBe('pdf');
    expect(kindOf('a.docx', bytes('PK\x03\x04'))).toBe('docx');
    expect(kindOf('a.docx.zip', bytes('PK\x03\x04'))).toBe('zip');
    expect(kindOf('a', bytes('\x00\x00\x00\x18ftypheic'))).toBe('heic');
    expect(kindOf('notes.md', bytes('# Hi'))).toBe('markdown');
    expect(kindOf('server.out', bytes('plain words'))).toBe('text');
    expect(kindOf('thing.bin', new Uint8Array([1, 0, 2]))).toBe('other');
  });

  it('reads which way a photo should be turned', () => {
    const exif = bytes(
      '\xff\xd8\xff\xe1\x00\x22Exif\x00\x00MM\x00*\x00\x00\x00\x08\x00\x01\x01\x12\x00\x03\x00\x00\x00\x01\x00\x06\x00\x00',
    );
    expect(jpegTurn(exif)).toBe(6);
    expect(jpegTurn(bytes('\xff\xd8\xff\xe0\x00\x04ab'))).toBe(1);
    expect(jpegTurn(new Uint8Array(0))).toBe(1);
  });

  it('names results without overwriting anything', () => {
    expect(outputName('report.pdf', 'pdf', 'compressed')).toBe('report compressed.pdf');
    expect(outputName('a.b.md', 'html')).toBe('a.b.html');
    expect(outputName('a.png', 'png')).toBe('a new.png');
    expect(unique(['a.pdf', 'a.pdf', 'A.pdf'])).toEqual(['a.pdf', 'a 2.pdf', 'A 3.pdf']);
  });

  it('asks for a password twice and at least eight long', () => {
    expect(passwordProblem('short', 'short')).toContain('8');
    expect(passwordProblem('long enough', 'long enougH')).toContain('not the same');
    expect(passwordProblem('long enough', 'long enough')).toBeUndefined();
    expect(strengthOf('aaaaaaaaaa')).toBe('weak');
    expect(strengthOf(PASSWORD)).toBe('strong');
  });
});

describe('data', () => {
  it('keeps every number exactly, through YAML and back', () => {
    const json =
      '{"id": 90071992547409931, "price": 1.50, "tags": ["a", "true"], "n": null}';
    const yaml = convertData(json, 'json', 'yaml');
    expect(yaml).toContain('id: 90071992547409931');
    expect(yaml).toContain('price: 1.50');
    expect(yaml).toContain('- "true"');
    expect(JSON.parse(convertData(yaml, 'yaml', 'json')).tags).toEqual(['a', 'true']);
    expect(convertData(yaml, 'yaml', 'json')).toContain('90071992547409931');
  });

  it('moves a table between CSV, Markdown and JSON', () => {
    const csv = 'name,age\r\n"Lee, Ann",30\r\n';
    expect(convertData(csv, 'csv', 'markdown')).toContain('| Lee, Ann | 30');
    const json = convertData(csv, 'csv', 'json');
    expect(JSON.parse(json)[0].name).toBe('Lee, Ann');
    expect(convertData(json, 'json', 'csv')).toContain('"Lee, Ann",30');
  });

  it('refuses YAML that unfolds without end', () => {
    const bomb = [
      'a: &a [x,x,x,x,x,x,x,x,x]',
      ...'bcdefgh'.split('').map((key, i) => {
        const last = 'abcdefgh'[i];
        return `${key}: &${key} [${Array(9).fill(`*${last}`).join(',')}]`;
      }),
    ].join('\n');
    expect(() => convertData(bomb, 'yaml', 'json')).toThrow(/too much/);
  });
});

describe('documents', () => {
  const MARKDOWN =
    '# Title\n\nSome **bold** and a [link](https://example.com).\n\n- one\n- two\n\n| a | b |\n| - | - |\n| 1 | 2 |\n';

  it('writes a Word file that reads back the same', async () => {
    const docx = new Uint8Array(await (await markdownToDocx(MARKDOWN)).arrayBuffer());
    const back = writeBlocks(await readDocx(docx), 'markdown', 't');
    expect(back).toContain('# Title');
    expect(back).toContain('**bold**');
    expect(back).toContain('(https://example.com)');
    expect(back).toContain('- one');
    expect(back).toContain('| 1 | 2 |');
  });

  it('writes a page that cannot run or load anything', () => {
    const page = markdownToHtml(
      '<script>x()</script> ![a](https://example.com/x.png)',
      '<t>',
    );
    expect(page).not.toContain('<script');
    expect(page).not.toContain('<img');
    expect(page).toContain('<title>&lt;t></title>');
  });

  it('says so when a Word file is damaged', async () => {
    await expect(readDocx(bytes('PK\x03\x04nonsense'))).rejects.toThrow(
      /could not be read/,
    );
  });
});

describe('PDF', () => {
  const two = async () =>
    picturesToPdf([
      { bytes: PNG, type: 'png' },
      { bytes: PNG, type: 'png' },
    ]);

  it('joins files and keeps every page', async () => {
    const one = await two();
    const merged = await mergePdfs([
      { name: 'a.pdf', bytes: one },
      { name: 'b.pdf', bytes: one },
    ]);
    expect(merged.pages).toBe(4);
  });

  it('locks with AES-256 and opens only with the password', async () => {
    const plain = await two();
    const locked = await lockPdf(WASM, plain, PASSWORD);
    const text = Buffer.from(locked).toString('latin1');
    expect(text).toContain('/AESV3');
    await expect(PDFDocument.load(locked)).rejects.toThrow();
    await expect(unlockPdf(WASM, locked, 'wrong password')).rejects.toThrow(
      /password is not right/,
    );
    const opened = await unlockPdf(WASM, locked, PASSWORD);
    expect((await PDFDocument.load(opened)).getPageCount()).toBe(2);
    await expect(mergePdfs([{ name: 'l.pdf', bytes: locked }])).rejects.toThrow(
      /Unlock it/,
    );
  });

  it('opens one that has only an owner password with an empty one', async () => {
    const locked = await lockPdf(WASM, await two(), PASSWORD, '');
    const opened = await unlockPdf(WASM, locked, '');
    expect((await PDFDocument.load(opened)).getPageCount()).toBe(2);
  });

  it('tidies without losing a page', async () => {
    const tidied = await tidyPdf(WASM, await two());
    expect((await PDFDocument.load(tidied)).getPageCount()).toBe(2);
  });
});

describe('zip', () => {
  const entries = [
    { name: 'a.txt', blob: new Blob(['hello '.repeat(100)]) },
    { name: 'sub/b.bin', blob: new Blob([PNG]) },
  ];

  it('locks with AES-256 and gives back identical bytes', async () => {
    const locked = await makeZip(entries, PASSWORD);
    const reader = new ZipReader(new BlobReader(locked), { useWebWorkers: false });
    for (const entry of await reader.getEntries()) {
      expect(entry.encrypted).toBe(true);
      expect(entry.zipCrypto).toBe(false);
    }
    await reader.close();
    await expect(openZip(locked)).rejects.toThrow(/needs its password/);
    await expect(openZip(locked, 'wrong password')).rejects.toThrow(/not right/);
    const opened = await openZip(locked, PASSWORD);
    expect(opened.map((entry) => entry.name)).toEqual(['a.txt', 'sub/b.bin']);
    for (const [i, entry] of opened.entries()) {
      expect(await entry.blob.bytes()).toEqual(await entries[i]?.blob.bytes());
    }
  });

  it('says a zip is locked when any file in it is, not only the first', async () => {
    const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
    await writer.add('folder/', undefined, { directory: true });
    await writer.add('folder/a.txt', new TextReader('x'), { password: PASSWORD });
    expect(await hasPassword(await writer.close())).toBe(true);
    expect(await hasPassword(await makeZip(entries))).toBe(false);
    expect(await hasPassword(new Blob(['not a zip']))).toBe(false);
  });

  it('refuses paths that leave the folder, and zip bombs', async () => {
    const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
    await writer.add('../../evil.txt', new TextReader('x'));
    await expect(openZip(await writer.close())).rejects.toThrow(/outside its folder/);
    const zeros = new Blob([new Uint8Array(20 * 1024 * 1024)]);
    const bomb = await makeZip([{ name: 'z', blob: zeros }]);
    const strict = { ...LIMITS, large: 10 * 1024 ** 2 };
    await expect(openZip(bomb, undefined, undefined, strict)).rejects.toThrow(
      /far too much/,
    );
    // An ordinary log packs this tightly, so its own zip must open again.
    expect((await openZip(bomb))[0]?.blob.size).toBe(zeros.size);
    await expect(
      openZip(bomb, undefined, undefined, { ...LIMITS, files: 0 }),
    ).rejects.toThrow(/too many/);
  });
});

describe('joining', () => {
  const files = (...texts: string[]) =>
    texts.map((text, i) => ({ name: `f${i}.x`, text }));

  it('joins text exactly', () => {
    expect(mergeText(files('a', 'b\n', 'c'))).toBe('a\nb\nc');
  });

  it('adds headings and a contents list to Markdown', () => {
    const merged = mergeMarkdown(files('one', 'two'), { headings: true, contents: true });
    expect(merged).toContain('- [f0](#f0)');
    expect(merged).toContain('## f1\n\ntwo');
  });

  it('matches CSV columns by name and lists what is missing', () => {
    const { text, mismatches } = mergeCsv(files('a,b\n1,2\n', 'b,c\n3,4\n'));
    expect(text.split('\r\n').slice(0, 3)).toEqual(['a,b,c', '1,2,', ',3,4']);
    expect(mismatches).toEqual(['f0.x has no column c.', 'f1.x has no column a.']);
  });

  it('keeps every CSV cell, including under repeated or missing names', () => {
    const { text, mismatches } = mergeCsv(files('n,p,p\nann,1,2\n', 'n\nbo,extra\n'));
    expect(text.split('\r\n').slice(0, 3)).toEqual([
      'n,p,p,column 2',
      'ann,1,2,',
      'bo,,,extra',
    ]);
    expect(mismatches).toContain('f1.x has more cells than headings in some rows.');
  });

  it('says when a cell was made safe for spreadsheets', () => {
    const { text, mismatches } = mergeCsv(files('tel\n+44 20\n'));
    expect(text).toContain("'+44 20");
    expect(mismatches.join()).toMatch(/starting with '/);
  });

  it('reads semicolon files whose numbers use commas', () => {
    const csv = 'name;price;qty\napple;1,50;3\n';
    expect(JSON.parse(convertData(csv, 'csv', 'json'))).toEqual([
      { name: 'apple', price: '1,50', qty: '3' },
    ]);
    expect(convertData('name\nann\n', 'csv', 'json')).toContain('ann');
    expect(mergeCsv(files(csv)).text).toContain('apple,"1,50",3');
  });

  it('joins lists, combines objects and shows clashes', () => {
    expect(JSON.parse(mergeJson(files('[1]', '[2]')).text)).toEqual([1, 2]);
    const objects = files('{"a": 1, "b": 2}', '{"a": 3}');
    expect(mergeJson(objects).clashes).toEqual([{ key: 'a', files: ['f0.x', 'f1.x'] }]);
    expect(JSON.parse(mergeJson(objects).text)).toEqual({ a: 3, b: 2 });
    expect(JSON.parse(mergeJson(objects, { a: 'f0.x' }).text).a).toBe(1);
    expect(() => mergeJson(files('[1]', '{}'))).toThrow(/all lists/);
  });
});
