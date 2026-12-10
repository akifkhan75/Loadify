import { defineConfig, devices } from '@playwright/test';

/**
 * Smoke e2e harness for the business portal (Wave F).
 * Install with: pnpm --filter web add -D @playwright/test
 * Run with: pnpm --filter web exec playwright test
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3001',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
