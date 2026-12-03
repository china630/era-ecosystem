import { useEffect, useState } from 'react';
import type { MsgKey } from '../i18n';
import { ConnectorService } from '../api';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';

type Props = {
  tr: (k: MsgKey) => string;
  version: string;
  open: boolean;
  onClose: () => void;
  onApplied: () => void;
};

export function UpdateConfirmModal({ tr, version, open, onClose, onApplied }: Props) {
  const [busy, setBusy] = useState(false);
  const [ack, setAck] = useState(false);
  const [pin, setPin] = useState('');
  const [status, setStatus] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setAck(false);
    setPin('');
    setErr('');
    let alive = true;
    const tick = async () => {
      try {
        const st = await (ConnectorService as any).GetUpdateConfirmStatus?.();
        if (alive) setStatus(st);
      } catch {
        /* ignore */
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 2000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [open]);

  if (!open) return null;
  const devicesBusy = !!status?.devicesBusy;
  const canApply = ack && !devicesBusy && !busy;

  return (
    <div className="modal-backdrop">
      <div className="modal card">
        <h3>{tr('updateConfirmTitle')}</h3>
        <p>{tr('updateConfirmBody')}</p>
        <ul className="device-live">
          {(status?.devices || []).map((d: any) => (
            <li key={d.name} className={d.busy ? 'warn' : ''}>
              {d.name} — {d.secondsAgo != null ? `${d.secondsAgo}s` : d.status}
              {d.busy ? ` · ${tr('updateDeviceBusy')}` : ''}
            </li>
          ))}
        </ul>
        <p className="muted">
          {tr('queueCount')}: {status?.queueDepth ?? 0}
        </p>
        {devicesBusy ? <p className="warn">{tr('updateDeviceBusy')}</p> : null}
        <Checkbox label={tr('updateAck')} checked={ack} onCheckedChange={setAck} />
        {status?.hasPin ? (
          <label>
            {tr('pinPrompt')}
            <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
        ) : null}
        {err ? <p className="warn">{err}</p> : null}
        <div className="row">
          <Button type="button" onClick={onClose}>
            {tr('cancel')}
          </Button>
          <Button
            type="button"
            disabled={!canApply}
            onClick={() => {
              setBusy(true);
              setErr('');
              void (ConnectorService as any).ApplyUpdate?.(pin)
                .then((r) => {
                  if (!(r as any)?.ok) {
                    setErr((r as any)?.code || (r as any)?.message || 'failed');
                    setBusy(false);
                    return;
                  }
                  onApplied();
                })
                .catch((e) => {
                  setErr(String(e));
                  setBusy(false);
                });
            }}
          >
            {tr('updateApply')} v{version}
          </Button>
        </div>
      </div>
    </div>
  );
}
