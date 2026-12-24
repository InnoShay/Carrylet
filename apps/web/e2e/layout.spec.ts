import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 720 } });

const top = async (box: { boundingBox(): Promise<{ y: number } | null> }) =>
  (await box.boundingBox())?.y ?? Number.NaN;

test('the actions of a long result sit above it, not over it', async ({ page }) => {
  await page.goto('/table-mover');
  await page.getByRole('button', { name: 'A table from a chat' }).click();
  const result = page.getByRole('region', { name: 'Table', exact: true });
  const copy = result.getByRole('button', { name: 'Copy for Sheets or Docs' });
  await expect(result.getByRole('table')).toBeVisible();
  expect(await top(copy)).toBeLessThan(await top(result.getByRole('table')));
  // The row above the table is clear of the dock on a short screen.
  await result.getByRole('button', { name: 'Copy CSV' }).click({ trial: true });
  const dock = await top(page.getByRole('navigation', { name: 'Tools', exact: true }));
  const other = await result.getByRole('button', { name: 'Copy CSV' }).boundingBox();
  expect((other?.y ?? 0) + (other?.height ?? 0)).toBeLessThanOrEqual(dock);
});

test('the search list stays inside the window and follows the arrow keys', async ({
  page,
}) => {
  await page.goto('/safe-paste');
  await page.getByRole('button', { name: 'Search tools and actions' }).click();
  const list = page.getByRole('listbox');
  const box = await list.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(720);
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('option', { name: 'Report a problem' })).toBeInViewport();
});

test('the links at the foot start below the first screen of a tool', async ({ page }) => {
  await page.goto('/file-tools');
  await expect(page.getByRole('region', { name: 'Your files' })).toBeVisible();
  const links = page.getByRole('navigation', { name: 'About Carrylet' });
  expect(await top(links)).toBeGreaterThanOrEqual(720);
});

test('a page of words leads back to the tools', async ({ page }) => {
  await page.goto('/privacy');
  await page.getByRole('link', { name: 'Open the tools' }).click();
  await expect(page).toHaveURL(/\/app$/);
});
