"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  MODAL_CHECKBOX_CLASS,
  PRIMARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";

function sweepHourOptions() {
  return Array.from({ length: 24 }, (_, h) => ({
    value: String(h),
    label: `${String(h).padStart(2, "0")}:30`,
  }));
}

export function CronNightJobsPanel() {
  const t = useTranslations("cronNightJobs");
  const tc = useTranslations("common");
  const [enabled, setEnabled] = useState(false);
  const [hour, setHour] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const hourOpts = useMemo(() => sweepHourOptions(), []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings");
      if (!res.ok) throw new Error(t("loadFailed"));
      const body = await res.json();
      const row = body.data ?? body;
      setEnabled(row.noShowNightSweepEnabled === true);
      const h = Number(row.noShowNightSweepHour);
      setHour(Number.isFinite(h) ? Math.min(23, Math.max(0, Math.floor(h))) : 0);
      setDirty(false);
      setLoaded(true);
    } catch (err) {
      showApiError(err, t("loadFailed"));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noShowNightSweepEnabled: enabled,
          noShowNightSweepHour: hour,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "save failed");
      const row = body.data ?? body;
      setEnabled(row.noShowNightSweepEnabled === true);
      const h = Number(row.noShowNightSweepHour);
      setHour(Number.isFinite(h) ? Math.min(23, Math.max(0, Math.floor(h))) : 0);
      setDirty(false);
      showSuccess(tc("saved"));
    } catch (err) {
      showApiError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${CARD_CONTAINER_CLASS} mt-6 p-4`}>
      <h2 className="text-base font-semibold">{t("title")}</h2>
      <p className={`${TEXT_MUTED_CLASS} mt-1 text-sm`}>{t("hint")}</p>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className={`${MODAL_CHECKBOX_CLASS} mt-0.5`}
          checked={enabled}
          disabled={!loaded || busy}
          onChange={(e) => {
            setEnabled(e.target.checked);
            setDirty(true);
          }}
        />
        <span>
          {t("noShowNightSweepEnabled")}
          <span className={`mt-0.5 block text-[12px] ${TEXT_MUTED_CLASS}`}>
            {t("noShowNightSweepEnabledHint")}
          </span>
        </span>
      </label>
      <div className="mt-3 max-w-xs">
        <CatalogField
          kind="CLOSED_MEDIUM"
          label={t("noShowNightSweepHour")}
          value={String(hour)}
          onChange={(v) => {
            const raw = Array.isArray(v) ? v[0] : v;
            setHour(Number(raw) || 0);
            setDirty(true);
          }}
          options={hourOpts}
          disabled={!loaded || busy}
        />
        <p className={`mt-1 text-[12px] ${TEXT_MUTED_CLASS}`}>{t("noShowNightSweepHourHint")}</p>
      </div>
      <div className="mt-3">
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={!loaded || busy || !dirty}
          onClick={() => void save()}
        >
          {tc("save")}
        </button>
      </div>
    </section>
  );
}
