import { useEffect, useMemo, useState } from 'react';
import { ConnectorService } from '../../bindings/era/lab-connector/internal/app';
import type { MsgKey } from '../i18n';
import { parseBinding } from '../lib/parseBinding';
import { Button } from '../ui/Button';

type LineEdit = {
  code: string;
  label: string;
  value: string;
  unit: string;
  refMin?: string;
  refMax?: string;
  normText: string;
  flag: string;
  fromDevice?: boolean;
};

type Props = {
  orderId: string;
  deviceLines?: Array<{ code: string; value: string; unit?: string; flag?: string; rawName?: string }>;
  permissions: string[];
  tr: (k: MsgKey) => string;
  onClose: () => void;
  onChanged: () => void;
};

function stepIndex(status: string): number {
  if (status === 'ORDERED') return 0;
  if (status === 'COLLECTED' || status === 'IN_PROGRESS') return 1;
  if (status === 'RESULT_READY') return 2;
  if (status === 'PUBLISHED') return 3;
  return 4;
}

function can(perms: string[], p: string) {
  return perms.includes(p) || perms.includes('scope:lab_orders.all');
}

export function OrderWorkflowModal({ orderId, deviceLines, permissions, tr, onClose, onChanged }: Props) {
  const [order, setOrder] = useState<any>(null);
  const [lines, setLines] = useState<LineEdit[]>([]);
  const [specimens, setSpecimens] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [localDevice, setLocalDevice] = useState(deviceLines || []);

  const load = async () => {
    setErr('');
    try {
      const raw = await ConnectorService.GetLabOrderJSON(orderId);
      const parsed = parseBinding<any>(raw);
      if (parsed?.error) {
        setErr(String(parsed.error));
        return;
      }
      setOrder(parsed);
      const ref = parsed?.patientRef?.refCode || '';
      let fromDeviceList = deviceLines || localDevice;
      if (ref) {
        try {
          const dlRaw = await ConnectorService.LocalDeviceLinesJSON(ref);
          const dl = parseBinding<Array<{ code: string; value: string; unit?: string; flag?: string; rawName?: string }>>(dlRaw);
          if (Array.isArray(dl) && dl.length) {
            fromDeviceList = dl;
            setLocalDevice(dl);
          }
        } catch { /* ignore */ }
      }
      try {
        const spRaw = await ConnectorService.ListSpecimensJSON(orderId);
        const sp = parseBinding<Record<string, unknown>>(spRaw);
        const list = sp?.specimens || sp?.data || (Array.isArray(sp) ? sp : []);
        setSpecimens(Array.isArray(list) ? list : []);
      } catch {
        setSpecimens([]);
      }
      const edits: LineEdit[] = [];
      const items = parsed?.items || [];
      for (const it of items) {
        const svc = it.diagnosticService || {};
        const code = svc.code || it.code || '';
        const existing = (it.results || [])[0];
        const fromDev = (fromDeviceList || []).find((d: any) => d.code === code || d.code === svc.analyteCode);
        edits.push({
          code,
          label: svc.nameAz || svc.name || code,
          value: fromDev?.value ?? existing?.value ?? '',
          unit: fromDev?.unit ?? existing?.unit ?? svc.unit ?? '',
          refMin: existing?.refMin,
          refMax: existing?.refMax,
          normText: existing?.normTextAz || existing?.normText || '',
          flag: fromDev?.flag || existing?.flag || '',
          fromDevice: !!fromDev,
        });
      }
      setLines(edits);
    } catch (e: any) {
      setErr(String(e?.message || e));
    }
  };

  useEffect(() => {
    void load();
  }, [orderId]);

  const step = useMemo(() => stepIndex(order?.status || ''), [order]);
  const patient = order?.patientRef || {};
  const publishedEdit = order?.status === 'PUBLISHED' || order?.status === 'COMPLETED';

  const run = async (fn: () => Promise<any>) => {
    setBusy(true);
    setErr('');
    try {
      const res = await fn();
      if (res && res.ok === false) {
        setErr(res.message || res.code || 'error');
      } else {
        await load();
        onChanged();
      }
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal workflow" onClick={(e) => e.stopPropagation()}>
        <header>
          <div>
            <h2>{patient.fullName || patient.refCode || orderId}</h2>
            <p className="muted">{patient.refCode} · {order?.status || '…'}</p>
          </div>
          <Button type="button" onClick={onClose}>×</Button>
        </header>

        <ol className="steps">
          <li className={step === 0 ? 'on' : step > 0 ? 'done' : ''}>1 {tr('stepCollect')}</li>
          <li className={step === 1 ? 'on' : step > 1 ? 'done' : ''}>2 {tr('stepResults')}</li>
          <li className={step === 2 ? 'on' : step > 2 ? 'done' : ''}>3 {tr('stepPublish')}</li>
          <li className={step === 3 ? 'on' : step > 3 ? 'done' : ''}>4 {tr('stepComplete')}</li>
        </ol>

        {err ? <p className="warn">{err}</p> : null}
        {publishedEdit ? <p className="warn">{tr('editPublishedWarn')}</p> : null}

        {order?.status === 'ORDERED' && can(permissions, 'api:lab_orders.collect') ? (
          <div className="row">
            <Button
              type="button"
              variant="primary"
              disabled={busy}
              onClick={() => void run(async () => ConnectorService.CollectOrder(orderId))}
            >
              {tr('btnCollect')}
            </Button>
          </div>
        ) : null}

        {specimens.length > 0 ? (
          <div className="specimens">
            <h3>{tr('specimens')}</h3>
            <ul>
              {specimens.map((sp: any) => (
                <li key={sp.id || sp.barcode}>
                  <code>{sp.barcode || sp.id}</code>
                  {sp.containerType ? <span className="muted"> · {sp.containerType}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {(step >= 1 || order?.status === 'ORDERED') && (
          <>
            <h3>{tr('results')}</h3>
            <table className="grid">
              <thead>
                <tr>
                  <th>{tr('label')}</th>
                  <th>{tr('value')}</th>
                  <th>{tr('unit')}</th>
                  <th>{tr('range')}</th>
                  <th>{tr('flag')}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((ln, i) => (
                  <tr key={`${ln.code}-${i}`}>
                    <td>
                      {ln.label} <span className="muted">{ln.code}</span>
                      {ln.fromDevice ? <span className="tag">{tr('fromDevice')}</span> : null}
                    </td>
                    <td>
                      <input
                        value={ln.value}
                        disabled={busy || !can(permissions, 'api:lab_orders.write')}
                        onChange={(e) => {
                          const next = [...lines];
                          next[i] = { ...ln, value: e.target.value };
                          setLines(next);
                        }}
                      />
                    </td>
                    <td>{ln.unit || '—'}</td>
                    <td>{ln.normText || '—'}</td>
                    <td>{ln.flag || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {can(permissions, 'api:lab_orders.write') && step >= 1 ? (
              <div className="row">
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const payload = lines
                        .filter((l) => String(l.value).trim() !== '')
                        .map((l) => ({
                          code: l.code,
                          value: l.value,
                          unit: l.unit || undefined,
                          flag: l.flag || undefined,
                        }));
                      if (!payload.length) return { ok: false, message: 'empty' };
                      return ConnectorService.SaveResults(orderId, JSON.stringify(payload));
                    })
                  }
                >
                  {tr('btnConfirmResults')}
                </Button>
              </div>
            ) : null}
          </>
        )}

        {order?.status === 'RESULT_READY' && can(permissions, 'api:lab_orders.publish') ? (
          <div className="row">
            <Button
              type="button"
              variant="primary"
              disabled={busy}
              onClick={() => void run(async () => ConnectorService.PublishOrder(orderId))}
            >
              {tr('btnPublish')}
            </Button>
          </div>
        ) : null}

        {order?.status === 'PUBLISHED' && can(permissions, 'api:lab_orders.complete') ? (
          <div className="row">
            <Button
              type="button"
              variant="primary"
              disabled={busy}
              onClick={() => void run(async () => ConnectorService.CompleteOrder(orderId))}
            >
              {tr('btnComplete')}
            </Button>
          </div>
        ) : null}

        <style>{`
          .workflow .steps{display:flex;gap:8px;list-style:none;padding:0;margin:12px 0;flex-wrap:wrap;}
          .workflow .steps li{padding:6px 10px;border-radius:999px;border:1px solid var(--era-border);background:#f8fafc;font-size:12px;}
          .workflow .steps li.on{background:#2980b9;color:#fff;border-color:#2980b9;}
          .workflow .steps li.done{background:#e8f8ef;border-color:#27ae60;color:#1e8449;}
          .workflow input{height:32px;width:100%;border:1px solid var(--era-border);border-radius:6px;padding:0 6px;}
          .workflow .specimens ul{margin:0;padding-left:18px;}
        `}</style>
      </div>
    </div>
  );
}
