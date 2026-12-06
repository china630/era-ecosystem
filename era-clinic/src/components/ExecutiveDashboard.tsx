"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LucideIcon } from "lucide-react";
import { Activity, FlaskConical, Syringe } from "lucide-react";
import {
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TH_RIGHT_CLASS,
  DATA_TABLE_TR_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import {
  HOME_LAB_STATUS_ROWS,
  HOME_PROCEDURE_STATUS_ROWS,
  type StatusPackageSplitMaps,
} from "@/domain/ops/procedure-status-split";

type BlockStat = {
  free: number;
  paid: number;
  total: number;
  amount: number;
  amountPaid?: number;
  countPaidCash?: number;
  amountCompleted?: number;
  countCompleted?: number;
  amountPending?: number;
  countPending?: number;
  byStatusSplit?: StatusPackageSplitMaps;
};

type Summary = {
  date: string;
  visitsToday: number;
  blocks: {
    procedures: BlockStat;
    diagnostics: BlockStat;
    labs: BlockStat;
  };
  capacity: {
    guestEquivalent: number;
    scheduledSlots: number;
    remainingPct: number;
    bookingAllowed: boolean;
    riskLevel: string;
    guestEqMode?: string;
  };
};

const STATUS_CHIP: Record<string, string> = {
  SCHEDULED: "bg-[#2980B9]/10 text-[#2980B9]",
  CHECKED_IN: "bg-[#27AE60]/10 text-[#27AE60]",
  COMPLETED: "bg-slate-500/10 text-slate-700",
  CANCELLED: "bg-[#E74C3C]/10 text-[#E74C3C]",
  PENDING_PAY: "bg-amber-500/10 text-amber-800",
  NO_SHOW: "bg-amber-500/10 text-amber-800",
  PROPOSED: "bg-slate-500/10 text-slate-700",
  UNPAID_MISSED: "bg-orange-500/10 text-orange-700",
  ORDERED: "bg-[#2980B9]/10 text-[#2980B9]",
  COLLECTED: "bg-teal-500/10 text-teal-700",
  IN_PROGRESS: "bg-sky-500/10 text-sky-700",
  RESULT_READY: "bg-[#27AE60]/10 text-[#27AE60]",
  PUBLISHED: "bg-indigo-500/10 text-indigo-700",
};

type BlockCardConfig = {
  key: keyof Summary["blocks"];
  titleKey: "blockProcedures" | "blockDiagnostics" | "blockLabs";
  icon: LucideIcon;
  tint: string;
  iconWrap: string;
  statusRows: readonly string[];
  packageDashStatuses?: readonly string[];
};

const BLOCK_CARDS: BlockCardConfig[] = [
  {
    key: "procedures",
    titleKey: "blockProcedures",
    icon: Syringe,
    tint: "border-teal-200/90 bg-teal-50/50",
    iconWrap: "bg-teal-500/15 text-teal-700",
    statusRows: HOME_PROCEDURE_STATUS_ROWS,
    packageDashStatuses: ["PENDING_PAY"],
  },
  {
    key: "diagnostics",
    titleKey: "blockDiagnostics",
    icon: Activity,
    tint: "border-sky-200/90 bg-sky-50/50",
    iconWrap: "bg-sky-500/15 text-sky-700",
    statusRows: HOME_LAB_STATUS_ROWS,
  },
  {
    key: "labs",
    titleKey: "blockLabs",
    icon: FlaskConical,
    tint: "border-violet-200/90 bg-violet-50/50",
    iconWrap: "bg-violet-500/15 text-violet-700",
    statusRows: HOME_LAB_STATUS_ROWS,
  },
];

function emptySplit(rows: readonly string[]): StatusPackageSplitMaps {
  const zero: Record<string, number> = {};
  for (const s of rows) zero[s] = 0;
  return { total: { ...zero }, package: { ...zero }, extra: { ...zero } };
}

function moneyOf(block: BlockStat): {
  paid: number;
  paidCount: number;
  completed: number;
  completedCount: number;
  pending: number;
  pendingCount: number;
} {
  const paid = block.amountPaid ?? block.amount ?? 0;
  return {
    paid,
    paidCount: block.countPaidCash ?? 0,
    completed: block.amountCompleted ?? 0,
    completedCount: block.countCompleted ?? 0,
    pending: block.amountPending ?? 0,
    pendingCount: block.countPending ?? 0,
  };
}

function StatusSplitMiniTable({
  split,
  rows,
  packageDashStatuses,
  statusLabel,
  colStatus,
  colTotal,
  colPackage,
  colExtra,
  packageDash,
}: {
  split: StatusPackageSplitMaps;
  rows: readonly string[];
  packageDashStatuses?: readonly string[];
  statusLabel: (status: string) => string;
  colStatus: string;
  colTotal: string;
  colPackage: string;
  colExtra: string;
  packageDash: string;
}) {
  const visible = rows.filter((status) => (split.total[status] ?? 0) > 0);
  if (visible.length === 0) {
    return null;
  }
  return (
    <div className="mt-3 overflow-x-auto border-t border-[#D5DADF]/80 pt-3">
      <table className={DATA_TABLE_CLASS}>
        <thead>
          <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
            <th className={DATA_TABLE_TH_LEFT_CLASS}>{colStatus}</th>
            <th className={`${DATA_TABLE_TH_RIGHT_CLASS} text-right`}>{colTotal}</th>
            <th className={`${DATA_TABLE_TH_RIGHT_CLASS} text-right`}>{colPackage}</th>
            <th className={`${DATA_TABLE_TH_RIGHT_CLASS} text-right`}>{colExtra}</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((status) => {
            const chip = STATUS_CHIP[status] ?? "bg-slate-500/10 text-slate-700";
            const pkgDash = packageDashStatuses?.includes(status);
            return (
              <tr key={status} className={DATA_TABLE_TR_CLASS}>
                <td className={DATA_TABLE_TD_CLASS}>
                  <span
                    className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${chip}`}
                  >
                    {statusLabel(status)}
                  </span>
                </td>
                <td className={`${DATA_TABLE_TD_CLASS} text-right font-semibold tabular-nums`}>
                  {split.total[status] ?? 0}
                </td>
                <td className={`${DATA_TABLE_TD_CLASS} text-right tabular-nums ${TEXT_MUTED_CLASS}`}>
                  {pkgDash ? packageDash : String(split.package[status] ?? 0)}
                </td>
                <td className={`${DATA_TABLE_TD_CLASS} text-right font-semibold tabular-nums`}>
                  {split.extra[status] ?? 0}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className="grid gap-3 md:grid-cols-3" aria-busy="true">
      {BLOCK_CARDS.map((card) => (
        <section
          key={card.key}
          className={`animate-pulse rounded-xl border p-4 shadow-sm ${card.tint}`}
        >
          <div className="flex items-start gap-3">
            <span className={`h-10 w-10 shrink-0 rounded-xl ${card.iconWrap}`} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3 w-24 rounded bg-[#D5DADF]/80" />
              <div className="h-7 w-32 rounded bg-[#D5DADF]/90" />
              <div className="h-3 w-40 rounded bg-[#D5DADF]/70" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-3 w-full rounded bg-[#D5DADF]/60" />
            <div className="h-3 w-4/5 rounded bg-[#D5DADF]/50" />
            <div className="h-3 w-3/5 rounded bg-[#D5DADF]/40" />
          </div>
        </section>
      ))}
    </div>
  );
}

export function ExecutiveDashboard({
  from,
  to,
  date,
  refreshKey = 0,
  /** When true, omit section title (parent Owner KPI card owns the heading). */
  embedded = false,
  /** Parent uses visits for İndi tile; money cards stay here. */
  onSummary,
}: {
  from?: string;
  to?: string;
  /** @deprecated prefer from/to */
  date?: string;
  refreshKey?: number;
  embedded?: boolean;
  onSummary?: (summary: { visitsToday: number }) => void;
}) {
  const t = useTranslations("executive");
  const th = useTranslations("home");
  const tc = useTranslations("common");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  const rangeFrom = from ?? date ?? "";
  const rangeTo = to ?? date ?? from ?? "";
  const onSummaryRef = useRef(onSummary);
  onSummaryRef.current = onSummary;

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (rangeFrom) params.set("from", rangeFrom);
    if (rangeTo) params.set("to", rangeTo);
    if (!rangeFrom && date) params.set("date", date);
    const res = await fetch(`/api/executive/summary?${params}`);
    const data = await res.json();
    if (!res.ok) {
      showApiError(data, t("loadFailed"));
      setSummary(null);
      onSummaryRef.current?.({ visitsToday: 0 });
    } else {
      const next = (data.data ?? data) as Summary;
      setSummary(next);
      onSummaryRef.current?.({ visitsToday: next.visitsToday ?? 0 });
    }
    setLoading(false);
  }, [rangeFrom, rangeTo, date, t]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  if (loading && !summary) {
    return (
      <div className="space-y-3">
        <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{tc("loading")}</p>
        <KpiSkeleton />
      </div>
    );
  }

  if (!summary) return null;

  const risk = summary.capacity.riskLevel;
  const capacityTone =
    risk === "critical"
      ? "border-red-400 bg-red-50"
      : risk === "warning"
        ? "border-amber-400 bg-amber-50"
        : "border-[#D5DADF]";

  const statusLabel = (status: string) => {
    try {
      return th(`status.${status}` as "status.SCHEDULED");
    } catch {
      return status;
    }
  };

  return (
    <div className={`space-y-4 ${loading ? "opacity-80" : ""}`}>
      {embedded ? null : (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="m-0 text-[14px] font-semibold text-[#34495E]">{t("moneySectionTitle")}</h2>
          <p className={`m-0 text-[12px] ${TEXT_MUTED_CLASS}`}>{t("moneySectionHint")}</p>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-3">
        {BLOCK_CARDS.map((card) => {
          const block = summary.blocks[card.key];
          const Icon = card.icon;
          const money = moneyOf(block);
          const split = block.byStatusSplit ?? emptySplit(card.statusRows);
          return (
            <section
              key={card.key}
              className={`rounded-xl border p-4 shadow-sm ${card.tint}`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.iconWrap}`}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="m-0 text-[13px] font-semibold text-[#34495E]">
                    {t(card.titleKey)}
                  </h3>
                  <p className="mb-0 mt-1 text-2xl font-semibold tabular-nums text-[#34495E]">
                    {money.paid.toFixed(2)} AZN
                  </p>
                  <p className={`mb-0 text-[12px] ${TEXT_MUTED_CLASS}`}>
                    {t("amountPaidHero", { count: money.paidCount })}
                  </p>
                </div>
              </div>
              <dl className="mt-3 space-y-1 text-[13px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className={TEXT_MUTED_CLASS}>{t("amountCompletedLabel")}</dt>
                  <dd className="m-0 tabular-nums font-medium">
                    {money.completed.toFixed(2)} AZN
                    <span className={`ml-1 text-[12px] font-normal ${TEXT_MUTED_CLASS}`}>
                      ({money.completedCount})
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className={TEXT_MUTED_CLASS}>{t("amountPendingLabel")}</dt>
                  <dd className="m-0 tabular-nums font-medium">
                    {money.pending.toFixed(2)} AZN
                    <span className={`ml-1 text-[12px] font-normal ${TEXT_MUTED_CLASS}`}>
                      ({money.pendingCount})
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#D5DADF]/80 pt-1">
                  <dt className={TEXT_MUTED_CLASS}>{t("countPaid")}</dt>
                  <dd className="m-0 tabular-nums font-medium">{block.paid}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className={TEXT_MUTED_CLASS}>{t("countFree")}</dt>
                  <dd className="m-0 tabular-nums font-medium">{block.free}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#D5DADF]/80 pt-1 font-semibold">
                  <dt>{t("countTotal")}</dt>
                  <dd className="m-0 tabular-nums">{block.total}</dd>
                </div>
              </dl>
              <StatusSplitMiniTable
                split={split}
                rows={card.statusRows}
                packageDashStatuses={card.packageDashStatuses}
                statusLabel={statusLabel}
                colStatus={th("colStatus")}
                colTotal={th("proceduresByStatusColTotal")}
                colPackage={th("proceduresByStatusColPackage")}
                colExtra={th("proceduresByStatusColExtra")}
                packageDash={th("proceduresByStatusPackageDash")}
              />
            </section>
          );
        })}
      </div>

      {embedded ? null : (
        <div className="grid gap-3 text-[13px] sm:grid-cols-2">
          <div className="rounded-lg border border-[#D5DADF] p-3">
            <dt className={TEXT_MUTED_CLASS}>{t("visitsToday")}</dt>
            <dd className="text-xl font-semibold">{summary.visitsToday}</dd>
          </div>
          <Link
            href="/sanatorium/resources/load"
            className={`rounded-lg border p-3 transition hover:border-[#2980B9]/50 ${capacityTone}`}
          >
            <dt className={TEXT_MUTED_CLASS}>{t("capacityTitle")}</dt>
            <dd className="text-xl font-semibold">
              {Number.isFinite(summary.capacity.remainingPct)
                ? `${summary.capacity.remainingPct}%`
                : "—"}
            </dd>
            <dd className={`text-xs ${TEXT_MUTED_CLASS}`}>
              {t("capacityRemaining")} · {risk}
              {summary.capacity.bookingAllowed === false
                ? ` · ${t("capacityBookingBlocked")}`
                : ""}
            </dd>
            <dd className={`text-xs ${TEXT_MUTED_CLASS}`}>
              {summary.capacity.scheduledSlots} {t("capacitySlots")}
              {summary.capacity.guestEqMode && summary.capacity.guestEqMode !== "off" ? (
                <>
                  {" "}
                  · {t("capacityGuestEq")}: ~{summary.capacity.guestEquivalent} (
                  {summary.capacity.guestEqMode})
                </>
              ) : null}
            </dd>
          </Link>
        </div>
      )}
    </div>
  );
}
