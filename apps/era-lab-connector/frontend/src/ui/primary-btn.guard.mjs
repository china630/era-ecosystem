/**
 * Guard: LoginScreen must not blanket-style `.login-card button { background:#fff }`
 * which overrides `.era-btn--primary` (white-on-white Sign in).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const loginPath = path.join(here, '../screens/LoginScreen.tsx');
const cssPath = path.join(here, 'ui.css');

const loginSrc = fs.readFileSync(loginPath, 'utf8');
const cssSrc = fs.readFileSync(cssPath, 'utf8');

const loginCardButtonBlocks = loginSrc.match(/\.login-card\s+button\s*\{[^}]+\}/gi) ?? [];
for (const block of loginCardButtonBlocks) {
  if (/background\s*:/i.test(block) && !/era-btn--primary/i.test(block)) {
    console.error('[primary-btn.guard] LoginScreen: forbidden blanket button background in', block);
    process.exit(1);
  }
}

if (/\.login-card\s+button\s*\{[^}]*background\s*:\s*#fff/i.test(loginSrc)) {
  console.error('[primary-btn.guard] LoginScreen still has `.login-card button { background:#fff }`');
  process.exit(1);
}

if (!/\.era-btn--primary:disabled/i.test(cssSrc) || !/\.era-btn--primary\[aria-disabled/i.test(cssSrc)) {
  console.error('[primary-btn.guard] ui.css: missing explicit disabled styles for `.era-btn--primary`');
  process.exit(1);
}

console.log('[primary-btn.guard] OK');