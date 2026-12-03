"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ModalShell,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { bakuDateTimeDisplay } from "@/lib/baku-day";

type Actor = { id: string; fullName: string | null; login: string | null };

type Trace = {
  orderId: string;
  provenance: {
    createdAt: string;
    confirmedAt: string | null;
    confirmedBy: Actor | null;
    prescribedBy: { id: string; fullName: string; code: string | null } | null;
    source: string;
    inPackage: boolean;
    packageQuotaCode: string | null;
    assignBatchId: string | null;
    batchSiblingCount: number | null;
    batchIndex: number | null;
  };
  seating: {
    cabinCode: string | null;
    cabinName: string | null;
    staffName: string | null;
    staffAssigned: boolean;
    preferredPractitionerName: string | null;
    seatTone: "green" | "yellow" | "red";
  };
  assignOutcome: {
    at: string | null;
    actor: Actor | null;
    placed: number | null;
    missCount: number | null;
    startHour: number | null;
    lineCount: number | null;
    misses: Array<{
      ymd: string;
      procedureCode: string;
      procedureName: string | null;
      reason: string;
    }>;
    thisOrderPlaced: boolean | null;
    thisYmdMiss: {
      ymd: string;
      procedureCode: string;
      procedureName: string | null;
      reason: string;
    } | null;
  } | null;
  lifecycle: {
    status: string;
    checkedInAt: string | null;
    checkedInBy: Actor | null;
    completedAt: string | null;
    completedBy: Actor | null;
    cancelledAt: string | null;
    cancelledBy: Actor | null;
    cancelReason: string | null;
    noShowAt: string | null;
    noShowBy: Actor | null;
    paidAt: string | null;
    paidBy: Actor | null;
  };
  events: Array<{
    at: string;
    kind: string;
    label: string;
    actor: Actor | null;
    detail: Record<string, unknown> | null;
  }>;
};

function actorLabel(actor: Actor | null | undefined): string {
  if (!actor) return "—";
  const name = actor.fullName?.trim();
  const login = actor.login?.trim();
  if (name && login) return `${name} (${login})`;
  return name || login || actor.id;
}

function toneClass(tone: "green" | "yellow" | "red"): string {
  if (tone === "green") return "text-emerald-700";
  if (tone === "yellow") return "text-amber-700";
  return "text-[#E74C3C]";
}

