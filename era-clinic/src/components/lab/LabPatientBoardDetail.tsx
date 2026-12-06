"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { pickL10n } from "@/domain/catalog/diagnostic-catalog-shared";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { useClinicAuth } from "@/hooks/useClinicAuth";

export type BoardAnalyte = {
  code: string;
  labelEn: string;
  labelRu: string;
  labelAz: string;
  unit: string | null;
  sortOrder: number;
  section: string | null;
  value: string | null;
  unitDisplay: string | null;
  source: string | null;
  distState: string | null;
  rawResultId: string | null;
  observedAt: string | null;
  labResultId: string | null;
  deviceCode: string;
};

export type BoardPanel = {
  key: string;
  serviceCode: string;
  titleEn: string;
  titleRu: string;
  titleAz: string;
  modalityCode: string | null;
  modalityTitleEn: string | null;
  modalityTitleRu: string | null;
  modalityTitleAz: string | null;
  orderId: string | null;
  orderStatus: string | null;
  orderItemId: string | null;
  analytes: BoardAnalyte[];
};

export type BoardDetail = {
  patient: { id: string; refCode: string; fullName: string } | null;
  panels: BoardPanel[];
  orders: Array<{
    id: string;
    status: string;
    testCode: string;
    createdAt: string;
    collectedAt: string | null;
  }>;
};

type Props = {
  refCode: string;
  onOpenWorkflow?: (orderId: string) => void;
  onChanged?: () => void;
};

