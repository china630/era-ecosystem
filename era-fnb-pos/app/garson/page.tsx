"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CARD_CLASS } from "@/lib/design-system";
import { PRIMARY_BUTTON_CLASS, showApiError, showSuccess } from "@era/satellite-kit/ui";

type ReadyJob = {
  id: string;
  type: string;
  payload: {
    lineId?: string;
    description?: string;
    qty?: number;
    table?: string | null;
    outlet?: string | null;
  };
};

export default function GarsonPage() {
  const t = useTranslations("kds");
  const [jobs, setJobs] = useState<ReadyJob[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch("/api/print-jobs?status=QUEUED&type=KITCHEN_READY");
    const data = await res.json().catch(() => null);
    const list = Array.isArray(data?.jobs) ? (data.jobs as ReadyJob[]) : [];
    setJobs(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
  }, [load]);

  async function ack(jobId: string) {
    const res = await fetch(`/api/print-jobs/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "PRINTED" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t("garsonAckFailed"));
      return;
    }
    showSuccess(t("garsonAckOk"));
    await load();
  }

  return (
    <div className="space-y-4 p-4">
      <h1 className="text-xl font-semibold text-[#2C3E50]">{t("garsonTitle")}</h1>
      <p className="text-sm text-[#7F8C8D]">{t("garsonHint")}</p>
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">…</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {jobs.length === 0 ? (
            <p className={`${CARD_CLASS} col-span-full p-4 text-sm text-[#7F8C8D]`}>
              {t("garsonEmpty")}
            </p>
          ) : null}
          {jobs.map((job) => (
            <div key={job.id} className={`${CARD_CLASS} border-l-4 border-[#27AE60] p-4`}>
              <p className="text-xs uppercase text-[#7F8C8D]">
                {job.payload?.table ?? "—"} · {job.payload?.outlet ?? "—"}
              </p>
              <p className="mt-1 text-lg font-semibold text-[#2C3E50]">
                {job.payload?.qty ?? 1}× {job.payload?.description ?? job.id.slice(0, 8)}
              </p>
              <button
                type="button"
                className={`${PRIMARY_BUTTON_CLASS} mt-3 min-h-14 w-full`}
                onClick={() => void ack(job.id)}
              >
                {t("garsonAck")}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
