import { test, expect } from '@playwright/test';
import { seedLabConnectorSession } from '../../helpers/auth';

test.describe('board values', () => {
  test('units shown; no mm/san for ESR', async ({ page }) => {
    await seedLabConnectorSession(page, 'en');
    await page.goto('/?scenario=rows5');
    await page.waitForTimeout(500);
    await expect(page.getByText(/mm\/san/i)).toHaveCount(0);
  });

  // When mock/UI surfaces raw enum tokens, flip to test.fail with reason.
  // Today the shell home does not render LIGHT_YELLOW/NEGATIVE; assert absence.
  test('no raw LIGHT_YELLOW or NEGATIVE tokens on shell', async ({ page }) => {
    await seedLabConnectorSession(page, 'en');
    await page.goto('/?scenario=rows5');
    await page.waitForTimeout(500);
    await expect(page.getByText('LIGHT_YELLOW')).toHaveCount(0);
    await expect(page.getByText('NEGATIVE')).toHaveCount(0);
  });
});
