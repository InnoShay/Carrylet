import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:8787';

export default defineConfig({
  testDir: 'apps/web/e2e',
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: url },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
  // The Worker serves the built site, so headers and error pages are the real ones.
  webServer: {
    command: 'pnpm --filter @carrylet/worker run serve',
    url,
    reuseExistingServer: !process.env.CI,
  },
});
