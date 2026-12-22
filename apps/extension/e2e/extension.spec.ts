import {
  type BrowserContext,
  test as base,
  chromium,
  expect,
  type Page,
} from '@playwright/test';
import { fakes } from '../../../packages/engine/test/fakes.ts';

const built = new URL('../dist/chrome', import.meta.url).pathname;
const SITES = ['chatgpt.com', 'claude.ai', 'gemini.google.com'];

// Stand-ins for the real sites: the same kinds of box, none of their code.
const EDITORS: Record<string, string> = {
  'chatgpt.com':
    '<div id="prompt-textarea" contenteditable="true" aria-label="box"></div>',
  'claude.ai':
    '<div contenteditable="true" aria-label="box"></div><div class="font-claude-response" id="reply"></div>',
  'gemini.google.com': '<textarea aria-label="box"></textarea>',
};

const test = base.extend<{ context: BrowserContext; id: string }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names from this.
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${built}`, `--load-extension=${built}`],
    });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await context.route('https://**', (route) => {
      const host = new URL(route.request().url()).hostname;
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><title>${host}</title>${EDITORS[host] ?? ''}`,
      });
    });
    await use(context);
    await context.close();
  },
  id: async ({ context }, use) => {
    const worker =
      context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await use(new URL(worker.url()).hostname);
  },
});

const box = (page: Page) => page.locator('[aria-label="box"]');
const content = (page: Page) =>
  box(page).evaluate((el) =>
    el instanceof HTMLTextAreaElement ? el.value : (el as HTMLElement).innerText,
  );
const panel = (page: Page) => page.locator('carrylet-panel');

async function open(context: BrowserContext, host: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`https://${host}/`);
  return page;
}

async function paste(page: Page, text: string): Promise<void> {
  await box(page).fill('');
  await page.evaluate((value) => navigator.clipboard.writeText(value), text);
  await box(page).focus();
  await page.keyboard.press('ControlOrMeta+v');
}

const secrets = Object.values(fakes);
const clean = [
  'How do I centre a div?',
  'const total = items.reduce((a, b) => a + b, 0);',
  'The meeting is on Friday at 3.',
  'SELECT name FROM users WHERE id = 42;',
  'npm install && npm test',
];

for (const host of SITES) {
  test(`${host}: 50 pastes, every secret stopped and clean text untouched`, async ({
    context,
    id,
  }) => {
    expect(id).toBeTruthy();
    const page = await open(context, host);
    for (let i = 0; i < 25; i++) {
      const plain = `${clean[i % clean.length]} (${i})`;
      await paste(page, plain);
      await expect.poll(() => content(page)).toContain(plain);
      await expect(panel(page)).toHaveCount(0);

      const secret = secrets[i % secrets.length] as string;
      await paste(page, `Please check this: ${secret}`);
      await expect(panel(page)).toHaveCount(1);
      // Nothing is in the box while the question is open.
      expect(await content(page)).not.toContain(secret.slice(-12));
      await page.keyboard.press('Enter');
      await expect.poll(() => content(page)).toContain('[[');
      expect(await content(page)).not.toContain(secret.slice(-12));
      // The extension reads the box back shortly after typing; no person clears it sooner.
      await page.waitForTimeout(200);
    }
  });
}

