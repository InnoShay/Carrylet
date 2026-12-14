import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { isProblem } from './problems.ts';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (isProblem(message)) problems.push(message.text());
  });
  return problems;
}

const box = (page: Page, name = 'Your text') => page.getByRole('textbox', { name });
const region = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });

test('names what a rewrite dropped and takes it back', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/what-changed');
  await box(page, 'Before').fill('a();\nb();\nc();\nd();\n');
  await box(page, 'After').fill('a();\nd();\n');
  const changes = region(page, 'Changes');
  await expect(changes).toContainText('b();');
  await changes.getByRole('button', { name: 'Take back' }).click();
  await page.getByRole('button', { name: 'Put it back' }).click();
  await expect(box(page, 'After')).toHaveValue('a();\nb();\nc();\nd();\n');
  await expect(changes).toContainText('No differences.');
  expect(problems).toEqual([]);
});

test('repairs JSON, lists the repairs and shows a tree', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/fix-json');
  await box(page).fill("{id: 12345678901234567890, 'ok': True,}");
  const out = region(page, 'Result');
  await expect(out.locator('.out')).toContainText('"id": 12345678901234567890');
  await expect(out).toContainText('Repaired:');
  await out.getByRole('button', { name: 'Repairs' }).click();
  await expect(out.getByRole('list')).toContainText('Extra comma removed.');
  await out.getByRole('button', { name: 'Tree' }).click();
  await expect(out.locator('.tree')).toContainText('12345678901234567890');
  expect(problems).toEqual([]);
});

test('asks which reading of a quote is meant', async ({ page }) => {
  await page.goto('/fix-json');
  await box(page).fill('{"a": "say "hi" now"}');
  await page
    .getByRole('button', { name: 'The quote marks are part of the text.' })
    .click();
  await expect(region(page, 'Result').locator('.out')).toContainText('say \\"hi\\" now');
});

test('moves a table without changing values, and lets it be edited', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/table-mover');
  await box(page).fill('id,total\n007,=1+1\n012,-5');
  const out = region(page, 'Table');
  await expect(out).toContainText('2 rows, 2 columns');
  await expect(out.getByRole('textbox', { name: 'Row 2, column 1' })).toHaveValue('007');
  await expect(out).toContainText('1 cell starts like a formula');
  // The headings are not repeated as a row of the table.
  await expect(out.locator('tbody tr')).toHaveCount(2);
  await out.getByRole('button', { name: 'Remove column total' }).click();
  await expect(out).toContainText('2 rows, 1 columns');
  await out.getByRole('button', { name: 'Undo edit' }).click();
  await expect(out).toContainText('2 rows, 2 columns');
  expect(problems).toEqual([]);
});

test('trims a log and keeps the error', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/log-trim');
  await page.getByRole('button', { name: 'A noisy server log' }).click();
  const out = region(page, 'Trimmed log');
  await expect(out.locator('.out').first()).toContainText('TypeError');
  await expect(out.locator('.out').first()).toContainText('12 library frames folded');
  expect(problems).toEqual([]);
});

const SAMPLES: [string, string, string][] = [
  ['/what-changed', 'A rewrite that lost things', 'Changes'],
  ['/fix-json', 'Broken JSON', 'Result'],
  ['/table-mover', 'A table from a chat', 'Table'],
  ['/log-trim', 'A noisy server log', 'Trimmed log'],
];

for (const [path, sample, name] of SAMPLES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${path} passes the accessibility checks in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(path);
      await page.getByRole('button', { name: sample }).click();
      await expect(region(page, name).locator('.tag').first()).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }

  test(`${path} fits a 360 px screen`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(path);
    await page.getByRole('button', { name: sample }).click();
    const tab = page.getByRole('button', { name: 'Result', exact: true });
    if (await tab.isVisible()) await tab.click();
    await expect(region(page, name).locator('.tag').first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('gives the exact text to copy by hand when the browser will not copy', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('no')) },
    });
  });
  await page.goto('/table-mover');
  await page.getByRole('textbox', { name: 'Your text' }).fill('name,qty\nbolt,3');
  await page.getByRole('button', { name: 'Copy CSV' }).click();
  await expect(page.locator('.by-hand')).toHaveValue('name,qty\nbolt,3');
});

test('keeps line breaks in a cell that is edited', async ({ page }) => {
  await page.goto('/table-mover');
  await page.getByRole('textbox', { name: 'Your text' }).fill('a,b\n"one\ntwo",5\nx,6');
  const cell = page.getByRole('textbox', { name: 'Row 2, column 1' });
  await cell.press('End');
  await cell.pressSequentially('!');
  // Where "End" lands depends on the system; the line break must survive either way.
  await expect(cell).toHaveValue(/one!?\ntwo!?/);
  await expect(cell).toHaveValue(/!/);
});
