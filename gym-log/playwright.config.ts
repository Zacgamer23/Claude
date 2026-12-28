import { defineConfig, devices } from '@playwright/test';

// Emulates iPhone screens in Chromium. It is not a substitute for Safari on a real iPhone.
const { defaultBrowserType: _webkit, ...iphone } = devices['iPhone 14'];

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 20_000,
  expect: { timeout: 4_000 },
  reporter: 'list',
  use: { ...iphone, browserName: 'chromium', timezoneId: 'Europe/Madrid' },
});
