/**
 * Guard: Azerbaijani LIS action strings must not use «bağla» (except window-close aria).
 */
import { describe, expect, it } from 'vitest';
import az from './az';

const BAGLA = 'bağla';
const ALLOWED_BAGLA_KEYS = new Set<keyof typeof az>(['aria.windowClose']);

describe('lis-glossary.guard', () => {
  it('az LIS action strings avoid bağla except window close', () => {
    const violations: string[] = [];
    for (const key of Object.keys(az) as (keyof typeof az)[]) {
      if (!String(key).startsWith('act.')) continue;
      const value = az[key];
      if (typeof value !== 'string') continue;
      if (value.toLowerCase().includes(BAGLA) && !ALLOWED_BAGLA_KEYS.has(key)) {
        violations.push(`${String(key)}: ${value}`);
      }
    }
    const ariaClose = az['aria.windowClose'];
    if (!ariaClose?.includes('bağla')) {
      violations.push(`aria.windowClose must contain «bağla» for window close (${ariaClose ?? 'missing'})`);
    }
    expect(violations).toEqual([]);
  });
});
