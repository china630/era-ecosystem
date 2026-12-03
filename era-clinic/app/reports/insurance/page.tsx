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

type InsuranceReportItem = {
  visitId: string;
  payerKind: string | null;
  amountNet: number;
  patientRefCode: string;
  patientName: string;
  referralCode: string | null;
  at: string;
};

type SortKey = "patient" | "payer" | "referral" | "amount";

export default function InsuranceReportPage() {
  const t = useTranslations("insuranceReport");
  const tc = useTranslations("common");
  const initialRange = defaultReportRangeBaku();
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [items, setItems] = useState<InsuranceReportItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>("patient");
  const [sortDir, setSortDir] = useState<ReportSortDir>("asc");

  const url = useMemo(() => {
    const params = new URLSearchParams({ from, to });
    return `/api/reports/insurance?${params.toString()}`;
  }, [from, to]);

  useEffect(() => {
    setPage(1);
  }, [from, to, pageSize, sortKey, sortDir]);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    void fetch(url)
      .then(async (res) => {
        const body = (await res.json()) as { items?: InsuranceReportItem[]; error?: string };
        if (!res.ok) {
          showApiError(body, t("loadFailed"));
          return;
        }
        if (!cancelled) {
          setItems(body.items ?? []);
          setPage(1);
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [url, t]);

  const sorted = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      if (sortKey === "patient") {
        return compareReportText(a.patientName, b.patientName, sortDir);
      }
      if (sortKey === "payer") {
        return compareReportText(a.payerKind ?? "", b.payerKind ?? "", sortDir);
      }
      if (sortKey === "referral") {
        return compareReportText(a.referralCode ?? "", b.referralCode ?? "", sortDir);
      }
      return compareReportNumber(a.amountNet, b.amountNet, sortDir);
    });
    return copy;
  }, [items, sortKey, sortDir]);

  const paged = sliceReportPage(sorted, page, pageSize);

  function onSort(key: SortKey) {
    const next = toggleReportSort(
      sortKey,
      sortDir,
      key,
      key === "amount" ? "desc" : "asc",
    );
    setSortKey(next.key);
    setSortDir(next.dir);
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => {
              const next = defaultReportRangeBaku();
              setFrom(next.from);
              setTo(next.to);
            }}
          >
            <DatePicker
              label={t("from")}
              value={from}
              onChange={setFrom}
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
            />
            <DatePicker
              label={t("to")}
              value={to}
              onChange={setTo}
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
            />
          </EraListFilterBar>
        }
        table={
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                {(
                  [
                    ["patient", t("colPatient")],
                    ["payer", t("colPayer")],
                    ["referral", t("colReferral")],
                    ["amount", t("colAmount")],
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
                  <td className={`${DATA_TABLE_TD_CLASS} text-slate-500`} colSpan={4}>
                    {busy ? tc("loading") : t("empty")}
                  </td>
                </tr>
              ) : (
                paged.map((row) => (
                  <tr key={row.visitId} className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>
                      {row.patientName}
                      <span className="ml-1 text-slate-500">({row.patientRefCode})</span>
                    </td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.payerKind ?? "—"}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.referralCode ?? "—"}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.amountNet.toFixed(2)}</td>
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
