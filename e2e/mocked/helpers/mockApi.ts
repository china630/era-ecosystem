import type { Page, Route } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd(), 'e2e', 'mocked');

export type MockApiHandle = {
  unmocked: { method: string; url: string }[];
  assertNoUnmocked: () => void;
};

function fixturePath(app: string, scenario: string, urlPath: string): string | null {
  const safe = urlPath.replace(/[^\w/-]+/g, '_').replace(/^\/+/, '') || 'root';
  const candidates = [
    path.join(root, 'fixtures', app, scenario, `${safe}.json`),
    path.join(root, 'fixtures', app, scenario, 'default.json'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export async function installMockApi(
  page: Page,
  opts: { app: string; scenario: string }
): Promise<MockApiHandle> {
  const unmocked: { method: string; url: string }[] = [];

  await page.route('**/api/**', async (route: Route) => {
    const req = route.request();
    const url = req.url();
    let pathname = '/';
    try {
      pathname = new URL(url).pathname;
    } catch {
      pathname = url;
    }
    const file = fixturePath(opts.app, opts.scenario, pathname);
    if (!file) {
      unmocked.push({ method: req.method(), url });
      await route.fulfill({
        status: 501,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'unmocked', url: pathname }),
      });
      return;
    }
    const body = fs.readFileSync(file, 'utf8');
    await route.fulfill({ status: 200, contentType: 'application/json', body });
  });

  return {
    unmocked,
    assertNoUnmocked: () => {
      if (unmocked.length) {
        throw new Error(
          `Unmocked API calls:\n${unmocked.map((u) => `${u.method} ${u.url}`).join('\n')}`
        );
      }
    },
  };
}
