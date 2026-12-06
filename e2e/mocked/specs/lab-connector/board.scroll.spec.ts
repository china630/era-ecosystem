import { test, expect } from '@playwright/test';
import { seedLabConnectorSession } from '../../helpers/auth';

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 600 },
] as const) {
  test(`independent board scroll at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seedLabConnectorSession(page, 'az');
    await page.goto('/?scenario=scroll');
    await page.getByRole('row', { name: /Patient 1\b/ }).click();
    const left = page.locator('.patient-board-split__pane-left');
    const right = page.locator('.patient-board-split__pane-right');
    await expect(left).toBeVisible();
    await expect(right).toBeVisible();
    await left.evaluate((el) => {
      el.scrollTop = 240;
    });
    await right.evaluate((el) => {
      el.scrollTop = 180;
    });
    await left.evaluate((el) => {
      el.scrollTop = 400;
    });
    expect(await right.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
    await right.evaluate((el) => {
      el.scrollTop = 30;
    });
    expect(await left.evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
    expect(await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)).toBe(0);
    const head = page.locator('.board-list-table thead th').first();
    const box = await head.boundingBox();
    const pane = await left.boundingBox();
    expect(box && pane ? box.y - pane.y : 99).toBeLessThan(8);
  });
}
