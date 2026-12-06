import type { Page } from '@playwright/test';

function requireCred(name: string, ...keys: string[]): string {
  for (const key of keys) {
    const v = process.env[key];
    if (v && v.trim()) return v.trim();
  }
  throw new Error(
    `${name} missing: set one of ${keys.join(', ')} (CI secrets only; no demo fallbacks in source)`
  );
}

export const DEFAULT_LOGIN = () =>
  requireCred('hotel login', 'PLAYWRIGHT_LOGIN', 'ECOSYSTEM_DEMO_LOGIN');
export const DEFAULT_PASSWORD = () =>
  requireCred('hotel password', 'PLAYWRIGHT_PASSWORD', 'ECOSYSTEM_DEMO_PASSWORD');
export const CLINIC_LOGIN = () =>
  requireCred('clinic login', 'PLAYWRIGHT_CLINIC_LOGIN', 'ECOSYSTEM_DEMO_LOGIN');
export const CLINIC_PASSWORD = () =>
  requireCred('clinic password', 'PLAYWRIGHT_CLINIC_PASSWORD', 'ECOSYSTEM_DEMO_PASSWORD');

export async function loginHotelPms(
  page: Page,
  login = DEFAULT_LOGIN(),
  password = DEFAULT_PASSWORD()
) {
  await page.context().addCookies([{ name: 'NEXT_LOCALE', value: 'en', domain: '127.0.0.1', path: '/' }]);
  await page.goto('/login');
  await page.getByRole('textbox', { name: /username|email|phone|login|istifadəçi|логин/i }).fill(login);
  await page.getByRole('textbox', { name: /^password$|şifrə|пароль/i }).fill(password);
  await page.getByRole('button', { name: /sign in|daxil|войти/i }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30000 });
}

export async function loginClinic(
  page: Page,
  login = CLINIC_LOGIN(),
  password = CLINIC_PASSWORD()
) {
  await page.context().addCookies([{ name: 'NEXT_LOCALE', value: 'en', domain: '127.0.0.1', path: '/' }]);
  await page.goto('/login');
  await page.getByRole('textbox', { name: /username|email|phone|login|istifadəçi|логин/i }).fill(login);
  await page.getByRole('textbox', { name: /^password$|şifrə|пароль/i }).fill(password);
  await page.getByRole('button', { name: /sign in|daxil|войти/i }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30000 });
}