test('cancel pastes nothing, and "as is" pastes the original', async ({ context }) => {
  const page = await open(context, 'gemini.google.com');
  await paste(page, `key ${fakes.aws}`);
  await expect(panel(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  expect(await content(page)).toBe('');
  await paste(page, `key ${fakes.aws}`);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect.poll(() => content(page)).toContain(fakes.aws);
});

test('auto mode masks without asking, and is off until chosen', async ({
  context,
  id,
}) => {
  const page = await open(context, 'gemini.google.com');
  await paste(page, `key ${fakes.aws}`);
  await expect(panel(page)).toHaveCount(1);
  expect(await content(page)).toBe('');
  await page.keyboard.press('Escape');

  const options = await context.newPage();
  await options.goto(`chrome-extension://${id}/options.html`);
  await options.getByRole('switch', { name: 'Mask without asking' }).click();
  await page.bringToFront();
  await paste(page, `key ${fakes.aws}`);
  await expect.poll(() => content(page)).toContain('[[');
  expect(await content(page)).not.toContain(fakes.aws.slice(-12));
});

test('a page script cannot answer the question for the person', async ({ context }) => {
  const page = await open(context, 'gemini.google.com');
  await paste(page, `key ${fakes.aws}`);
  await expect(panel(page)).toHaveCount(1);
  expect(
    await page.evaluate(() => document.querySelector('carrylet-panel')?.shadowRoot),
  ).toBeNull();
  await page.evaluate(() =>
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  );
  await expect(panel(page)).toHaveCount(1);
});

test('the popup puts real values back into a reply, and pausing stops the checks', async ({
  context,
  id,
}) => {
  const page = await open(context, 'claude.ai');
  await paste(page, `my key is ${fakes.aws}`);
  await page.keyboard.press('Enter');
  await expect.poll(() => content(page)).toContain('[[');
  const standIn = /\[\[[A-Z0-9_]+\]\]/.exec(await content(page))?.[0] ?? '';

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await expect(popup.getByText('Masked this session: 1')).toBeVisible();
  await popup.getByRole('textbox').fill(`Use ${standIn} here`);
  await popup.getByRole('button', { name: 'Put real values back' }).click();
  await expect(popup.getByRole('textbox')).toHaveValue(`Use ${fakes.aws} here`);

  const options = await context.newPage();
  await options.goto(`chrome-extension://${id}/options.html`);
  await options.getByRole('textbox', { name: /Words to always hide/ }).fill('Bluebird');
  await page.bringToFront();
  await paste(page, 'the Bluebird plan');
  await expect(panel(page)).toHaveCount(1);
  await page.keyboard.press('Escape');

  await options.evaluate(async () => {
    const { settings } = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({
      settings: { ...(settings as object), paused: ['claude.ai'] },
    });
  });
  await page.bringToFront();
  await paste(page, `again ${fakes.aws}`);
  await expect.poll(() => content(page)).toContain(fakes.aws);
});

test('keeps real values out of the page and out of lasting storage', async ({
  context,
  id,
}) => {
  const page = await open(context, 'chatgpt.com');
  await paste(page, `my key is ${fakes.aws}`);
  await page.keyboard.press('Enter');
  await expect.poll(() => content(page)).toContain('[[');
  const own = await context.newPage();
  await own.goto(`chrome-extension://${id}/options.html`);
  const lasting = await own.evaluate(async () =>
    JSON.stringify(await chrome.storage.local.get()),
  );
  expect(lasting).not.toContain(fakes.aws);
  expect(await page.content()).not.toContain(fakes.aws);
});

test('the right-click command copies the selection for the place chosen', async ({
  context,
}) => {
  const page = await open(context, 'chatgpt.com');
  await page.setContent('<p><b>Big</b> news</p>');
  await page.locator('p').selectText();
  const [worker] = context.serviceWorkers();
  // Menus cannot be clicked from a test, so the browser's own event is raised.
  await worker?.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://chatgpt.com/*' });
    const clicked = chrome.contextMenus.onClicked as unknown as {
      dispatch: (...args: unknown[]) => void;
    };
    clicked.dispatch(
      { menuItemId: 'whatsapp', frameId: 0, selectionText: 'Big news' },
      tab,
    );
  });
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('*Big* news');
});

test('leaves a password box alone', async ({ context }) => {
  const page = await open(context, 'chatgpt.com');
  await page.setContent('<input type="password" aria-label="box">');
  await paste(page, fakes.aws);
  await expect(box(page)).toHaveValue(fakes.aws);
  await expect(panel(page)).toHaveCount(0);
});

test('the popup offers site controls on a chat site, and keeps them after resuming', async ({
  context,
  id,
}) => {
  await open(context, 'claude.ai');
  const popup = await context.newPage();
  // A popup opened as a tab would see itself, so it is pointed at the chat tab.
  await popup.addInitScript(() => {
    const query = chrome.tabs.query.bind(chrome.tabs);
    chrome.tabs.query = (async () => {
      const [tab] = await query({ url: 'https://claude.ai/*' });
      return [{ ...tab, url: 'https://claude.ai/' }];
    }) as typeof chrome.tabs.query;
  });
  await popup.goto(`chrome-extension://${id}/popup.html`);
  const checked = popup.getByText('Pastes are checked on this page.');
  await expect(checked).toBeVisible();
  await popup.getByRole('button', { name: 'Pause on this site' }).click();
  await expect(popup.getByText('Not protected on this page.')).toBeVisible();
  await popup.getByRole('button', { name: 'Turn back on for this site' }).click();
  await expect(checked).toBeVisible();
  await expect(
    popup.getByRole('button', { name: 'Copy the latest reply with real values' }),
  ).toBeVisible();
});
