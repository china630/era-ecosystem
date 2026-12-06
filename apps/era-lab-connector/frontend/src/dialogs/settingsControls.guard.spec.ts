/**
 * U3 settings control guard.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

describe('settingsControls.guard', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const appSrc = readFileSync(join(root, 'App.tsx'), 'utf8');
  const schemaSrc = readFileSync(join(root, 'dialogs', 'settingsControls.tsx'), 'utf8');

  it('SETTINGS_FIELD_SCHEMA present', () => {
    expect(/SETTINGS_FIELD_SCHEMA/.test(schemaSrc)).toBe(true);
  });

  it('timezone uses select in settings.program', () => {
    expect(
      /timezone[\s\S]{0,400}<select/i.test(appSrc) ||
        /settings\.program[\s\S]{0,2500}<select/i.test(appSrc)
    ).toBe(true);
  });

  it('numeric settings use input type=number', () => {
    expect(/type=["']number["']/.test(appSrc)).toBe(true);
  });

  it('send mode must not be free text', () => {
    expect(/localSendMode[\s\S]{0,80}<input type=["']text["']/i.test(appSrc)).toBe(false);
  });
});
