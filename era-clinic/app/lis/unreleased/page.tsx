"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  EraListFilterBar,
  EraListWorkspace,
  LIST_PAGE_SHELL_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { useClinicAuth } from "@/hooks/useClinicAuth";
import { bakuDateDisplay } from "@/lib/baku-day";

type UnreleasedRow = {
  id: string;
  analyteCode: string | null;
  deviceCode: string;
  recognition: string;
  value: string;
  unit: string | null;
  flag: string;
  observedAt: string;
  receivedAt: string;
  expired: boolean;
};

export default function LabUnreleasedPage() {
  const t = useTranslations("labStorage");
  const tc = useTranslations("common");
  const { auth } = useClinicAuth();
  const canManage =
    auth?.permissions.includes(CLINIC_PERMISSION.LAB_UNRELEASED_MANAGE) ?? false;

  const [patientQuery, setPatientQuery] = useState("");
  const [reassignQuery, setReassignQuery] = useState("");
  const [reassignOptions, setReassignOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [reassignTargetId, setReassignTargetId] = useState("");
  const [patientOptions, setPatientOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [patientRefId, setPatientRefId] = useState("");
  const [rows, setRows] = useState<UnreleasedRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const searchPatients = useCallback(
    async (q: string) => {
      const params = new URLSearchParams({ pageSize: "20", page: "1", episodeStatus: "ALL" });
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/patients?${params.toString()}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(body, t("loadPatientsFailed"));
        return;
      }
      const items = Array.isArray(body.items) ? body.items : [];
      setPatientOptions(
        items.map((p: { id: string; refCode: string; fullName: string }) => ({
          value: p.id,
          label: `${p.fullName} (${p.refCode})`,
        })),
      );
    },
    [t],
  );

  const searchReassignPatients = useCallback(
    async (q: string) => {
      const params = new URLSearchParams({ pageSize: "20", page: "1", episodeStatus: "ALL" });
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/patients?${params.toString()}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return;
      const items = Array.isArray(body.items) ? body.items : [];
      setReassignOptions(
        items.map((p: { id: string; refCode: string; fullName: string }) => ({
          value: p.id,
          label: `${p.fullName} (${p.refCode})`,
        })),
      );
    },
    [],
  );

  useEffect(() => {
    void searchPatients(patientQuery);
  }, [patientQuery, searchPatients]);

  useEffect(() => {
    void searchReassignPatients(reassignQuery);
  }, [reassignQuery, searchReassignPatients]);

  const loadUnreleased = useCallback(async () => {
    if (!patientRefId) {
      setRows([]);
      setSelected(new Set());
      return;
    }
    setBusy(true);
    const res = await fetch(`/api/patients/${encodeURIComponent(patientRefId)}/lab-unreleased`);
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      showApiError(data, t("loadFailed"));
      return;
    }
    setRows((data.items ?? []) as UnreleasedRow[]);
    setSelected(new Set());
  }, [patientRefId, t]);

  useEffect(() => {
    void loadUnreleased();
  }, [loadUnreleased]);

  const selectableIds = useMemo(
    () => rows.filter((r) => !r.expired).map((r) => r.id),
    [rows],
  );

  function toggleRow(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === selectableIds.length) setSelected(new Set());
    else setSelected(new Set(selectableIds));
  }

  async function reassignSelected() {
    if (selected.size === 0 || !reassignTargetId) return;
    setBusy(true);
    let ok = 0;
    for (const rowId of selected) {
      const res = await fetch(`/api/lis/device-results/${encodeURIComponent(rowId)}/reassign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientRefId: reassignTargetId }),
      });
      if (res.ok) ok += 1;
      else showApiError(await res.json().catch(() => ({})), t("reassignFailed"));
    }
    setBusy(false);
    if (ok > 0) {
      showSuccess(t("reassignDone", { count: ok }));
      setSelected(new Set());
      await loadUnreleased();
    }
  }

  async function archiveSelected() {
    if (selected.size === 0) return;
    const res = await fetch("/api/lab-unreleased/archive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [...selected] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t("archiveFailed"));
      return;
    }
    showSuccess(t("archiveDone", { count: data.archived ?? 0 }));
    await loadUnreleased();
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => {
              setPatientRefId("");
              setPatientQuery("");
              setReassignTargetId("");
              setReassignQuery("");
              setSelected(new Set());
            }}
          >
            <CatalogField
              kind="SEARCHABLE"
              label={t("patient")}
              options={patientOptions}
              value={patientRefId}
              onChange={(value) => setPatientRefId(String(value ?? ""))}
              onQueryChange={setPatientQuery}
              serverSearch
              emptyLabel={t("patientPlaceholder")}
            />
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              onClick={() => void loadUnreleased()}
              disabled={busy}
            >
              {t("refresh")}
            </button>
            {canManage ? (
              <>
                <CatalogField
                  kind="SEARCHABLE"
                  label={t("reassignTarget")}
                  options={reassignOptions}
                  value={reassignTargetId}
                  onChange={(value) => setReassignTargetId(String(value ?? ""))}
                  onQueryChange={setReassignQuery}
                  serverSearch
                  emptyLabel={t("patientPlaceholder")}
                />
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={selected.size === 0 || !reassignTargetId || busy}
                  onClick={() => void reassignSelected()}
                >
                  {t("reassignSelected")}
                </button>
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  disabled={selected.size === 0}
                  onClick={() => void archiveSelected()}
                >
                  {t("archiveSelected")}
                </button>
              </>
            ) : null}
          </EraListFilterBar>
        }
        table={
          <div className={CARD_CONTAINER_CLASS}>
            <table className={DATA_TABLE_CLASS}>
              <thead>
                <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                  {canManage && patientRefId ? (
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>
                      <input
                        type="checkbox"
                        checked={selectableIds.length > 0 && selected.size === selectableIds.length}
                        onChange={toggleAll}
                      />
                    </th>
                  ) : null}
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colDevice")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colAnalyte")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colValue")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colRecognition")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colObserved")}</th>
                </tr>
              </thead>
              <tbody>
                {!patientRefId ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td
                      colSpan={canManage ? 6 : 5}
                      className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}
                    >
                      {t("pickPatient")}
                    </td>
                  </tr>
                ) : (
                  <>
                    {rows.map((row) => (
                      <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                        {canManage ? (
                          <td className={DATA_TABLE_TD_CLASS}>
                            <input
                              type="checkbox"
                              disabled={row.expired}
                              checked={selected.has(row.id)}
                              onChange={() => toggleRow(row.id)}
                            />
                          </td>
                        ) : null}
                        <td className={DATA_TABLE_TD_CLASS}>{row.deviceCode}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.analyteCode ?? "—"}</td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          {row.value}
                          {row.unit ? ` ${row.unit}` : ""}
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.recognition}</td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          {bakuDateDisplay(row.observedAt)}
                          {row.expired ? (
                            <span className="ml-2 text-amber-700">{t("expired")}</span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 ? (
                      <tr className={DATA_TABLE_TR_CLASS}>
                        <td
                          colSpan={canManage ? 6 : 5}
                          className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}
                        >
                          {t("empty")}
                        </td>
                      </tr>
                    ) : null}
                  </>
                )}
              </tbody>
            </table>
          </div>
        }
      />
    </div>
  );
}