"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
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

type RevenueItem = {
  revenueCode: string;
  quantity: number;
  amount: number;
  name?: string | null;
  label?: string;
};

type SortKey = "code" | "qty" | "amount";

export default function RevenueReportPage() {
  const t = useTranslations("common");
  const tr = useTranslations("revenueReport");
  const tc = useTranslations("nav");
  const initialRange = defaultReportRangeBaku();
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [items, setItems] = useState<RevenueItem[]>([]);
  const [grandTotal, setGrandTotal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>("amount");
  const [sortDir, setSortDir] = useState<ReportSortDir>("desc");

  const url = useMemo(() => {
    const params = new URLSearchParams({ from, to });
    return `/api/reports/revenue?${params.toString()}`;
  }, [from, to]);

  useEffect(() => {
    setPage(1);
  }, [from, to, pageSize, sortKey, sortDir]);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    void fetch(url)
      .then(async (res) => {
        const body = (await res.json()) as {
          items?: RevenueItem[];
          grandTotal?: number;
          error?: string;
        };
        if (!res.ok) {
          showApiError(body, tr("loadFailed"));
          return;
        }
        if (cancelled) return;
        setItems(body.items ?? []);
        setGrandTotal(typeof body.grandTotal === "number" ? body.grandTotal : null);
      })
      .catch(() => showApiError({ error: tr("loadFailed") }))
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [url, tr]);

  function displayLabel(row: RevenueItem): string {
    return row.label?.trim() || row.revenueCode;
  }

  const sorted = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      if (sortKey === "code") {
        return compareReportText(displayLabel(a), displayLabel(b), sortDir);
      }
      if (sortKey === "qty") return compareReportNumber(a.quantity, b.quantity, sortDir);
      return compareReportNumber(a.amount, b.amount, sortDir);
    });
    return copy;
  }, [items, sortKey, sortDir]);

  const paged = sliceReportPage(sorted, page, pageSize);

  function onSort(key: SortKey) {
    const next = toggleReportSort(sortKey, sortDir, key, key === "code" ? "asc" : "desc");
    setSortKey(next.key);
    setSortDir(next.dir);
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={tc("revenueReport")} subtitle={tr("subtitle")} />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={t("filterReset")}
            onReset={() => {
              const next = defaultReportRangeBaku();
              setFrom(next.from);
              setTo(next.to);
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
          </EraListFilterBar>
        }
        table={
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>
                  <button type="button" onClick={() => onSort("code")}>
                    {tr("colCode")}
                    {reportSortMark(sortKey, "code", sortDir)}
                  </button>
                </th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>
                  <button type="button" onClick={() => onSort("qty")}>
                    {tr("colQty")}
                    {reportSortMark(sortKey, "qty", sortDir)}
                  </button>
                </th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>
                  <button type="button" onClick={() => onSort("amount")}>
                    {tr("colAmount")}
                    {reportSortMark(sortKey, "amount", sortDir)}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 ? (
                <tr className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS} colSpan={3}>
                    {tr("empty")}
                  </td>
                </tr>
              ) : (
                <>
                  {paged.map((row) => (
                    <tr key={row.revenueCode} className={DATA_TABLE_TR_CLASS}>
                      <td className={DATA_TABLE_TD_CLASS}>
                        <div>{displayLabel(row)}</div>
                        {row.name ? (
                          <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{row.revenueCode}</p>
                        ) : null}
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.quantity}</td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.amount.toFixed(2)}</td>
                    </tr>
                  ))}
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td className={`${DATA_TABLE_TD_CLASS} font-semibold`} colSpan={2}>
                      {tr("footerTotal")}
                    </td>
                    <td className={`${DATA_TABLE_TD_CLASS} font-semibold`}>
                      {(grandTotal ?? sorted.reduce((s, r) => s + r.amount, 0)).toFixed(2)} AZN
                    </td>
                  </tr>
                </>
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
