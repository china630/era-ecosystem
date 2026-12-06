import type { MsgKey } from '../i18n';
import { ConnectorService } from '../api';
import { parseBinding } from '../lib/parseBinding';
import { localizeCode } from '../lib/localizeCode';
import { Button } from '../ui/Button';

type Props = {
  tr: (k: MsgKey) => string;
  items: any[];
  setItems: (v: any[]) => void;
  deletePin: string;
  setDeletePin: (v: string) => void;
  onRefresh: () => void;
  setMsg: (v: string) => void;
};

export function QueueScreen({ tr, items, setItems, deletePin, setDeletePin, onRefresh, setMsg }: Props) {
  return (
    <div className="flat-panel queue-panel">
      <div className="row">
        <Button
          type="button"
          onClick={async () => {
            const raw = await ConnectorService.ListQueueJSON();
            const parsed = parseBinding<{ items?: unknown[] }>(raw);
            setItems((parsed?.items || []) as any[]);
          }}
        >
          {tr('refresh')}
        </Button>
      </div>
      <table className="grid queue-table">
        <thead>
          <tr>
            <th>{tr('col_queue_status')}</th>
            <th>{tr('col_queue_order')}</th>
            <th>{tr('col_queue_error')}</th>
            <th>{tr('col_queue_actions')}</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={4} className="muted">
                —
              </td>
            </tr>
          ) : (
            items.map((q) => (
              <tr key={q.id}>
                <td>{localizeCode('queue', String(q.status || ''), tr) || '—'}</td>
                <td>{q.labOrderId || '—'}</td>
                <td className="muted">
                  {(() => {
                    const raw = String(q.lastError || q.heldReason || '');
                    if (!raw) return '';
                    return localizeCode('queue', raw, tr);
                  })()}
                </td>
                <td className="queue-actions">
                  <Button
                    type="button"
                    title={tr('retryNow')}
                    onClick={() => void ConnectorService.RetryQueue(q.id).then(() => onRefresh())}
                  >
                    {tr('act.retry')}
                  </Button>
                  {q.status === 'FAILED_PERMANENT' ? (
                    <Button
                      type="button"
                      onClick={() =>
                        void ConnectorService.DeleteQueueItemWithPIN(q.id, deletePin).then((r) => {
                          setMsg(r?.ok ? tr('save') : (r?.message || r?.code || ''));
                          return onRefresh();
                        })
                      }
                    >
                      {tr('deleteFailed')}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <label className="queue-pin-row">
        {tr('pinForDelete')}
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={deletePin}
          onChange={(e) => setDeletePin(e.target.value.replace(/\D/g, '').slice(0, 8))}
        />
      </label>
    </div>
  );
}
