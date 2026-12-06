import type { Page } from '@playwright/test';

/** Seed a login-free session for mocked runs. No real credentials. */
export async function seedLabConnectorSession(page: Page, locale = 'en') {
  await page.addInitScript((loc) => {
    try {
      // Do not overwrite era.lis.lang on reload — SetLanguage persist tests depend on it.
      if (!localStorage.getItem('era.lis.lang')) {
        localStorage.setItem('era.lis.lang', loc);
      }
      if (!localStorage.getItem('era.lab.locale')) {
        localStorage.setItem('era.lab.locale', loc);
      }
      localStorage.setItem('era.lab.mockSession', '1');
    } catch {
      /* ignore */
    }
  }, locale);
}

export async function seedClinicSession(page: Page, locale = 'en') {
  await page.context().addCookies([
    { name: 'NEXT_LOCALE', value: locale, domain: '127.0.0.1', path: '/' },
    { name: 'era_clinic_session', value: 'mock-session', domain: '127.0.0.1', path: '/' },
  ]);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('era.clinic.mockSession', '1');
    } catch {
      /* ignore */
    }
  });
}
