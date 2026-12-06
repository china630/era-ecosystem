/**
 * Menu i18n contract: every menu label key must exist in az and not render as the raw key.
 */
import { describe, expect, it } from 'vitest';
import az from '../i18n/az';
import { MENUS } from './menuConfig';

function walkLabelKeys(): string[] {
  const keys: string[] = [];
  for (const menu of MENUS) {
    keys.push(menu.titleKey);
    for (const item of menu.items) {
      if (item.separator) continue;
      keys.push(item.key);
      if (item.children) {
        for (const child of item.children) keys.push(child.key);
      }
    }
  }
  return keys;
}

describe('menu i18n contract', () => {
  it('every menu label key exists in az with a real value', () => {
    const missing: string[] = [];
    const raw: string[] = [];
    for (const key of walkLabelKeys()) {
      const azKey = key as keyof typeof az;
      if (!(azKey in az)) {
        missing.push(key);
        continue;
      }
      const value = az[azKey];
      if (typeof value !== 'string' || value === key || /^menu\.[a-z]/.test(value)) {
        raw.push(`${key} => ${String(value)}`);
      }
    }
    expect(missing).toEqual([]);
    expect(raw).toEqual([]);
  });
});
