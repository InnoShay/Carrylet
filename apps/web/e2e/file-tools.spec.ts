import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { expect, type Page, test } from '@playwright/test';
import { isProblem } from './problems.ts';

const PASSWORD = ['correct', 'horse', '@9'].join(' ');

interface Given {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

const file = (name: string, content: string | Uint8Array, mimeType = ''): Given => ({
  name,
  mimeType,
  buffer: Buffer.from(content),
});

const icon = () =>
  file('photo.png', readFileSync('apps/web/public/icons/icon-192.png'), 'image/png');

async function pdfWith(name: string, ...pages: string[]): Promise<Given> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const words of pages) {
    pdf.addPage([300, 300]).drawText(words, { x: 30, y: 250, size: 14, font });
  }
  return file(name, await pdf.save(), 'application/pdf');
}

/** A tenth of a second of a tone, as a plain WAV file. */
function tone(): Given {
  const samples = 4800;
  const data = Buffer.alloc(44 + samples * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + samples * 2, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(48000, 24);
  data.writeUInt32LE(96000, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    data.writeInt16LE(Math.round(Math.sin(i / 8) * 12000), 44 + i * 2);
  }
  return file('tone.wav', data, 'audio/wav');
}

async function open(page: Page, ...files: Given[]) {
  const problems: string[] = [];
  const outside: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (isProblem(message))
      problems.push(`${message.text()} @ ${JSON.stringify(message.location())}`);
  });
  page.on('request', (request) => {
    const address = request.url();
    if (
      /^https?:/.test(address) &&
      !/^http:\/\/(127\.0\.0\.1|localhost):8787\//.test(address)
    ) {
      outside.push(address);
    }
  });
  await page.goto('/file-tools');
  await expect(page.getByRole('button', { name: 'Choose files' })).toBeVisible();
  await page.locator('input[type=file]').setInputFiles(files);
  return { problems, outside };
}

const todo = (page: Page) => page.getByRole('region', { name: 'What to do' });

const results = (page: Page) => page.getByRole('region', { name: 'Results' });

async function choose(page: Page, job: string, choice?: RegExp) {
  await todo(page).getByRole('radio', { name: job, exact: true }).check();
  if (choice) await todo(page).getByRole('radio', { name: choice }).check();
}

/** Presses Start and hands back the named result. */
async function result(page: Page, name: string): Promise<Buffer> {
  const button = results(page).getByRole('button', {
    name: `Download ${name}`,
    exact: true,
  });
  await expect(button).toBeVisible({ timeout: 60_000 });
  const saving = page.waitForEvent('download');
  await button.click();
  return readFileSync(await (await saving).path());
}

const start = (page: Page) =>
  todo(page)
    .getByRole('button', { name: /^(Convert|Compress|Merge|Lock|Unlock)$/ })
    .click();

test('turns a picture into JPG, WebP and PDF', async ({ page, browserName }) => {
  const seen = await open(page, icon());
  await choose(page, 'Convert', /^JPG/);
  await start(page);
  expect((await result(page, 'photo.jpg')).subarray(0, 3)).toEqual(
    Buffer.from([0xff, 0xd8, 0xff]),
  );
  await choose(page, 'Convert', /^WebP/);
  await start(page);
  // Headless Firefox saves a WebP and then opens it itself, which hides the download.
  if (browserName === 'firefox') {
    await expect(results(page)).toContainText('photo.webp');
  } else {
    expect((await result(page, 'photo.webp')).subarray(8, 12).toString()).toBe('WEBP');
  }
  await choose(page, 'Convert', /^PDF/);
  await start(page);
  const pdf = await PDFDocument.load(await result(page, 'photo.pdf'));
  expect(pdf.getPageCount()).toBe(1);
  expect(seen).toEqual({ problems: [], outside: [] });
});

test('converts data without changing a value', async ({ page }) => {
  const seen = await open(page, file('list.csv', 'name,id\nAnn,007\n'));
  await choose(page, 'Convert', /^JSON/);
  await start(page);
  expect(JSON.parse((await result(page, 'list.json')).toString())).toEqual([
    { name: 'Ann', id: '007' },
  ]);
  expect(seen.problems).toEqual([]);
});

