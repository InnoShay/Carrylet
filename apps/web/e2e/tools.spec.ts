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

const input = (page: Page) => page.getByRole('textbox', { name: 'Your text' });
const result = (page: Page, name: string) => page.getByRole('region', { name });

test('cleans an answer for the chosen destination and remembers it', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/clean-copy');
  await expect(page).toHaveTitle('Clean Copy · Carrylet');
  await input(page).fill('## Plan\n\n**Run** it');
  await expect(result(page, 'Result')).toContainText('*Plan*');
  await expect(result(page, 'Result')).toContainText('*Run* it');
  await page.getByRole('button', { name: 'Plain', exact: true }).click();
  await expect(result(page, 'Result')).not.toContainText('*');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Plain', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(problems).toEqual([]);
});

test('shows formatted text for mail and never runs pasted markup', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/clean-copy');
  await page.getByRole('button', { name: 'Gmail or Outlook' }).click();
  await input(page).fill(
    '**bold** <img src=x onerror=alert(1)> [x](javascript:alert(1))',
  );
  await expect(result(page, 'Result').locator('strong')).toHaveText('bold');
  await expect(result(page, 'Result').locator('img, a')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('masks secrets, lets one be kept, and puts them back', async ({ page }) => {
  const problems = watch(page);
  const key = `AKIA${'Q7'.repeat(8)}`;
  await page.goto('/safe-paste');
  await input(page).fill(`key ${key} mail ravi@acme.in`);
  const safe = result(page, 'Safe to share');
  await expect(safe).toContainText('[[AWS_KEY_1]]');
  await expect(safe).toContainText('2 things masked');
  await expect(safe.locator('.out')).not.toContainText(key);

  await safe.getByRole('checkbox', { name: 'Personal detail' }).uncheck();
  await expect(safe.locator('.out')).toContainText('ravi@acme.in');

  await page.getByRole('button', { name: 'Restore' }).click();
  await page
    .getByRole('textbox', { name: "The AI's reply" })
    .fill('Use [[AWS_KEY_1]] there');
  await expect(result(page, 'With real values')).toContainText(`Use ${key} there`);
  expect(problems).toEqual([]);
});

test('masks a word that was clicked', async ({ page }) => {
  await page.goto('/safe-paste');
  await input(page).fill('ask Priya today');
  const safe = result(page, 'Safe to share');
  await safe.getByTitle('Mask Priya').click();
  await expect(safe.locator('.out')).toContainText('ask [[WORD_1]] today');
});

test('keeps what was typed while switching tools, and never puts it in the address', async ({
  page,
}) => {
  await page.goto('/app');
  await input(page).fill('first words');
  await page
    .getByRole('navigation', { name: 'Tools' })
    .getByRole('link', { name: 'Clean Copy' })
    .click();
  await expect(page).toHaveURL(/\/clean-copy$/);
  await input(page).fill('second words');
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('safe');
  await page.keyboard.press('Enter');
  await expect(input(page)).toHaveValue('first words');
  expect(page.url()).not.toContain('words');
});

test('offers the other tool when the text suits it', async ({ page }) => {
  await page.goto('/clean-copy');
  await input(page).fill(`key AKIA${'Q7'.repeat(8)}`);
  await expect(
    page.getByRole('button', { name: /Safe Paste/ }).and(page.locator('.chip')),
  ).toBeVisible();
  await page.keyboard.press('Alt+Digit1');
  await expect(page).toHaveURL(/\/safe-paste$/);
  await expect(result(page, 'Safe to share')).toContainText('[[AWS_KEY_1]]');
});

test('clear can be undone', async ({ page }) => {
  await page.goto('/clean-copy');
  await input(page).fill('keep me');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input(page)).toHaveValue('');
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(input(page)).toHaveValue('keep me');
});

for (const path of ['/clean-copy', '/safe-paste']) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${path} passes the accessibility checks in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(path);
      await page.getByRole('button', { name: /^A / }).click();
      await expect(page.locator('.panes .out').first()).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }

  test(`${path} fits a 360 px screen with a result`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(path);
    await page.getByRole('button', { name: /^A / }).click();
    await page.getByRole('button', { name: 'Result', exact: true }).click();
    await expect(page.locator('.panes .out').first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    // Copy stays stuck to the bottom of the screen on a phone.
    await expect(page.getByRole('button', { name: /^Copy/ })).toBeInViewport({
      ratio: 1,
    });
  });
}
