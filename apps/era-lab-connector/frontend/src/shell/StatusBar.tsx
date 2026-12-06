import type { MsgKey } from '../i18n';

export type DeviceDot = { name: string; ok: 'ok' | 'stale' | 'error'; lastAt?: string };

type Props = {
  tr: (k: MsgKey) => string;
  receiveState: 'active' | 'paused' | 'busy' | 'offline';
  devices: DeviceDot[];
  eraState: 'connected' | 'offline' | 'pending' | 'unpaired' | 'serverError';
  eraHint?: string;
  queueN: number;
  queueError?: boolean;
  attentionN: number;
  techMode: boolean;
  userName?: string;
  sessionLeft?: string;
  version: string;
  updateDot?: boolean;
  onClickZone: (z: string) => void;
};

function deviceTooltip(devices: DeviceDot[], tr: (k: MsgKey) => string): string {
  if (!devices.length) return tr('sb.devices' as MsgKey);
  return devices
    .map((d) => {
      const st =
        d.ok === 'ok'
          ? 'OK'
          : d.ok === 'error'
            ? tr('chip_error' as MsgKey)
            : tr('chip_offline' as MsgKey);
      return `${d.name} · ${st}${d.lastAt ? ` · ${d.lastAt}` : ''}`;
    })
    .join('\n');
}

export function humanizeEraHint(raw?: string): string | undefined {
  if (!raw?.trim()) return undefined;
  let text = raw.trim();
  const jsonTail = text.match(/\{[\s\S]*\}$/);
  if (jsonTail) {
    const prefix = text.slice(0, jsonTail.index).trim();
    try {
      const j = JSON.parse(jsonTail[0]) as { statusCode?: number; message?: string };
      const code = j.statusCode;
      const msg = j.message?.trim();
      if (code != null && msg) return `${prefix || 'ERA'}: ${msg} (${code})`.trim();
      if (code != null) return `${prefix || 'ERA'} (${code})`.trim();
      if (msg) return msg;
    } catch {
      /* keep prefix strip below */
    }
    text = prefix || text;
  }
  return text.replace(/^network:\s*/i, '').trim() || raw;
}

export function StatusBar({
  tr,
  receiveState,
  devices,
  eraState,
  eraHint,
  queueN,
  queueError,
  attentionN,
  techMode,
  userName,
  sessionLeft,
  version,
  updateDot,
  onClickZone,
}: Props) {
  const receiveLabel =
    receiveState === 'paused'
      ? tr('chip_paused')
      : receiveState === 'offline'
        ? tr('chip_offline')
        : receiveState === 'busy'
          ? tr('sb.portBusy' as MsgKey)
          : tr('chip_active');

  const eraKey =
    eraState === 'connected'
      ? ('era.connected' as MsgKey)
      : eraState === 'pending'
        ? ('era.pending' as MsgKey)
        : eraState === 'unpaired'
          ? ('era.unpaired' as MsgKey)
          : eraState === 'serverError'
            ? ('era.serverError' as MsgKey)
            : ('era.offline' as MsgKey);

  const okCount = devices.filter((d) => d.ok === 'ok').length;
  const total = devices.length;
  const devTitle = deviceTooltip(devices, tr);
  const eraHuman = humanizeEraHint(eraHint) || tr(eraKey);

  return (
    <footer className="shell-statusbar" role="contentinfo">
      <button type="button" className="shell-statusbar__zone" title={receiveLabel} onClick={() => onClickZone('receive')}>
        <i className={`shell-statusbar__dot shell-statusbar__dot--${receiveState === 'active' ? 'ok' : receiveState === 'paused' ? 'stale' : 'error'}`} />
        {receiveLabel}
      </button>
      <button
        type="button"
        className="shell-statusbar__zone"
        title={devTitle}
        onClick={() => onClickZone('devices')}
      >
        <span className="shell-statusbar__label">{tr('sb.devices' as MsgKey)}</span>
        <span className="shell-statusbar__value">
          {total === 0 ? '—' : `${okCount}/${total}`}
        </span>
        {total > 0 ? (
          <span className="shell-statusbar__device-dots" aria-hidden>
            {devices.map((d) => (
              <i key={d.name} className={`shell-statusbar__dot shell-statusbar__dot--${d.ok}`} />
            ))}
          </span>
        ) : null}
      </button>
      <button
        type="button"
        className={`shell-statusbar__zone shell-statusbar__era--${eraState}`}
        title={eraHuman}
        onClick={() => onClickZone('era')}
      >
        {eraState === 'serverError' ? (
          <i className="shell-statusbar__dot shell-statusbar__dot--error" aria-hidden />
        ) : null}
        ERA · {tr(eraKey)}
      </button>
      <button
        type="button"
        className={`shell-statusbar__zone${queueError ? ' is-warn' : ''}`}
        title={tr('sb.queue' as MsgKey)}
        onClick={() => onClickZone('queue')}
      >
        {tr('sb.queue' as MsgKey)} {queueN}
      </button>
      <button type="button" className="shell-statusbar__zone" title={tr('term.attention')} onClick={() => onClickZone('attention')}>
        {tr('term.attention')} {attentionN}
      </button>
      {techMode ? (
        <span className="shell-statusbar__badge">{tr('techMode' as MsgKey)}</span>
      ) : null}
      {userName ? (
        <span className="shell-statusbar__zone" title={sessionLeft || ''}>
          {userName}
          {sessionLeft ? ` · ${sessionLeft}` : ''}
        </span>
      ) : null}
      <button type="button" className="shell-statusbar__zone" onClick={() => onClickZone('version')} title={tr('menu.help.about' as MsgKey)}>
        v{version}
        {updateDot ? <i className="shell-statusbar__update-dot" /> : null}
      </button>
    </footer>
  );
}