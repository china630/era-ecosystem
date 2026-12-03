"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  DatePicker,
  Field,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";

type Goal = {
  id: string;
  metric: string;
  targetValue: string | number;
  periodStart: string;
  periodEnd: string;
};

type BarRow = { label: string; count: number };

function FunnelBarChart({
  rows,
  emptyMessage,
  ariaLabel,
}: {
  rows: BarRow[];
  emptyMessage: string;
  ariaLabel: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  const total = rows.reduce((s, r) => s + r.count, 0);
  const padded =
    rows.length > 0
      ? rows
      : [
          { label: "—", count: 0 },
          { label: "—", count: 0 },
          { label: "—", count: 0 },
        ];

  return (
    <div
      className="space-y-2 rounded border border-dashed border-[#ECF0F1] bg-[#FAFBFC] p-4"
      role="img"
      aria-label={ariaLabel}
    >
      {total === 0 ? (
        <p className="mb-3 text-center text-[13px] text-[#7F8C8D]">{emptyMessage}</p>
      ) : null}
      <ul className="space-y-2">
        {padded.map((row, i) => (
          <li key={`${row.label}-${i}`} className="flex items-center gap-3 text-sm">
            <span className="w-28 shrink-0 truncate text-[#34495E]" title={row.label}>
              {row.label}
            </span>
            <div className="h-5 min-w-0 flex-1 overflow-hidden rounded bg-[#ECF0F1]">
              <div
                className="h-full rounded bg-[#3498DB] transition-all"
                style={{ width: `${(row.count / max) * 100}%`, minWidth: row.count > 0 ? "4px" : 0 }}
              />
            </div>
            <span className="w-8 shrink-0 text-right font-mono text-[12px] text-[#7F8C8D]">
              {row.count}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ReportsPage() {
  const t = useTranslations("reports");
  const tc = useTranslations("common");
  const [data, setData] = useState<{
    stageCounts?: { toStage: string; _count: { _all: number } }[];
    currentStageCounts?: { stage: string; _count: { _all: number } }[];
    unsorted?: number;
    avgHoursInStage?: {
      stage: string;
      avgHours: number | null;
      sampleSize: number;
    }[];
    avgFirstResponseMinutes?: number | null;
    firstResponseSampleSize?: number;
  } | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [facts, setFacts] = useState<Record<string, { target: number; fact: number }>>({});
  const [error, setError] = useState("");
  const [targetValue, setTargetValue] = useState("10");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const [funnelRes, goalsRes] = await Promise.all([
      fetch("/api/reports/funnel"),
      fetch("/api/sales-goals"),
    ]);
    const funnel = await funnelRes.json();
    const goalsJson = await goalsRes.json();
    if (!funnelRes.ok) {
      showApiError(funnel, t("loadFailed"));
      return;
    }
    setData(funnel);
    if (goalsRes.ok) {
      const items = (goalsJson.items ?? []) as Goal[];
      setGoals(items);
      const next: Record<string, { target: number; fact: number }> = {};
      await Promise.all(
        items.slice(0, 20).map(async (g) => {
          const res = await fetch(`/api/sales-goals/${g.id}/fact`);
          if (!res.ok) return;
          const f = await res.json();
          next[g.id] = { target: f.target, fact: f.fact };
        }),
      );
      setFacts(next);
    }
    setError("");
  }

  useEffect(() => {
    void load();
  }, []);

  async function createGoal() {
    if (!periodStart || !periodEnd) return;
    setBusy(true);
    try {
      const res = await fetch("/api/sales-goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodStart,
          periodEnd,
          metric: "WON_COUNT",
          targetValue: Number(targetValue),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showApiError(json, tc("saveFailed"));
        return;
      }
      showSuccess(t("goalCreated"));
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 p-4">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <section className={CARD_CONTAINER_CLASS}>
        <h2 className="mb-2 font-medium">{t("unsorted")}</h2>
        <p className="text-2xl">{data?.unsorted ?? "—"}</p>
        <Link href="/unsorted" className={`${SECONDARY_BUTTON_CLASS} mt-3 inline-flex`}>
          {t("openUnsorted")}
        </Link>
      </section>
      <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
        <h2 className="font-medium">{t("currentStages")}</h2>
        <FunnelBarChart
          ariaLabel={t("currentStages")}
          emptyMessage={t("chartNoData")}
          rows={(data?.currentStageCounts ?? []).map((row) => ({
            label: row.stage,
            count: row._count._all,
          }))}
        />
      </section>
      <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
        <h2 className="font-medium">{t("stageCounts")}</h2>
        <FunnelBarChart
          ariaLabel={t("stageCounts")}
          emptyMessage={t("chartNoData")}
          rows={(data?.stageCounts ?? []).map((row) => ({
            label: row.toStage,
            count: row._count._all,
          }))}
        />
      </section>
      <section className={CARD_CONTAINER_CLASS}>
        <h2 className="mb-2 font-medium">{t("avgHoursTitle")}</h2>
        <p className="mb-2 text-xs text-[#7F8C8D]">{t("avgHoursHint")}</p>
        <ul className="space-y-1 text-sm">
          {(data?.avgHoursInStage ?? []).map((row) => (
            <li key={row.stage}>
              {row.stage}:{" "}
              {row.avgHours == null ? "—" : t("avgHoursValue", { hours: row.avgHours })}{" "}
              <span className="text-xs text-[#7F8C8D]">
                (n={row.sampleSize})
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className={CARD_CONTAINER_CLASS}>
        <h2 className="mb-2 font-medium">{t("firstResponseTitle")}</h2>
        <p className="text-2xl">
          {data?.avgFirstResponseMinutes == null
            ? "—"
            : t("firstResponseValue", {
                minutes: data.avgFirstResponseMinutes,
              })}
        </p>
        <p className="mt-1 text-xs text-[#7F8C8D]">
          {t("firstResponseHint", {
            n: data?.firstResponseSampleSize ?? 0,
          })}
        </p>
      </section>
      <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
        <h2 className="font-medium">{t("goalsTitle")}</h2>
        <p className="text-xs text-[#7F8C8D]">{t("goalsHint")}</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <DatePicker
            label={t("periodStart")}
            value={periodStart}
            onChange={setPeriodStart}
            placeholder={t("datePlaceholder")}
          />
          <DatePicker
            label={t("periodEnd")}
            value={periodEnd}
            onChange={setPeriodEnd}
            placeholder={t("datePlaceholder")}
          />
          <Field
            label={t("target")}
            preset="amount"
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={busy || !periodStart || !periodEnd}
          onClick={() => void createGoal()}
        >
          {tc("save")}
        </button>
        <ul className="space-y-1 text-sm">
          {goals.map((g) => (
            <li key={g.id}>
              {g.metric}: {facts[g.id]?.fact ?? "…"} / {facts[g.id]?.target ?? g.targetValue}
              <span className="ml-2 text-[#7F8C8D]">
                {g.periodStart.slice(0, 10)} → {g.periodEnd.slice(0, 10)}
              </span>
            </li>
          ))}
          {goals.length === 0 ? <li className="text-[#7F8C8D]">{t("goalsEmpty")}</li> : null}
        </ul>
      </section>
    </div>
  );
}
