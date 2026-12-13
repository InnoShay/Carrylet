import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('shows the page without errors or requests to other sites', async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  const elsewhere: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) => {
    const address = request.url();
    if (!address.startsWith(`${baseURL}/`) && !address.startsWith('data:')) {
      elsewhere.push(address);
    }
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Carrylet' })).toBeVisible();

  expect(errors).toEqual([]);
  expect(elsewhere).toEqual([]);
});

test('passes the automatic accessibility checks', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test('fits a 360 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expect(page.getByRole('heading')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('sends the security headers', async ({ request }) => {
  const headers = (await request.get('/')).headers();
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
});

test('answers the health check and shows a page for unknown paths', async ({
  page,
  request,
}) => {
  expect(await (await request.get('/api/v1/health')).json()).toEqual({ ok: true });

  const missing = await page.goto('/nothing-here');
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});
