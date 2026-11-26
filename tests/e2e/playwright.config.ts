import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against the running Docker stack (docker compose up). Two browser engines
 * (Chromium + Firefox/Gecko) = ISO 25010 §6.3 compatibility evidence.
 */
export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: '../../reports/e2e/html', open: 'never' }],
    ['junit', { outputFile: '../../reports/e2e/e2e-junit.xml' }],
  ],
  outputDir: '../../reports/e2e/artifacts',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:8080',
    locale: 'fr-FR',
    timezoneId: 'Africa/Tunis',
    screenshot: 'on',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
