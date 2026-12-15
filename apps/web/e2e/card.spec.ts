import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { isProblem } from './problems.ts';

const box = (page: Page) => page.getByRole('textbox', { name: 'Your text' });
const card = (page: Page) => page.getByRole('region', { name: 'Card', exact: true });

/** Width and height as written in a PNG file. */
async function sizeOfDownload(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    card(page).getByRole('button', { name: 'Download PNG' }).click(),
  ]);
  const bytes = await readFile((await file.path()) ?? '');
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    length: bytes.length,
  };
}

test('saves a picture at the exact size chosen', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => isProblem(message) && problems.push(message.text()));
  await page.goto('/chat-card');
  await page.getByRole('button', { name: 'An answer with code' }).click();
  await expect(card(page)).toContainText('1 slide');
  const portrait = await sizeOfDownload(page);
  expect(portrait).toMatchObject({ width: 1080, height: 1350 });
  expect(portrait.length).toBeGreaterThan(20_000);
  await page.getByRole('button', { name: 'Wide', exact: true }).click();
  await expect(card(page).locator('.card-stage .card')).toHaveCSS('width', '1600px');
  await expect(card(page).getByRole('button', { name: 'Copy image' })).toBeEnabled();
  expect((await sizeOfDownload(page)).width).toBe(1600);
  expect(problems).toEqual([]);
});

test('splits a long answer into slides with no text cut off', async ({ page }) => {
  await page.goto('/chat-card');
  const long = Array.from(
    { length: 30 },
    (_, i) => `Paragraph ${i} explains one more thing about it.`,
  );
  await box(page).fill(long.join('\n\n'));
  await expect(card(page)).toContainText(/Split into \d+ slides\./);
  const clipped = await page.evaluate(
    () =>
      [...document.querySelectorAll('.card-offstage > .card')].filter((each) => {
        const panel = each.querySelector('.card-panel') as HTMLElement;
        return panel.scrollHeight > panel.clientHeight + 1;
      }).length,
  );
  expect(clipped).toBe(0);
});

test('will not save a card with a key until it is masked', async ({ page }) => {
  await page.goto('/chat-card');
  const key = `AKIA${'Q7'.repeat(8)}`;
  await box(page).fill(`Use ${key} here`);
  await expect(card(page)).toContainText('This image would show a key');
  await card(page).getByRole('button', { name: 'Download PNG' }).click();
  await expect(page.locator('.toast')).toContainText('Mask it first');
  await card(page).getByRole('button', { name: 'Mask it' }).click();
  await expect(card(page).getByRole('img')).not.toContainText(key);
  expect((await sizeOfDownload(page)).width).toBe(1080);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the card screen passes the accessibility checks in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto('/chat-card');
    await page.getByRole('button', { name: 'An answer with code' }).click();
    await expect(card(page).locator('.tag').first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .exclude('.card-offstage')
      .analyze();
    expect(violations).toEqual([]);
  });
}

test('the card screen fits a 360 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/chat-card');
  await page.getByRole('button', { name: 'An answer with code' }).click();
  await page.getByRole('button', { name: 'Result', exact: true }).click();
  await expect(card(page).locator('.tag').first()).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('approval does not carry over to a key typed afterwards', async ({ page }) => {
  await page.goto('/chat-card');
  await box(page).fill('mail me at bob@acme.com');
  await card(page).getByRole('button', { name: 'It is safe, show it anyway' }).click();
  await page
    .getByRole('textbox', { name: 'The question (optional)' })
    .fill(`AKIA${'Q7'.repeat(8)}?`);
  await expect(card(page)).toContainText('This image would show a key');
  await expect(card(page).getByRole('img')).toContainText('AKIA');
  await card(page).getByRole('button', { name: 'Download PNG' }).click();
  await expect(page.locator('.toast')).toContainText('Mask it first');
});

test('the description is held back with the picture', async ({ page }) => {
  await page.goto('/chat-card');
  const key = `AKIA${'Q7'.repeat(8)}`;
  await box(page).fill(`Use ${key} here`);
  await expect(card(page)).toContainText('This image would show a key');
  await expect(card(page).getByLabel(/Suggested description/)).not.toHaveValue(
    new RegExp(key),
  );
});

test('masks a question that ends like a password line', async ({ page }) => {
  await page.goto('/chat-card');
  await box(page).fill('Run this and tell me.');
  await page
    .getByRole('textbox', { name: 'The question (optional)' })
    .fill('Mail bob@acme.com about my password=');
  await card(page).getByRole('button', { name: 'Mask it' }).click();
  await expect(card(page).getByRole('img')).toContainText('Run this and tell me.');
  await expect(card(page).getByRole('img')).not.toContainText('bob@acme.com');
});

test('a part left out stays out at another size', async ({ page }) => {
  await page.goto('/chat-card');
  const code = `\`\`\`\n${Array.from({ length: 11 }, () => 'a'.repeat(70)).join('\n')}\n\`\`\``;
  await box(page).fill(`${code}\n\nPRIVATE note.\n\nPublic words.`);
  await card(page).getByText('Choose what to include').click();
  await card(page).getByRole('checkbox', { name: 'PRIVATE note.' }).uncheck();
  await page.getByRole('button', { name: 'Wide', exact: true }).click();
  await expect(
    card(page).getByRole('checkbox', { name: 'PRIVATE note.' }),
  ).not.toBeChecked();
  await expect(card(page).getByRole('checkbox', { name: 'Public words.' })).toBeChecked();
});
