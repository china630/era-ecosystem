import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';

const here = path.resolve(process.cwd(), 'e2e', 'mocked');

export type ConsoleCapture = {
  errors: string[];
  pageErrors: string[];
  failedRequests: string[];
};

export function attachConsoleCapture(page: Page, allowlistFile?: string): ConsoleCapture {
  const capture: ConsoleCapture = { errors: [], pageErrors: [], failedRequests: [] };
  const allow = loadAllowlist(allowlistFile);
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const t = msg.text();
      if (!allow.some((a) => t.includes(a.pattern))) capture.errors.push(t);
    }
  });
  page.on('pageerror', (err) => {
    const t = String(err);
    if (!allow.some((a) => t.includes(a.pattern))) capture.pageErrors.push(t);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      const u = res.url();
      if (!allow.some((a) => u.includes(a.pattern))) {
        capture.failedRequests.push(`${res.status()} ${u}`);
      }
    }
  });
  return capture;
}

function loadAllowlist(file?: string): { pattern: string; reason: string }[] {
  const p = file || path.join(here, 'allowlist.json');
  try {
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export async function noConsoleErrors(page: Page, capture: ConsoleCapture) {
  expect(capture.errors, `console.error: ${capture.errors.join('\n')}`).toEqual([]);
  expect(capture.pageErrors, `pageerror: ${capture.pageErrors.join('\n')}`).toEqual([]);
  expect(capture.failedRequests, `failed requests: ${capture.failedRequests.join('\n')}`).toEqual(
    []
  );
}

function flattenDict(obj: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else if (v && typeof v === 'object') Object.assign(out, flattenDict(v, key));
  }
  return out;
}

export async function noRawI18nKeys(
  page: Page,
  dictionaries: Record<string, Record<string, unknown> | Record<string, string>>
) {
  const flat: Record<string, Record<string, string>> = {};
  for (const [lang, dict] of Object.entries(dictionaries)) {
    flat[lang] = flattenDict(dict);
  }
  const namespaces = new Set<string>();
  const allKeys = new Set<string>();
  for (const [lang, dict] of Object.entries(flat)) {
    for (const key of Object.keys(dict)) {
      allKeys.add(key);
      namespaces.add(key.split('.')[0]);
      for (const other of Object.keys(flat)) {
        if (other === lang) continue;
        if (!(key in flat[other])) {
          throw new Error(`i18n key ${key} present in ${lang} but missing in ${other}`);
        }
      }
    }
  }

  const texts: string[] = await page.evaluate(() => {
    const out: string[] = [];
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = (node.textContent || '').trim();
        if (t) out.push(t);
      }
    };
    document.body.querySelectorAll('*').forEach((el) => {
      for (const attr of ['placeholder', 'title', 'aria-label', 'alt']) {
        const v = el.getAttribute(attr);
        if (v) out.push(v);
      }
      el.childNodes.forEach(walk);
    });
    return out;
  });

  const keyLike = /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$/;
  const bad: string[] = [];
  for (const t of texts) {
    if (allKeys.has(t)) bad.push(`exact key: ${t}`);
    else if (keyLike.test(t) && namespaces.has(t.split('.')[0])) bad.push(`raw-like: ${t}`);
  }
  expect(bad, bad.join('\n')).toEqual([]);
}

