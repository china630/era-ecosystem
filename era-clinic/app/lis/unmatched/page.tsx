"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  LIST_PAGE_SHELL_CLASS,
  PageHeader,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { bakuDateDisplay } from "@/lib/baku-day";

type SummaryBucket = { open: number; olderThanHours: number; oldestAt: string | null };

type SummaryPayload = {
  byConnector: Record<string, SummaryBucket>;
  byDevice: Record<string, SummaryBucket>;
};

type UnmatchedEvent = {
  kind: string;
  old: string | null;
  new: string | null;
  at: string;
  comment: string | null;
  byUserId: string | null;
};

type UnmatchedItem = {
  id: string;
  connectorId: string;
  deviceName: string;
  pid: string | null;
  reason: string;
  status: string;
  lastEventAt: string;
  events?: UnmatchedEvent[];
};

type StatusFilter = "OPEN" | "CLOSED" | "ARCHIVED";

export default function LabUnmatchedOverviewPage() {
  const t = useTranslations("lisUnmatched");
  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [items, setItems] = useState<UnmatchedItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("OPEN");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const statusOptions = useMemo(
    () => [
      { value: "OPEN", label: t("filterOpen") },
      { value: "CLOSED", label: t("filterClosed") },
      { value: "ARCHIVED", label: t("filterArchived") },
    ],
    [t],
  );

  const load = useCallback(async () => {
    setBusy(true);
    const [summaryRes, itemsRes] = await Promise.all([
      fetch("/api/lis/unmatched/summary"),
      fetch(`/api/lis/unmatched/items?status=${statusFilter}&limit=100`),
    ]);
    setBusy(false);
    const summaryData = await summaryRes.json().catch(() => ({}));
    const itemsData = await itemsRes.json().catch(() => ({}));
    if (!summaryRes.ok) {
      showApiError(summaryData, t("loadFailed"));
      return;
    }
    if (!itemsRes.ok) {
      showApiError(itemsData, t("itemsLoadFailed"));
    } else {
      setItems(Array.isArray(itemsData.items) ? (itemsData.items as UnmatchedItem[]) : []);
      setExpanded(new Set());
    }
    setSummary(summaryData as SummaryPayload);
  }, [statusFilter, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalOpen = useMemo(() => {
    if (!summary) return 0;
    return Object.values(summary.byConnector).reduce((n, b) => n + b.open, 0);
  }, [summary]);

  const connectorRows = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.byConnector).map(([connectorId, bucket]) => ({
      connectorId,
      ...bucket,
    }));
  }, [summary]);

  const deviceRows = useMemo(() => {
    if (!summary?.byDevice) return [];
    return Object.entries(summary.byDevice).map(([key, bucket]) => {
      const parts = key.split(":");
      const device = parts.length > 1 ? parts.slice(1).join(":") : key;
      return { key, device, ...bucket };
    });
  }, [summary]);

  function toggleExpanded(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="text-lg font-semibold">{t("openTotal", { count: totalOpen })}</span>
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("filterStatus")}
          options={statusOptions}
          value={statusFilter}
          onChange={(v) => setStatusFilter((String(v ?? "OPEN") as StatusFilter) || "OPEN")}
        />
        <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={() => void load()}>
          {t("refresh")}
        </button>
        <Link href="/admin/lis-connectors" className="text-[var(--era-primary)] underline">
          {t("gotoConnectors")}
        </Link>
      </div>

      <div className={CARD_CONTAINER_CLASS}>
        <h2 className="mb-2 text-base font-semibold">{t("openItemsTitle")}</h2>
        <table className={DATA_TABLE_CLASS}>
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS} aria-label={t("colEvents")} />
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colPid")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colDevice")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colReason")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colStatus")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colLastEvent")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colConnector")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((row) => {
              const isOpen = expanded.has(row.id);
              const events = row.events ?? [];
              return (
                <Fragment key={row.id}>
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>
                      {events.length > 0 ? (
                        <button
                          type="button"
                          className="text-[var(--era-primary)] underline"
                          onClick={() => toggleExpanded(row.id)}
                        >
                          {isOpen ? t("hideEvents") : t("showEvents", { count: events.length })}
                        </button>
                      ) : (
                        <span className={TEXT_MUTED_CLASS}>—</span>
                      )}
                    </td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.pid ?? "—"}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.deviceName}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.reason}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.status}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{bakuDateDisplay(row.lastEventAt)}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.connectorId}</td>
                  </tr>
                  {isOpen && events.length > 0 ? (
                    <tr className={DATA_TABLE_TR_CLASS}>
                      <td colSpan={7} className={DATA_TABLE_TD_CLASS}>
                        <ul className={`space-y-1 text-[13px] ${TEXT_MUTED_CLASS}`}>
                          {events.map((ev, idx) => (
                            <li key={`${row.id}-ev-${idx}`}>
                              <span className="font-mono">{ev.kind}</span>
                              {ev.old || ev.new ? (
                                <span>
                                  {" "}
                                  {ev.old ?? "—"} → {ev.new ?? "—"}
                                </span>
                              ) : null}
                              <span className="ml-2">{bakuDateDisplay(ev.at)}</span>
                              {ev.comment ? <span className="ml-2">— {ev.comment}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
            {items.length === 0 ? (
              <tr className={DATA_TABLE_TR_CLASS}>
                <td colSpan={7} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                  {t("emptyItems")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className={`${CARD_CONTAINER_CLASS} mt-6`}>
        <h2 className="mb-2 text-base font-semibold">{t("byConnectorTitle")}</h2>
        <table className={DATA_TABLE_CLASS}>
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colConnector")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colOpen")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colStale")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colOldest")}</th>
            </tr>
          </thead>
          <tbody>
            {connectorRows.map((row) => (
              <tr key={row.connectorId} className={DATA_TABLE_TR_CLASS}>
                <td className={DATA_TABLE_TD_CLASS}>{row.connectorId}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.open}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.olderThanHours}</td>
                <td className={DATA_TABLE_TD_CLASS}>
                  {row.oldestAt ? bakuDateDisplay(row.oldestAt) : "—"}
                </td>
              </tr>
            ))}
            {connectorRows.length === 0 ? (
              <tr className={DATA_TABLE_TR_CLASS}>
                <td colSpan={4} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                  {t("empty")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {deviceRows.length > 0 ? (
        <div className={`${CARD_CONTAINER_CLASS} mt-6`}>
          <h2 className="mb-2 text-base font-semibold">{t("byDeviceTitle")}</h2>
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colDevice")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colOpen")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colStale")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colOldest")}</th>
              </tr>
            </thead>
            <tbody>
              {deviceRows.map((row) => (
                <tr key={row.key} className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS}>{row.device}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.open}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.olderThanHours}</td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    {row.oldestAt ? bakuDateDisplay(row.oldestAt) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}