import { test, expect } from '@playwright/test';

test('App loads and UI is visible', async ({ page }) => {
  await page.goto('http://localhost:3001', { waitUntil: 'networkidle', timeout: 30000 });
  const header = page.locator('text=Planner');
  await expect(header).toBeVisible({ timeout: 10000 });
  console.log('UI Header "Planner" is visible.');
});
