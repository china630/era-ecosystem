import { describe, expect, it } from 'vitest';
import { parseBinding } from './parseBinding';

describe('parseBinding', () => {
  it('object passthrough', () => {
    expect(parseBinding({ ok: 1 })).toEqual({ ok: 1 });
  });

  it('string json', () => {
    expect(parseBinding('{"a":2}')).toEqual({ a: 2 });
  });

  it('null throws empty binding', () => {
    expect(() => parseBinding(null)).toThrow(/empty binding/);
  });
});
