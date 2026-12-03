"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  DatePicker,
  PageHeader,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { OpsHomeDashboard } from "@/components/OpsHomeDashboard";
import { ExecutiveDashboard } from "@/components/ExecutiveDashboard";
import { defaultReportRangeBaku } from "@/lib/baku-day";

type ClinicKpis = {
  appointments: { noShowRate: number | null; total: number };
  procedures: {
    total: number;
    completed: number;
    pendingPay: number;
    completionRate: number | null;
  };
  labsOpenLive: number;
  overdueProcedures: number;
  overdueCapped: boolean;
  capacity: { remainingPct: number; riskLevel: string; bookingAllowed: boolean };
};

function OwnerSignalStrip({ from, to }: { from: string; to: string }) {
  const t = useTranslations("home");
  const [kpis, setKpis] = useState<ClinicKpis | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ from, to });
    const res = await fetch(`/api/ops/clinic-kpis?${params}`);
    const data = await res.json();
    if (!res.ok) {
      showApiError(data, t("loadFailed"));
      setKpis(null);
      return;
    }
    setKpis((data.data ?? data) as ClinicKpis);
  }, [from, to, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!kpis) return null;

  const cells: Array<{ label: string; value: string; href?: string }> = [
    {
      label: t("kpiStripNoShow"),
      value:
        kpis.appointments.noShowRate != null
          ? `${Math.round(kpis.appointments.noShowRate * 1000) / 10}%`
          : "—",
    },
    {
      label: t("kpiStripProcDone"),
      value:
        kpis.procedures.completionRate != null
          ? `${Math.round(kpis.procedures.completionRate * 1000) / 10}%`
          : "—",
    },
    {
      label: t("kpiStripPendingPay"),
      value: String(kpis.procedures.pendingPay),
      href: "/reception/extra-tickets",
    },
    {
      label: t("kpiStripLabsLive"),
      value: String(kpis.labsOpenLive),
      href: "/lab-orders?lane=lab",
    },
    {
      label: t("kpiStripOverdue"),
      value: kpis.overdueCapped ? "100+" : String(kpis.overdueProcedures),
      href: "/nurse",
    },
    {
      label: t("kpiStripCapacity"),
      value: `${kpis.capacity.remainingPct}% · ${kpis.capacity.riskLevel}`,
      href: "/sanatorium/resources/load",
    },
  ];

  return (
    <div className="mt-4 border-t border-[#EBEDF0] pt-4">
      <h3 className={`m-0 mb-2 text-[12px] font-semibold uppercase tracking-wide ${TEXT_MUTED_CLASS}`}>
        {t("kpiStripSignalsTitle")}
      </h3>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cells.map((cell) => {
          const body = (
            <>
              <p className={`text-[11px] font-semibold uppercase tracking-wide ${TEXT_MUTED_CLASS}`}>
                {cell.label}
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#34495E]">{cell.value}</p>
            </>
          );
          const className =
            "rounded-lg border border-[#D5DADF] bg-[#F8FAFC] px-3 py-2 transition hover:border-[#2980B9]/40";
          return cell.href ? (
            <Link key={cell.label} href={cell.href} className={`block ${className}`}>
              {body}
            </Link>
          ) : (
            <div key={cell.label} className={className}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ClinicHomeClient({ showExecutive }: { showExecutive: boolean }) {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  const initial = defaultReportRangeBaku();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [visitsInRange, setVisitsInRange] = useState<number | null>(null);

  const onExecutiveSummary = useCallback((summary: { visitsToday: number }) => {
    setVisitsInRange(summary.visitsToday);
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <div className="space-y-6">
        <div
          className={`${CARD_CONTAINER_CLASS} flex flex-wrap items-end gap-3 px-4 py-3`}
        >
          <DatePicker
            label={t("dateFrom")}
            value={from}
            onChange={(v) => {
              setFrom(v);
              if (v > to) setTo(v);
            }}
            placeholder={tc("datePlaceholder")}
            openCalendarLabel={tc("openCalendar")}
          />
          <DatePicker
            label={t("dateTo")}
            value={to}
            onChange={(v) => {
              setTo(v);
              if (v < from) setFrom(v);
            }}
            placeholder={tc("datePlaceholder")}
            openCalendarLabel={tc("openCalendar")}
          />
          <p className={`w-full text-[12px] ${TEXT_MUTED_CLASS}`}>{t("rangeLegend")}</p>
        </div>

        {showExecutive ? (
          <div className={`${CARD_CONTAINER_CLASS} p-6`}>
            <div className="mb-4">
              <h2 className="m-0 text-[14px] font-semibold text-[#34495E]">{t("kpiStripTitle")}</h2>
              <p className={`mt-1 text-[12px] ${TEXT_MUTED_CLASS}`}>{t("kpiStripHint")}</p>
            </div>
            <ExecutiveDashboard
              from={from}
              to={to}
              embedded
              onSummary={onExecutiveSummary}
            />
            <OwnerSignalStrip from={from} to={to} />
          </div>
        ) : null}

        <OpsHomeDashboard
          from={from}
          to={to}
          hidePendingPayTile={showExecutive}
          visitsInRange={showExecutive ? visitsInRange : null}
        />
      </div>
    </div>
  );
}