export function ProcedureOrderTracePanel({
  orderId,
  open,
  onClose,
}: {
  orderId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("procedureTrace");
  const tc = useTranslations("common");
  const [trace, setTrace] = useState<Trace | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !orderId) {
      setTrace(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void fetch(`/api/procedures/${encodeURIComponent(orderId)}/trace`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          showApiError(data, t("loadFailed"));
          if (!cancelled) setTrace(null);
          return;
        }
        if (!cancelled) setTrace((data.data ?? data) as Trace);
      })
      .catch((e) => {
        showApiError({ error: e instanceof Error ? e.message : t("loadFailed") });
        if (!cancelled) setTrace(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, orderId, t]);

  return (
    <ModalShell
      open={open}
      title={t("title")}
      subtitle={orderId ? `${t("orderId")}: ${orderId}` : undefined}
      onClose={onClose}
      closeLabel={tc("close")}
      maxWidthClass="max-w-xl"
      overlayZClass="z-[220]"
    >
      {loading ? (
        <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{tc("loading")}</p>
      ) : !trace ? (
        <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{t("empty")}</p>
      ) : (
        <div className="space-y-4 text-[13px]">
          <section className="space-y-2">
            <h3 className="m-0 text-[12px] font-semibold uppercase tracking-wide text-[#7F8C8D]">
              {t("provenance")}
            </h3>
            <dl className="grid grid-cols-[9rem_1fr] gap-y-1.5">
              <dt className={TEXT_MUTED_CLASS}>{t("createdAt")}</dt>
              <dd>{bakuDateTimeDisplay(trace.provenance.createdAt)}</dd>
              <dt className={TEXT_MUTED_CLASS}>{t("confirmedBy")}</dt>
              <dd>{actorLabel(trace.provenance.confirmedBy)}</dd>
              <dt className={TEXT_MUTED_CLASS}>{t("prescribedBy")}</dt>
              <dd>
                {trace.provenance.prescribedBy
                  ? `${trace.provenance.prescribedBy.fullName}${
                      trace.provenance.prescribedBy.code
                        ? ` (${trace.provenance.prescribedBy.code})`
                        : ""
                    }`
                  : "—"}
              </dd>
              <dt className={TEXT_MUTED_CLASS}>{t("source")}</dt>
              <dd>{t(`source.${trace.provenance.source}` as "source.package")}</dd>
              <dt className={TEXT_MUTED_CLASS}>{t("batch")}</dt>
              <dd>
                {trace.provenance.assignBatchId
                  ? `${trace.provenance.batchIndex ?? "—"} / ${
                      trace.provenance.batchSiblingCount ?? "—"
                    } · ${trace.provenance.assignBatchId}`
                  : "—"}
              </dd>
              <dt className={TEXT_MUTED_CLASS}>{t("package")}</dt>
              <dd>
                {trace.provenance.inPackage
                  ? `${t("inPackage")}${
                      trace.provenance.packageQuotaCode
                        ? ` · ${trace.provenance.packageQuotaCode}`
                        : ""
                    }`
                  : t("paidExtra")}
              </dd>
            </dl>
          </section>

          <section className="space-y-2">
            <h3 className="m-0 text-[12px] font-semibold uppercase tracking-wide text-[#7F8C8D]">
              {t("seating")}
            </h3>
            <p className={`m-0 font-medium ${toneClass(trace.seating.seatTone)}`}>
              {t(`seatTone.${trace.seating.seatTone}` as "seatTone.green")}
            </p>
            <dl className="grid grid-cols-[9rem_1fr] gap-y-1.5">
              <dt className={TEXT_MUTED_CLASS}>{t("cabin")}</dt>
              <dd>
                {trace.seating.cabinName || trace.seating.cabinCode
                  ? `${trace.seating.cabinName ?? ""}${
                      trace.seating.cabinCode ? ` (${trace.seating.cabinCode})` : ""
                    }`.trim()
                  : "—"}
              </dd>
              <dt className={TEXT_MUTED_CLASS}>{t("staff")}</dt>
              <dd>
                {trace.seating.staffAssigned
                  ? trace.seating.staffName ?? "—"
                  : t("staffMissing")}
              </dd>
              <dt className={TEXT_MUTED_CLASS}>{t("preferred")}</dt>
              <dd>{trace.seating.preferredPractitionerName ?? "—"}</dd>
            </dl>
          </section>

          <section className="space-y-2">
            <h3 className="m-0 text-[12px] font-semibold uppercase tracking-wide text-[#7F8C8D]">
              {t("assignOutcome")}
            </h3>
            {!trace.assignOutcome ? (
              <p className={`m-0 ${TEXT_MUTED_CLASS}`}>{t("assignOutcomeEmpty")}</p>
            ) : (
              <>
                <dl className="grid grid-cols-[9rem_1fr] gap-y-1.5">
                  <dt className={TEXT_MUTED_CLASS}>{t("assignAt")}</dt>
                  <dd>
                    {trace.assignOutcome.at
                      ? bakuDateTimeDisplay(trace.assignOutcome.at)
                      : "—"}
                  </dd>
                  <dt className={TEXT_MUTED_CLASS}>{t("assignActor")}</dt>
                  <dd>{actorLabel(trace.assignOutcome.actor)}</dd>
                  <dt className={TEXT_MUTED_CLASS}>{t("placed")}</dt>
                  <dd className="text-emerald-700 font-medium">
                    {trace.assignOutcome.placed ?? "—"}
                    {trace.assignOutcome.lineCount != null
                      ? ` / ${trace.assignOutcome.lineCount}`
                      : ""}
                  </dd>
                  <dt className={TEXT_MUTED_CLASS}>{t("misses")}</dt>
                  <dd className="text-[#E74C3C] font-medium">
                    {trace.assignOutcome.missCount ??
                      trace.assignOutcome.misses.length}
                  </dd>
                  <dt className={TEXT_MUTED_CLASS}>{t("thisSlot")}</dt>
                  <dd>
                    {trace.assignOutcome.thisYmdMiss
                      ? `${t("thisSlotMiss")} · ${trace.assignOutcome.thisYmdMiss.reason}`
                      : trace.assignOutcome.thisOrderPlaced
                        ? t("thisSlotPlaced")
                        : "—"}
                  </dd>
                </dl>
                {trace.assignOutcome.misses.length > 0 ? (
                  <ul className="m-0 list-disc space-y-1 pl-5 text-[#E74C3C]">
                    {trace.assignOutcome.misses.map((m, i) => (
                      <li key={`${m.ymd}-${m.procedureCode}-${i}`}>
                        {m.ymd} · {m.procedureName || m.procedureCode} · {m.reason}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="m-0 text-[12px] font-semibold uppercase tracking-wide text-[#7F8C8D]">
              {t("lifecycle")}
            </h3>
            <dl className="grid grid-cols-[9rem_1fr] gap-y-1.5">
              <dt className={TEXT_MUTED_CLASS}>{t("status")}</dt>
              <dd className="font-medium">{trace.lifecycle.status}</dd>
              <dt className={TEXT_MUTED_CLASS}>{t("checkedIn")}</dt>
              <dd>
                {trace.lifecycle.checkedInAt
                  ? `${bakuDateTimeDisplay(trace.lifecycle.checkedInAt)} · ${actorLabel(
                      trace.lifecycle.checkedInBy,
                    )}`
                  : "—"}
              </dd>
              <dt className={TEXT_MUTED_CLASS}>{t("completed")}</dt>
              <dd>
                {trace.lifecycle.completedAt
                  ? `${bakuDateTimeDisplay(trace.lifecycle.completedAt)} · ${actorLabel(
                      trace.lifecycle.completedBy,
                    )}`
                  : "—"}
              </dd>
              <dt className={TEXT_MUTED_CLASS}>{t("cancelled")}</dt>
              <dd>
                {trace.lifecycle.cancelledAt
                  ? `${bakuDateTimeDisplay(trace.lifecycle.cancelledAt)} · ${actorLabel(
                      trace.lifecycle.cancelledBy,
                    )}${
                      trace.lifecycle.cancelReason
                        ? ` · ${trace.lifecycle.cancelReason}`
                        : ""
                    }`
                  : "—"}
              </dd>
            </dl>
          </section>

          <section className="space-y-2">
            <h3 className="m-0 text-[12px] font-semibold uppercase tracking-wide text-[#7F8C8D]">
              {t("timeline")}
            </h3>
            <ul className="m-0 space-y-2 p-0">
              {trace.events.map((ev, i) => {
                const known = [
                  "created",
                  "confirmed",
                  "package_assign",
                  "package_assign_failed",
                  "roster_reseat",
                  "roster_reseat_miss",
                  "checked_in",
                  "completed",
                  "cancelled",
                  "no_show",
                  "paid",
                ] as const;
                const label = (known as readonly string[]).includes(ev.kind)
                  ? t(`event.${ev.kind}` as "event.created")
                  : ev.label || ev.kind;
                const missReason =
                  ev.detail && typeof ev.detail.missReason === "string"
                    ? String(ev.detail.missReason)
                    : null;
                return (
                  <li
                    key={`${ev.at}-${ev.kind}-${i}`}
                    className="rounded border border-slate-100 px-2 py-1.5"
                  >
                    <div className="font-medium">{label}</div>
                    <div className={TEXT_MUTED_CLASS}>
                      {bakuDateTimeDisplay(ev.at)}
                      {ev.actor ? ` · ${actorLabel(ev.actor)}` : ""}
                      {missReason ? ` · ${missReason}` : ""}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </ModalShell>
  );
}
