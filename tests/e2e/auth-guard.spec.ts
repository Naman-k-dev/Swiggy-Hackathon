import { test, expect } from '@playwright/test';

const protectedRoutes = [
  '/dashboard',
  '/profile',
  '/circles',
];

for (const route of protectedRoutes) {
  test(`guest cannot remain on ${route}`, async ({ page }) => {
    await page.goto(route);

    await expect(page).toHaveURL(/\/auth(?:\?|$)/, {
      timeout: 10000,
    });
  });
}

test('guest cannot remain on a circle detail page', async ({ page }) => {
  await page.goto('/circles/security-test-circle');

  await expect(page).toHaveURL(/\/auth(?:\?|$)/, {
    timeout: 10000,
  });
});
