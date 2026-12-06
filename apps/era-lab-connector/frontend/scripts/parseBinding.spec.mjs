import assert from 'node:assert/strict';

function parseBinding(raw) {
  if (raw == null) throw new Error('empty binding');
  if (typeof raw === 'string') return JSON.parse(raw);
  return raw;
}

assert.deepEqual(parseBinding({ ok: 1 }), { ok: 1 });
assert.deepEqual(parseBinding('{"a":2}'), { a: 2 });
assert.throws(() => parseBinding(null), /empty binding/);
assert.throws(() => parseBinding(undefined), /empty binding/);

console.log('parseBinding.spec: ok');