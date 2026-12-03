'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  EraListFilterBar,
  useDebouncedValue,
  Field,
  FieldSelect,
  MODAL_FIELD_LABEL_CLASS,
  MODAL_INPUT_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';
import { bakuDateDisplay } from '@era/satellite-kit/time';
import { HotelDataGrid } from '@/components/HotelDataGrid';
import { EraModal, EraModalFooter } from '@/components/EraModal';
import { useAuth } from '@/hooks/useAuth';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { parsePendingReceiptLines } from '@/lib/pending-receipt-lines';
import { collapsePendingBaskets, type BasketGridRow } from '@/lib/pending-baskets';

type PendingRow = {
  id: string;
  sourceSystem: string;
  sourceRef: string;
  amount: string | number;
  currency: string;
  sku: string | null;
  qty: number;
  description: string;
  payerLabel: string | null;
  revenueCode?: string | null;
  createdAt: string;
  businessDate: string;
  basketRef?: string | null;
};

type GridRow = BasketGridRow<PendingRow>;

type PayTenderRow = {
  id: string;
  method: 'CASH' | 'CARD';
  amount: string;
  bankTerminalId: string;
};

const BANK_REF_FIELDS_ENABLED = false;

function newPayTenderRow(amount = ''): PayTenderRow {
  return {
    id: Math.random().toString(36).slice(2, 9),
    method: 'CASH',
    amount,
    bankTerminalId: '',
  };
}

