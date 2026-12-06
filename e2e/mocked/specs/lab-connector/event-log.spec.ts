import { test, expect } from '@playwright/test';
import { seedLabConnectorSession } from '../../helpers/auth';
import {
  attachConsoleCapture,
  noConsoleErrors,
  noRawI18nKeys,
  screenshot,
} from '../../guards';
import az from '../../../../apps/era-lab-connector/frontend/src/i18n/az';
import ru from '../../../../apps/era-lab-connector/frontend/src/i18n/ru';
import en from '../../../../apps/era-lab-connector/frontend/src/i18n/en';

const dicts = {
  az: az as unknown as Record<string, string>,
  ru: ru as unknown as Record<string, string>,
  en: en as unknown as Record<string, string>,
};

async function openEventLog(page: import('@playwright/test').Page) {
  await page.locator('[data-menu="tools"]').hover();
  await page.waitForTimeout(120);
  await page.locator('[data-menuitem="tools.eventLog"]').click();
  const dialog = page.getByRole('dialog').first();
  await expect(dialog).toBeVisible({ timeout: 5000 });
  return dialog;
}

test.describe('Hadisə jurnalı (event log)', () => {
  test('Cari vəziyyət above history, ×N dedup, no raw i18n keys (az)', async ({ page }) => {
    const capture = attachConsoleCapture(page);
    await seedLabConnectorSession(page, 'az');
    await page.goto('/?scenario=journal');
    await page.waitForSelector('.shell-menubar', { timeout: 15000 });

    const dialog = await openEventLog(page);
    const text = (await dialog.innerText()) || '';

    expect(text).toContain('Cari vəziyyət');
    expect(text).toMatch(/×\s*3|×3/);
    expect(text).not.toMatch(/journal\.currentStatus|journal\.kind\./);

    const currentIdx = text.indexOf('Cari vəziyyət');
    const historyMarker = text.indexOf('Vaxt');
    expect(currentIdx).toBeGreaterThanOrEqual(0);
    expect(historyMarker).toBeGreaterThan(currentIdx);

    await noRawI18nKeys(page, dicts);
    await screenshot(page, 'event-log-az', 'lab-connector', 'az');
    await noConsoleErrors(page, capture);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 5000 });
  });

  test('parses {journal,currentStatus} shape in en', async ({ page }) => {
    await seedLabConnectorSession(page, 'en');
    await page.goto('/?scenario=journal');
    await page.waitForSelector('.shell-menubar', { timeout: 15000 });
    const dialog = await openEventLog(page);
    await expect(dialog.getByText('Current status')).toBeVisible();
    await expect(dialog.getByText(/×3/)).toBeVisible();
    await expect(dialog.getByText(/Heartbeat failed/i)).toBeVisible();
    await expect(dialog.getByText(/Device error/i)).toBeVisible();
  });
});
