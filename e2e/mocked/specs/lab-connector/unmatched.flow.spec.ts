import { test, expect } from '@playwright/test';
import { seedLabConnectorSession } from '../../helpers/auth';

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 600 },
] as const) {
  test(`unmatched rows at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seedLabConnectorSession(page, 'az');
    await page.goto('/?scenario=unmatchedFlow');
    await page.locator('[data-menu="view"]').click();
    await page.locator('[data-menuitem="view.tab.unmatched"]').click();
    await expect(page.getByText(/avtomatik göndərilə bilməyən/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'ID daxil et' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Kod təyin et' })).toHaveCount(1);
    await expect(page.getByText('Lövhəyə köçürülüb')).toBeVisible();
    const overflow = await page.locator('.unmatched-table').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);
    await expect(page.getByText('unmatched.closeRowMenu')).toHaveCount(0);
    await expect(page.getByText('not_collected')).toHaveCount(0);
  });
}
