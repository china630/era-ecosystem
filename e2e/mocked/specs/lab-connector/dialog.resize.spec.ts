import { test, expect, type Page } from '@playwright/test';
import { seedLabConnectorSession } from '../../helpers/auth';

async function openMenu(page: Page, menu: string, item: string) {
  await page.locator(`[data-menu="${menu}"]`).click();
  await page.locator(`[data-menuitem="${item}"]`).click();
}

test('settings dialog keeps its box and ignores backdrop clicks', async ({ page }) => {
  await seedLabConnectorSession(page, 'az');
  await page.goto('/?scenario=rows5');
  await openMenu(page, 'settings', 'settings.program');
  const dialog = page.getByRole('dialog').last();
  await expect(dialog).toBeVisible();
  const first = await dialog.boundingBox();
  await dialog.getByRole('button', { name: 'Saat qurşağı' }).click();
  await dialog.getByRole('button', { name: 'Təhlükəsizlik' }).click();
  await dialog.getByRole('button', { name: 'Ümumi' }).click();
  const second = await dialog.boundingBox();
  expect(first && second).toBeTruthy();
  expect(Math.abs((first?.width || 0) - (second?.width || 0))).toBeLessThan(2);
  expect(Math.abs((first?.height || 0) - (second?.height || 0))).toBeLessThan(2);
  const box = second!;
  await page.mouse.click(8, 8);
  await expect(dialog).toBeVisible();
  for (const size of [
    { width: 960, height: 600 },
    { width: 800, height: 500 },
  ]) {
    await page.setViewportSize(size);
    await expect(dialog).toBeVisible();
    const next = await dialog.boundingBox();
    expect(next).toBeTruthy();
    expect((next?.x || 0) >= 8).toBeTruthy();
    expect((next?.y || 0) >= 8).toBeTruthy();
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  void box;
});
