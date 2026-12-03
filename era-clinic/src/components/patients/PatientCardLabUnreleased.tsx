"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  FieldGroupBox,
  TEXT_MUTED_CLASS,
} from "@era/satellite-kit/ui";

type UnreleasedRow = {
  deviceCode: string;
  analyteCode: string | null;
  value?: string;
  unit?: string | null;
  expired: boolean;
};

export function PatientCardLabUnreleased({ patientId }: { patientId: string }) {
  const t = useTranslations("patientRegistry");
  const [rows, setRows] = useState<UnreleasedRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/lab-unreleased`);
    if (!res.ok) {
      setFailed(true);
      setLoaded(true);
      return;
    }
    const body = (await res.json()) as { items?: UnreleasedRow[]; data?: { items?: UnreleasedRow[] } };
    const items = body.items ?? body.data?.items ?? [];
    setRows(Array.isArray(items) ? items : []);
    setLoaded(true);
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!loaded) return null;
  if (failed) {
    return (
      <FieldGroupBox title={t("labUnreleasedTitle")} className="bg-slate-50">
        <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{t("labUnreleasedLoadFailed")}</p>
      </FieldGroupBox>
    );
  }
  if (rows.length === 0) return null;

  const activeCount = rows.filter((r) => !r.expired).length;

  return (
    <FieldGroupBox
      title={t("labUnreleasedTitle")}
      badge={activeCount > 0 ? activeCount : rows.length}
      className="bg-slate-50"
    >
      <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{t("labUnreleasedHint", { count: rows.length })}</p>
      <ul className={`${CARD_CONTAINER_CLASS} mt-2 max-h-40 overflow-y-auto p-2 text-[13px]`}>
        {rows.map((row) => {
          const code = row.analyteCode || row.deviceCode;
          const valuePart =
            row.value?.trim() && (row.unit?.trim() ? `${row.value} ${row.unit}` : row.value);
          return (
            <li key={row.deviceCode + code} className="font-mono">
              {code}
              {valuePart ? <span className="ml-2 text-slate-700">{valuePart}</span> : null}
              {row.expired ? (
                <span className={`ml-2 text-[11px] ${TEXT_MUTED_CLASS}`}>({t("labUnreleasedExpired")})</span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </FieldGroupBox>
  );
}