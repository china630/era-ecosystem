import { useMemo, useState } from 'react';
import { ConnectorService } from '../../bindings/era/lab-connector/internal/app';
import type { Lang, MsgKey } from '../i18n';
import { DialogFrame } from '../dialogs/DialogFrame';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { formatLabDisplay } from '../lib/labValueDisplay';
import {
  boardSupportsPanelStatus,
  canSendPanel,
  collectSendableRawIds,
  hasSendablePanels,
  panelFraction,
  panelTitle,
  sendAllPlan,
  sortPanels,
  type BoardAnalyteRow,
  type BoardPanel,
} from '../lib/boardPanels';
import { localizeCode } from '../lib/localizeCode';

type BoardDetail = {
  patient?: { refCode?: string; fullName?: string };
  serverCapabilities?: string[];
  panels?: BoardPanel[];
  unordered?: BoardPanel[];
  rawResults?: unknown[];
};

type Props = {
  tr: (k: MsgKey) => string;
  lang: Lang;
  tz: string;
  fmtLocal: (iso: string, tz: string) => string;
  patientRef: string;
  board: BoardDetail;
  onSent: () => void;
  onOpenUnmatched?: () => void;
};

async function enqueueSendPanel(patientRef: string, body: Record<string, unknown>) {
  const svc = ConnectorService as typeof ConnectorService & {
    EnqueueSendPanelJSON?: (ref: string, json: string) => Promise<{ ok?: boolean; message?: string; code?: string }>;
    EnqueueCorrectPanelJSON?: (ref: string, json: string) => Promise<{ ok?: boolean; message?: string; code?: string }>;
  };
  if (!svc.EnqueueSendPanelJSON) throw new Error('EnqueueSendPanelJSON missing (regenerate bindings)');
  return svc.EnqueueSendPanelJSON(patientRef, JSON.stringify(body));
}

async function enqueueCorrect(patientRef: string, body: Record<string, unknown>) {
  const svc = ConnectorService as typeof ConnectorService & {
    EnqueueCorrectPanelJSON?: (ref: string, json: string) => Promise<{ ok?: boolean; message?: string; code?: string }>;
  };
  if (!svc.EnqueueCorrectPanelJSON) throw new Error('EnqueueCorrectPanelJSON missing');
  return svc.EnqueueCorrectPanelJSON(patientRef, JSON.stringify(body));
}

function statusBadgeKey(status: string | undefined): MsgKey | null {
  const map: Record<string, MsgKey> = {
    WAITING: 'board.itemStatus.waiting',
    PARTIAL: 'board.itemStatus.partial',
    READY: 'board.itemStatus.ready',
    SENT: 'board.itemStatus.sent',
    SENT_PARTIAL: 'board.itemStatus.sentPartial',
    NO_DEFINITION: 'board.itemStatus.noDefinition',
  };
  return map[String(status || '')] ?? null;
}

function missingFromMessage(message: string | undefined): string[] {
  if (!message) return [];
  try {
    const parsed = JSON.parse(message) as { missing?: string[] };
    if (Array.isArray(parsed.missing)) return parsed.missing.map(String);
  } catch {
    /* plain text */
  }
  return message
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('{') && !s.startsWith('['));
}

function explainSendError(res: { message?: string; code?: string } | undefined, tr: (k: MsgKey) => string): string {
  const code = res?.code || '';
  if (code) return localizeCode('send', code, tr);
  const message = res?.message || '';
  if (message.startsWith('PARTIAL_REQUIRES_CONFIRM') || message.includes('"code":"PARTIAL_REQUIRES_CONFIRM"')) {
    return localizeCode('send', 'PARTIAL_REQUIRES_CONFIRM', tr);
  }
  return message || localizeCode('send', 'send_failed', tr);
}

function analyteLabel(a: BoardAnalyteRow, lang: Lang): string {
  if (lang === 'az' && a.labelAz) return a.labelAz;
  if (lang === 'ru' && a.labelRu) return a.labelRu;
  return a.labelEn || a.code || '—';
}

function hasConflict(a: BoardAnalyteRow): a is BoardAnalyteRow & {
  conflict: { incoming?: { rawResultId?: string } };
} {
  return Boolean(a.conflict && typeof a.conflict === 'object');
}

function valueCell(
  a: BoardAnalyteRow,
  lang: Lang,
  tr: (k: MsgKey) => string,
): { text: string; warn?: string; hint?: string; locked: boolean } {
  const locked = Boolean(a.labResultId);
  const labDisp = formatLabDisplay(
    {
      valueRaw: a.valueRaw ?? a.value ?? '',
      unitRaw: a.unitDisplay,
      decimals: a.decimals,
      valueType: a.valueType,
      refText: a.refText,
      refRaw: a.refRaw,
      code: a.code,
    },
    lang,
    tr,
  );
  if (labDisp.warn) {
    return { text: '—', warn: tr('board.valueMissingDevice' as MsgKey), locked };
  }
  const unit = labDisp.unit ? ` ${labDisp.unit}` : '';
  return { text: `${labDisp.displayValue}${unit}`, warn: labDisp.warn, hint: labDisp.unitHint, locked };
}

