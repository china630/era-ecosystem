"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  MODAL_CHECKBOX_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { useClinicAuth } from "@/hooks/useClinicAuth";

type Mode = "yesterday" | "today" | "backfill_past" | "both";

type SweepPart = {
  marked?: number;
  failed?: number;
  candidateCount?: number;
  ymd?: string;
};

type Result = {
  mode: Mode;
  dryRun: boolean;
  yesterday?: SweepPart;
  today?: SweepPart;
  backfill?: SweepPart;
  unpaidMissed?: { marked?: number; ymd?: string };
};

export function ProcedureDayClosePanel() {
  const t = useTranslations("procedureDayClose");
  const { auth } = useClinicAuth();
  const [busy, setBusy] = useState(false);
  const [includePast, setIncludePast] = useState(true);
  const [last, setLast] = useState<Result | null>(null);

  if (auth?.isPlatformSuperAdmin !== true) return null;

  async function run(dryRun: boolean) {
    const mode: Mode = includePast ? "both" : "yesterday";
    setBusy(true);
    try {
      if (!dryRun) {
        const ok = window.confirm(
          includePast ? t("confirmBoth") : t("confirmYesterday"),
        );
        if (!ok) return;
      }
      const res = await fetch("/api/admin/procedure-day-close", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, dryRun }),
      });
      const body = (await res.json()) as Result & { error?: string };
      if (!res.ok) throw new Error(body.error ?? t("failed"));
      setLast(body);
      const marked =
        (body.yesterday?.marked ?? 0) +
        (body.today?.marked ?? 0) +
        (body.backfill?.marked ?? 0);
      showSuccess(
        dryRun
          ? t("dryOk", { count: marked })
          : t("runOk", { count: marked }),
      );
    } catch (err: unknown) {
      showApiError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${CARD_CONTAINER_CLASS} mt-6 p-4`}>
      <h2 className="text-base font-semibold">{t("title")}</h2>
      <p className={`${TEXT_MUTED_CLASS} mt-1 text-sm`}>{t("hint")}</p>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className={MODAL_CHECKBOX_CLASS}
          checked={includePast}
          onChange={(e) => setIncludePast(e.target.checked)}
        />
        {t("includePast")}
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={busy}
          onClick={() => void run(true)}
        >
          {t("dryRun")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={busy}
          onClick={() => void run(false)}
        >
          {t("run")}
        </button>
      </div>
      {last ? (
        <pre className={`${TEXT_MUTED_CLASS} mt-3 overflow-x-auto text-xs`}>
          {JSON.stringify(last, null, 2)}
        </pre>
      ) : null}
    </section>
  );
}
