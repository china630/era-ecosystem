import type { MsgKey } from '../i18n';
import { ConnectorService } from '../api';
import { Button } from '../ui/Button';

type Props = {
  tr: (k: MsgKey) => string;
  items: any[];
  setItems: (v: any[]) => void;
  filter: { dateFrom: string; user: string; orderId: string };
  setFilter: (v: { dateFrom: string; user: string; orderId: string }) => void;
  setMsg: (v: string) => void;
};

export function AuditScreen({ tr, items, setItems, filter, setFilter, setMsg }: Props) {
  return (
    <section className="card">
      <h3>{tr('auditTitle')}</h3>
      <div className="filters">
        <label>
          {tr('dateFrom')}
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
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            setItems(parsed?.items || []);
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
      <pre className="mono log">{items.slice(0, 80).map((a) => `${a.at} ${a.actor} ${a.action}`).join('\n')}</pre>
    </section>
  );
}
