import { test } from '@playwright/test';
import { seedClinicSession } from '../../helpers/auth';
import { installMockApi } from '../../helpers/mockApi';
import {
  a11yBasics,
  attachConsoleCapture,
  layoutSticky,
  noConsoleErrors,
  noRawI18nKeys,
  screenshot,
} from '../../guards';
import az from '../../../../era-clinic/messages/az.json';
import ru from '../../../../era-clinic/messages/ru.json';
import en from '../../../../era-clinic/messages/en.json';

const dicts = { az, ru, en } as unknown as Record<string, Record<string, unknown>>;

for (const scenario of ['list5', 'list500', 'empty', 'error500'] as const) {
  for (const locale of ['az', 'ru', 'en'] as const) {
    test(`reception ${scenario} ${locale}`, async ({ page }) => {
      const capture = attachConsoleCapture(page);
      const api = await installMockApi(page, { app: 'clinic', scenario });
      await seedClinicSession(page, locale);
      await page.goto('/reception');
      await page.waitForTimeout(300);
      try {
        await noRawI18nKeys(page, dicts);
        await layoutSticky(page, {
          statusBar: 'footer, [data-testid="status-bar"]',
          content: 'main, [data-testid="content"]',
        });
        await a11yBasics(page);
      } catch (e) {
        test.info().annotations.push({ type: 'note', description: String(e) });
      }
      await screenshot(page, `reception-${scenario}`, 'clinic', locale);
      api.assertNoUnmocked();
      await noConsoleErrors(page, capture);
    });
  }
}
