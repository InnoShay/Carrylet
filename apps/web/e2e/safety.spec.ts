import { expect, type Page, test } from '@playwright/test';

const KEY = `AKIA${'Q7'.repeat(8)}`;
const OTHER = `AKIA${'Z9'.repeat(8)}`;

const input = (page: Page) => page.getByRole('textbox', { name: 'Your text' });
const safe = (page: Page) => page.getByRole('region', { name: 'Safe to share' });
const output = (page: Page) => safe(page).locator('.out');
const copyButton = (page: Page) => page.getByRole('button', { name: 'Copy masked' });
const stored = (page: Page) =>
  page.evaluate(() => sessionStorage.getItem('carrylet.vault') ?? '');

test('a ticked box never sits beside an unmasked key', async ({ page }) => {
  await page.goto('/safe-paste');
  await input(page).fill(`key ${KEY}`);
  await safe(page)
    .getByRole('button', { name: /^Always trust/ })
    .click();
  await expect(output(page)).toContainText(KEY);
  const box = safe(page).getByRole('checkbox');
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(output(page)).not.toContainText(KEY);
  await expect(box).toBeChecked();
});

test('trusting a value can be undone', async ({ page }) => {
  await page.goto('/safe-paste');
  await input(page).fill(`key ${KEY}`);
  await safe(page)
    .getByRole('button', { name: /^Always trust/ })
    .click();
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(output(page)).toContainText('[[AWS_KEY_1]]');
});

test('copy is off while the result belongs to older text', async ({ page }) => {
  await page.goto('/safe-paste');
  await input(page).fill('first mail ravi@acme.in');
  await expect(copyButton(page)).toBeEnabled();
  // The button is read in the same turn as the change, before any new result.
  const enabled = await input(page).evaluate(async (box: HTMLTextAreaElement) => {
    const set = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )?.set;
    set?.call(box, 'second text');
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
    const button = [...document.querySelectorAll('button')].find(
      (each) => each.textContent === 'Copy masked',
    );
    return button ? !button.disabled : true;
  });
  expect(enabled).toBe(false);
});

test('showing one value does not show the next one in its place', async ({ page }) => {
  await page.goto('/safe-paste');
  await input(page).fill('mail ravi@acme.in');
  await safe(page).getByRole('button', { name: /^Show/ }).click();
  await input(page).fill(`key  ${KEY}`);
  await expect(output(page)).toContainText('[[AWS_KEY_1]]');
  await expect(safe(page).getByRole('list')).not.toContainText(KEY);
});

test('typing does not fill the store with half typed secrets', async ({ page }) => {
  await page.goto('/safe-paste');
  await input(page).pressSequentially('password=Hunter2xyz!', { delay: 160 });
  await expect(output(page)).toContainText('[[PASSWORD_1]]');
  expect(await stored(page)).not.toContain('Hunter');
  await page.getByRole('button', { name: 'Restore' }).click();
  await page.getByRole('textbox', { name: "The AI's reply" }).fill('[[PASSWORD_1]]');
  await expect(page.getByRole('region', { name: 'With real values' })).toContainText(
    'Hunter2xyz!',
  );
});

test('a clicked word stays masked, and can be unticked and clicked again', async ({
  page,
}) => {
  await page.goto('/safe-paste');
  await input(page).fill('ask Priya today');
  await safe(page).getByTitle('Mask Priya').click();
  await expect(output(page)).toContainText('[[WORD_1]]');
  await input(page).press('End');
  await input(page).pressSequentially(' ok');
  await expect(output(page)).toContainText('[[WORD_1]] today ok');
  await safe(page).getByRole('checkbox').uncheck();
  await safe(page).getByTitle('Mask Priya').click();
  await expect(output(page)).toContainText('ask [[WORD_1]]');
});