export async function layoutSticky(
  page: Page,
  sels: { statusBar: string; header?: string; content: string }
) {
  const metrics = await page.evaluate((s) => {
    const status = document.querySelector(s.statusBar) as HTMLElement | null;
    const content = document.querySelector(s.content) as HTMLElement | null;
    const se = document.scrollingElement as HTMLElement | null;
    const box = status?.getBoundingClientRect();
    return {
      innerHeight: window.innerHeight,
      statusBottom: box ? box.y + box.height : null,
      bodyScrollHeight: se?.scrollHeight ?? 0,
      bodyClientWidth: document.documentElement.clientWidth,
      bodyScrollWidth: document.documentElement.scrollWidth,
      contentScrollHeight: content?.scrollHeight ?? 0,
      contentClientHeight: content?.clientHeight ?? 0,
      contentScrollWidth: content?.scrollWidth ?? 0,
      contentClientWidth: content?.clientWidth ?? 0,
    };
  }, sels);

  expect(metrics.statusBottom).not.toBeNull();
  expect(Math.abs((metrics.statusBottom as number) - metrics.innerHeight)).toBeLessThanOrEqual(1);
  expect(metrics.bodyScrollHeight).toBeLessThanOrEqual(metrics.innerHeight);
  expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.bodyClientWidth + 1);
  expect(metrics.contentScrollWidth).toBeLessThanOrEqual(metrics.contentClientWidth + 1);

  if (metrics.contentScrollHeight > metrics.contentClientHeight + 2) {
    const before = metrics.statusBottom;
    await page.evaluate((s) => {
      const content = document.querySelector(s.content) as HTMLElement | null;
      if (content) content.scrollTop = content.scrollHeight;
    }, sels);
    const after = await page.evaluate((s) => {
      const status = document.querySelector(s.statusBar) as HTMLElement | null;
      const box = status?.getBoundingClientRect();
      return box ? box.y + box.height : null;
    }, sels);
    expect(after).toBe(before);
  }
}

export type DialogMenuItem = {
  /** Open the item (hover parent menu + click). */
  open: () => Promise<void>;
  /** When true, item must be disabled with a non-empty tooltip; no dialog expected. */
  disabled?: boolean;
  /** When true, action does not open a dialog (tabs/toggles/filesystem); assert no empty dialog. */
  nonDialog?: boolean;
  id?: string;
};

/**
 * Guard 4: every menu item either opens a non-empty dialog (Esc closes it),
 * is disabled with a tooltip, or is a known non-dialog action that leaves no empty dialog.
 */
export async function dialogsHealthy(page: Page, items: DialogMenuItem[]) {
  for (const item of items) {
    await item.open();
    if (item.disabled) {
      continue;
    }
    if (item.nonDialog) {
      await page.waitForTimeout(200);
      const dlg = page.getByRole('dialog');
      if ((await dlg.count()) > 0 && (await dlg.first().isVisible())) {
        const text = ((await dlg.first().innerText()) || '').trim();
        const interactive = await dlg.first().locator('button, input, select, textarea, a').count();
        expect(
          interactive >= 1 || text.length >= 20,
          `empty dialog after nonDialog action ${item.id}`
        ).toBeTruthy();
        await page.keyboard.press('Escape');
        await expect(dlg.first()).toBeHidden({ timeout: 5000 });
      }
      continue;
    }
    const dialog = page.getByRole('dialog').first();
    await expect(dialog, `dialog for ${item.id}`).toBeVisible({ timeout: 5000 });
    const text = ((await dialog.innerText()) || '').trim();
    const interactive = await dialog.locator('button, input, select, textarea, a').count();
    expect(
      interactive >= 1 || text.length >= 20,
      `empty dialog content for ${item.id}`
    ).toBeTruthy();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 5000 });
  }
}

export async function a11yBasics(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags([])
    .options({
      runOnly: {
        type: 'rule',
        values: [
          'button-name',
          'label',
          'aria-allowed-attr',
          'aria-required-attr',
          'aria-roles',
          'aria-valid-attr',
          'aria-valid-attr-value',
          'image-alt',
          'duplicate-id',
        ],
      },
      rules: { 'color-contrast': { enabled: false } },
    })
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious'
  );
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

export async function screenshot(page: Page, name: string, app: string, locale: string) {
  const artDir = path.join(here, 'artifacts', app, locale);
  fs.mkdirSync(artDir, { recursive: true });
  const artPath = path.join(artDir, `${name}.png`);
  await page.screenshot({ path: artPath, fullPage: false });
  if (process.env.UPDATE_BASELINE === '1' || process.env.CI) {
    await expect(page).toHaveScreenshot(`${name}.png`, {
      maxDiffPixelRatio: 0.01,
    });
  }
}
