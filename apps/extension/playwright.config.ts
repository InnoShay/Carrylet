import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  // One browser with the extension in it at a time.
  workers: 1,
  timeout: 120_000,
  outputDir: '../../test-results/extension',
  reporter: 'list',
});
