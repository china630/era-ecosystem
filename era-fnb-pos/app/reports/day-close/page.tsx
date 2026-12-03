"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import FbPosNav from "@/components/FbPosNav";
import SignaturePad from "@/components/SignaturePad";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  Field,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  showSuccess,
  showApiError,
} from "@era/satellite-kit/ui";

type PrintSheet = {
  shiftId: string;
  businessDate: string;
  cashierName: string;
  cashAzn: number;
  cardAzn: number;
  roomAzn: number;
  ikramAzn: number;
  cariAzn: number;
  refundAzn: number;
  shiftOpenWitness: string | null;
  countWitness: string | null;
  chiefCashierName: string | null;
  accountantName: string | null;
};

type CardSettlementRow = {
  id: string;
  terminalLabel: string | null;
  ourTotalAzn: number;
  terminalTotalAzn: number;
  count: number;
  varianceAzn: number;
};

type RoomChargeRow = {
  id: string;
  dayNo: number | null;
  place: string;
  totalAzn: number;
  closedAt: string;
};

const TERMINAL_PRESETS = ["POS-1", "POS-2", "MOBILE"] as const;

export default function DayCloseReportPage() {
  const t = useTranslations("reports.dayClose");
  const [shiftId, setShiftId] = useState("");
  const [sheet, setSheet] = useState<PrintSheet | null>(null);
  const [witnessOpen, setWitnessOpen] = useState("");
  const [witnessCount, setWitnessCount] = useState("");
  const [chief, setChief] = useState("");
  const [accountant, setAccountant] = useState("");
  const [terminalLabel, setTerminalLabel] = useState("");
  const [ourTotalAzn, setOurTotalAzn] = useState("");
  const [terminalTotalAzn, setTerminalTotalAzn] = useState("");
  const [settlementCount, setSettlementCount] = useState("");
  const [settlements, setSettlements] = useState<CardSettlementRow[]>([]);
  const [roomRows, setRoomRows] = useState<RoomChargeRow[]>([]);

  useEffect(() => {
    void fetch("/api/sales?scope=shift")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const id = d?.shift?.id;
        if (typeof id === "string") setShiftId(id);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!shiftId) return;
    void fetch(`/api/shifts/${shiftId}/day-close`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const s = d?.printSheet as PrintSheet | undefined;
        if (s) {
          setSheet(s);
          setWitnessOpen(s.shiftOpenWitness ?? "");
          setWitnessCount(s.countWitness ?? "");
          setChief(s.chiefCashierName ?? "");
          setAccountant(s.accountantName ?? "");
        }
        const raw = d?.settlements ?? d?.cardSettlements;
        if (Array.isArray(raw)) {
          setSettlements(
            raw.map((row: Record<string, unknown>) => ({
              id: String(row.id ?? crypto.randomUUID()),
              terminalLabel: typeof row.terminalLabel === "string" ? row.terminalLabel : null,
              ourTotalAzn: Number(row.ourTotalAzn) || 0,
              terminalTotalAzn: Number(row.terminalTotalAzn) || 0,
              count: Number(row.count) || 0,
              varianceAzn: Number(row.varianceAzn ?? row.variance) || 0,
            })),
          );
        }
      })
      .catch(() => undefined);
  }, [shiftId]);

  useEffect(() => {
    if (!shiftId) return;
    void fetch(`/api/sales?scope=shift&shiftId=${encodeURIComponent(shiftId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const rows = Array.isArray(d?.rows) ? d.rows : [];
        const room = rows
          .filter((row: { method?: string | null }) => String(row.method ?? "").toUpperCase() === "ROOM")
          .map(
            (row: {
              id: string;
              dayNo?: number | null;
              place?: string;
              totalAzn?: number;
              closedAt?: string;
            }) => ({
              id: row.id,
              dayNo: row.dayNo ?? null,
              place: row.place ?? "—",
              totalAzn: Number(row.totalAzn) || 0,
              closedAt: row.closedAt ?? "",
            }),
          );
        setRoomRows(room);
      })
      .catch(() => setRoomRows([]));
  }, [shiftId]);

  const variancePreview = useMemo(() => {
    const ours = parseFloat(ourTotalAzn.replace(",", "."));
    const term = parseFloat(terminalTotalAzn.replace(",", "."));
    if (!Number.isFinite(ours) || !Number.isFinite(term)) return null;
    return Math.round((ours - term) * 100) / 100;
  }, [ourTotalAzn, terminalTotalAzn]);

  async function saveDraft() {
    if (!shiftId) return;
    const res = await fetch(`/api/shifts/${shiftId}/day-close`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shiftOpenWitness: witnessOpen.trim() || null,
        countWitness: witnessCount.trim() || null,
        chiefCashierName: chief.trim() || null,
        accountantName: accountant.trim() || null,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.printSheet) setSheet(data.printSheet as PrintSheet);
  }

  async function submitCardSettlement() {
    if (!shiftId) return;
    const our = parseFloat(ourTotalAzn.replace(",", "."));
    const terminal = parseFloat(terminalTotalAzn.replace(",", "."));
    const count = parseInt(settlementCount, 10);
    if (!Number.isFinite(our) || !Number.isFinite(terminal) || !Number.isFinite(count)) {
      showApiError({ error: t("settlementInvalid") });
      return;
    }
    const res = await fetch(`/api/shifts/${shiftId}/card-settlement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        terminalLabel: terminalLabel.trim() || null,
        ourTotalAzn: our,
        terminalTotalAzn: terminal,
        count,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, t("settlementFailed"));
      return;
    }
    showSuccess(t("saved"));
    const row = data?.settlement;
    if (row) {
      setSettlements((prev) => [
        ...prev,
        {
          id: String(row.id ?? crypto.randomUUID()),
          terminalLabel: (row.terminalLabel ?? terminalLabel.trim()) || null,
          ourTotalAzn: Number(row.ourTotalAzn) || our,
          terminalTotalAzn: Number(row.terminalTotalAzn) || terminal,
          count: Number(row.count) || count,
          varianceAzn: Number(row.varianceAzn) || (our - terminal),
        },
      ]);
    }
    setOurTotalAzn("");
    setTerminalTotalAzn("");
    setSettlementCount("");
  }

  const roomPlaceholder =
    sheet && sheet.roomAzn > 0 && roomRows.length === 0
      ? t("roomPlaceholder", { amount: sheet.roomAzn.toFixed(2) })
      : null;

  return (
    <>
      <FbPosNav />
      <PageHeader title={t("title")} />
      <div className="mx-auto max-w-2xl space-y-4 p-4 print:p-0">
        {!sheet ? (
          <p className="text-sm text-[#7F8C8D]">…</p>
        ) : (
          <div className={`${CARD_CONTAINER_CLASS} space-y-2 p-4 print:border-0`}>
            <p className="m-0 text-sm">
              {t("cashier")}: {sheet.cashierName} · {sheet.businessDate}
            </p>
            <table className="w-full text-sm">
              <tbody>
                {(
                  [
                    ["cashAzn", sheet.cashAzn],
                    ["cardAzn", sheet.cardAzn],
                    ["roomAzn", sheet.roomAzn],
                    ["ikramAzn", sheet.ikramAzn],
                    ["cariAzn", sheet.cariAzn],
                    ["refundAzn", sheet.refundAzn],
                  ] as const
                ).map(([key, val]) => (
                  <tr key={key}>
                    <td className="py-1 text-[#7F8C8D]">{t(key)}</td>
                    <td className="py-1 text-right tabular-nums">{val.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="print:hidden space-y-3 border-t border-[#EBEDF0] pt-3">
              <h2 className="m-0 text-sm font-semibold">{t("cardSettlement")}</h2>
              <CatalogField
                kind="CLOSED_SMALL"
                label={t("terminalLabel")}
                options={[
                  ...TERMINAL_PRESETS.map((code) => ({ value: code, label: code })),
                  { value: "__custom", label: t("terminalCustom") },
                ]}
                value={
                  TERMINAL_PRESETS.includes(terminalLabel as (typeof TERMINAL_PRESETS)[number])
                    ? terminalLabel
                    : terminalLabel
                      ? "__custom"
                      : ""
                }
                onChange={(next) => {
                  const v = String(Array.isArray(next) ? next[0] : next);
                  if (v === "__custom") return;
                  setTerminalLabel(v);
                }}
              />
              {!TERMINAL_PRESETS.includes(terminalLabel as (typeof TERMINAL_PRESETS)[number]) ? (
                <Field
                  label={t("terminalLabel")}
                  preset="shortText"
                  value={terminalLabel}
                  onChange={(e) => setTerminalLabel(e.target.value)}
                />
              ) : null}
              <Field
                label={t("ourTotal")}
                preset="shortText"
                inputMode="decimal"
                value={ourTotalAzn}
                onChange={(e) => setOurTotalAzn(e.target.value)}
              />
              <Field
                label={t("terminalTotal")}
                preset="shortText"
                inputMode="decimal"
                value={terminalTotalAzn}
                onChange={(e) => setTerminalTotalAzn(e.target.value)}
              />
              <Field
                label={t("settlementCount")}
                preset="shortText"
                inputMode="numeric"
                value={settlementCount}
                onChange={(e) => setSettlementCount(e.target.value)}
              />
              {variancePreview != null ? (
                <p className="m-0 text-sm">
                  {t("variance")}:{" "}
                  <span className="font-semibold tabular-nums">{variancePreview.toFixed(2)} AZN</span>
                </p>
              ) : null}
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                onClick={() => void submitCardSettlement()}
              >
                {t("submitSettlement")}
              </button>
              {settlements.length > 0 ? (
                <ul className="m-0 list-none space-y-1 p-0 text-sm">
                  {settlements.map((row) => (
                    <li key={row.id} className="flex justify-between gap-2 text-[#2C3E50]">
                      <span>{row.terminalLabel ?? t("terminalUnlabeled")}</span>
                      <span className="tabular-nums">
                        {row.ourTotalAzn.toFixed(2)} / {row.terminalTotalAzn.toFixed(2)} ·{" "}
                        {t("variance")} {row.varianceAzn.toFixed(2)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="space-y-2 border-t border-[#EBEDF0] pt-3">
              <h2 className="m-0 text-sm font-semibold">{t("roomCharges")}</h2>
              {roomRows.length > 0 ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[#7F8C8D]">
                      <th className="py-1 font-normal">{t("roomColCheck")}</th>
                      <th className="py-1 font-normal">{t("roomColPlace")}</th>
                      <th className="py-1 text-right font-normal">{t("roomColAmount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roomRows.map((row) => (
                      <tr key={row.id}>
                        <td className="py-1 tabular-nums">#{row.dayNo ?? "—"}</td>
                        <td className="py-1">{row.place}</td>
                        <td className="py-1 text-right tabular-nums">{row.totalAzn.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : roomPlaceholder ? (
                <p className="m-0 text-sm text-[#7F8C8D]">{roomPlaceholder}</p>
              ) : (
                <p className="m-0 text-sm text-[#7F8C8D]">{t("noRoomCharges")}</p>
              )}
            </div>

            <div className="print:hidden grid gap-2 pt-2">
              <Field
                label={t("shiftOpenWitness")}
                preset="shortText"
                value={witnessOpen}
                onChange={(e) => setWitnessOpen(e.target.value)}
              />
              <Field
                label={t("countWitness")}
                preset="shortText"
                value={witnessCount}
                onChange={(e) => setWitnessCount(e.target.value)}
              />
              <Field
                label={t("chiefCashier")}
                preset="shortText"
                value={chief}
                onChange={(e) => setChief(e.target.value)}
              />
              <Field
                label={t("accountant")}
                preset="shortText"
                value={accountant}
                onChange={(e) => setAccountant(e.target.value)}
              />
              <SignaturePad className="print:hidden" />
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void saveDraft()}>
                {t("createDraft")}
              </button>
              <button
                type="button"
                className="min-h-14 rounded border px-3 py-2 text-sm"
                onClick={() => window.print()}
              >
                {t("printSheet")}
              </button>
              <p className="text-xs text-[#7F8C8D] print:hidden">
                e-Qaimə / signed PDF — Stage1 honesty stub; Finance S2S TODO(verify). Not a live fiscal claim.
              </p>
            </div>
            <div className="hidden print:block pt-6 text-xs">
              <p>
                {t("shiftOpenWitness")}: {witnessOpen || "____________"}
              </p>
              <p>
                {t("countWitness")}: {witnessCount || "____________"}
              </p>
              <p>
                {t("chiefCashier")}: {chief || "____________"}
              </p>
              <p>
                {t("accountant")}: {accountant || "____________"}
              </p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}