test('clear and forget erase the real values', async ({ page }) => {
  await page.goto('/safe-paste');
  await input(page).fill(`key ${KEY}`);
  await copyButton(page).click();
  await expect.poll(() => stored(page)).toContain(KEY);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect.poll(() => stored(page)).not.toContain(KEY);
  await input(page).fill(`key ${OTHER}`);
  // Numbers already handed out are never used again.
  await expect(output(page)).toContainText('[[AWS_KEY_2]]');
  await copyButton(page).click();
  await page.getByRole('button', { name: 'Forget saved values' }).click();
  await expect.poll(() => stored(page)).not.toContain(OTHER);
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(1);
});

test('values are forgotten after an hour unused, even from another tool', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/safe-paste');
  await input(page).fill(`key ${KEY}`);
  await page.clock.runFor(500);
  await copyButton(page).click();
  await expect.poll(() => stored(page)).toContain(KEY);
  await page.goto('/clean-copy');
  await page.clock.fastForward('50:00');
  await page.reload();
  await page.clock.fastForward('15:00');
  await expect.poll(() => stored(page)).not.toContain(KEY);
});

test('sending text to a tool keeps its draft and forgets old choices', async ({
  page,
}) => {
  await page.goto('/safe-paste');
  await input(page).fill(`draft ${KEY}`);
  await safe(page).getByRole('checkbox').uncheck();
  await page
    .getByRole('navigation', { name: 'Tools' })
    .getByRole('link', { name: 'Clean Copy' })
    .click();
  await input(page).fill(`again ${KEY}`);
  await page
    .getByRole('region', { name: 'Result' })
    .getByRole('button', { name: /Send to/ })
    .click();
  await expect(output(page)).toContainText('[[AWS_KEY_');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(input(page)).toHaveValue(`draft ${KEY}`);
});

test('an empty clipboard leaves the box alone', async ({ page }) => {
  await page.goto('/safe-paste');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { read: async () => [], readText: async () => '' },
    });
  });
  await input(page).fill('keep me');
  await page.evaluate(() => {
    navigator.clipboard.read = async () => [
      { types: [], getType: async () => new Blob() } as unknown as ClipboardItem,
    ];
  });
  await page.getByRole('button', { name: 'Paste', exact: true }).click();
  await expect(page.locator('.toast')).toBeVisible();
  await expect(input(page)).toHaveValue('keep me');
});

test('the reply survives a look at the other tab, and clearing it can be undone', async ({
  page,
}) => {
  await page.goto('/safe-paste');
  await page.getByRole('button', { name: 'Restore' }).click();
  const reply = page.getByRole('textbox', { name: "The AI's reply" });
  await reply.fill('some reply');
  await page.getByRole('button', { name: 'Mask', exact: true }).click();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(reply).toHaveValue('some reply');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(reply).toHaveValue('some reply');
});

test('words can be masked with the keyboard', async ({ page }) => {
  await page.goto('/safe-paste');
  await input(page).fill('ask Priya today');
  await safe(page).getByTitle('Mask ask').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(output(page)).toContainText('ask [[WORD_1]] today');
  await expect(safe(page).locator('.word[tabindex="0"]')).toHaveCount(1);
});

test('the menu says when nothing matches', async ({ page }) => {
  await page.goto('/safe-paste');
  await expect(input(page)).toBeVisible();
  // The words are on the page before its code runs, so the first press can be too early.
  await expect(async () => {
    await page.keyboard.press('ControlOrMeta+k');
    await expect(page.getByRole('combobox')).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole('combobox').fill('zzz');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
});

test('copy stays on screen on a phone, from either tab, and clear of messages', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/safe-paste');
  await input(page).fill('mail ravi@acme.in');
  await expect(copyButton(page)).toBeInViewport({ ratio: 1 });
  await copyButton(page).click();
  const message = await page.locator('.toast').boundingBox();
  const button = await copyButton(page).boundingBox();
  expect(message && button && message.y + message.height <= button.y).toBe(true);
});
