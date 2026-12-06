import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('primary-btn.guard', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const login = fs.readFileSync(path.join(root, 'screens', 'LoginScreen.tsx'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'ui', 'ui.css'), 'utf8');

  it('login-card must not force button background #fff', () => {
    expect(/\.login-card\s+button\s*\{[^}]*background\s*:\s*#fff/i.test(login)).toBe(false);
  });

  it('dead .primary class selector must be gone', () => {
    expect(login.includes('.login-card button.primary')).toBe(false);
  });

  it('primary class required in css', () => {
    expect(css.includes('.era-btn--primary')).toBe(true);
  });

  it('disabled primary needs readable dark text', () => {
    expect(/\.era-btn--primary:disabled[\s\S]*color:\s*#34495e/i.test(css)).toBe(true);
  });

  it('login submit must use primary variant', () => {
    expect(login.includes('variant="primary"')).toBe(true);
  });
});
