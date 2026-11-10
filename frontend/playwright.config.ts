import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', workers: 1, fullyParallel: false,
  timeout: 30000, expect: { timeout: 10000 }, reporter: 'list',
  use: { baseURL: 'https://localhost', ignoreHTTPSErrors: true, channel: 'chrome', headless: true },
});
