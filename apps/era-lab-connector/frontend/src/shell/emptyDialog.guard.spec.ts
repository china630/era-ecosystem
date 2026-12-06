import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Fail if App.tsx opens a dialog id that has no DialogFrame `open={dialog === ...}` content,
 * or uses a bare catch-all setDialog(id) without an allowlist check.
 */
describe('emptyDialog.guard', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const appPath = path.join(root, 'App.tsx');
  const idsPath = path.join(root, 'lib', 'dialogIds.ts');
  const src = fs.readFileSync(appPath, 'utf8');
  const idsSrc = fs.readFileSync(idsPath, 'utf8');

  const registryIds = new Set<string>();
  for (const m of idsSrc.matchAll(/'([^']+)'/g)) {
    if (m[1].includes('.')) registryIds.add(m[1]);
    if (['queue', 'audit', 'eventLog', 'packets', 'pin'].includes(m[1])) registryIds.add(m[1]);
  }

  const openIds = new Set<string>();
  for (const m of src.matchAll(/dialog\s*===\s*['"]([^'"]+)['"]/g)) {
    openIds.add(m[1]);
  }

  const setIds = new Set<string>();
  for (const m of src.matchAll(/setDialog\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    setIds.add(m[1]);
  }

  const missing: string[] = [];
  for (const id of setIds) {
    if (id === 'null') continue;
    if (!openIds.has(id)) missing.push(id);
  }

  const hasBareCatchAll =
    /setDialog\(\s*id\s*\)/.test(src) &&
    !/isOpenDialogId\s*\(\s*id\s*\)/.test(src) &&
    !/OPEN_DIALOG_SET\.has\s*\(\s*id\s*\)/.test(src);

  it('does not use bare setDialog(id) without allowlist', () => {
    expect(hasBareCatchAll).toBe(false);
  });

  it('every setDialog id has DialogFrame open=', () => {
    expect(missing).toEqual([]);
  });

  it('every registry dialog id has open=', () => {
    const missingOpen = [...registryIds].filter((id) => !openIds.has(id));
    expect(missingOpen).toEqual([]);
  });
});
