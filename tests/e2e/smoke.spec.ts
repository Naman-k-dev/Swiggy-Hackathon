import { test, expect } from '@playwright/test';

test('local application loads successfully', async ({ page }) => {
  const response = await page.goto('/');

  expect(response).not.toBeNull();
  expect(response!.status()).toBeLessThan(500);
  await expect(page.locator('body')).not.toBeEmpty();
});