export function LabPatientBoardDetail({ refCode, onOpenWorkflow, onChanged }: Props) {
  const t = useTranslations("lisPatientBoard");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { auth } = useClinicAuth();
  const canWrite = auth?.permissions.includes(CLINIC_PERMISSION.API_LAB_ORDERS_WRITE) ?? false;

  const [detail, setDetail] = useState<BoardDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [activePanelKey, setActivePanelKey] = useState<string>("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!refCode.trim()) {
      setDetail(null);
      return;
    }
    setLoading(true);
    const res = await fetch(`/api/lis/patients/${encodeURIComponent(refCode.trim())}/board`);
    const body = (await res.json().catch(() => ({}))) as BoardDetail & { error?: string };
    setLoading(false);
    if (!res.ok) {
      showApiError(body, t("loadDetailFailed"));
      return;
    }
    setDetail(body);
    const firstKey = body.panels?.[0]?.key ?? "";
    setActivePanelKey((prev) =>
      prev && body.panels.some((p) => p.key === prev) ? prev : firstKey,
    );
    const nextDrafts: Record<string, string> = {};
    for (const panel of body.panels ?? []) {
      for (const a of panel.analytes) {
        nextDrafts[`${panel.key}:${a.code}`] = a.value ?? "";
      }
    }
    setDrafts(nextDrafts);
  }, [refCode, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const activePanel = useMemo(
    () => detail?.panels.find((p) => p.key === activePanelKey) ?? detail?.panels[0] ?? null,
    [detail, activePanelKey],
  );

  const dirtyLines = useMemo(() => {
    if (!activePanel) return [];
    const lines: Array<{
      deviceCode: string;
      analyteCode: string;
      valueRaw: string;
      unitRaw?: string;
      orderId: string | null;
    }> = [];
    for (const a of activePanel.analytes) {
      const key = `${activePanel.key}:${a.code}`;
      const draft = (drafts[key] ?? "").trim();
      const original = (a.value ?? "").trim();
      if (draft && draft !== original) {
        lines.push({
          deviceCode: a.deviceCode || a.code,
          analyteCode: a.code,
          valueRaw: draft,
          unitRaw: a.unit ?? undefined,
          orderId: activePanel.orderId,
        });
      }
    }
    return lines;
  }, [activePanel, drafts]);

  async function saveManual() {
    if (!detail?.patient || dirtyLines.length === 0 || !canWrite) return;
    setSaving(true);
    const orderId = dirtyLines.find((l) => l.orderId)?.orderId ?? undefined;
    const idempotencyKey = `manual-board-${detail.patient.refCode}-${Date.now()}`;
    const res = await fetch("/api/lis/raw-results", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "MANUAL",
        patientRefCode: detail.patient.refCode,
        labOrderId: orderId,
        idempotencyKey,
        lines: dirtyLines.map((l) => ({
          deviceCode: l.deviceCode,
          analyteCode: l.analyteCode,
          valueRaw: l.valueRaw,
          unitRaw: l.unitRaw,
        })),
      }),
    });
    const body = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      showApiError(body, t("saveFailed"));
      return;
    }
    showSuccess(t("saveOk", { count: body.accepted ?? dirtyLines.length }));
    await load();
    onChanged?.();
  }

  if (!refCode.trim()) {
    return <p className={`px-3 py-4 text-[13px] ${TEXT_MUTED_CLASS}`}>{t("pickPatient")}</p>;
  }

  if (loading && !detail) {
    return <p className={`px-3 py-4 text-[13px] ${TEXT_MUTED_CLASS}`}>{tc("loading")}</p>;
  }

  if (!detail?.patient) {
    return <p className={`px-3 py-4 text-[13px] ${TEXT_MUTED_CLASS}`}>{t("patientNotFound")}</p>;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <div className="text-[15px] font-semibold text-[#2C3E50]">{detail.patient.fullName}</div>
          <div className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{detail.patient.refCode}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activePanel?.orderId && onOpenWorkflow ? (
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              onClick={() => onOpenWorkflow(activePanel.orderId!)}
            >
              {t("openWorkflow")}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              className={PRIMARY_BUTTON_CLASS}
              disabled={saving || dirtyLines.length === 0}
              onClick={() => void saveManual()}
            >
              {saving ? tc("saving") : t("saveManual", { count: dirtyLines.length })}
            </button>
          ) : null}
        </div>
      </div>

      {detail.panels.length === 0 ? (
        <p className={`px-1 text-[13px] ${TEXT_MUTED_CLASS}`}>{t("noPanels")}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1 border-b border-[#D5DADF] px-1 pb-2">
            {detail.panels.map((panel) => {
              const title = pickL10n(
                { en: panel.titleEn, ru: panel.titleRu, az: panel.titleAz },
                locale,
              );
              const active = (activePanel?.key ?? "") === panel.key;
              return (
                <button
                  key={panel.key}
                  type="button"
                  className={`rounded-md px-3 py-1.5 text-[13px] ${
                    active
                      ? "bg-[#2980B9] text-white"
                      : "bg-[#F1F5F9] text-[#2C3E50] hover:bg-[#E2E8F0]"
                  }`}
                  onClick={() => setActivePanelKey(panel.key)}
                >
                  {title}
                  {panel.orderStatus ? (
                    <span className={`ml-1 text-[11px] ${active ? "text-white/80" : TEXT_MUTED_CLASS}`}>
                      · {panel.orderStatus}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {activePanel ? (
            <div className="min-h-0 flex-1 overflow-auto">
              <table className={DATA_TABLE_CLASS}>
                <thead>
                  <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colAnalyte")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colValue")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colUnit")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colSource")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colState")}</th>
                  </tr>
                </thead>
                <tbody>
                  {activePanel.analytes.map((a) => {
                    const draftKey = `${activePanel.key}:${a.code}`;
                    const label = pickL10n(
                      { en: a.labelEn, ru: a.labelRu, az: a.labelAz },
                      locale,
                    );
                    return (
                      <tr key={draftKey} className="border-b border-[#D5DADF]">
                        <td className={DATA_TABLE_TD_CLASS}>
                          <span className="font-medium">{label}</span>
                          <span className={`ml-2 text-[11px] ${TEXT_MUTED_CLASS}`}>{a.code}</span>
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          {canWrite ? (
                            <input
                              className={`${MODAL_INPUT_CLASS} w-full max-w-[10rem]`}
                              value={drafts[draftKey] ?? ""}
                              onChange={(e) =>
                                setDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                              }
                              aria-label={label}
                            />
                          ) : (
                            a.value || "—"
                          )}
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{a.unitDisplay || a.unit || "—"}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{a.source || "—"}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{a.distState || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
