"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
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
  code: string;
  chapterCode: string;
  title: string;
  episode: number;
  visit: number;
  admission: number;
  total: number;
  practitioners: string[];
};

type SortKey = "code" | "chapter" | "title" | "episode" | "visit" | "admission" | "total";

export default function DiagnosisReportPage() {
  const t = useTranslations("icd");
  const tc = useTranslations("common");
  const locale = useLocale();
  const initialRange = defaultReportRangeBaku();
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [source, setSource] = useState("all");
  const [chapter, setChapter] = useState("");
  const [chapters, setChapters] = useState<Array<{ code: string; title: string }>>([]);
  const [items, setItems] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>("total");
  const [sortDir, setSortDir] = useState<ReportSortDir>("desc");

  const sorted = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      switch (sortKey) {
        case "code":
          return compareReportText(a.code, b.code, sortDir);
        case "chapter":
          return compareReportText(a.chapterCode, b.chapterCode, sortDir);
        case "title":
          return compareReportText(a.title, b.title, sortDir);
        case "episode":
          return compareReportNumber(a.episode, b.episode, sortDir);
        case "visit":
          return compareReportNumber(a.visit, b.visit, sortDir);
        case "admission":
          return compareReportNumber(a.admission, b.admission, sortDir);
        default:
          return compareReportNumber(a.total, b.total, sortDir);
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
      key === "code" || key === "chapter" || key === "title" ? "asc" : "desc",
    );
    setSortKey(next.key);
    setSortDir(next.dir);
  }

  useEffect(() => {
    setPage(1);
  }, [from, to, source, chapter, pageSize, sortKey, sortDir]);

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

  const load = useCallback(async () => {
    setBusy(true);
    const params = new URLSearchParams({ from, to, source, locale });
    if (chapter) params.set("chapter", chapter);
    const res = await fetch(`/api/reports/diagnoses?${params}`);
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      showApiError(data, tc("failed"));
      return;
    }
    setItems(data.items ?? data.data?.items ?? []);
    setPage(1);
  }, [from, to, source, chapter, locale, tc]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={t("reportTitle")} subtitle={t("reportSubtitle")} />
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
          </EraListFilterBar>
        }
        table={
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                {(
                  [
                    ["code", t("code")],
                    ["chapter", t("chapter")],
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
                  <td className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`} colSpan={7}>
                    —
                  </td>
                </tr>
              ) : (
                pagedItems.map((r) => (
                  <tr key={r.code} className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>{r.code}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{r.chapterCode}</td>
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