export default function FrontCashPendingPage() {
  const { can } = useAuth();
  const t = useTranslations('frontCashPending');
  const tc = useTranslations('common');
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<GridRow | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidOpen, setVoidOpen] = useState(false);
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [payTenders, setPayTenders] = useState<PayTenderRow[]>([]);
  const [bankTerminals, setBankTerminals] = useState<Array<{ id: string; label: string }>>([]);
  const [listStatus, setListStatus] = useState<'PENDING' | 'PAID'>('PENDING');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/settlement/pending?status=${listStatus}`);
      const data = await res.json();
      if (!res.ok) {
        showApiError(data, tc('loadError'));
        return;
      }
      setRows(Array.isArray(data) ? data : []);
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : tc('loadError') });
    } finally {
      setLoading(false);
    }
  }, [tc, listStatus]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!receipt) {
      setPayTenders([]);
      return;
    }
    setPayTenders([newPayTenderRow(Number(receipt.amount).toFixed(2))]);
    void fetch('/api/fiscal/devices?kind=BANK_POS')
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { devices?: { id: string; label: string }[] } | null) => {
        const devices = body?.devices ?? [];
        setBankTerminals(devices.map((row) => ({ id: row.id, label: row.label })));
      })
      .catch(() => setBankTerminals([]));
  }, [receipt]);

  function tenderPayload() {
    return payTenders
      .map((row) => {
        const amount = Number(row.amount);
        if (!Number.isFinite(amount) || amount <= 0) return null;
        return {
          method: row.method,
          amount,
          ...(row.method === 'CARD' && row.bankTerminalId.trim()
            ? { bankTerminalId: row.bankTerminalId.trim() }
            : {}),
        };
      })
      .filter(Boolean);
  }

  function tenderSumOk() {
    if (!receipt) return false;
    const lines = tenderPayload();
    if (lines.length === 0) return false;
    const sum = lines.reduce((s, row) => s + (row?.amount ?? 0), 0);
    return Math.abs(sum - Number(receipt.amount)) <= 0.01;
  }

  async function submitPay() {
    if (!receipt || !tenderSumOk()) return;
    setBusy(true);
    const basket = Boolean(receipt.basketRef) && receipt.basketCount > 1;
    const lines = tenderPayload() as Array<{ method: 'CASH' | 'CARD'; amount: number; bankTerminalId?: string }>;
    try {
      const res = await fetch(
        basket
          ? '/api/settlement/pending/basket/pay'
          : `/api/settlement/pending/${receipt.members[0]?.id ?? receipt.id}/pay`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            basket
              ? { basketRef: receipt.basketRef, tenders: lines }
              : { tenders: lines },
          ),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Money may already be PAID on the server (legacy 500 after callback fail) — refresh list.
        const msg = typeof data?.error === 'string' ? data.error : '';
        if (/paid,\s*but/i.test(msg)) {
          setReceipt(null);
          showApiError(data, t('payFailed'));
          void load();
          return;
        }
        showApiError(data, t('payFailed'));
        return;
      }
      setReceipt(null);
      if (typeof data?.warning === 'string' && data.warning.trim()) {
        showApiError({ error: data.warning }, t('payFailed'));
      } else {
        showSuccess(t('paySuccess'));
      }
      void load();
    } finally {
      setBusy(false);
    }
  }

  async function closedAction(
    pendingId: string,
    action: 'CHANGE_TENDER' | 'REFUND_CASH' | 'TRANSFER_TO_ROOM',
  ) {
    const managerPin = window.prompt(t('managerPinPrompt') || 'PIN');
    if (!managerPin || managerPin.trim().length < 4) return;
    let roomNumberLabel: string | undefined;
    if (action === 'TRANSFER_TO_ROOM') {
      roomNumberLabel = window.prompt(t('roomPrompt') || 'Room')?.trim() || undefined;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/settlement/pending/${pendingId}/closed-actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          managerPin: managerPin.trim(),
          ...(action === 'CHANGE_TENDER' ? { method: 'CASH' } : {}),
          ...(roomNumberLabel ? { roomNumberLabel } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('closedActionFailed'));
        return;
      }
      showSuccess(t('closedActionOk'));
      if (typeof data?.todoVerify === 'string') {
        showSuccess(t('closedCheckParityHint'));
      }
      setReceipt(null);
      void load();
    } finally {
      setBusy(false);
    }
  }

  async function voidPending() {
    if (!receipt || voidReason.trim().length < 3) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/settlement/pending/${receipt.id}/void`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: voidReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showApiError(data, t('voidFailed'));
        return;
      }
      setVoidOpen(false);
      setVoidReason('');
      setReceipt(null);
      showSuccess(t('voidSuccess'));
      void load();
    } finally {
      setBusy(false);
    }
  }

  const canPay = can(PERMISSIONS.FOLIO_PAYMENT);
  const canVoid = can(PERMISSIONS.FOLIO_VOID);
  const collapsed = useMemo(() => collapsePendingBaskets(rows), [rows]);
  const visibleRows = useMemo(() => {
    const needle = debouncedQ.trim().toLowerCase();
    if (!needle) return collapsed;
    return collapsed.filter((row) =>
      `${row.sourceSystem} ${row.basketRef ?? ''} ${row.sourceRef} ${row.sku ?? ''} ${row.payerLabel ?? ''} ${row.description} ${row.members.map((member) => member.description).join(' ')}`
        .toLowerCase()
        .includes(needle),
    );
  }, [collapsed, debouncedQ]);

  const receiptLines = useMemo(() => {
    if (!receipt) return [] as Array<{ qty: number; name: string; amount: number; currency: string }>;
    if (receipt.basketRef?.trim()) {
      return receipt.members.map((member) => ({
        qty: member.qty ?? 1,
        name: member.description,
        amount: Number(member.amount),
        currency: member.currency,
      }));
    }
    const parsed = parsePendingReceiptLines(receipt.description);
    const hasExplicitQty = /(?:^|: |\s)\d+(?:[.,]\d+)?\s*[x×]\s+/i.test(receipt.description);
    if (parsed.length > 1 || (parsed.length === 1 && hasExplicitQty)) {
      const qtySum = Math.max(1, parsed.reduce((sum, row) => sum + row.qty, 0));
      return parsed.map((line) => ({
        qty: line.qty,
        name: line.name,
        amount:
          parsed.length === 1
            ? Number(receipt.amount)
            : Math.round((Number(receipt.amount) / qtySum) * line.qty * 100) / 100,
        currency: receipt.currency,
      }));
    }
    return [
      {
        qty: receipt.qty ?? 1,
        name: receipt.description || receipt.sku || '—',
        amount: Number(receipt.amount),
        currency: receipt.currency,
      },
    ];
  }, [receipt]);

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <div className="mb-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={`${listStatus === 'PENDING' ? PRIMARY_BUTTON_CLASS : SECONDARY_BUTTON_CLASS} min-h-14`}
          onClick={() => setListStatus('PENDING')}
        >
          {t('tabPending')}
        </button>
        <button
          type="button"
          className={`${listStatus === 'PAID' ? PRIMARY_BUTTON_CLASS : SECONDARY_BUTTON_CLASS} min-h-14`}
          onClick={() => setListStatus('PAID')}
        >
          {t('tabPaid')}
        </button>
      </div>
      <EraListFilterBar resetLabel={tc('filterReset')} onReset={() => setQ('')}>
        <Field
          label={tc('search')}
          preset="longText"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </EraListFilterBar>
      <HotelDataGrid<GridRow & Record<string, unknown>>
        columns={[
          { key: 'sourceSystem', header: t('colSource') },
          {
            key: 'sourceRef',
            header: t('colRef'),
            render: (r) => (r.basketCount > 1 ? t('basketLines', { count: r.basketCount }) : r.sourceRef.slice(0, 12)),
          },
          { key: 'payerLabel', header: t('colPayer'), render: (r) => r.payerLabel ?? '—' },
          { key: 'sku', header: t('colSku'), render: (r) => (r.basketCount > 1 ? '—' : r.sku ?? '—') },
          { key: 'qty', header: t('colQty'), render: (r) => (r.basketCount > 1 ? String(r.basketCount) : String(r.qty ?? 1)) },
          { key: 'description', header: t('colDescription') },
          {
            key: 'amount',
            header: t('colAmount'),
            render: (r) => `${Number(r.amount).toFixed(2)} ${r.currency}`,
          },
        ]}
        rows={visibleRows as (GridRow & Record<string, unknown>)[]}
        rowKey={(r) => r.id}
        onRowDoubleClick={(r) => {
          setReceipt(r);
          setVoidOpen(false);
          setVoidReason('');
        }}
        emptyMessage={loading ? tc('loading') : t('empty')}
      />

      <EraModal
        open={Boolean(receipt) && !voidOpen}
        onClose={() => setReceipt(null)}
        title={t('receiptTitle')}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setReceipt(null)}>
              {tc('cancel')}
            </button>
            {listStatus === 'PENDING' && canVoid && receipt?.basketCount === 1 ? (
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                onClick={() => setVoidOpen(true)}
              >
                {t('void')}
              </button>
            ) : null}
            {listStatus === 'PENDING' && canPay ? (
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                disabled={busy || !tenderSumOk()}
                onClick={() => void submitPay()}
              >
                {t('payConfirm')}
              </button>
            ) : null}
            {listStatus === 'PAID' && canPay && receipt ? (
              <>
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => void closedAction(receipt.members[0]?.id ?? receipt.id, 'CHANGE_TENDER')}
                >
                  {t('changeTender')}
                </button>
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => void closedAction(receipt.members[0]?.id ?? receipt.id, 'REFUND_CASH')}
                >
                  {t('refundCash')}
                </button>
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => void closedAction(receipt.members[0]?.id ?? receipt.id, 'TRANSFER_TO_ROOM')}
                >
                  {t('transferToRoom')}
                </button>
              </>
            ) : null}
          </div>
        }
      >
        {receipt ? (
          <div className="space-y-3 font-mono text-sm">
            <div className="space-y-1 border-b border-dashed border-[#D5DADF] pb-3 text-center text-xs text-[#7F8C8D]">
              <p className="text-[13px] font-semibold text-[#2C3E50]">
                {receipt.payerLabel?.trim() || receipt.sourceSystem}
              </p>
              <p>
                {receipt.basketCount > 1
                  ? t('basketLines', { count: receipt.basketCount })
                  : `${receipt.sourceSystem} · ${receipt.sourceRef.slice(0, 12)}`}
              </p>
              <p>
                {receipt.businessDate
                  ? bakuDateDisplay(String(receipt.businessDate).slice(0, 10))
                  : '—'}
              </p>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#D5DADF] text-left text-xs text-[#7F8C8D]">
                  <th className="py-1 pr-2 font-medium">{t('lineQty')}</th>
                  <th className="py-1 font-medium">{t('lineName')}</th>
                  <th className="py-1 pl-2 text-right font-medium">{t('lineAmount')}</th>
                </tr>
              </thead>
              <tbody>
                {receiptLines.map((line, i) => (
                  <tr key={`${line.name}-${i}`} className="border-b border-dashed border-[#EEF1F4] last:border-0">
                    <td className="py-1.5 pr-2 align-top tabular-nums">{line.qty}</td>
                    <td className="py-1.5 align-top">{line.name}</td>
                    <td className="py-1.5 pl-2 text-right align-top tabular-nums whitespace-nowrap">
                      {line.amount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-baseline justify-between border-t border-dashed border-[#D5DADF] pt-3">
              <span className="text-xs uppercase tracking-wide text-[#7F8C8D]">{t('total')}</span>
              <span className="text-base font-semibold tabular-nums text-[#2C3E50]">
                {Number(receipt.amount).toFixed(2)} {receipt.currency}
              </span>
            </div>
            <p className="text-xs text-[#7F8C8D]">{t('amountReadOnly')}</p>
            {canPay ? (
              <div className="space-y-3 border-t border-dashed border-[#D5DADF] pt-3">
                <p className="text-xs text-[#7F8C8D]">{t('cardPayHint')}</p>
                {payTenders.map((row) => (
                  <div key={row.id} className="grid gap-2 rounded border border-[#EEF1F4] p-2 sm:grid-cols-2">
                    <FieldSelect
                      label={t('tenderMethod')}
                      preset="select"
                      value={row.method}
                      onChange={(e) => {
                        const method = e.target.value === 'CARD' ? 'CARD' : 'CASH';
                        setPayTenders((prev) =>
                          prev.map((item) => (item.id === row.id ? { ...item, method } : item)),
                        );
                      }}
                    >
                      <option value="CASH">{t('payCash')}</option>
                      <option value="CARD">{t('payCard')}</option>
                    </FieldSelect>
                    <Field
                      label={t('tenderAmount')}
                      preset="amount"
                      value={row.amount}
                      onChange={(e) => {
                        const amount = e.target.value;
                        setPayTenders((prev) =>
                          prev.map((item) => (item.id === row.id ? { ...item, amount } : item)),
                        );
                      }}
                    />
                    {row.method === 'CARD' && bankTerminals.length > 0 ? (
                      <FieldSelect
                        label={t('bankTerminal')}
                        preset="selectWide"
                        value={row.bankTerminalId}
                        onChange={(e) => {
                          const bankTerminalId = e.target.value;
                          setPayTenders((prev) =>
                            prev.map((item) => (item.id === row.id ? { ...item, bankTerminalId } : item)),
                          );
                        }}
                      >
                        <option value="">{t('bankTerminalPick')}</option>
                        {bankTerminals.map((device) => (
                          <option key={device.id} value={device.id}>
                            {device.label}
                          </option>
                        ))}
                      </FieldSelect>
                    ) : null}
                    {payTenders.length > 1 ? (
                      <div className="flex items-end sm:col-span-2">
                        <button
                          type="button"
                          className={SECONDARY_BUTTON_CLASS}
                          onClick={() => setPayTenders((prev) => prev.filter((item) => item.id !== row.id))}
                        >
                          {t('removeTender')}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={SECONDARY_BUTTON_CLASS}
                    onClick={() => {
                      const total = Number(receipt.amount);
                      const used = payTenders.reduce((s, row) => s + (Number(row.amount) || 0), 0);
                      const left = Math.max(0, Math.round((total - used) * 100) / 100);
                      if (left > 0.009) {
                        setPayTenders((prev) => [...prev, newPayTenderRow(left.toFixed(2))]);
                      }
                    }}
                  >
                    {t('addTender')}
                  </button>
                  {!tenderSumOk() ? (
                    <span className="text-xs text-amber-700">{t('tenderSumMismatch')}</span>
                  ) : null}
                </div>
                {BANK_REF_FIELDS_ENABLED ? (
                  <p className="text-xs text-[#7F8C8D]">TODO: bankRefFieldsEnabled</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </EraModal>

      <EraModal
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        title={t('voidModalTitle')}
        footer={
          <EraModalFooter
            onCancel={() => setVoidOpen(false)}
            onSubmit={() => void voidPending()}
            busy={busy}
            submitDisabled={voidReason.trim().length < 3}
            submitLabel={t('voidConfirm')}
          />
        }
      >
        <label className={MODAL_FIELD_LABEL_CLASS}>
          {t('voidReason')}
          <input
            className={MODAL_INPUT_CLASS}
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
          />
        </label>
      </EraModal>
    </>
  );
}
