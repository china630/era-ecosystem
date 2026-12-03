"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import FbPosNav from "@/components/FbPosNav";
import {
  CARD_CONTAINER_CLASS,
  PageHeader,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";

type FiscalTicketRow = {
  id: string;
  fiscalStatus: string;
  fiscalRoute: string | null;
  fiscalReceiptId: string | null;
  fiscalReceiptNo: string | null;
  fiscalError: string | null;
  closedAt: string | null;
  totalAzn: number;
  tableCode: string | null;
  outletCode: string;
};

const RETRY_STATUSES = new Set(["PENDING", "NOT_CONFIGURED", "FAILED"]);

export default function FiscalStatusPage() {
  const t = useTranslations("admin.fiscalStatus");
  const tNav = useTranslations("nav");
  const [rows, setRows] = useState<FiscalTicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadRows = useCallback(() => {
    setLoading(true);
    return fetch("/api/admin/fiscal-status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setRows(Array.isArray(d?.tickets) ? d.tickets : []);
      })
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const STATUS_KEYS = [
    "PENDING",
    "NOT_CONFIGURED",
    "FAILED",
    "SKIPPED_PARENT",
    "DELEGATED_HOTEL",
    "DONE",
  ] as const;

  function statusLabel(code: string) {
    if ((STATUS_KEYS as readonly string[]).includes(code)) {
      return t(`status_${code}` as "status_PENDING");
    }
    return code;
  }

  async function runRetry(ticketId: string) {
    const pin = window.prompt(t("promptPin"));
    if (pin === null || pin.trim() === "") return;
    setBusyId(ticketId);
    setActionError(null);
    try {
      const res = await fetch(`/api/tickets/${ticketId}/fiscal/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ managerPin: pin.trim() }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setActionError(body?.error ?? t("actionFailed"));
        return;
      }
      await loadRows();
    } catch {
      setActionError(t("actionFailed"));
    } finally {
      setBusyId(null);
    }
  }

  async function runManualMark(ticketId: string) {
    const pin = window.prompt(t("promptPin"));
    if (pin === null || pin.trim() === "") return;
    const receiptId = window.prompt(t("promptReceiptId"));
    if (receiptId === null || receiptId.trim() === "") return;
    const receiptNo = window.prompt(t("promptReceiptNoOptional"));
    setBusyId(ticketId);
    setActionError(null);
    try {
      const res = await fetch(`/api/tickets/${ticketId}/fiscal/manual-mark`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          managerPin: pin.trim(),
          fiscalReceiptId: receiptId.trim(),
          ...(receiptNo?.trim() ? { fiscalReceiptNo: receiptNo.trim() } : {}),
        }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setActionError(body?.error ?? t("actionFailed"));
        return;
      }
      await loadRows();
    } catch {
      setActionError(t("actionFailed"));
    } finally {
      setBusyId(null);
    }
  }

  function showFiscalActions(row: FiscalTicketRow) {
    return row.fiscalRoute === "DIRECT" && RETRY_STATUSES.has(row.fiscalStatus);
  }

  return (
    <>
      <FbPosNav />
      <PageHeader
        title={t("title")}
        actions={
          <Link href="/sales" className={SECONDARY_BUTTON_CLASS}>
            {tNav("sales")}
          </Link>
        }
      />
      <p className="mt-1 text-sm text-[#7F8C8D]">{t("subtitle")}</p>
      {actionError ? (
        <p className="mt-2 text-sm text-[#C0392B]" role="alert">
          {actionError}
        </p>
      ) : null}

      <table className={`${CARD_CONTAINER_CLASS} mt-4 w-full text-left text-sm`}>
        <thead>
          <tr className="border-b border-[#D5DADF] text-[#7F8C8D]">
            <th className="p-3">{t("colTicket")}</th>
            <th className="p-3">{t("colStatus")}</th>
            <th className="p-3">{t("colRoute")}</th>
            <th className="p-3">{t("colClosed")}</th>
            <th className="p-3">{t("colReceipt")}</th>
            <th className="p-3 text-right">{t("colTotal")}</th>
            <th className="p-3">{t("colActions")}</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={7} className="p-4 text-center text-[#95A5A6]">
                …
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={7} className="p-4 text-center text-[#95A5A6]">
                {t("empty")}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id} className="border-t border-[#ECF0F1]">
                <td className="p-3 font-mono text-xs">
                  {row.tableCode ?? row.outletCode}
                  <span className="block text-[#95A5A6]">{row.id.slice(0, 8)}</span>
                </td>
                <td className="p-3">{statusLabel(row.fiscalStatus)}</td>
                <td className="p-3">{row.fiscalRoute ?? "—"}</td>
                <td className="p-3 text-xs">
                  {row.closedAt ? bakuDateTimeDisplay(new Date(row.closedAt)) : "—"}
                </td>
                <td className="p-3 text-xs">
                  {row.fiscalReceiptNo ?? row.fiscalReceiptId ?? row.fiscalError ?? "—"}
                </td>
                <td className="p-3 text-right tabular-nums">{row.totalAzn.toFixed(2)}</td>
                <td className="p-3">
                  {showFiscalActions(row) ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={SECONDARY_BUTTON_CLASS}
                        disabled={busyId === row.id}
                        onClick={() => void runRetry(row.id)}
                      >
                        {t("retry")}
                      </button>
                      <button
                        type="button"
                        className={SECONDARY_BUTTON_CLASS}
                        disabled={busyId === row.id}
                        onClick={() => void runManualMark(row.id)}
                      >
                        {t("manualMark")}
                      </button>
                    </div>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </>
  );
}