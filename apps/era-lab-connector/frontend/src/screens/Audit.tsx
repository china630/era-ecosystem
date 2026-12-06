import { useMemo } from 'react';
import type { MsgKey } from '../i18n';
import { ConnectorService } from '../api';
import { parseBinding } from '../lib/parseBinding';
import { Button } from '../ui/Button';

type AuditRow = {
  at: string;
  actor: string;
  action: string;
  metaJson?: string;
  count?: number;
  atEnd?: string;
};

type Props = {
  tr: (k: MsgKey) => string;
  tz: string;
  fmtLocal: (iso: string, tz: string) => string;
  items: any[];
  setItems: (v: any[]) => void;
  filter: { dateFrom: string; user: string; orderId: string };
  setFilter: (v: { dateFrom: string; user: string; orderId: string }) => void;
  setMsg: (v: string) => void;
};

function formatAuditDetails(metaJson?: string): string {
  if (!metaJson?.trim()) return '—';
  try {
    const j = JSON.parse(metaJson) as Record<string, string>;
    const parts = Object.entries(j)
      .filter(([, v]) => v != null && String(v).trim())
      .map(([k, v]) => `${k}=${v}`);
    return parts.length ? parts.join(' · ') : '—';
  } catch {
    return metaJson.length > 120 ? `${metaJson.slice(0, 117)}…` : metaJson;
  }
}

function localizeAction(tr: (k: MsgKey) => string, action: string): string {
  const key = `audit.event.${action}` as MsgKey;
  const label = tr(key);
  return label !== key ? label : action;
}

/** Groups consecutive rows with the same action+actor (list is newest-first from API). */
function groupAuditRows(items: any[]): AuditRow[] {
  const out: AuditRow[] = [];
  for (const row of items) {
    const action = String(row.action || '');
    const actor = String(row.actor || '');
    const prev = out[out.length - 1];
    if (prev && prev.action === action && prev.actor === actor) {
      prev.count = (prev.count ?? 1) + 1;
      prev.atEnd = String(row.at || prev.atEnd || prev.at);
      continue;
    }
    out.push({
      at: String(row.at || ''),
      actor,
      action,
      metaJson: row.metaJson ? String(row.metaJson) : undefined,
      count: 1,
    });
  }
  return out;
}

export function AuditScreen({ tr, tz, fmtLocal, items, setItems, filter, setFilter, setMsg }: Props) {
  const grouped = useMemo(() => groupAuditRows(items), [items]);

  return (
    <div className="flat-panel audit-panel">
      <div className="filters">
        <label>
          {tr('auditDate' as MsgKey)}
          <input type="date" value={filter.dateFrom} onChange={(e) => setFilter({ ...filter, dateFrom: e.target.value })} />
        </label>
        <label>
          {tr('auditFilterUser')}
          <input value={filter.user} onChange={(e) => setFilter({ ...filter, user: e.target.value })} />
        </label>
        <label>
          {tr('auditFilterOrder')}
          <input value={filter.orderId} onChange={(e) => setFilter({ ...filter, orderId: e.target.value })} />
        </label>
      </div>
      <div className="row">
        <Button
          type="button"
          onClick={async () => {
            const raw = await ConnectorService.ListAuditFilteredJSON(filter.dateFrom, filter.user, filter.orderId);
            const parsed = parseBinding<{ items?: unknown[] }>(raw);
            setItems((parsed?.items || []) as any[]);
          }}
        >
          {tr('refresh')}
        </Button>
        <Button
          type="button"
          onClick={async () => {
            const csv = await ConnectorService.ExportAuditCSV(filter.dateFrom, filter.user, filter.orderId);
            const blob = new Blob([csv || ''], { type: 'text/csv;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'audit.csv';
            a.click();
          }}
        >
          {tr('exportCsv')}
        </Button>
        <Button
          type="button"
          onClick={async () => {
            const r = await ConnectorService.VerifyAuditChain();
            setMsg(r?.ok ? 'OK' : (r?.message || r?.code || 'broken'));
          }}
        >
          {tr('verifyChain')}
        </Button>
      </div>
      <table className="grid">
        <thead>
          <tr>
            <th>{tr('audit.col.time' as MsgKey)}</th>
            <th>{tr('audit.col.user' as MsgKey)}</th>
            <th>{tr('audit.col.event' as MsgKey)}</th>
            <th>{tr('audit.col.details' as MsgKey)}</th>
          </tr>
        </thead>
        <tbody>
          {grouped.length === 0 ? (
            <tr>
              <td colSpan={4} className="muted">
                —
              </td>
            </tr>
          ) : (
            grouped.map((a) => {
              const count = a.count ?? 1;
              const timeCell =
                count > 1 && a.atEnd && a.atEnd !== a.at
                  ? `${fmtLocal(a.atEnd, tz)} – ${fmtLocal(a.at, tz)} ×${count}`
                  : count > 1
                    ? `${fmtLocal(a.at, tz)} ×${count}`
                    : a.at
                      ? fmtLocal(a.at, tz)
                      : '—';
              return (
                <tr key={`${a.at}-${a.actor}-${a.action}-${count}`}>
                  <td>{timeCell}</td>
                  <td>{a.actor || '—'}</td>
                  <td>{localizeAction(tr, a.action)}</td>
                  <td className="muted">{formatAuditDetails(a.metaJson)}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}