import { describe, expect, it } from 'vitest';
import { statusBarDeviceFraction } from './listenerVisualState';

describe('statusBarDeviceFraction', () => {
  it('counts listening listeners among enabled ones', () => {
    const now = Date.parse('2026-12-06T12:00:00Z');
    const frac = statusBarDeviceFraction(
      [
        { name: 'A', enabled: true, status: 'listening' },
        { name: 'B', enabled: true, status: 'listening' },
        { name: 'C', enabled: true, status: 'idle' },
        { name: 'D', enabled: false, status: 'stopped' },
        { name: 'E', enabled: false, status: 'stopped' },
      ],
      now,
    );
    expect(frac.label).toBe('2/3');
    expect(frac.devices.map((d) => d.name)).toEqual(['A', 'B', 'C']);
  });
});
