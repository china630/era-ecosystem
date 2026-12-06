import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { seedLabConnectorSession } from '../../helpers/auth';
import {
  attachConsoleCapture,
  dialogsHealthy,
  noConsoleErrors,
  type DialogMenuItem,
} from '../../guards';
import { MENUS, type MenuItemDef } from '../../../../apps/era-lab-connector/frontend/src/shell/menuConfig';

/** Actions that open DialogFrame (or queue/audit/packets tool dialogs). */
const DIALOG_IDS = new Set([
  'settings.program',
  'settings.connection',
  'settings.export',
  'help.about',
  'help.shortcuts',
  'devices.portStatus',
  'devices.testConnection',
  'devices.restart',
  'devices.testmap',
  'devices.releaseMode',
  'tools.queue',
  'tools.resync',
  'tools.audit',
  'tools.eventLog',
  'tools.packets',
]);

/** Would tear down the session / process — covered by dedicated flows, not this walk. */
const SKIP_IDS = new Set(['file.logout', 'file.quit']);
/** Toggling mid-walk turns tech off and disables device/packet leaves; covered by ensureTechMode. */
const SKIP_TOGGLE_IDS = new Set(['tools.techMode']);

type Leaf = { menuId: string; id: string; parentIds: string[] };

function walkLeaves(items: MenuItemDef[], menuId: string, parents: string[] = []): Leaf[] {
  const out: Leaf[] = [];
  for (const item of items) {
    if (item.separator) continue;
    if (item.children?.length) {
      out.push(...walkLeaves(item.children, menuId, [...parents, item.id]));
      continue;
    }
    if (item.id.startsWith('_')) continue;
    out.push({ menuId, id: item.id, parentIds: parents });
  }
  return out;
}

async function dismissChrome(page: Page) {
  await page.keyboard.press('Escape').catch(() => undefined);
  await page.waitForTimeout(80);
  await page.keyboard.press('Escape').catch(() => undefined);
  await page.waitForTimeout(80);
}

async function ensureTechMode(page: Page) {
  await page.locator('[data-menu="tools"]').hover();
  await page.waitForTimeout(120);
  const tech = page.locator('[data-menuitem="tools.techMode"]');
  await expect(tech).toBeVisible();
  const checked = (await tech.locator('.shell-menubar__check').innerText()).trim();
  if (!checked.includes('✓')) {
    await tech.click();
    await page.waitForTimeout(100);
  }
  await dismissChrome(page);
}

async function openLeafButton(page: Page, leaf: Leaf) {
  await dismissChrome(page);
  // Move off the menubar so the next enter re-fires mouseenter after a prior leaf.
  await page.mouse.move(4, 4);
  await page.waitForTimeout(50);
  const trigger = page.locator(`[data-menu="${leaf.menuId}"]`);
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true', { timeout: 3000 });
  for (const pid of leaf.parentIds) {
    await page.locator(`[data-menuitem="${pid}"]`).hover();
    await page.waitForTimeout(100);
  }
  const btn = page.locator(`[data-menuitem="${leaf.id}"]`).first();
  await expect(btn).toBeVisible({ timeout: 3000 });
  return btn;
}

test.describe('menus and dialogs', () => {
  test('Alt+letter opens File menu (accessKey f)', async ({ page }) => {
    await seedLabConnectorSession(page, 'en');
    await page.goto('/?scenario=rows5');
    await page.waitForSelector('.shell-menubar', { timeout: 10000 });
    await page.locator('.shell-menubar').click({ position: { x: 8, y: 8 } });
    await page.keyboard.down('Alt');
    await page.keyboard.press('KeyF');
    await page.keyboard.up('Alt');
    await expect(page.locator('[data-menu="file"][aria-expanded="true"]')).toBeVisible({
      timeout: 3000,
    });
    await expect(page.locator('.shell-menubar__popup[role="menu"]').first()).toBeVisible();
  });

  test('language persists after reload via SetLanguage + localStorage', async ({ page }) => {
    await seedLabConnectorSession(page, 'en');
    await page.goto('/?scenario=rows5');
    await page.waitForSelector('.shell-menubar', { timeout: 10000 });
    await page.locator('[data-menu="view"]').hover();
    await page.waitForTimeout(120);
    await page.locator('[data-menuitem="_view_lang"]').hover();
    await page.waitForTimeout(120);
    await page.locator('[data-menuitem="view.lang.az"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'az', { timeout: 3000 });
    await page.reload();
    await page.waitForSelector('.shell-menubar', { timeout: 10000 });
    await expect(page.locator('html')).toHaveAttribute('lang', 'az', { timeout: 5000 });
    await expect(page.locator('.shell-frame')).toHaveAttribute('lang', 'az');
  });

  test('all 6 menus: every safe leaf is dialog / disabled+tooltip / non-dialog', async ({ page }) => {
    const capture = attachConsoleCapture(page);
    await seedLabConnectorSession(page, 'en');
    // Avoid native print/fullscreen chrome blocking the menu walk.
    await page.addInitScript(() => {
      window.print = () => undefined;
      HTMLElement.prototype.requestFullscreen = async () => undefined;
      document.exitFullscreen = async () => undefined;
    });
    await page.goto('/?scenario=rows5');
    await page.waitForSelector('.shell-menubar', { timeout: 10000 });
    await ensureTechMode(page);

    const menuIds = MENUS.map((m) => m.id);
    expect(menuIds).toEqual(['file', 'view', 'devices', 'tools', 'settings', 'help']);

    const leaves = MENUS.flatMap((m) => walkLeaves(m.items, m.id)).filter(
      (l) => !SKIP_IDS.has(l.id) && !SKIP_TOGGLE_IDS.has(l.id)
    );
    expect(leaves.length).toBeGreaterThan(20);
    // Every top menu contributes at least one leaf to the walk.
    for (const mid of menuIds) {
      expect(
        leaves.some((l) => l.menuId === mid),
        `menu ${mid} must contribute leaves`
      ).toBeTruthy();
    }
    // Destructive leaves still exist in config (documented skip).
    expect(SKIP_IDS.size).toBe(2);
    for (const id of DIALOG_IDS) {
      expect(
        leaves.some((l) => l.id === id),
        `dialog leaf ${id} missing from walk`
      ).toBeTruthy();
    }

    const items: DialogMenuItem[] = leaves.map((leaf) => {
      const isDialog = DIALOG_IDS.has(leaf.id);
      return {
        id: leaf.id,
        nonDialog: !isDialog,
        open: async () => {
          const btn = await openLeafButton(page, leaf);
          const disabled =
            (await btn.getAttribute('aria-disabled')) === 'true' ||
            (await btn.isDisabled().catch(() => false));
          if (disabled) {
            const tip =
              (await btn.getAttribute('title')) || (await btn.getAttribute('aria-label')) || '';
            expect(tip.trim().length, `disabled ${leaf.id} needs tooltip`).toBeGreaterThan(0);
            const self = items.find((i) => i.id === leaf.id);
            if (self) self.disabled = true;
            return;
          }
          await btn.click();
        },
      };
    });

    // Dialog leaves: non-empty body + Esc hides. Other leaves: toggle/tab/FS or disabled+tooltip.
    await dialogsHealthy(page, items);
    await noConsoleErrors(page, capture);
  });
});
