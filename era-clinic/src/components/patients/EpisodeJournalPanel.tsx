"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { History } from "lucide-react";
import {
  ModalShell,
  TABLE_ROW_ICON_BTN_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { bakuDateTimeDisplay } from "@/lib/baku-day";
import { ProcedureOrderTracePanel } from "@/components/sanatorium/ProcedureOrderTracePanel";

type JournalRow = {
  id: string;
  action: string;
  createdAt: string;
  userId?: string | null;
  summary: string;
  fields?: Array<{ key: string; from: string | null; to: string | null }>;
};

type ProcedureJournalRow = {
  id: string;
  at: string;
  kind: string;
  summary: string;
  procedureOrderId: string | null;
  procedureName: string | null;
  procedureCode: string | null;
  ymd: string | null;
  actor: { id: string; fullName: string | null; login: string | null } | null;
};

type Tab = "course" | "procedures";

type Props = {
  episodeId: string;
  open: boolean;
  onClose: () => void;
  /** Platform SuperAdmin — show Procedures feed + Trace drill-down. */
  showProcedureTab?: boolean;
};

function actorLabel(
  actor: ProcedureJournalRow["actor"],
): string | null {
  if (!actor) return null;
  return actor.fullName?.trim() || actor.login?.trim() || actor.id;
}

export function EpisodeJournalPanel({
  episodeId,
  open,
  onClose,
  showProcedureTab = false,
}: Props) {
  const t = useTranslations("patientRegistry");
  const tj = useTranslations("procedureJournal");
  const tc = useTranslations("common");
  const [tab, setTab] = useState<Tab>("course");
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<JournalRow[]>([]);
  const [procLoading, setProcLoading] = useState(false);
  const [procRows, setProcRows] = useState<ProcedureJournalRow[]>([]);
  const [traceOrderId, setTraceOrderId] = useState<string | null>(null);

  const loadCourse = useCallback(async () => {
    if (!episodeId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/sanatorium/episodes/${encodeURIComponent(episodeId)}/journal?limit=100`,
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("episodeHistoryLoadFailed"));
        setRows([]);
        return;
      }
      const items = (data.data?.items ?? data.items ?? []) as JournalRow[];
      setRows(items);
    } finally {
      setLoading(false);
    }
  }, [episodeId, t]);

  const loadProcedures = useCallback(async () => {
    if (!episodeId || !showProcedureTab) return;
    setProcLoading(true);
    try {
      const res = await fetch(
        `/api/sanatorium/episodes/${encodeURIComponent(episodeId)}/procedure-journal?limit=100`,
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, tj("loadFailed"));
        setProcRows([]);
        return;
      }
      const items = (data.data?.items ?? data.items ?? []) as ProcedureJournalRow[];
      setProcRows(items);
    } finally {
      setProcLoading(false);
    }
  }, [episodeId, showProcedureTab, tj]);

  useEffect(() => {
    if (!open) {
      setTab("course");
      setTraceOrderId(null);
      return;
    }
    void loadCourse();
  }, [open, loadCourse]);

  useEffect(() => {
    if (open && showProcedureTab && tab === "procedures") {
      void loadProcedures();
    }
  }, [open, showProcedureTab, tab, loadProcedures]);

  const kindLabel = (kind: string) => {
    const key = `kind.${kind}` as
      | "kind.package_assign"
      | "kind.package_assign_failed"
      | "kind.package_apply"
      | "kind.roster_reseat"
      | "kind.roster_reseat_miss"
      | "kind.order_created"
      | "kind.confirmed"
      | "kind.checked_in"
      | "kind.completed"
      | "kind.cancelled"
      | "kind.no_show"
      | "kind.paid";
    return tj.has(key) ? tj(key) : kind;
  };

  return (
    <>
      <ModalShell
        open={open}
        title={t("episodeHistoryTitle")}
        onClose={onClose}
        closeLabel={tc("close")}
      >
        {showProcedureTab ? (
          <div className="mb-3 flex flex-wrap gap-2">
            <button
              type="button"
              className={
                tab === "course"
                  ? "rounded-md bg-[#2980B9] px-3 py-1.5 text-[13px] font-medium text-white"
                  : "rounded-md border border-slate-200 px-3 py-1.5 text-[13px] font-medium text-[#2C3E50]"
              }
              onClick={() => setTab("course")}
            >
              {tj("tabCourse")}
            </button>
            <button
              type="button"
              className={
                tab === "procedures"
                  ? "rounded-md bg-[#2980B9] px-3 py-1.5 text-[13px] font-medium text-white"
                  : "rounded-md border border-slate-200 px-3 py-1.5 text-[13px] font-medium text-[#2C3E50]"
              }
              onClick={() => setTab("procedures")}
            >
              {tj("tabProcedures")}
            </button>
          </div>
        ) : null}

        {tab === "course" || !showProcedureTab ? (
          loading ? (
            <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{tc("loading")}</p>
          ) : rows.length === 0 ? (
            <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{t("episodeHistoryEmpty")}</p>
          ) : (
            <ul className="max-h-[60vh] list-none space-y-3 overflow-y-auto text-sm">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className="border-b border-slate-100 pb-2 last:border-0"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium text-[#2C3E50]">{row.action}</span>
                    <span className={TEXT_MUTED_CLASS}>
                      {bakuDateTimeDisplay(row.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[13px] text-slate-700">{row.summary}</p>
                  {row.userId ? (
                    <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{row.userId}</p>
                  ) : null}
                  {row.fields && row.fields.length > 0 ? (
                    <ul className={`mt-1 text-[12px] ${TEXT_MUTED_CLASS}`}>
                      {row.fields.map((f) => (
                        <li key={`${row.id}-${f.key}`}>
                          {f.key}: {f.from ?? "—"} → {f.to ?? "—"}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          )
        ) : procLoading ? (
          <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{tc("loading")}</p>
        ) : procRows.length === 0 ? (
          <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{tj("empty")}</p>
        ) : (
          <ul className="max-h-[60vh] list-none space-y-3 overflow-y-auto text-sm">
            {procRows.map((row) => {
              const who = actorLabel(row.actor);
              const canTrace = Boolean(row.procedureOrderId);
              const meta = [row.procedureName, row.procedureCode, row.ymd, who]
                .filter(Boolean)
                .join(" · ");
              return (
                <li
                  key={row.id}
                  className={`border-b border-slate-100 pb-2 last:border-0${
                    canTrace ? " cursor-pointer" : ""
                  }`}
                  onClick={
                    canTrace
                      ? () => setTraceOrderId(row.procedureOrderId)
                      : undefined
                  }
                  onKeyDown={
                    canTrace
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setTraceOrderId(row.procedureOrderId);
                          }
                        }
                      : undefined
                  }
                  role={canTrace ? "button" : undefined}
                  tabIndex={canTrace ? 0 : undefined}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-medium text-[#2C3E50]">
                          {kindLabel(row.kind)}
                        </span>
                        <span className={TEXT_MUTED_CLASS}>
                          {bakuDateTimeDisplay(row.at)}
                        </span>
                      </div>
                      {row.summary.trim() ? (
                        <p className="mt-0.5 text-[13px] text-slate-700">
                          {row.summary}
                        </p>
                      ) : null}
                      {meta ? (
                        <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{meta}</p>
                      ) : null}
                    </div>
                    {canTrace ? (
                      <button
                        type="button"
                        className={TABLE_ROW_ICON_BTN_CLASS}
                        aria-label={tj("openTrace")}
                        title={tj("openTrace")}
                        onClick={(e) => {
                          e.stopPropagation();
                          setTraceOrderId(row.procedureOrderId);
                        }}
                      >
                        <History className="h-4 w-4 text-[#2980B9]" aria-hidden />
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </ModalShell>
      <ProcedureOrderTracePanel
        orderId={traceOrderId}
        open={Boolean(traceOrderId)}
        onClose={() => setTraceOrderId(null)}
      />
    </>
  );
}
