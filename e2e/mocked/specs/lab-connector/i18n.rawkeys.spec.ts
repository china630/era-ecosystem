import { test } from '@playwright/test';
import { seedLabConnectorSession } from '../../helpers/auth';
import { noRawI18nKeys, attachConsoleCapture, noConsoleErrors, screenshot } from '../../guards';
import az from '../../../../apps/era-lab-connector/frontend/src/i18n/az';
import ru from '../../../../apps/era-lab-connector/frontend/src/i18n/ru';
import en from '../../../../apps/era-lab-connector/frontend/src/i18n/en';

const dicts = {
  az: az as unknown as Record<string, string>,
  ru: ru as unknown as Record<string, string>,
  en: en as unknown as Record<string, string>,
};

for (const locale of ['az', 'ru', 'en'] as const) {
  test(`no raw i18n keys on shell (${locale})`, async ({ page }) => {
    const capture = attachConsoleCapture(page);
    await seedLabConnectorSession(page, locale);
    await page.goto(`/?scenario=rows5&lang=${locale}`);
    await page.waitForTimeout(500);
    await noRawI18nKeys(page, dicts);
    await screenshot(page, `shell-${locale}`, 'lab-connector', locale);
    await noConsoleErrors(page, capture);
  });
}
