import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:8787';

export default defineConfig({
  testDir: 'apps/web/e2e',
  forbidOnly: Boolean(process.env.CI),
  // Three browsers at once load the machine, and starting the engine's thread can then
  // take several seconds. A lost reply still fails; a slow one does not.
  expect: { timeout: 15_000 },
  use: { baseURL: url },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
  // The Worker serves the built site, so headers and error pages are the real ones.
  webServer: {
    command: 'pnpm build && pnpm --filter @carrylet/worker run serve',
    url,
    // A server already on this port could be serving an old build.
    reuseExistingServer: false,
  },
});
