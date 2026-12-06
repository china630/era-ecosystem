import { useState } from 'react';
import type { MsgKey } from '../i18n';
import { ConnectorService } from '../api';
import { Button } from '../ui/Button';

type Props = {
  tr: (k: MsgKey) => string;
  session: any;
  pairCode: string;
  setPairCode: (v: string) => void;
  newLabName: string;
  setNewLabName: (v: string) => void;
  labs: any[];
  onRefresh: () => void;
  setMsg: (v: string) => void;
};

export function LabScreen({
  tr, session, pairCode, setPairCode, newLabName, setNewLabName, labs, onRefresh, setMsg,
}: Props) {
  const [showPairForm, setShowPairForm] = useState(false);
  const isAdmin = (session?.permissions || []).includes('lis.connector.admin');
  const status = session?.connectorStatus || '';
  return (
    <section className="card">
      <h3>{tr('labTitle')}</h3>
      {session?.paired ? (
        <p>
          {session.labName || session.connectorId}{' '}
          <Button type="button" onClick={() => void ConnectorService.Unpair(false).then(() => onRefresh())}>
            {tr('act.disconnect')}
          </Button>
        </p>
      ) : session?.loggedIn && session?.awaitingApproval ? (
        <p className="warn">{tr('connectorPending')}{session.connectorHostname ? ` (${session.connectorHostname})` : ''}</p>
      ) : session?.loggedIn && (status === 'REJECTED' || status === 'REVOKED') ? (
        <p className="warn">{tr('connectorBlocked')}: {session.connectorStatusReason || status}</p>
      ) : session?.loggedIn ? (
        <p className="muted">{tr('connectorRegistering')}</p>
      ) : (
        <p className="warn">{tr('notPaired')}</p>
      )}
      {!session?.paired ? (
        <>
          <Button type="button" variant="ghost" className="linkish" onClick={() => setShowPairForm((v) => !v)}>
            {tr('havePairingCode')}
          </Button>
          {showPairForm ? (
            <div className="row">
              <input
                value={pairCode}
                inputMode="numeric"
                maxLength={8}
                placeholder={tr('pairCode')}
                onChange={(e) => setPairCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
              />
              <Button
                type="button"
                onClick={() =>
                  void ConnectorService.PairWithCode(pairCode).then((r) => {
                    setMsg(r?.ok ? tr('save') : (r?.message || r?.code || ''));
                    return onRefresh();
                  })
                }
              >
                {tr('pairBtn')}
              </Button>
            </div>
          ) : null}
          {isAdmin ? (
            <div className="row">
              <input value={newLabName} placeholder={tr('labNamePh')} onChange={(e) => setNewLabName(e.target.value)} />
              <Button
                type="button"
                onClick={() =>
                  void ConnectorService.CreateLab(newLabName.trim() || 'Lab PC').then((r) => {
                    setMsg(r?.ok ? tr('save') : (r?.message || r?.code || ''));
                    return onRefresh();
                  })
                }
              >
                {tr('createLab')}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
      {labs.length > 0 ? (
        <table className="grid">
          <thead>
            <tr>
              <th>{tr('labTitle')}</th>
              <th>{tr('col_status')}</th>
            </tr>
          </thead>
          <tbody>
            {labs.map((l: any) => (
              <tr key={l.id}>
                <td>{l.name}</td>
                <td>{l.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}