"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ColorLegend, showApiError, showSuccess } from "@era/satellite-kit/ui";
import { CARD_CLASS } from "@/lib/design-system";

type KdsLine = {
  id: string;
  description: string;
  qty: number;
  kitchenStatus: string;
  notes?: string | null;
  lineOpAt?: string | null;
  scheduledFireAt?: string | null;
  ticket: {
    table?: { code: string } | null;
    outlet: { code: string };
    openedAt?: string | null;
  };
};

function lineAnchorMs(line: KdsLine): number | null {
  const raw =
    line.lineOpAt ??
    line.scheduledFireAt ??
    line.ticket.openedAt ??
    null;
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function elapsedMinutes(line: KdsLine, nowMs: number): number | null {
  const anchor = lineAnchorMs(line);
  if (anchor == null) return null;
  return Math.max(0, Math.floor((nowMs - anchor) / 60_000));
}

function timerBandClass(minutes: number | null): { border: string; badge: string } {
  if (minutes == null) return { border: "border-l-4 border-[#2980B9]", badge: "bg-[#EBEDF0] text-[#2C3E50]" };
  if (minutes < 10) return { border: "border-l-4 border-[#27AE60]", badge: "bg-emerald-50 text-emerald-900" };
  if (minutes <= 20) return { border: "border-l-4 border-amber-500", badge: "bg-amber-50 text-amber-900" };
  return { border: "border-l-4 border-[#C0392B]", badge: "bg-red-50 text-red-900" };
}

export default function KdsPanel() {
  const t = useTranslations("kds");
  const [lines, setLines] = useState<KdsLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/kds/lines");
    const data = await res.json();
    setLines(Array.isArray(data) ? data : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const loadTimer = setInterval(() => void load(), 5000);
    const tickTimer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => {
      clearInterval(loadTimer);
      clearInterval(tickTimer);
    };
  }, [load]);

  async function markDone(lineId: string) {
    const res = await fetch(`/api/kds/lines/${lineId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kitchenStatus: "DONE" }),
    });
    const data = await res.json();
    if (!res.ok) {
      showApiError(data, "Update failed");
      return;
    }
    showSuccess(data.description ? String(data.description) : "OK");
    await load();
  }

  return (
    <>
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">Loading…</p>
      ) : (
        <>
          <ColorLegend
            className="mb-3"
            items={[
              { id: "fresh", label: t("timerFresh"), swatchClassName: "bg-[#27AE60]" },
              { id: "warn", label: t("timerWarn"), swatchClassName: "bg-amber-500" },
              { id: "late", label: t("timerLate"), swatchClassName: "bg-[#C0392B]" },
              { id: "done", label: "DONE", swatchClassName: "bg-[#EBEDF0]" },
            ]}
          />
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {lines.length === 0 && (
              <p className={`${CARD_CLASS} col-span-full p-4 text-sm text-[#7F8C8D]`}>
                Kitchen queue empty.
              </p>
            )}
            {lines.map((line) => {
              const minutes = elapsedMinutes(line, nowMs);
              const band = timerBandClass(minutes);
              return (
                <div key={line.id} className={`${CARD_CLASS} p-4 ${band.border}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs uppercase text-[#7F8C8D]">
                      {line.ticket.table?.code ?? "—"} · {line.ticket.outlet.code}
                    </p>
                    {minutes != null ? (
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${band.badge}`}
                        title={t("timerHint")}
                      >
                        {t("timerMinutes", { count: minutes })}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-lg font-semibold">
                    {line.qty}× {line.description}
                  </p>
                  <p className="text-sm text-[#2980B9]">{line.kitchenStatus}</p>
                  {line.notes && <p className="mt-2 text-xs text-[#7F8C8D]">{line.notes}</p>}
                  {line.kitchenStatus !== "DONE" && (
                    <button
                      type="button"
                      className="mt-3 min-h-14 rounded bg-[#27AE60] px-3 py-2 text-sm text-white"
                      onClick={() => void markDone(line.id)}
                    >
                      {t("markReady")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}