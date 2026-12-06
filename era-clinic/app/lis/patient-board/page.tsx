"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  EraListFilterBar,
  EraListWorkspace,
  Field,
  LIST_PAGE_SHELL_CLASS,
  PageHeader,
  SECONDARY_BUTTON_CLASS,
  TABLE_ROW_ICON_BTN_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { LabOrderWorkflowModal } from "@/components/LabOrderWorkflowModal";
import { LabPatientBoardDetail } from "@/components/lab/LabPatientBoardDetail";
import { bakuDateDisplay } from "@/lib/baku-day";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { useClinicAuth } from "@/hooks/useClinicAuth";

type IndexRow = {
  patientRefId: string;
  refCode: string;
  fullName: string;
  lastReceivedAt: string | null;
  pendingCount: number;
  openOrderCount: number;
  panelsSummary: string[];
};

export default function LisPatientBoardPage() {
  const t = useTranslations("lisPatientBoard");
  const tc = useTranslations("common");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { auth } = useClinicAuth();
  const canView = auth?.permissions.includes(CLINIC_PERMISSION.SCREEN_LAB_ORDERS) ?? false;

  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [rows, setRows] = useState<IndexRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRef, setSelectedRef] = useState("");
  const [workflowId, setWorkflowId] = useState<string | null>(null);

  useEffect(() => {
    const fromQuery = searchParams.get("patientRefCode")?.trim() ?? "";
    if (fromQuery) setSelectedRef(fromQuery);
  }, [searchParams]);

  const loadIndex = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    const params = new URLSearchParams({ limit: "200" });
    if (appliedQ.trim()) params.set("q", appliedQ.trim());
    const res = await fetch(`/api/lis/patients/board?${params}`);
    const body = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      showApiError(body, t("loadIndexFailed"));
      return;
    }
    setRows((body.items ?? []) as IndexRow[]);
  }, [canView, appliedQ, t]);

  useEffect(() => {
    void loadIndex();
  }, [loadIndex]);

  function selectPatient(refCode: string) {
    setSelectedRef(refCode);
    const params = new URLSearchParams(searchParams.toString());
    params.set("patientRefCode", refCode);
    router.replace(`/lis/patient-board?${params.toString()}`);
  }

  if (auth && !canView) {
    return (
      <div className={LIST_PAGE_SHELL_CLASS}>
        <PageHeader title={t("title")} />
        <p className={`px-3 py-4 text-[13px] ${TEXT_MUTED_CLASS}`}>{t("accessDenied")}</p>
      </div>
    );
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <div className="shrink-0">
        <PageHeader title={t("title")} subtitle={t("subtitle")} />
      </div>
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <EraListWorkspace
          filter={
            <EraListFilterBar
              resetLabel={tc("filterReset")}
              onReset={() => {
                setQ("");
                setAppliedQ("");
              }}
            >
              <Field
                label={t("patientFilter")}
                preset="shortText"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setAppliedQ(q.trim());
                }}
                placeholder={t("patientSearchPlaceholder")}
              />
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                onClick={() => setAppliedQ(q.trim())}
              >
                {tc("search")}
              </button>
            </EraListFilterBar>
          }
          table={
            <table className={DATA_TABLE_CLASS}>
              <thead>
                <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colPatient")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colPending")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colOrders")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("actions")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td className={DATA_TABLE_TD_CLASS} colSpan={4}>
                      {loading ? tc("loading") : t("emptyIndex")}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const active = selectedRef === row.refCode;
                    return (
                      <tr
                        key={row.patientRefId}
                        className={
                          active
                            ? "border-b border-[#D5DADF] bg-white ring-2 ring-inset ring-[#2980B9]"
                            : "border-b border-[#D5DADF] bg-white hover:bg-[#F1F5F9]"
                        }
                        onClick={() => selectPatient(row.refCode)}
                        onDoubleClick={() => selectPatient(row.refCode)}
                      >
                        <td className={DATA_TABLE_TD_CLASS}>
                          <div className="font-medium">{row.fullName}</div>
                          <div className={`text-[11px] ${TEXT_MUTED_CLASS}`}>{row.refCode}</div>
                          {row.panelsSummary.length > 0 ? (
                            <div className={`mt-0.5 text-[11px] ${TEXT_MUTED_CLASS}`}>
                              {row.panelsSummary.join(", ")}
                            </div>
                          ) : null}
                          {row.lastReceivedAt ? (
                            <div className={`text-[11px] ${TEXT_MUTED_CLASS}`}>
                              {bakuDateDisplay(new Date(row.lastReceivedAt))}
                            </div>
                          ) : null}
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.pendingCount}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.openOrderCount}</td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          <button
                            type="button"
                            className={TABLE_ROW_ICON_BTN_CLASS}
                            aria-label={t("openBoard")}
                            onClick={(e) => {
                              e.stopPropagation();
                              selectPatient(row.refCode);
                            }}
                          >
                            <Eye className="h-4 w-4 text-[#2980B9]" aria-hidden />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          }
        />

        <div className="min-h-0 overflow-auto rounded-md border border-[#D5DADF] bg-white p-3">
          <LabPatientBoardDetail
            refCode={selectedRef}
            onOpenWorkflow={(orderId) => setWorkflowId(orderId)}
            onChanged={() => void loadIndex()}
          />
        </div>
      </div>

      <LabOrderWorkflowModal
        open={Boolean(workflowId)}
        orderId={workflowId}
        onClose={() => setWorkflowId(null)}
        onChanged={() => {
          void loadIndex();
        }}
      />
    </div>
  );
}
