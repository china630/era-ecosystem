import { Fragment, useMemo } from 'react';
import type { MsgKey } from '../i18n';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';

type Props = {
  tr: (k: MsgKey) => string;
  orders: any[];
  offline?: boolean;
  cachedAt?: string;
  queryLive: string;
  setQueryLive: (v: string) => void;
  room: string;
  setRoom: (v: string) => void;
  modality: string;
  setModality: (v: string) => void;
  status: string;
  setStatus: (v: string) => void;
  dateFrom: string;
  setDateFrom: (v: string) => void;
  dateTo: string;
  setDateTo: (v: string) => void;
  criticalOnly: boolean;
  setCriticalOnly: (v: boolean) => void;
  onReset: () => void;
  onOpen: (orderId: string) => void;
  onRefresh: () => void;
  page: { page: number; pageSize: number; total: number; totalPages: number };
  setPage: (p: any) => void;
  badges?: Record<string, string[]>;
  apiError?: string;
  fmtLocal: (iso: string, tz: string) => string;
  tz: string;
};

function orderRoom(o: any): string {
  return o?.episode?.roomNumber || o?.visit?.roomNumber || '—';
}

function orderDoctor(o: any): string {
  return (
    o?.episode?.careDoctors?.[0]?.practitioner?.fullName ||
    o?.visit?.practitioner?.fullName ||
    '—'
  );
}

function orderServices(o: any): string {
  const codes = (o?.items || [])
    .map((it: any) => it.diagnosticService?.code || it.serviceCode || it.code)
    .filter(Boolean);
  return codes.slice(0, 6).join(', ') || '—';
}

function orderAmount(o: any): string {
  const header = Number(o?.amountNet);
  if (Number.isFinite(header) && header > 0) return header.toFixed(2);
  const sum = (o?.items || []).reduce((acc: number, it: any) => acc + (Number(it.amountNet) || 0), 0);
  return sum > 0 ? sum.toFixed(2) : '—';
}

export function AnalysesEra({
  tr, orders, offline, cachedAt, queryLive, setQueryLive, room, setRoom, modality, setModality,
  status, setStatus, dateFrom, setDateFrom, dateTo, setDateTo, criticalOnly, setCriticalOnly,
  onReset, onOpen, onRefresh, page, setPage, badges, apiError, fmtLocal, tz,
}: Props) {
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; name: string; ref: string; orders: any[] }>();
    for (const o of orders) {
      const ref = o.patientRef?.refCode || o.patientRefId || o.id;
      const name = o.patientRef?.fullName || ref;
      const key = ref;
      if (!map.has(key)) map.set(key, { key, name, ref, orders: [] });
      map.get(key)!.orders.push(o);
    }
    return Array.from(map.values());
  }, [orders]);

  return (
    <section className="card">
      {apiError ? <p className="warn">{apiError}</p> : null}
      {offline ? (
        <p className="muted">{tr('offlineBanner')}{cachedAt ? ` ${fmtLocal(cachedAt, tz)}` : ''}</p>
      ) : null}
      <div className="filters">
        <input value={queryLive} onChange={(e) => setQueryLive(e.target.value)} placeholder={tr('searchPh')} />
        <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder={tr('roomPh')} />
        <input value={modality} onChange={(e) => setModality(e.target.value)} placeholder={tr('modalityPh')} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{tr('statusAll')}</option>
          <option value="ORDERED">{tr('stOrdered')}</option>
          <option value="COLLECTED">{tr('stCollected')}</option>
          <option value="IN_PROGRESS">{tr('stInProgress')}</option>
          <option value="RESULT_READY">{tr('stResultReady')}</option>
          <option value="PUBLISHED">{tr('stPublished')}</option>
          <option value="COMPLETED">{tr('stCompleted')}</option>
        </select>
        <label>{tr('dateFrom')}<input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></label>
        <label>{tr('dateTo')}<input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></label>
        <Checkbox label={tr('criticalOnly')} checked={criticalOnly} onCheckedChange={setCriticalOnly} />
        <Button type="button" onClick={onReset}>{tr('reset')}</Button>
        <Button type="button" onClick={onRefresh}>{tr('refresh')}</Button>
      </div>
      {groups.length === 0 ? (
        <p className="empty">{tr('emptyEraOrders')}</p>
      ) : (
        <table className="grid">
          <thead>
            <tr>
              <th>{tr('col_patient')}</th>
              <th>{tr('col_room')}</th>
              <th>{tr('col_doctor')}</th>
              <th>{tr('col_services')}</th>
              <th>{tr('col_status')}</th>
              <th>{tr('col_amount')}</th>
              <th>{tr('col_date')}</th>
              <th>{tr('col_actions')}</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.key}>
                <tr className="patient">
                  <td>
                    <strong>{g.name}</strong>
                    <span className="muted"> {g.ref}</span>
                  </td>
                  <td colSpan={7}>{g.orders.length} {tr('eraOrders')}</td>
                </tr>
                {g.orders.map((o) => (
                  <tr key={o.id} className="panel-row" onClick={() => onOpen(o.id)}>
                    <td className="muted">{o.testCode || o.id.slice(0, 8)}</td>
                    <td>{orderRoom(o)}</td>
                    <td>{orderDoctor(o)}</td>
                    <td>{orderServices(o)}</td>
                    <td>
                      {o.status}
                      {(badges?.[o.id] || []).map((b) => (
                        <span key={b} className="tag">{b}</span>
                      ))}
                    </td>
                    <td>{orderAmount(o)}</td>
                    <td>{o.orderedAt ? fmtLocal(o.orderedAt, tz) : (o.createdAt ? fmtLocal(o.createdAt, tz) : (o.updatedAt ? fmtLocal(o.updatedAt, tz) : '—'))}</td>
                    <td>
                      <Button type="button" onClick={() => { onOpen(o.id); }}>{tr('openOrder')}</Button>
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
      <div className="pager">
        <label>
          {tr('rowsPerPage')}
          <select value={page.pageSize} onChange={(e) => setPage((p: any) => ({ ...p, pageSize: Number(e.target.value), page: 1 }))}>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </label>
        <span>{tr('pageOf')} {page.page}/{page.totalPages || 1} · {tr('total')} {page.total}</span>
        <Button type="button" disabled={page.page <= 1} onClick={() => setPage((p: any) => ({ ...p, page: p.page - 1 }))}>‹</Button>
        <Button type="button" disabled={page.page >= (page.totalPages || 1)} onClick={() => setPage((p: any) => ({ ...p, page: p.page + 1 }))}>›</Button>
      </div>
    </section>
  );
}
