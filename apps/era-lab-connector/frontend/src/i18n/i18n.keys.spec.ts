import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import az from './az';
import ru from './ru';
import en from './en';

const srcRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (name === 'node_modules' || name === 'bindings') continue;
    const st = fs.statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.spec.ts')) out.push(full);
  }
  return out;
}

describe('i18n dictionaries', () => {
  it('az, ru and en have the same keys', () => {
    const azKeys = Object.keys(az).sort();
    const ruKeys = Object.keys(ru).sort();
    const enKeys = Object.keys(en).sort();
    expect(ruKeys).toEqual(azKeys);
    expect(enKeys).toEqual(azKeys);
  });

  it('every tr() and t() literal exists in the dictionaries', () => {
    const keys = new Set(Object.keys(az));
    const missing = new Set<string>();
    const re = /\b(?:tr|t)\(\s*(?:lang\s*,\s*)?['"]([a-zA-Z0-9_.]+)['"]/g;
    for (const file of walk(srcRoot)) {
      const text = fs.readFileSync(file, 'utf8');
      for (const match of text.matchAll(re)) {
        const key = match[1];
        if (!key.includes('.')) continue;
        if (!keys.has(key)) missing.add(`${key} @ ${path.relative(srcRoot, file)}`);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
