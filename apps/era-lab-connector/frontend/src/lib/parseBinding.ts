export function parseBinding<T = unknown>(raw: unknown): T {
  if (raw == null) throw new Error('empty binding');
  if (typeof raw === 'string') return JSON.parse(raw) as T;
  return raw as T;
}