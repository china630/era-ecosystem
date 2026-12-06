import { test, expect } from '@playwright/test';
import { seedLabConnectorSession } from '../../helpers/auth';

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 600 },
] as const) {
  test.describe(`send all ${viewport.width}`, () => {
    test.use({ viewport });

    test('sends ready panels until partial is confirmed', async ({ page }) => {
      await seedLabConnectorSession(page, 'az');
      await page.goto('/?scenario=panels4');
      await page.getByRole('row', { name: /Patient 1/i }).click();
      const sendAll = page.getByRole('button', { name: 'Hamısını göndər' });
      await expect(sendAll).toBeVisible();
      await sendAll.click();
      await expect(page.getByText('Qan ÜMA').first()).toBeVisible();
      await expect(page.getByText('Qan biokimya').first()).toBeVisible();
      await page.getByRole('button', { name: 'Göndər' }).last().click();
      const first = await page.evaluate(() => (window as unknown as { __eraSends?: Array<{ allowPartial?: boolean; items?: Array<{ labOrderItemId?: string }> }> }).__eraSends?.at(-1));
      expect(first?.allowPartial).toBe(false);
      expect((first?.items || []).map((it) => it.labOrderItemId)).not.toContain('b');
    });

    test('old server disables send and does not show Gözləyir', async ({ page }) => {
      await seedLabConnectorSession(page, 'az');
      await page.goto('/?scenario=oldServer');
      await page.getByRole('row', { name: /Patient 1/i }).click();
      await expect(page.getByText(/panel göndərişi/)).toBeVisible();
      await expect(page.getByText('Gözləyir')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Hamısını göndər' })).toBeDisabled();
    });

    test('409 asks before a partial resend', async ({ page }) => {
      await seedLabConnectorSession(page, 'az');
      await page.goto('/?scenario=send409');
      await page.getByRole('row', { name: /Patient 1/i }).click();
      await page.getByRole('button', { name: 'Hamısını göndər' }).click();
      await page.getByRole('button', { name: 'Göndər' }).last().click();
      await expect(page.getByText(/Panel tam deyil/)).toBeVisible();
      await page.getByRole('button', { name: 'Göndər' }).last().click();
      const sends = await page.evaluate(() => (window as unknown as { __eraSends?: Array<{ allowPartial?: boolean }> }).__eraSends || []);
      expect(sends.at(-1)?.allowPartial).toBe(true);
    });
  });
}
