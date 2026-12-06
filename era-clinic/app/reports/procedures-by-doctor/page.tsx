"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useClinicAuth } from "@/hooks/useClinicAuth";
import {
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DatePicker,
  EraListFilterBar,
  EraListWorkspace,
  LIST_PAGE_SHELL_CLASS,
  ListPaginationFooter,
  PageHeader,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { defaultReportRangeBaku } from "@/lib/baku-day";
import {
  compareReportNumber,
  compareReportText,
  reportSortMark,
  sliceReportPage,
  toggleReportSort,
  type ReportSortDir,
} from "@/components/reports/report-list-chrome";

type Row = {
  doctor: { id: string | null; name: string };
  procedure: { code: string; name: string };
  packageAssigned: number;
  packageCompleted: number;
  extraAssigned: number;
  extraCompleted: number;
  extraAmount: number;
};

type SideItem = { code: string; name: string; completed: number; amount: number };

type SortKey =
  | "doctor"
  | "procedure"
  | "packageAssigned"
  | "packageCompleted"
  | "extraAssigned"
  | "extraCompleted"
  | "extraAmount";

export default function ProceduresByDoctorReportPage() {
  const t = useTranslations("common");
  const tr = useTranslations("procedureReports");
  const tc = useTranslations("nav");
  const locale = useLocale();
  const { auth } = useClinicAuth();
  const canPickDoctor = auth?.staffKind !== "DOCTOR";

  const initialRange = defaultReportRangeBaku();
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [procedure, setProcedure] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [doctors, setDoctors] = useState<Array<{ id: string; fullName: string }>>([]);
  const [procedureOptions, setProcedureOptions] = useState<Array<{ value: string; label: string }>>(
    [],
  );
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<Row[]>([]);
  const [labItems, setLabItems] = useState<SideItem[]>([]);
  const [labTotal, setLabTotal] = useState(0);
  const [diagnosticItems, setDiagnosticItems] = useState<SideItem[]>([]);
  const [diagnosticTotal, setDiagnosticTotal] = useState(0);
  const [grandTotal, setGrandTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>("doctor");
  const [sortDir, setSortDir] = useState<ReportSortDir>("asc");

  useEffect(() => {
    setPage(1);
  }, [from, to, procedure, doctorId, pageSize, sortKey, sortDir]);

  const url = useMemo(() => {
    const params = new URLSearchParams({ view: "doctor-fulfillment", from, to, locale });
    if (procedure) params.set("procedure", procedure);
    if (doctorId) params.set("doctorId", doctorId);
    return `/api/reports/procedures?${params.toString()}`;
  }, [from, to, procedure, doctorId, locale]);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/procedure-types?locale=${encodeURIComponent(locale)}`)
      .then(async (res) => (res.ok ? res.json() : null))
      .then((raw) => {
        if (cancelled || !raw) return;
        const rows = (raw.data ?? raw) as Array<{ code?: string; name?: string }>;
        if (!Array.isArray(rows)) return;
        setProcedureOptions(
          rows
            .filter((row) => Boolean(row.code))
            .map((row) => ({
              value: row.code as string,
              label: row.name ? `${row.name} (${row.code})` : (row.code as string),
            })),
        );
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [locale]);

  useEffect(() => {
    if (!canPickDoctor || doctors.length > 0) return;
    let cancelled = false;
    void fetch("/api/reports/procedures/doctors")
      .then(async (res) => (res.ok ? res.json() : null))
      .then((raw) => {
        if (cancelled || !raw) return;
        const payload = (raw.data ?? raw) as {
          items?: Array<{ id: string; fullName?: string }>;
        };
        const rows = payload.items ?? [];
        if (!Array.isArray(rows)) return;
        setDoctors(rows.map((row) => ({ id: row.id, fullName: row.fullName ?? row.id })));
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [canPickDoctor, doctors.length]);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    void fetch(url)
      .then(async (res) => {
        const body = (await res.json()) as {
          data?: {
            items?: Row[];
            grandTotal?: number;
            labItems?: SideItem[];
            labTotal?: number;
            diagnosticItems?: SideItem[];
            diagnosticTotal?: number;
          };
          items?: Row[];
          grandTotal?: number;
          labItems?: SideItem[];
          labTotal?: number;
          diagnosticItems?: SideItem[];
          diagnosticTotal?: number;
        };
        if (!res.ok) {
          showApiError(body, tr("loadFailed"));
          return;
        }
        if (cancelled) return;
        const payload = body.data ?? body;
        setItems(payload.items ?? []);
        setLabItems(payload.labItems ?? []);
        setLabTotal(typeof payload.labTotal === "number" ? payload.labTotal : 0);
        setDiagnosticItems(payload.diagnosticItems ?? []);
        setDiagnosticTotal(typeof payload.diagnosticTotal === "number" ? payload.diagnosticTotal : 0);
        setGrandTotal(typeof payload.grandTotal === "number" ? payload.grandTotal : null);
      })
      .catch(() => showApiError({ error: tr("loadFailed") }))
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [url, tr]);

  const sorted = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      switch (sortKey) {
        case "doctor":
          return compareReportText(a.doctor.name, b.doctor.name, sortDir);
        case "procedure":
          return compareReportText(a.procedure.name, b.procedure.name, sortDir);
        case "packageAssigned":
          return compareReportNumber(a.packageAssigned, b.packageAssigned, sortDir);
        case "packageCompleted":
          return compareReportNumber(a.packageCompleted, b.packageCompleted, sortDir);
        case "extraAssigned":
          return compareReportNumber(a.extraAssigned, b.extraAssigned, sortDir);
        case "extraCompleted":
          return compareReportNumber(a.extraCompleted, b.extraCompleted, sortDir);
        case "extraAmount":
          return compareReportNumber(a.extraAmount, b.extraAmount, sortDir);
        default:
          return 0;
      }
    });
    return copy;
  }, [items, sortKey, sortDir]);

  const pagedItems = sliceReportPage(sorted, page, pageSize);

  function onSort(key: SortKey) {
    const next = toggleReportSort(sortKey, sortDir, key, key === "doctor" || key === "procedure" ? "asc" : "desc");
    setSortKey(next.key);
    setSortDir(next.dir);
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={tc("procedureReportByDoctor")} subtitle={tr("subtitleByDoctor")} />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={t("filterReset")}
            onReset={() => {
              const next = defaultReportRangeBaku();
              setFrom(next.from);
              setTo(next.to);
              setProcedure("");
              setDoctorId("");
            }}
          >
            <DatePicker
              label={tr("from")}
              value={from}
              onChange={setFrom}
              placeholder={t("datePlaceholder")}
              openCalendarLabel={t("openCalendar")}
            />
            <DatePicker
              label={tr("to")}
              value={to}
              onChange={setTo}
              placeholder={t("datePlaceholder")}
              openCalendarLabel={t("openCalendar")}
            />
            <CatalogField
              kind="SEARCHABLE"
              label={tr("procedure")}
              value={procedure}
              onChange={(value) => setProcedure(String(value ?? ""))}
              options={[{ value: "", label: t("all") }, ...procedureOptions]}
              emptyLabel={t("all")}
              widthPreset="selectWide"
            />
            {canPickDoctor ? (
              <CatalogField
                kind="SEARCHABLE"
                label={tr("doctor")}
                value={doctorId}
                onChange={(value) => setDoctorId(String(value ?? ""))}
                options={[
                  { value: "", label: tr("allDoctors") },
                  ...doctors.map((row) => ({ value: row.id, label: row.fullName })),
                ]}
                emptyLabel={tr("allDoctors")}
                widthPreset="selectWide"
              />
            ) : null}
          </EraListFilterBar>
        }
        toolbar={
          <div className={`space-y-1 text-sm ${TEXT_MUTED_CLASS}`}>
            {grandTotal != null ? (
              <p className="mb-0">{tr("grandTotal", { amount: grandTotal.toFixed(2) })}</p>
            ) : null}
            {labTotal > 0 ? (
              <p className="mb-0">{tr("labTotal", { amount: labTotal.toFixed(2) })}</p>
            ) : null}
            {diagnosticTotal > 0 ? (
              <p className="mb-0">{tr("diagnosticTotal", { amount: diagnosticTotal.toFixed(2) })}</p>
            ) : null}
          </div>
        }
        table={
          <div className="space-y-6">
            <table className={DATA_TABLE_CLASS}>
              <thead>
                <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                  {(
                    [
                      ["doctor", tr("colDoctor")],
                      ["procedure", tr("colProcedure")],
                      ["packageAssigned", tr("colPackageAssigned")],
                      ["packageCompleted", tr("colPackageCompleted")],
                      ["extraAssigned", tr("colExtraAssigned")],
                      ["extraCompleted", tr("colExtraCompleted")],
                      ["extraAmount", tr("colExtraAmount")],
                    ] as const
                  ).map(([key, label]) => (
                    <th key={key} className={DATA_TABLE_TH_LEFT_CLASS}>
                      <button type="button" onClick={() => onSort(key)}>
                        {label}
                        {reportSortMark(sortKey, key, sortDir)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.length === 0 ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS} colSpan={7}>
                      {tr("empty")}
                    </td>
                  </tr>
                ) : (
                  pagedItems.map((row) => (
                    <tr
                      key={`${row.doctor.id ?? ""}:${row.procedure.code}`}
                      className={DATA_TABLE_TR_CLASS}
                    >
                      <td className={DATA_TABLE_TD_CLASS}>{row.doctor.name}</td>
                      <td className={DATA_TABLE_TD_CLASS}>
                        {row.procedure.code} — {row.procedure.name}
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.packageAssigned}</td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.packageCompleted}</td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.extraAssigned}</td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.extraCompleted}</td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.extraAmount.toFixed(2)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {labItems.length > 0 ? (
              <div>
                <p className="mb-2 text-sm font-medium">{tr("labSection")}</p>
                <table className={DATA_TABLE_CLASS}>
                  <thead>
                    <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{tr("colProcedure")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{tr("colExtraCompleted")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{tr("colExtraAmount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {labItems.map((row) => (
                      <tr key={`lab-${row.code}`} className={DATA_TABLE_TR_CLASS}>
                        <td className={DATA_TABLE_TD_CLASS}>
                          {row.code} — {row.name}
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.completed}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.amount.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {diagnosticItems.length > 0 ? (
              <div>
                <p className="mb-2 text-sm font-medium">{tr("diagnosticSection")}</p>
                <table className={DATA_TABLE_CLASS}>
                  <thead>
                    <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{tr("colProcedure")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{tr("colExtraCompleted")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{tr("colExtraAmount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diagnosticItems.map((row) => (
                      <tr key={`diag-${row.code}`} className={DATA_TABLE_TR_CLASS}>
                        <td className={DATA_TABLE_TD_CLASS}>
                          {row.code} — {row.name}
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.completed}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.amount.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        }
        footer={
          <ListPaginationFooter
            page={page}
            pageSize={pageSize}
            total={sorted.length}
            loading={busy}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            labels={{
              rowsPerPage: t("rowsPerPage"),
              pageOf: t("pageOf"),
              prev: t("prev"),
              next: t("next"),
            }}
          />
        }
      />
    </div>
  );
}
