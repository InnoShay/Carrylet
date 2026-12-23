import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { isProblem } from './problems.ts';

const PAGES = [
  '/download',
  '/extension',
  '/privacy',
  '/changelog',
  '/settings',
  '/fix-broken-json',
  '/hide-api-keys-before-pasting',
  '/merge-pdf-without-uploading',
  '/lock-a-pdf-with-password',
];

test('every page holds its words before any code runs', async ({ request }) => {
  const privacy = await (await request.get('/privacy')).text();
  expect(privacy).toContain('What is counted');
  expect(privacy).toContain('<meta property="og:image"');
  const howTo = await (await request.get('/fix-broken-json')).text();
  expect(howTo).toContain('Fix broken JSON and see what was changed');
  expect(howTo).toContain('<title>Fix broken JSON · Carrylet</title>');
  expect(await (await request.get('/sitemap.xml')).text()).toContain('/safe-paste</loc>');
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap:');
  for (const path of ['/merge-pdf-without-uploading', '/lock-a-pdf-with-password'])
    expect(await (await request.get(path)).text()).toContain('without uploading');
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  for (const icon of manifest.icons)
    expect((await request.get(icon.src)).ok()).toBe(true);
});

for (const path of PAGES) {
  test(`${path} works, fits a phone and passes the accessibility checks`, async ({
    page,
  }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => isProblem(message) && problems.push(message.text()));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(path);
    await expect(page.getByRole('link', { name: 'Privacy', exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('a how-to page is the working tool', async ({ page }) => {
  await page.goto('/fix-broken-json');
  await page.getByRole('textbox', { name: 'Your text' }).fill('{a: 1,}');
  await expect(page.getByRole('region', { name: 'Result', exact: true })).toContainText(
    '"a"',
  );
  await expect(page).toHaveTitle('Fix broken JSON · Carrylet');
});

test('settings are kept, exported and cleared', async ({ page }) => {
  await page.goto('/settings');
  await page.getByLabel(/Words Safe Paste always hides/).fill('Bluebird, Acme');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export settings' }).click(),
  ]);
  const saved = JSON.parse(await readFile((await file.path()) ?? '', 'utf8'));
  expect(saved).toMatchObject({ version: 1, maskWords: ['Bluebird', 'Acme'] });

  await page.goto('/safe-paste');
  await page.getByRole('textbox', { name: 'Your text' }).fill('Ask about Bluebird');
  await expect(page.locator('.pane').nth(1)).not.toContainText('Bluebird');

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Clear everything' }).click();
  await page.getByRole('button', { name: 'Press again to clear everything' }).click();
  await expect(page.getByLabel(/Words Safe Paste always hides/)).toHaveValue('');

  await page.getByRole('button', { name: 'Import settings' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":9}'),
  });
  await expect(page.getByRole('status')).toContainText('not a Carrylet settings file');
});

test('counts carry no content, and stop when turned off', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/v1/count')) sent.push(request.postData() ?? '');
  });
  const leave = () =>
    page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  await page.goto('/fix-json');
  await page.getByRole('textbox', { name: 'Your text' }).fill('{secretname: 1}');
  await expect(page.getByRole('region', { name: 'Result', exact: true })).toContainText(
    'secretname',
  );
  await leave();
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  expect(sent.join()).toContain('"action":"run"');
  expect(sent.join()).not.toContain('secretname');

  await page.goto('/settings');
  await page.getByRole('switch', { name: 'Count tool use anonymously' }).click();
  sent.length = 0;
  await page.goto('/fix-json');
  await page.getByRole('textbox', { name: 'Your text' }).fill('{b: 2}');
  await expect(page.getByRole('region', { name: 'Result', exact: true })).toContainText(
    '"b"',
  );
  await leave();
  await page.waitForTimeout(300);
  expect(sent).toEqual([]);
});

test('opens and works without a connection once visited', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    'Playwright cannot run service workers offline in WebKit',
  );
  await page.goto('/safe-paste');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await context.setOffline(true);
  await page.goto('/table-mover');
  await page.getByRole('textbox', { name: 'Your text' }).fill('a,b\n1,2\n3,4');
  await expect(
    page.getByRole('region', { name: 'Table', exact: true }).locator('table'),
  ).toBeVisible();
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible();
  await context.setOffline(false);
});

test('takes shared text without putting it in the address', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Sharing to an installed app is Chromium on Android',
  );
  await page.goto('/app');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await page.evaluate(() => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = '/share-target';
    form.enctype = 'multipart/form-data';
    const field = document.createElement('input');
    field.name = 'text';
    field.value = 'shared words here';
    form.append(field);
    document.body.append(form);
    form.submit();
  });
  await expect(page.getByRole('textbox', { name: 'Your text' })).toHaveValue(
    'shared words here',
  );
  expect(new URL(page.url()).search).toBe('');
});

test('a long result is all there, not only its start', async ({ page }) => {
  await page.goto('/fix-json');
  const rows = Array.from({ length: 6000 }, (_, i) => `"row ${i}"`).join(',');
  await page.getByRole('textbox', { name: 'Your text' }).fill(`[${rows},]`);
  const result = page.getByRole('region', { name: 'Result', exact: true });
  await expect(result).toContainText('"row 5999"', { timeout: 15_000 });
  await expect(result.locator('.chunk')).not.toHaveCount(0);
});
