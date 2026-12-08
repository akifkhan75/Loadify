import { test, expect } from '@playwright/test';

test.describe('business portal smoke', () => {
  test('home responds', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();
  });
});
