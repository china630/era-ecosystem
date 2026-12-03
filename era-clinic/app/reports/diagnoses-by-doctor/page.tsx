"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  code: string;
  chapterCode: string;
  title: string;
  episode: number;
  visit: number;
  admission: number;
  total: number;
};

type SortKey = "doctor" | "code" | "title" | "episode" | "visit" | "admission" | "total";

export default function DiagnosesByDoctorReportPage() {
  const t = useTranslations("icd");
  const tc = useTranslations("common");
  const tn = useTranslations("nav");
  const locale = useLocale();
  const { auth } = useClinicAuth();
  const canPickDoctor = auth?.staffKind !== "DOCTOR";
  const initialRange = defaultReportRangeBaku();
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [source, setSource] = useState("all");
  const [chapter, setChapter] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [chapters, setChapters] = useState<Array<{ code: string; title: string }>>([]);
  const [doctors, setDoctors] = useState<Array<{ id: string; fullName: string }>>([]);
  const [items, setItems] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>("doctor");
  const [sortDir, setSortDir] = useState<ReportSortDir>("asc");

  useEffect(() => {
    setPage(1);
  }, [from, to, source, chapter, doctorId, pageSize, sortKey, sortDir]);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/icd?chapters=1&locale=${encodeURIComponent(locale)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setChapters(d.chapters ?? d.data?.chapters ?? []);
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

  const load = useCallback(async () => {
    setBusy(true);
    const params = new URLSearchParams({ from, to, source, locale, byDoctor: "1" });
    if (chapter) params.set("chapter", chapter);
    if (doctorId) params.set("doctorId", doctorId);
    const res = await fetch(`/api/reports/diagnoses?${params}`);
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      showApiError(data, tc("failed"));
      return;
    }
    setItems(data.items ?? data.data?.items ?? []);
    setPage(1);
  }, [from, to, source, chapter, doctorId, locale, tc]);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      switch (sortKey) {
        case "doctor":
          return compareReportText(a.doctor.name, b.doctor.name, sortDir);
        case "code":
          return compareReportText(a.code, b.code, sortDir);
        case "title":
          return compareReportText(a.title, b.title, sortDir);
        case "episode":
          return compareReportNumber(a.episode, b.episode, sortDir);
        case "visit":
          return compareReportNumber(a.visit, b.visit, sortDir);
        case "admission":
          return compareReportNumber(a.admission, b.admission, sortDir);
        case "total":
          return compareReportNumber(a.total, b.total, sortDir);
        default:
          return 0;
      }
    });
    return copy;
  }, [items, sortKey, sortDir]);

  const pagedItems = sliceReportPage(sorted, page, pageSize);

  function onSort(key: SortKey) {
    const next = toggleReportSort(
      sortKey,
      sortDir,
      key,
      key === "doctor" || key === "code" || key === "title" ? "asc" : "desc",
    );
    setSortKey(next.key);
    setSortDir(next.dir);
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={tn("diagnosisReportByDoctor")} subtitle={t("reportByDoctorSubtitle")} />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => {
              const next = defaultReportRangeBaku();
              setFrom(next.from);
              setTo(next.to);
              setSource("all");
              setChapter("");
              setDoctorId("");
            }}
          >
            <DatePicker
              label={t("dateFrom")}
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
              value={from}
              onChange={setFrom}
            />
            <DatePicker
              label={t("dateTo")}
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
              value={to}
              onChange={setTo}
            />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("source")}
              value={source}
              onChange={(value) => setSource(String(value))}
              emptyLabel={null}
              options={[
                { value: "all", label: tc("all") },
                { value: "episode", label: t("sourceEpisode") },
                { value: "visit", label: t("sourceVisit") },
                { value: "admission", label: t("sourceAdmission") },
              ]}
            />
            <CatalogField
              kind="SEARCHABLE"
              label={t("chapter")}
              value={chapter}
              onChange={(value) => setChapter(String(value ?? ""))}
              emptyLabel={t("allChapters")}
              widthPreset="select"
              options={[
                { value: "", label: t("allChapters") },
                ...chapters.map((c) => ({
                  value: c.code,
                  label:
                    c.title.length > 48
                      ? `${c.code} — ${c.title.slice(c.title.indexOf("—") + 1).trim().slice(0, 40)}…`
                      : c.title,
                })),
              ]}
            />
            {canPickDoctor ? (
              <CatalogField
                kind="SEARCHABLE"
                label={t("doctor")}
                value={doctorId}
                onChange={(value) => setDoctorId(String(value ?? ""))}
                emptyLabel={t("allDoctors")}
                widthPreset="selectWide"
                options={[
                  { value: "", label: t("allDoctors") },
                  ...doctors.map((d) => ({ value: d.id, label: d.fullName })),
                ]}
              />
            ) : null}
          </EraListFilterBar>
        }
        table={
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                {(
                  [
                    ["doctor", t("colDoctor")],
                    ["code", t("code")],
                    ["title", t("title")],
                    ["episode", t("sourceEpisode")],
                    ["visit", t("sourceVisit")],
                    ["admission", t("sourceAdmission")],
                    ["total", t("total")],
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
                    {t("reportEmpty")}
                  </td>
                </tr>
              ) : (
                pagedItems.map((r) => (
                  <tr key={`${r.doctor.id ?? ""}:${r.code}`} className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>{r.doctor.name}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{r.code}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{r.title}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{r.episode}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{r.visit}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{r.admission}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{r.total}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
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
              rowsPerPage: tc("rowsPerPage"),
              pageOf: tc("pageOf"),
              prev: tc("prev"),
              next: tc("next"),
            }}
          />
        }
      />
    </div>
  );
}
