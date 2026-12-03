import { useCallback, useEffect, useState } from 'react';
import { ConnectorService } from '../../bindings/era/lab-connector/internal/app';
import type { MsgKey } from '../i18n';
import { roundLabValue } from '../lib/roundLabValue';
import { Button } from '../ui/Button';

type Props = {
  tr: (k: MsgKey) => string;
  isLoggedIn: boolean;
  paired: boolean;
};

type BoardPayload = {
  patient?: { refCode?: string; fullName?: string };
  rawResults?: Array<{
    deviceCode?: string;
    valueRaw?: string;
    valueNorm?: string;
    distState?: string;
    vendor?: string;
    deviceName?: string;
  }>;
  error?: string;
};

export function PatientBoardScreen({ tr, isLoggedIn, paired }: Props) {
  const [ref, setRef] = useState('');
  const [board, setBoard] = useState<BoardPayload | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    if (!ref.trim()) return;
    setMsg('');
    try {
      const raw = await ConnectorService.PatientBoardJSON(ref.trim());
      const parsed = JSON.parse(String(raw)) as BoardPayload;
      if (parsed.error) {
        setMsg(parsed.error);
        setBoard(null);
        return;
      }
      setBoard(parsed);
    } catch (e: any) {
      setMsg(e?.message || tr('loadFail'));
    }
  }, [ref, tr]);

  useEffect(() => {
    setBoard(null);
    setMsg('');
  }, [isLoggedIn, paired]);

  if (!isLoggedIn) {
    return <p className="muted">{tr('reason_waiting_session')}</p>;
  }
  if (!paired) {
    return <p className="muted">{tr('connectorPending')}</p>;
  }

  return (
    <div className="patient-board">
      <div className="filters-row">
        <label>
          {tr('patientId')}
          <input value={ref} onChange={(e) => setRef(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        </label>
        <Button type="button" variant="primary" onClick={() => void load()}>
          {tr('loadBoard')}
        </Button>
      </div>
      {msg ? <p className="warn">{msg}</p> : null}
      {board?.patient ? (
        <h2>
          {board.patient.fullName || '—'} · {board.patient.refCode}
        </h2>
      ) : null}
      <table className="data-table fixed-cols">
        <thead>
          <tr>
            <th>{tr('label')}</th>
            <th>{tr('value')}</th>
            <th>{tr('statusAll')}</th>
            <th>{tr('col_device')}</th>
          </tr>
        </thead>
        <tbody>
          {(board?.rawResults || []).map((row, i) => (
            <tr key={`${row.deviceCode}-${i}`}>
              <td>{row.deviceCode}</td>
              <td title={row.valueRaw}>
                {row.valueNorm || roundLabValue(row.valueRaw || '', 1)}
              </td>
              <td>{row.distState || '—'}</td>
              <td>{row.deviceName || row.vendor || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!board?.rawResults?.length && !msg ? <p className="muted">{tr('emptyAnalyses')}</p> : null}
    </div>
  );
}