export function BoardPanelDetail({ tr, lang, tz, fmtLocal, patientRef, board, onSent, onOpenUnmatched }: Props) {
  const panels = useMemo(() => sortPanels(board.panels || []), [board.panels]);
  const unordered = board.unordered || [];
  const [partialPanel, setPartialPanel] = useState<BoardPanel | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [includePartial, setIncludePartial] = useState(false);
  const [confirm409, setConfirm409] = useState<{ missing: string[] } | null>(null);
  const serverReady = boardSupportsPanelStatus(board);
  const [correctTarget, setCorrectTarget] = useState<{ analyte: BoardAnalyteRow; panel: BoardPanel } | null>(null);
  const [correctReason, setCorrectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const sendOne = async (panel: BoardPanel, allowPartial: boolean) => {
    const ids = collectSendableRawIds(panel);
    if (!ids.length || !panel.orderItemId) return;
    setBusy(true);
    setErr('');
    try {
      const res = await enqueueSendPanel(patientRef, {
        allowPartial,
        items: [{ labOrderItemId: panel.orderItemId, rawResultIds: ids }],
      });
      if (res?.code === 'PARTIAL_REQUIRES_CONFIRM') {
        setPartialPanel(panel);
        return;
      }
      if (!res?.ok) throw new Error(explainSendError(res, tr));
      onSent();
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
      if (allowPartial) setPartialPanel(null);
    }
  };

  const sendBulk = async (allowPartial = includePartial) => {
    const plan = sendAllPlan(panels, serverReady && allowPartial);
    if (!plan.items.length) return;
    setBusy(true);
    setErr('');
    try {
      const res = await enqueueSendPanel(patientRef, { allowPartial, items: plan.items });
      if (res?.code === 'PARTIAL_REQUIRES_CONFIRM') {
        setConfirm409({ missing: missingFromMessage(res.message) });
        setBulkOpen(true);
        return;
      }
      if (!res?.ok) throw new Error(explainSendError(res, tr));
      onSent();
      setBulkOpen(false);
      setConfirm409(null);
      setIncludePartial(false);
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const submitCorrect = async () => {
    if (!correctTarget || !hasConflict(correctTarget.analyte)) return;
    const incoming = correctTarget.analyte.conflict.incoming;
    if (!incoming?.rawResultId || !correctTarget.analyte.labResultId) return;
    if (correctReason.trim().length < 3) return;
    setBusy(true);
    try {
      const res = await enqueueCorrect(patientRef, {
        rawResultId: incoming.rawResultId,
        labResultId: correctTarget.analyte.labResultId,
        reason: correctReason.trim(),
      });
      if (!res?.ok) throw new Error(res?.message || res?.code || 'correct failed');
      setCorrectTarget(null);
      setCorrectReason('');
      onSent();
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!panels.length && !unordered.length) {
    return <p className="muted">{tr('emptyBoardDay')}</p>;
  }

  const plan = sendAllPlan(panels, false);
  const sendAllEnabled = serverReady && hasSendablePanels(panels) && !busy;

  return (
    <div className="board-panels">
      <div className="patient-board-detail-header">
        <span>
          {board.patient?.fullName || '—'}
          {board.patient?.refCode ? ` · ${board.patient.refCode}` : ''}
        </span>
        <Button
          type="button"
          variant="primary"
          disabled={!sendAllEnabled}
          title={sendAllEnabled ? undefined : tr('board.sendAllDisabled' as MsgKey)}
          onClick={() => {
            setIncludePartial(false);
            setConfirm409(null);
            setBulkOpen(true);
          }}
        >
          {tr('board.sendAll' as MsgKey)}
        </Button>
      </div>
      {err ? <p className="warn">{err}</p> : null}
      {!serverReady ? <p className="warn" role="status">{tr('board.serverStale' as MsgKey)}</p> : null}

      {panels.map((panel) => {
        const badge = serverReady ? statusBadgeKey(panel.itemStatus) : null;
        const ambiguousRows = (panel.analytes || []).filter((a) => a.ambiguous);
        return (
          <section key={panel.key || panel.orderItemId || panel.serviceCode} className="board-panel-group">
            <header className="board-panel-group__head">
              <div>
                <strong>{panelTitle(panel, lang)}</strong>
                {panel.orderCreatedAt ? (
                  <span className="muted"> · {fmtLocal(panel.orderCreatedAt, tz)}</span>
                ) : null}
                {panel.isRepeat || (panel.instanceNo ?? 0) > 1 ? (
                  <span className="badge"> #{panel.instanceNo ?? 2}</span>
                ) : null}
                <span className={`badge badge--${panel.itemStatus || 'none'}`}>
                  {badge ? tr(badge) : '—'}
                </span>
                <span className="muted"> {panelFraction(panel)}</span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={busy || !canSendPanel(panel, serverReady)}
                onClick={() => {
                  if (panel.itemStatus === 'PARTIAL' || panel.itemStatus === 'SENT_PARTIAL') {
                    setPartialPanel(panel);
                  } else {
                    void sendOne(panel, false);
                  }
                }}
              >
                {tr('board.sendPanel' as MsgKey)}
              </Button>
            </header>
            {panel.catalogUndefined || panel.itemStatus === 'NO_DEFINITION' ? (
              <p className="muted">{tr('board.noDefinition' as MsgKey)}</p>
            ) : null}
            {panel.sampleNotMarked ? (
              <p className="muted">{tr('board.sampleNotMarked' as MsgKey)}</p>
            ) : null}
            {ambiguousRows.length ? (
              <p className="warn">
                {tr('board.choiceRequired' as MsgKey)}
              </p>
            ) : null}
            <table className="data-table fixed-cols board-panel-table">
              <tbody>
                {(panel.analytes || []).map((a) => {
                  const cell = valueCell(a, lang, tr);
                  const correction = hasConflict(a);
                  return (
                    <tr key={a.code} className="board-panel-row">
                      <td>{analyteLabel(a, lang)}</td>
                      <td className="board-panel-row__value" title={cell.hint || cell.warn || cell.text}>
                        {cell.text}
                        {cell.warn ? (
                          <span className="board-panel-warn" title={cell.warn}>
                            ⚠
                          </span>
                        ) : null}
                      </td>
                      <td>{cell.locked ? '🔒' : correction ? tr('board.correction' as MsgKey) : ''}</td>
                      <td>
                        {correction ? (
                          <Button type="button" size="sm" onClick={() => setCorrectTarget({ analyte: a, panel })}>
                            {tr('board.sendCorrection' as MsgKey)}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}

      {unordered.length ? (
        <section className="board-panel-group board-panel-group--unordered">
          <header>
            <strong>{tr('board.unordered' as MsgKey)}</strong>
            <p className="muted">{tr('board.unorderedHint' as MsgKey)}</p>
            {onOpenUnmatched ? (
              <Button type="button" size="sm" variant="ghost" onClick={onOpenUnmatched}>
                {tr('board.openUnmatched' as MsgKey)}
              </Button>
            ) : null}
          </header>
        </section>
      ) : null}

      {partialPanel ? (
        <DialogFrame
          tr={tr}
          variant="compact"
          title={tr('board.partialConfirmTitle' as MsgKey)}
          open
          onCancel={() => setPartialPanel(null)}
          onOk={() => void sendOne(partialPanel, true)}
          okLabel={tr('board.sendPanel' as MsgKey)}
        >
          <p>
            {tr('board.partialConfirmBody' as MsgKey).replace(
              '{codes}',
              (partialPanel.missingCodes || []).join(', ') || '—',
            )}
          </p>
        </DialogFrame>
      ) : null}

      {bulkOpen ? (
        <DialogFrame
          tr={tr}
          variant="compact"
          title={tr('board.sendAll' as MsgKey)}
          open
          onCancel={() => {
            setBulkOpen(false);
            setConfirm409(null);
          }}
          onOk={() => void sendBulk(includePartial || Boolean(confirm409))}
          okLabel={tr('board.sendPanel' as MsgKey)}
          cancelLabel={tr('dlg.cancel' as MsgKey)}
        >
          <p>{tr('board.sendAllReadyList' as MsgKey)}</p>
          <ul>
            {plan.ready.map((p) => (
              <li key={p.key || p.orderItemId}>{panelTitle(p, lang)}</li>
            ))}
          </ul>
          {plan.partial.length ? (
            <>
              <p>{tr('board.sendAllPartialList' as MsgKey)}</p>
              <ul>
                {plan.partial.map((p) => (
                  <li key={p.key || p.orderItemId}>
                    {panelTitle(p, lang)}
                    {(p.missingCodes || []).length ? ` — ${(p.missingCodes || []).join(', ')}` : ''}
                  </li>
                ))}
              </ul>
              <Checkbox
                label={tr('board.bulkIncludePartial' as MsgKey)}
                checked={includePartial}
                onCheckedChange={setIncludePartial}
              />
            </>
          ) : null}
          {confirm409 ? (
            <p className="warn">
              {tr('code.PARTIAL_REQUIRES_CONFIRM' as MsgKey)} {(confirm409.missing || []).join(', ')}
            </p>
          ) : null}
        </DialogFrame>
      ) : null}

      {correctTarget ? (
        <DialogFrame
          tr={tr}
          variant="compact"
          title={tr('board.correctionTitle' as MsgKey)}
          open
          onCancel={() => setCorrectTarget(null)}
          onOk={() => void submitCorrect()}
          okDisabled={correctReason.trim().length < 3 || busy}
          okLabel={tr('board.sendCorrection' as MsgKey)}
        >
          <label>
            {tr('board.correctionReason' as MsgKey)}
            <textarea rows={3} value={correctReason} onChange={(e) => setCorrectReason(e.target.value)} />
          </label>
        </DialogFrame>
      ) : null}
    </div>
  );
}