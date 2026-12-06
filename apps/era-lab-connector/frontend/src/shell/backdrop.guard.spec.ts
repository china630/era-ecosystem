import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('backdrop close guard', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

  it('does not dismiss a dialog from a backdrop click', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (name === 'node_modules' || name === 'bindings') continue;
        const st = fs.statSync(full);
        if (st.isDirectory()) {
          walk(full);
          continue;
        }
        if (!name.endsWith('.tsx')) continue;
        const text = fs.readFileSync(full, 'utf8');
        const re = /<[^>]*backdrop[^>]*>/g;
        for (const tag of text.matchAll(re)) {
          const chunk = tag[0];
          if (/onClick=|onMouseDown=/.test(chunk)) {
            hits.push(`${path.relative(root, full)}: ${chunk.slice(0, 180)}`);
          }
        }
      }
    };
    walk(root);
    expect(hits).toEqual([]);
  });
});
