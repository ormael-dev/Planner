import { test, expect } from '@playwright/test';

test.describe('Planner App Full Regression', () => {

  test('Course Registration and UI Visibility', async ({ page }) => {
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

    // 1. Open Manage Courses Modal
    await page.click('text=Manage courses');

    // 2. Fill out Course Form
    await page.fill('placeholder="Course title (e.g. Operating Systems)"', 'Playwright Test Course');
    await page.fill('placeholder="Code (e.g. CS 301)"', 'TEST101');
    await page.fill('placeholder="Teacher (e.g. Dr. Vance)"', 'Dr. Robot');

    // 3. Save Course
    await page.click('text=Create course');

    // 4. Verify course appears in the list
    const courseItem = page.locator('text=Playwright Test Course');
    await expect(courseItem).toBeVisible({ timeout: 5000 });
    console.log('✅ Course registered and visible in UI.');
  });

  test('Theme Switching (Dark to Light)', async ({ page }) => {
    await page.goto('http://localhost:3000');

    // 1. Go to More screen
    await page.click('text=More');

    // 2. Set theme to Light
    // Looking for the theme toggle logic in MoreScreen
    const lightOption = page.locator('text=light');
    await lightOption.click();

    // 3. Verify 'dark' class is removed from html
    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    expect(isDark).toBe(false);
    console.log('✅ Theme switched to Light successfully.');
  });

  test('Data Persistence on Reload', async ({ page }) => {
    await page.goto('http://localhost:3000');

    // 1. Add a course
    await page.click('text=Manage courses');
    await page.fill('placeholder="Course title (e.g. Operating Systems)"', 'Persistence Test');
    await page.click('text=Create course');

    // 2. Reload page
    await page.reload();

    // 3. Check if course is still there
    await page.click('text=Manage courses');
    const courseItem = page.locator('text=Persistence Test');
    await expect(courseItem).toBeVisible({ timeout: 5000 });
    console.log('✅ Data persists after page reload.');
  });
});
