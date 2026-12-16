import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { isProblem } from './problems.ts';

const TOOLS = [
  'clean-copy',
  'safe-paste',
  'what-changed',
  'fix-json',
  'table-mover',
  'log-trim',
  'chat-card',
  'screenshot-shelf',
  'file-tools',
];

/**
 * The words are in the page before its code is, so a key pressed early goes nowhere.
 * The masked sample appears only once the code runs.
 */
async function running(page: Page) {
  await expect(
    page.getByRole('region', { name: 'Privacy' }).locator('pre'),
  ).not.toBeEmpty();
}

/** The page as someone who asked for less motion sees it: no loader, nothing moving. */
async function still(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await running(page);
}

test('holds its words before any code runs', async ({ request }) => {
  const html = await (await request.get('/')).text();
  for (const words of ['Pick it up.', 'Nine small annoyances', 'Turn off your Wi-Fi'])
    expect(html).toContain(words);
});

test('shows a loader once a session, with a way past it', async ({ page }) => {
  // With its clock stopped the loader cannot leave by itself, so only Skip can end it.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto('/');
  const loader = page.getByRole('status', { name: 'Loading Carrylet' });
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(loader).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(loader).toHaveCount(0);
});

test('shows no loader when less motion is asked for', async ({ page }) => {
  await still(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Loading Carrylet' })).toHaveCount(0);
});

test('links to all nine tools', async ({ page }) => {
  await still(page);
  const rail = page.getByRole('region', { name: 'The nine tools' });
  for (const tool of TOOLS)
    await expect(rail.locator(`a[href="/${tool}"]`)).toHaveCount(1);
});

test('cleans the sample answer dropped on the panel', async ({ page }) => {
  await still(page);
  await page.getByRole('button', { name: 'Carry AI answer to Carrylet' }).press('Enter');
  await page.getByRole('button', { name: /Clean Copy/ }).click();
  const result = page.getByRole('region', { name: 'Pasted clean' });
  await expect(result).toContainText('Deploy steps');
  await expect(result).not.toContainText('##');
});

test('hides the keys in the sample file dropped on the panel', async ({ page }) => {
  await still(page);
  await page.getByRole('button', { name: 'Carry .env to Carrylet' }).press('Enter');
  await page.getByRole('button', { name: /Safe Paste/ }).click();
  const result = page.getByRole('region', { name: 'Safe to paste' });
  for (const standIn of ['[[PASSWORD_1]]', '[[AI_KEY_1]]', '[[EMAIL_1]]'])
    await expect(result).toContainText(standIn);
  for (const secret of ['hunter2pass', 'sk-proj-', 'lakshay@example.com'])
    await expect(result).not.toContainText(secret);
});

test('says what only the Mac app can do, without pretending to do it', async ({
  page,
}) => {
  await still(page);
  await page.getByRole('button', { name: 'Carry report.pdf to Carrylet' }).press('Enter');
  await page.getByRole('button', { name: /Compress/ }).click();
  await expect(page.getByRole('region', { name: 'Carrylet panel' })).toContainText(
    'In the Mac app this saves a smaller copy',
  );
});

test('drags a thing to the top of the screen', async ({ page }) => {
  await still(page);
  const thing = page.getByRole('button', { name: 'Carry AI answer to Carrylet' });
  await thing.scrollIntoViewIfNeeded();
  const from = await thing.boundingBox();
  const screen = await page.locator('.screen').boundingBox();
  if (!from || !screen) throw new Error('The desktop is not on the page');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(screen.x + screen.width / 2, screen.y + 70, { steps: 8 });
  const tile = page.getByRole('button', { name: /Clean Copy/ });
  await expect(tile).toBeVisible();
  const to = await tile.boundingBox();
  if (!to) throw new Error('No tile to drop on');
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('region', { name: 'Pasted clean' })).toBeVisible();
});

test('masks what is typed with the internet switched off', async ({ page, context }) => {
  await still(page);
  const demo = page.getByRole('region', { name: 'Privacy' });
  await expect(demo.locator('pre')).toContainText('[[');
  await context.setOffline(true);
  const internet = demo.getByRole('switch', { name: 'Internet' });
  await internet.click();
  await expect(internet).toHaveAttribute('aria-checked', 'false');
  await expect(demo).toContainText('Pretend internet is off');
  await demo
    .getByRole('textbox', { name: 'Try Safe Paste' })
    .fill('mail ada@example.org');
  await expect(demo.locator('pre')).toContainText('[[');
  await expect(demo.locator('pre')).not.toContainText('ada@example.org');
});

test('opens a tool from the command menu', async ({ page }) => {
  await still(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox').fill('fix json');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/fix-json$/);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`passes the accessibility checks in ${scheme}`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => isProblem(message) && problems.push(message.text()));
    await page.emulateMedia({ colorScheme: scheme });
    await still(page);
    await expect(
      page.getByRole('region', { name: 'Privacy' }).locator('pre'),
    ).toContainText('[[');
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
    expect(problems).toEqual([]);
  });
}

for (const width of [360, 768, 1440]) {
  test(`does not spill sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await still(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('works from the keyboard and closes with Escape', async ({ page }) => {
  await still(page);
  const thing = page.getByRole('button', { name: 'Carry AI answer to Carrylet' });
  await thing.press('Enter');
  await expect(page.getByRole('button', { name: /Clean Copy/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Clean Copy/ })).toHaveCount(0);
  await expect(thing).toBeFocused();
  await thing.press('Enter');
  await page.keyboard.press('Enter');
  await expect(thing).toBeFocused();
  await expect(
    page.getByRole('status').filter({ hasText: 'marks cleaned' }),
  ).toBeAttached();
});

test('says so when the work fails, instead of waiting for ever', async ({ browser }) => {
  // Without the offline copy, so that the engine can be kept from loading.
  const context = await browser.newContext({
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.route(/engine\.worker/, (route) => route.abort());
  await page.goto('/');
  await running(page);
  await page.getByRole('button', { name: 'Carry .env to Carrylet' }).press('Enter');
  await page.getByRole('button', { name: /Safe Paste/ }).click();
  const panel = page.getByRole('region', { name: 'Carrylet panel' });
  await expect(panel).toContainText('That did not work');
  await expect(
    page.getByRole('region', { name: 'Privacy' }).locator('pre'),
  ).toContainText('That did not work');
  await context.close();
});

test('takes a drop on the second row of tiles on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await still(page);
  const screen = page.locator('.screen');
  await screen.evaluate((element) => element.scrollIntoView({ block: 'start' }));
  const thing = page.getByRole('button', { name: 'Carry report.pdf to Carrylet' });
  const from = await thing.boundingBox();
  const desk = await screen.boundingBox();
  if (!from || !desk) throw new Error('The desktop is not on the page');
  // Every thing lies wholly on the drawn screen.
  expect(from.x + from.width).toBeLessThanOrEqual(desk.x + desk.width);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(desk.x + desk.width / 2, desk.y + 70, { steps: 8 });
  const tile = page.getByRole('button', { name: /Lock/ });
  await expect(tile).toBeVisible();
  // The panel is still growing; wait for it before aiming.
  await expect
    .poll(async () => (await tile.boundingBox())?.y ?? 0)
    .toBeGreaterThan(desk.y + 100);
  const to = await tile.boundingBox();
  if (!to) throw new Error('No tile to drop on');
  await page.mouse.move(to.x + to.width / 2, to.y + to.height - 6, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('link', { name: 'Do it in the browser' })).toHaveAttribute(
    'href',
    '/file-tools',
  );
});