test('writes Word from Markdown and reads it back', async ({ page }) => {
  const seen = await open(page, file('note.md', '# Heading\n\nSome **words**.\n'));
  await choose(page, 'Convert', /^Word/);
  await start(page);
  const docx = await result(page, 'note.docx');
  await todo(page).page().getByRole('button', { name: 'Remove all' }).click();
  await page.locator('input[type=file]').setInputFiles(file('note.docx', docx));
  await choose(page, 'Convert', /^Markdown/);
  await start(page);
  expect((await result(page, 'note.md')).toString()).toContain('# Heading');
  expect(seen.problems).toEqual([]);
});

test('takes the text and a picture from a PDF', async ({ page }) => {
  const seen = await open(page, await pdfWith('report.pdf', 'Quarterly numbers'));
  await choose(page, 'Convert', /^Text/);
  await start(page);
  expect((await result(page, 'report.txt')).toString()).toContain('Quarterly numbers');
  await choose(page, 'Convert', /^PNG pictures/);
  await start(page);
  const png = await result(page, 'report page 1.png');
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(600);
  expect(seen).toEqual({ problems: [], outside: [] });
});

test('joins PDFs and keeps every page', async ({ page }) => {
  const seen = await open(
    page,
    await pdfWith('a.pdf', 'one', 'two'),
    await pdfWith('b.pdf', 'three'),
  );
  await choose(page, 'Merge');
  await start(page);
  const merged = await PDFDocument.load(await result(page, 'joined.pdf'));
  expect(merged.getPageCount()).toBe(3);
  expect(seen.problems).toEqual([]);
});

test('locks a zip and opens it again to the same bytes', async ({ page }) => {
  const words = 'The same bytes, before and after. '.repeat(50);
  const seen = await open(page, file('secret.txt', words));
  await choose(page, 'Lock');
  const begin = todo(page).getByRole('button', {
    name: /^(Convert|Compress|Merge|Lock|Unlock)$/,
  });
  await expect(begin).toBeDisabled();
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Password again').fill(PASSWORD);
  await begin.click();
  const locked = await result(page, 'secret locked.zip');
  expect(locked.includes(words.slice(0, 30))).toBe(false);

  await page.getByRole('button', { name: 'Remove all' }).click();
  await page.locator('input[type=file]').setInputFiles(file('secret.zip', locked));
  await choose(page, 'Unlock');
  await page.getByLabel('Password', { exact: true }).fill('not the password');
  await start(page);
  await expect(results(page)).toContainText('That password is not right.');
  // Firefox writes its own note about the stream that stopped, which is expected.
  seen.problems.length = 0;
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await start(page);
  expect((await result(page, 'secret.txt')).toString()).toBe(words);
  expect(seen.problems).toEqual([]);
});

test('puts a password on a PDF and takes it off', async ({ page }) => {
  await open(page, await pdfWith('plan.pdf', 'the plan'));
  await choose(page, 'Lock', /^PDF password/);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Password again').fill(PASSWORD);
  await start(page);
  const locked = await result(page, 'plan locked.pdf');
  await expect(PDFDocument.load(locked)).rejects.toThrow();

  await page.getByRole('button', { name: 'Remove all' }).click();
  await page.locator('input[type=file]').setInputFiles(file('plan.pdf', locked));
  await expect(page.getByRole('region', { name: 'Your files' })).toContainText('locked');
  await choose(page, 'Unlock');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await start(page);
  const opened = await PDFDocument.load(await result(page, 'plan unlocked.pdf'));
  expect(opened.getPageCount()).toBe(1);
});

test('never hands back a bigger file, and one bad file does not stop the rest', async ({
  page,
}) => {
  await open(
    page,
    await pdfWith('small.pdf', 'x'),
    file('broken.pdf', '%PDF-1.7 nonsense'),
  );
  await choose(page, 'Compress', /^Smallest PDF/);
  await start(page);
  await expect(results(page)).toContainText('Your file is unchanged.', {
    timeout: 60_000,
  });
  await expect(results(page)).toContainText('broken.pdf: This PDF could not be read.');
});

test('turns a WAV tone into MP3', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright’s WebKit has no audio decoder');
  const seen = await open(page, tone());
  await choose(page, 'Convert', /^MP3/);
  await start(page);
  const mp3 = await result(page, 'tone.mp3');
  expect(mp3.length).toBeGreaterThan(400);
  expect(seen.outside).toEqual([]);
});

test('file tools fit a phone and pass the accessibility checks', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, icon(), file('notes.txt', 'hello'));
  await choose(page, 'Lock');
  const found = await new AxeBuilder({ page }).analyze();
  expect(found.violations).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
