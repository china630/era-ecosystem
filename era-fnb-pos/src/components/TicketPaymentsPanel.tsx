"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CatalogField,
  MODAL_CHECKBOX_CLASS,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { FnbApiError } from "@/lib/api/client";
import {
  addTicketPayment,
  closeTicket,
  deferTicketToHub,
  removeTicketPayment,
  type TicketPaymentRow,
} from "@/lib/api/tickets";
import { newClientOpId } from "@/lib/offline/stage1-queue";

type DeviceRow = { id: string; label?: string; kind?: string };

type Props = {
  ticketId: string;
  dueAzn: number;
  canPay: boolean;
  fiscalRoute: string | null;
  onPaid: (result?: { amount?: number; slip?: unknown }) => void;
  onRefresh?: () => void;
  /** Guest count for Bərabər / Qonaq split modes. */
  guestCount?: number;
  /** Service channel for delivery/takeaway pay depth. */
  serviceChannel?: string | null;
  /** Optional: after «Böl və ödə» — parent should reload tickets. */
  onSplit?: () => void;
};

type SplitMode = "TAM" | "EQUAL" | "BY_SEAT" | "BY_PRODUCT" | "AMOUNT";

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export default function TicketPaymentsPanel({
  ticketId,
  dueAzn,
  canPay,
  fiscalRoute,
  onPaid,
  onRefresh,
  guestCount = 1,
  serviceChannel = null,
  onSplit,
}: Props) {
  const t = useTranslations("orders");
  const tc = useTranslations("common");
  const [payments, setPayments] = useState<TicketPaymentRow[]>([]);
  const [amount, setAmount] = useState("");
  const [cashTendered, setCashTendered] = useState("");
  const [method, setMethod] = useState("CASH");
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [bankRefOn, setBankRefOn] = useState(false);
  const [rrn, setRrn] = useState("");
  const [authCode, setAuthCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [splitMode, setSplitMode] = useState<SplitMode>("TAM");
  const [equalN, setEqualN] = useState(String(Math.max(1, guestCount)));
  const [selectedLineIds, setSelectedLineIds] = useState<string[]>([]);
  const [ticketLines, setTicketLines] = useState<
    Array<{ id: string; description: string; qty: number; unitPriceAzn: number }>
  >([]);
  const deliveryLike =
    serviceChannel === "DELIVERY" || serviceChannel === "TAKEAWAY";

  const viaHub = fiscalRoute === "VIA_HOTEL_HUB";
  const folio = fiscalRoute === "HOTEL_FOLIO";

  const approvedSum = useMemo(
    () =>
      payments
        .filter((p) => (p.status ?? "APPROVED") === "APPROVED")
        .reduce((s, p) => s + num(p.amountAzn), 0),
    [payments],
  );
  const remaining = Math.max(0, Math.round((dueAzn - approvedSum) * 100) / 100);

  const reloadPayments = useCallback(async () => {
    try {
      const res = await fetch(`/api/tickets/${ticketId}`);
      const data = await res.json().catch(() => null);
      const ticket = data?.ticket ?? data;
      const list = (ticket?.payments ?? data?.payments ?? []) as TicketPaymentRow[];
      if (Array.isArray(list)) {
        setPayments(
          list.map((p) => ({
            ...p,
            amountAzn: Number(
              (p as { amountAzn?: unknown; amount?: unknown }).amountAzn ??
                (p as { amount?: unknown }).amount ??
                0,
            ),
          })),
        );
      }
      const lines = Array.isArray(ticket?.lines) ? ticket.lines : [];
      setTicketLines(
        lines.map(
          (l: {
            id: string;
            description: string;
            qty: number;
            unitPriceAzn: unknown;
          }) => ({
            id: l.id,
            description: l.description,
            qty: l.qty,
            unitPriceAzn: Number(l.unitPriceAzn),
          }),
        ),
      );
    } catch {
      /* ignore */
    }
  }, [ticketId]);

  useEffect(() => {
    void reloadPayments();
    void fetch("/api/fiscal/devices")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = Array.isArray(d?.devices) ? (d.devices as DeviceRow[]) : [];
        setDevices(list.filter((x) => !x.kind || x.kind === "BANK_POS"));
      })
      .catch(() => undefined);
    void fetch("/api/admin/fnb-settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setBankRefOn(d?.settings?.["payments.bankRefFieldsEnabled"] === true);
      })
      .catch(() => undefined);
  }, [ticketId, reloadPayments]);

  useEffect(() => {
    if (splitMode === "TAM") {
      setAmount(remaining > 0 ? remaining.toFixed(2) : "");
      return;
    }
    if (splitMode === "EQUAL") {
      const n = Math.max(1, Number(equalN) || guestCount || 1);
      const slice = Math.round((remaining / n) * 100) / 100;
      setAmount(slice > 0 ? slice.toFixed(2) : "");
      return;
    }
    if (splitMode === "BY_SEAT") {
      const n = Math.max(1, guestCount || 1);
      const slice = Math.round((remaining / n) * 100) / 100;
      setAmount(slice > 0 ? slice.toFixed(2) : "");
      return;
    }
    if (splitMode === "BY_PRODUCT" && selectedLineIds.length > 0) {
      const sum = ticketLines
        .filter((l) => selectedLineIds.includes(l.id))
        .reduce((s, l) => s + l.qty * l.unitPriceAzn, 0);
      setAmount(sum > 0 ? sum.toFixed(2) : "");
    }
  }, [remaining, splitMode, equalN, guestCount, selectedLineIds, ticketLines]);

  async function splitAndPay() {
    if (!selectedLineIds.length || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tickets/${ticketId}/split`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineIds: selectedLineIds }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("splitSelected"));
        return;
      }
      showSuccess(t("splitSelected"));
      setSelectedLineIds([]);
      onSplit?.();
      onRefresh?.();
      await reloadPayments();
    } finally {
      setBusy(false);
    }
  }

  async function addTender() {
    if (!canPay || viaHub || busy) return;
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showApiError({ error: t("nothingToPay") });
      return;
    }
    if (method === "CARD" && devices.length > 1 && !deviceId) {
      showApiError({ error: t("pickTerminal") });
      return;
    }
    setBusy(true);
    const body = {
      method,
      amount: amt,
      ...(method === "CASH" && cashTendered
        ? { cashTendered: Number(cashTendered) }
        : {}),
      ...(method === "CARD"
        ? {
            kitBankDeviceId: deviceId || undefined,
            terminalLabel: devices.find((d) => d.id === deviceId)?.label,
            ...(bankRefOn && rrn.trim() ? { rrn: rrn.trim() } : {}),
            ...(bankRefOn && authCode.trim() ? { authCode: authCode.trim() } : {}),
          }
        : {}),
      clientOpId: newClientOpId(),
    };
    try {
      const { data } = await addTicketPayment(ticketId, body);
      if (Array.isArray(data.payments)) setPayments(data.payments);
      else if (data.payment) {
        setPayments((prev) => {
          const next = prev.filter((p) => p.id !== data.payment!.id);
          next.push({
            ...data.payment!,
            amountAzn: Number(
              (data.payment as { amountAzn?: unknown }).amountAzn ?? 0,
            ),
          });
          return next;
        });
      } else await reloadPayments();
      setAmount("");
      setCashTendered("");
      setRrn("");
      setAuthCode("");
      showSuccess(t("tenderAdded"));
      onRefresh?.();
    } catch (err) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        window.dispatchEvent(
          new CustomEvent("era-fnb-offline", {
            detail: { kind: "payment", ticketId, payload: body },
          }),
        );
        showApiError({ error: t("queuedOffline") });
      } else if (err instanceof FnbApiError) {
        showApiError(err.body, tc("failed"));
      } else {
        showApiError({}, tc("failed"));
      }
    } finally {
      setBusy(false);
    }
  }

  async function dropPayment(pid: string) {
    setBusy(true);
    try {
      await removeTicketPayment(ticketId, pid);
      await reloadPayments();
      onRefresh?.();
    } catch (err) {
      if (err instanceof FnbApiError) showApiError(err.body, tc("failed"));
      else showApiError({}, tc("failed"));
    } finally {
      setBusy(false);
    }
  }

  async function doClose() {
    if (!canPay || viaHub || busy) return;
    if (remaining > 0.009) {
      showApiError({ error: t("payRemaining", { amount: remaining.toFixed(2) }) });
      return;
    }
    setBusy(true);
    try {
      const { data } = await closeTicket(ticketId, {
        print: true,
        clientOpId: newClientOpId(),
      });
      onPaid({ amount: dueAzn, slip: (data as { slip?: unknown })?.slip });
    } catch (err) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        window.dispatchEvent(
          new CustomEvent("era-fnb-offline", {
            detail: { kind: "close", ticketId, payload: { print: true } },
          }),
        );
        showApiError({ error: t("queuedOffline") });
      } else if (err instanceof FnbApiError) {
        showApiError(err.body, tc("failed"));
      } else {
        showApiError({}, tc("failed"));
      }
    } finally {
      setBusy(false);
    }
  }

  async function sendToReception() {
    if (busy) return;
    setBusy(true);
    try {
      await deferTicketToHub(ticketId);
      showSuccess(t("deferSuccess"));
      onPaid({ amount: dueAzn });
    } catch (err) {
      if (err instanceof FnbApiError) showApiError(err.body, t("deferFailed"));
      else showApiError({}, t("deferFailed"));
    } finally {
      setBusy(false);
    }
  }

  if (viaHub) {
    return (
      <div className="mt-3 space-y-2">
        <p className="m-0 text-xs text-[#7F8C8D]">{t("hubPayHint")}</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <a
            className={`${SECONDARY_BUTTON_CLASS} flex min-h-14 items-center justify-center text-center`}
            href={`/print/adisyon/${ticketId}`}
            target="_blank"
            rel="noreferrer"
          >
            {t("printAdisyon")}
          </a>
          <button
            type="button"
            className={`${PRIMARY_BUTTON_CLASS} min-h-14`}
            disabled={busy}
            onClick={() => void sendToReception()}
          >
            {t("sendToReception")}
          </button>
        </div>
      </div>
    );
  }

  if (folio) {
    return <p className="mt-3 text-xs text-[#7F8C8D]">{t("inHouseHint")}</p>;
  }

  return (
    <div className="mt-3 space-y-3">
      {deliveryLike ? (
        <p className="m-0 text-xs text-[#7F8C8D]">{t("deliveryPayHint")}</p>
      ) : null}
      {payments.length > 0 ? (
        <ul className="m-0 list-none space-y-1 p-0 text-sm">
          {payments.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 rounded border border-[#ECF0F1] px-2 py-1"
            >
              <span>
                {p.method} · {num(p.amountAzn).toFixed(2)}
                {p.terminalLabel ? ` · ${p.terminalLabel}` : ""}
                {p.rrn ? ` · ${p.rrn}` : ""}
              </span>
              {(p.status ?? "APPROVED") === "APPROVED" ? (
                <button
                  type="button"
                  className="text-xs text-[#C0392B]"
                  disabled={busy}
                  onClick={() => void dropPayment(p.id)}
                >
                  ×
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="m-0 text-xs text-[#7F8C8D]">
        {t("remainingDue", { amount: remaining.toFixed(2) })}
      </p>
      <CatalogField
        kind="CLOSED_SMALL"
        label={t("splitMode")}
        options={[
          { value: "TAM", label: t("splitModeTam") },
          { value: "EQUAL", label: t("splitModeEqual") },
          { value: "BY_SEAT", label: t("splitModeBySeat") },
          { value: "BY_PRODUCT", label: t("splitModeByProduct") },
          { value: "AMOUNT", label: t("splitModeAmount") },
        ]}
        value={splitMode}
        onChange={(next) => setSplitMode(String(next ?? "TAM") as SplitMode)}
      />
      {splitMode === "EQUAL" ? (
        <label className="block text-xs text-[#7F8C8D]">
          {t("splitEqualN")}
          <input
            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
            value={equalN}
            onChange={(e) => setEqualN(e.target.value)}
            inputMode="numeric"
          />
        </label>
      ) : null}
      {splitMode === "BY_PRODUCT" ? (
        <ul className="m-0 max-h-32 list-none space-y-1 overflow-y-auto p-0 text-xs">
          {ticketLines.map((line) => (
            <li key={line.id}>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className={MODAL_CHECKBOX_CLASS}
                  checked={selectedLineIds.includes(line.id)}
                  onChange={() =>
                    setSelectedLineIds((prev) =>
                      prev.includes(line.id)
                        ? prev.filter((id) => id !== line.id)
                        : [...prev, line.id],
                    )
                  }
                />
                <span>
                  {line.qty}× {line.description} ·{" "}
                  {(line.qty * line.unitPriceAzn).toFixed(2)}
                </span>
              </label>
            </li>
          ))}
          <button
            type="button"
            className={`${SECONDARY_BUTTON_CLASS} mt-1 min-h-14 w-full`}
            disabled={busy || selectedLineIds.length === 0}
            onClick={() => void splitAndPay()}
          >
            {t("splitAndPay")}
          </button>
        </ul>
      ) : null}
      <CatalogField
        kind="CLOSED_SMALL"
        label={t("tenderMethod")}
        options={[
          { value: "CASH", label: t("payCash") },
          { value: "CARD", label: t("payCard") },
          { value: "TRANSFER", label: t("payTransfer") },
        ]}
        value={method}
        onChange={(next) => setMethod(String(next ?? "CASH"))}
      />
      <label className="block text-xs text-[#7F8C8D]">
        {t("tenderAmount")}
        <input
          className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
          value={amount}
          onChange={(e) => {
            setSplitMode("AMOUNT");
            setAmount(e.target.value);
          }}
          inputMode="decimal"
        />
      </label>
      {method === "CASH" ? (
        <label className="block text-xs text-[#7F8C8D]">
          {t("cashReceived")}
          <input
            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
            value={cashTendered}
            onChange={(e) => setCashTendered(e.target.value)}
            inputMode="decimal"
          />
        </label>
      ) : null}
      {method === "CARD" ? (
        <>
          <p className="m-0 text-xs text-[#7F8C8D]">{t("cardExternalHint")}</p>
          {devices.length > 0 ? (
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("bankTerminal")}
              options={devices.map((d) => ({
                value: d.id,
                label: d.label ?? d.id,
              }))}
              value={deviceId}
              onChange={(next) => setDeviceId(String(next ?? ""))}
            />
          ) : null}
          {bankRefOn ? (
            <>
              <label className="block text-xs text-[#7F8C8D]">
                RRN
                <input
                  className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                  value={rrn}
                  onChange={(e) => setRrn(e.target.value)}
                />
              </label>
              <label className="block text-xs text-[#7F8C8D]">
                Auth
                <input
                  className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                  value={authCode}
                  onChange={(e) => setAuthCode(e.target.value)}
                />
              </label>
            </>
          ) : null}
        </>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`${SECONDARY_BUTTON_CLASS} min-h-14`}
          disabled={busy || !canPay}
          onClick={() => void addTender()}
        >
          {t("savePayments")}
        </button>
        <button
          type="button"
          className={`${PRIMARY_BUTTON_CLASS} min-h-14`}
          disabled={busy || !canPay || remaining > 0.009}
          onClick={() => void doClose()}
        >
          {t("closeCheck")}
        </button>
      </div>
      <a
        className="block text-center text-xs text-[#2980B9] underline"
        href={`/print/adisyon/${ticketId}`}
        target="_blank"
        rel="noreferrer"
      >
        {t("printAdisyon")}
      </a>
    </div>
  );
}
