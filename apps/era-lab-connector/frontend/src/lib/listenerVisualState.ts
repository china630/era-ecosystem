export type ListenerDot = 'listening' | 'idle' | 'disabled' | 'paused' | 'error';

export type ListenerInput = {
  status?: string;
  lastError?: string;
  lastPacketAt?: string;
  enabled?: boolean;
};

const IDLE_MS = 5 * 60 * 1000;

export function listenerVisualState(d: ListenerInput, nowMs = Date.now()): ListenerDot {
  if (d.lastError || String(d.status || '').toLowerCase() === 'error') return 'error';
  const st = String(d.status || '').toLowerCase();
  if (st === 'paused') return 'paused';
  if (st === 'stopped' || st === 'disabled' || d.enabled === false) return 'disabled';
  if (st === 'listening' || st === 'receiving') return 'listening';
  const at = d.lastPacketAt ? Date.parse(d.lastPacketAt) : NaN;
  if (!Number.isNaN(at) && nowMs-at <= IDLE_MS) return 'listening';
  return 'idle';
}

export type StatusBarDevice = {
  name: string;
  ok: 'ok' | 'stale' | 'error';
  lastAt?: string;
  enabled: boolean;
};

/** Enabled listeners that are listening, over enabled listeners. Disabled rows are omitted. */
export function statusBarDeviceFraction(
  rows: Array<ListenerInput & { name?: string }>,
  nowMs = Date.now(),
): { listening: number; enabled: number; label: string; devices: StatusBarDevice[] } {
  const enabled = rows.filter((row) => listenerVisualState(row, nowMs) !== 'disabled');
  const devices: StatusBarDevice[] = enabled.map((row) => {
    const state = listenerVisualState(row, nowMs);
    const ok = state === 'listening' ? 'ok' : state === 'error' ? 'error' : 'stale';
    return {
      name: row.name || '—',
      ok,
      lastAt: row.lastPacketAt,
      enabled: true,
    };
  });
  const listening = devices.filter((d) => d.ok === 'ok').length;
  const label = enabled.length === 0 ? '—' : `${listening}/${enabled.length}`;
  return { listening, enabled: enabled.length, label, devices };
}

export function listenerDotClass(dot: ListenerDot): string {
  switch (dot) {
    case 'listening':
      return 'green';
    case 'paused':
      return 'yellow';
    case 'error':
      return 'red';
    default:
      return 'gray';
  }
}