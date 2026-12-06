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
  EraListFilterBar,
  EraListWorkspace,
  Field,
  FieldTextarea,
  LIST_PAGE_SHELL_CLASS,
  MODAL_INPUT_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { bakuDateDisplay } from "@/lib/baku-day";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { useClinicAuth } from "@/hooks/useClinicAuth";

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

type ConflictExisting = {
  code: string;
  value: string;
  unit: string | null;
};

type RawResultItem = {
  id: string;
  connectorId: string | null;
  deviceName: string | null;
  vendor: string | null;
  model: string | null;
  patientIdRaw: string | null;
  distReason: string | null;
  distState: string;
  receivedAt: string;
  closeReason: string | null;
  deviceCode: string;
  analyteCode: string | null;
  valueRaw: string;
  unitRaw: string | null;
  sampleKey: string | null;
  labOrderIdHint: string | null;
  deviceFlagsJson: string | null;
  conflictLabResultId: string | null;
  conflictExisting?: ConflictExisting | null;
};

type MirrorItem = {
  id: string;
  connectorId: string;
  deviceName: string;
  pid: string | null;
  reason: string;
  status: string;
  lastEventAt: string;
  events?: UnmatchedEvent[];
};

type ListRow = {
  id: string;
  connectorId: string | null;
  deviceLabel: string;
  pid: string | null;
  reason: string | null;
  status: string;
  at: string;
  archiveReason: string | null;
  preview: string | null;
  events?: UnmatchedEvent[];
  source: "raw" | "mirror";
  raw?: RawResultItem;
  conflictExisting?: ConflictExisting | null;
};

type TabFilter = "OPEN" | "ARCHIVED";

type ArchiveModalState = { rowId: string } | null;
type AddToOrderModalState = { rowId: string; defaultOrderId: string } | null;
type ConflictModalState = {
  rowId: string;
  incoming: string;
  existing: string;
  existingCode: string;
} | null;

const OPEN_DIST_STATES = ["UNMATCHED", "AMBIGUOUS", "CONFLICT", "UNRECOGNIZED"] as const;

const ARCHIVE_REASON_OPTIONS = [
  { value: "qc", labelKey: "closeReason.qc" as const },
  { value: "repeat", labelKey: "closeReason.repeat" as const },
  { value: "wrongSample", labelKey: "closeReason.wrongSample" as const },
  { value: "other", labelKey: "closeReason.other" as const },
];

function deviceDisplayName(row: {
  deviceName?: string | null;
  vendor?: string | null;
  model?: string | null;
  deviceCode?: string;
}): string {
  const name = row.deviceName?.trim();
  if (name) return name;
  const vm = [row.vendor, row.model].filter(Boolean).join(" ").trim();
  if (vm) return vm;
  return row.deviceCode?.trim() || "—";
}

function tabButtonClass(active: boolean): string {
  return active
    ? `${PRIMARY_BUTTON_CLASS} !py-1 !text-[13px]`
    : `${SECONDARY_BUTTON_CLASS} !py-1 !text-[13px]`;
}

function formatAnalyteLine(code: string, value: string, unit?: string | null): string {
  const u = unit?.trim();
  return u ? `${code}: ${value} ${u}` : `${code}: ${value}`;
}

function parseValuesPreviewFromJson(payload: string | null | undefined): string[] {
  if (!payload?.trim()) return [];
  try {
    const parsed = JSON.parse(payload) as unknown;
    const list: Array<{ code?: string; analyteCode?: string; value?: string; valueRaw?: string; unit?: string; unitRaw?: string }> =
      Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray((parsed as { values?: unknown }).values)
          ? ((parsed as { values: unknown[] }).values as typeof list)
          : [];
    return list.slice(0, 3).map((entry) => {
      const code = (entry.analyteCode ?? entry.code ?? "?").toString();
      const value = (entry.valueRaw ?? entry.value ?? "").toString();
      const unit = entry.unitRaw ?? entry.unit ?? null;
      return formatAnalyteLine(code, value, unit);
    });
  } catch {
    return [];
  }
}

function singleRowPreview(row: RawResultItem): string {
  const fromJson = parseValuesPreviewFromJson(row.deviceFlagsJson);
  if (fromJson.length > 0) return fromJson.join("; ");
  const code = row.analyteCode?.trim() || row.deviceCode?.trim() || "?";
  return formatAnalyteLine(code, row.valueRaw, row.unitRaw);
}

function applyGroupedPreviews(rows: ListRow[]): ListRow[] {
  const groupLines = new Map<string, string[]>();
  for (const row of rows) {
    if (!row.raw) continue;
    const groupKey = `${row.connectorId ?? ""}:${row.raw.sampleKey ?? row.id}:${row.at.slice(0, 16)}`;
    const lines = groupLines.get(groupKey) ?? [];
    if (lines.length < 3) {
      const code = row.raw.analyteCode?.trim() || row.raw.deviceCode?.trim() || "?";
      lines.push(formatAnalyteLine(code, row.raw.valueRaw, row.raw.unitRaw));
    }
    groupLines.set(groupKey, lines);
  }
  return rows.map((row) => {
    if (!row.raw) return row;
    const groupKey = `${row.connectorId ?? ""}:${row.raw.sampleKey ?? row.id}:${row.at.slice(0, 16)}`;
    const grouped = groupLines.get(groupKey);
    const preview =
      grouped && grouped.length > 1 ? grouped.join("; ") : singleRowPreview(row.raw);
    return { ...row, preview };
  });
}

function isConflictRow(row: ListRow): boolean {
  if (row.status === "CONFLICT" || row.raw?.distState === "CONFLICT") return true;
  return (row.events ?? []).some((ev) => ev.kind.toUpperCase().includes("CONFLICT"));
}

export default function LabUnmatchedOverviewPage() {
  const t = useTranslations("lisUnmatched");
  const tLis = useTranslations("lis");
  const tc = useTranslations("common");
  const { auth } = useClinicAuth();
  const canMatch = auth?.permissions.includes(CLINIC_PERMISSION.LIS_RESULTS_MATCH) ?? false;

  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [items, setItems] = useState<ListRow[]>([]);
  const [tab, setTab] = useState<TabFilter>("OPEN");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [connectorNames, setConnectorNames] = useState<Record<string, string>>({});

  const [archiveModal, setArchiveModal] = useState<ArchiveModalState>(null);
  const [archiveReason, setArchiveReason] = useState("qc");
  const [archiveComment, setArchiveComment] = useState("");

  const [addToOrderModal, setAddToOrderModal] = useState<AddToOrderModalState>(null);
  const [labOrderIdHint, setLabOrderIdHint] = useState("");

  const [conflictModal, setConflictModal] = useState<ConflictModalState>(null);
  const [conflictChoice, setConflictChoice] = useState<"keep_existing" | "take_raw">("keep_existing");
  const [conflictReason, setConflictReason] = useState("");

  const archiveReasonOptions = useMemo(
    () =>
      ARCHIVE_REASON_OPTIONS.map((opt) => ({
        value: opt.value,
        label: tLis(opt.labelKey),
      })),
    [tLis],
  );

  const distStateLabel = useCallback(
    (code: string) => {
      const key = `distState.${code}` as "distState.UNMATCHED";
      const label = tLis(key);
      return label === key ? code : label;
    },
    [tLis],
  );

  const reasonLabel = useCallback(
    (reason: string | null | undefined) => {
      if (!reason?.trim()) return "—";
      const r = reason.trim();
      const key = `reason.${r}` as "reason.no_id";
      const label = tLis(key);
      return label === key ? r : label;
    },
    [tLis],
  );

  const closeReasonLabel = useCallback(
    (reason: string | null | undefined) => {
      if (!reason?.trim()) return "—";
      const base = reason.split(":")[0]?.trim() ?? reason;
      const key = `closeReason.${base}` as "closeReason.qc";
      const label = tLis(key);
      return label === key ? reason : label;
    },
    [tLis],
  );

  const connectorLabel = useCallback(
    (id: string | null) => {
      if (!id) return "—";
      return connectorNames[id] ?? id;
    },
    [connectorNames],
  );

  const normalizeRaw = useCallback((row: RawResultItem & { receivedAt?: string | Date }): RawResultItem => {
    const receivedAt =
      typeof row.receivedAt === "string" ? row.receivedAt : new Date(row.receivedAt as Date).toISOString();
    return { ...row, receivedAt };
  }, []);

  const mapRawRow = useCallback((row: RawResultItem): ListRow => {
    const normalized = normalizeRaw(row);
    return {
      id: normalized.id,
      connectorId: normalized.connectorId,
      deviceLabel: deviceDisplayName(normalized),
      pid: normalized.patientIdRaw,
      reason: normalized.distReason,
      status: normalized.distState,
      at: normalized.receivedAt,
      archiveReason: normalized.closeReason,
      preview: singleRowPreview(normalized),
      source: "raw",
      raw: normalized,
      conflictExisting: normalized.conflictExisting ?? null,
    };
  }, [normalizeRaw]);

  const mapMirrorRow = useCallback((row: MirrorItem): ListRow => {
    return {
      id: row.id,
      connectorId: row.connectorId,
      deviceLabel: row.deviceName?.trim() || "—",
      pid: row.pid,
      reason: row.reason,
      status: row.status,
      at: row.lastEventAt,
      archiveReason: null,
      preview: null,
      events: row.events,
      source: "mirror",
    };
  }, []);

  const loadItems = useCallback(async () => {
    if (tab === "ARCHIVED") {
      const res = await fetch("/api/lis/raw-results?state=CLOSED&limit=100");
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.items) && data.items.length > 0) {
        return applyGroupedPreviews((data.items as RawResultItem[]).map(mapRawRow));
      }
      const mirrorRes = await fetch("/api/lis/unmatched/items?status=ARCHIVED&limit=100");
      const mirrorData = await mirrorRes.json().catch(() => ({}));
      if (!mirrorRes.ok) {
        showApiError(mirrorData, t("itemsLoadFailed"));
        return [];
      }
      return Array.isArray(mirrorData.items)
        ? (mirrorData.items as MirrorItem[]).map(mapMirrorRow)
        : [];
    }

    const openStates = [...OPEN_DIST_STATES];
    const results = await Promise.all(
      openStates.map((state) =>
        fetch(`/api/lis/raw-results?state=${state}&limit=100`).then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) return [] as RawResultItem[];
          return Array.isArray(data.items) ? (data.items as RawResultItem[]) : [];
        }),
      ),
    );
    const merged = new Map<string, ListRow>();
    for (const batch of results) {
      for (const row of batch) {
        merged.set(row.id, mapRawRow(row));
      }
    }
    const rawRows = applyGroupedPreviews(
      [...merged.values()].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    );
    if (rawRows.length > 0) return rawRows;

    const mirrorRes = await fetch("/api/lis/unmatched/items?status=OPEN&limit=100");
    const mirrorData = await mirrorRes.json().catch(() => ({}));
    if (!mirrorRes.ok) {
      showApiError(mirrorData, t("itemsLoadFailed"));
      return [];
    }
    return Array.isArray(mirrorData.items)
      ? (mirrorData.items as MirrorItem[]).map(mapMirrorRow)
      : [];
  }, [mapMirrorRow, mapRawRow, t, tab]);

  const load = useCallback(async () => {
    setBusy(true);
    const [summaryRes, connRes, listRows] = await Promise.all([
      fetch("/api/lis/unmatched/summary"),
      fetch("/api/admin/lis-connectors").catch(() => null),
      loadItems(),
    ]);
    setBusy(false);
    const summaryData = await summaryRes.json().catch(() => ({}));
    if (!summaryRes.ok) {
      showApiError(summaryData, t("loadFailed"));
      return;
    }
    setSummary(summaryData as SummaryPayload);
    if (connRes?.ok) {
      const connData = (await connRes.json()) as {
        connectors?: Array<{ id: string; name: string }>;
      };
      const map: Record<string, string> = {};
      for (const c of connData.connectors ?? []) {
        map[c.id] = c.name?.trim() || c.id;
      }
      setConnectorNames(map);
    }
    setItems(listRows);
    setExpanded(new Set());
  }, [loadItems, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function patchRawResult(rowId: string, body: Record<string, unknown>) {
    setActionBusy(true);
    const res = await fetch(`/api/lis/raw-results/${encodeURIComponent(rowId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    setActionBusy(false);
    if (!res.ok) {
      showApiError(data, t("actionFailed"));
      return false;
    }
    await load();
    return true;
  }

  async function submitArchive() {
    if (!archiveModal || !canMatch) return;
    if (archiveReason === "other" && !archiveComment.trim()) {
      showApiError({ error: t("archiveCommentRequired") });
      return;
    }
    const ok = await patchRawResult(archiveModal.rowId, {
      action: "close",
      reason: archiveReason,
      comment: archiveComment.trim() || undefined,
    });
    if (ok) {
      showSuccess(tLis("toast.archived"));
      setArchiveModal(null);
      setArchiveComment("");
    }
  }

  async function submitAddToOrder() {
    if (!addToOrderModal || !canMatch) return;
    if (!labOrderIdHint.trim()) {
      showApiError({ error: t("labOrderIdRequired") });
      return;
    }
    const ok = await patchRawResult(addToOrderModal.rowId, {
      action: "reassign",
      labOrderIdHint: labOrderIdHint.trim(),
    });
    if (ok) {
      showSuccess(tLis("toast.addedToOrder"));
      setAddToOrderModal(null);
      setLabOrderIdHint("");
    }
  }

  async function submitRestore(rowId: string) {
    if (!canMatch) return;
    const ok = await patchRawResult(rowId, { action: "restore" });
    if (ok) {
      showSuccess(t("restoreDone"));
    }
  }

  async function submitConflict() {
    if (!conflictModal || !canMatch) return;
    const ok = await patchRawResult(conflictModal.rowId, {
      action: "resolveConflict",
      choice: conflictChoice,
    });
    if (ok) {
      showSuccess(t("conflictResolved"));
      setConflictModal(null);
      setConflictReason("");
      setConflictChoice("keep_existing");
    }
  }

  function openConflictModal(row: ListRow) {
    const incoming = row.raw
      ? formatAnalyteLine(
          row.raw.analyteCode?.trim() || row.raw.deviceCode,
          row.raw.valueRaw,
          row.raw.unitRaw,
        )
      : "—";
    const existing = row.conflictExisting
      ? formatAnalyteLine(row.conflictExisting.code, row.conflictExisting.value, row.conflictExisting.unit)
      : row.events?.find((ev) => ev.old || ev.new)?.old ??
        row.events?.find((ev) => ev.old || ev.new)?.new ??
        "—";
    setConflictChoice("keep_existing");
    setConflictReason("");
    setConflictModal({
      rowId: row.id,
      incoming,
      existing: String(existing),
      existingCode: row.conflictExisting?.code ?? row.raw?.analyteCode ?? row.raw?.deviceCode ?? "—",
    });
  }

  const totalOpen = useMemo(() => {
    if (!summary) return 0;
    return Object.values(summary.byConnector).reduce((n, b) => n + b.open, 0);
  }, [summary]);

  function toggleExpanded(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const emptyMessage = tab === "ARCHIVED" ? t("emptyArchived") : t("emptyItems");
  const mainColSpan = tab === "OPEN" ? 9 : 8;

  function renderActions(row: ListRow) {
    if (row.source === "mirror") {
      return <span className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{t("mirrorReadOnly")}</span>;
    }
    if (!canMatch) return <span className={TEXT_MUTED_CLASS}>—</span>;

    if (tab === "ARCHIVED") {
      return (
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={actionBusy}
          onClick={() => void submitRestore(row.id)}
        >
          {tLis("act.restore")}
        </button>
      );
    }

    const conflict = isConflictRow(row);
    const reasonLower = (row.reason ?? "").toLowerCase();
    const showAddToOrder =
      !conflict &&
      (row.status === "AMBIGUOUS" ||
        ["no_patient_orders", "not_collected", "ambiguous", "no_order"].some((code) =>
          reasonLower.includes(code),
        ));

    return (
      <div className="flex flex-wrap gap-1">
        {conflict ? (
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={actionBusy}
            onClick={() => openConflictModal(row)}
          >
            {tLis("act.chooseValue")}
          </button>
        ) : null}
        {showAddToOrder ? (
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            disabled={actionBusy}
            onClick={() => {
              setLabOrderIdHint(row.raw?.labOrderIdHint ?? "");
              setAddToOrderModal({ rowId: row.id, defaultOrderId: row.raw?.labOrderIdHint ?? "" });
            }}
          >
            {tLis("act.addToOrder")}
          </button>
        ) : null}
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={actionBusy}
          onClick={() => {
            setArchiveReason("qc");
            setArchiveComment("");
            setArchiveModal({ rowId: row.id });
          }}
        >
          {tLis("act.archive")}
        </button>
      </div>
    );
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader
        title={tLis("term.unmatched")}
        subtitle={t("subtitle")}
        actions={
          <Link href="/lis/connectors" className={SECONDARY_BUTTON_CLASS}>
            {t("gotoConnectors")}
          </Link>
        }
      />

      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => setTab("OPEN")}
            actionsExtra={
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                disabled={busy}
                onClick={() => void load()}
              >
                {t("refresh")}
              </button>
            }
          >
            <div className="flex flex-wrap items-end gap-2 pb-2">
              <button
                type="button"
                className={tabButtonClass(tab === "OPEN")}
                onClick={() => setTab("OPEN")}
              >
                {t("tabOpen")}
              </button>
              <button
                type="button"
                className={tabButtonClass(tab === "ARCHIVED")}
                onClick={() => setTab("ARCHIVED")}
              >
                {t("tabArchive")}
              </button>
            </div>
            {tab === "OPEN" ? (
              <>
                <p className="self-end pb-2 text-[14px] font-semibold">
                  {t("openTotal", { count: totalOpen })}
                </p>
                {summary && Object.keys(summary.byConnector).length > 0 ? (
                  <div className="col-span-full flex flex-wrap gap-2 pb-1">
                    {Object.entries(summary.byConnector).map(([connectorId, bucket]) => (
                      <span
                        key={connectorId}
                        className="inline-flex rounded-md bg-slate-500/10 px-2 py-1 text-[12px] text-slate-800"
                        title={t("colOldest")}
                      >
                        {connectorLabel(connectorId)}: {bucket.open}
                        {bucket.olderThanHours > 0
                          ? ` · ${t("colStale")} ${bucket.olderThanHours}h`
                          : ""}
                      </span>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}
          </EraListFilterBar>
        }
        table={
          <div className={CARD_CONTAINER_CLASS}>
            <table className={DATA_TABLE_CLASS}>
                <thead>
                  <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                    {tab === "OPEN" ? (
                      <th className={DATA_TABLE_TH_LEFT_CLASS} aria-label={t("colEvents")} />
                    ) : null}
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colReceived")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colPid")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colPreview")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colDevice")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colReason")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colStatus")}</th>
                    {tab === "ARCHIVED" ? (
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colArchiveReason")}</th>
                    ) : null}
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colConnector")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colActions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => {
                    const isOpen = expanded.has(row.id);
                    const events = row.events ?? [];
                    return (
                      <Fragment key={row.id}>
                        <tr className={DATA_TABLE_TR_CLASS}>
                          {tab === "OPEN" ? (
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
                          ) : null}
                          <td className={DATA_TABLE_TD_CLASS}>{bakuDateDisplay(row.at)}</td>
                          <td className={DATA_TABLE_TD_CLASS}>{row.pid?.trim() || tLis("reason.no_id")}</td>
                          <td className={DATA_TABLE_TD_CLASS}>
                            {row.preview ? (
                              <span className="text-[12px]" title={row.preview}>
                                {row.preview}
                              </span>
                            ) : (
                              <span className={TEXT_MUTED_CLASS}>—</span>
                            )}
                          </td>
                          <td className={DATA_TABLE_TD_CLASS}>{row.deviceLabel}</td>
                          <td className={DATA_TABLE_TD_CLASS}>{reasonLabel(row.reason)}</td>
                          <td className={DATA_TABLE_TD_CLASS}>
                            <span className="inline-flex rounded-md bg-slate-500/10 px-2 py-0.5 text-[12px] text-slate-700">
                              {row.source === "raw" ? distStateLabel(row.status) : row.status}
                            </span>
                          </td>
                          {tab === "ARCHIVED" ? (
                            <td className={DATA_TABLE_TD_CLASS}>{closeReasonLabel(row.archiveReason)}</td>
                          ) : null}
                          <td className={DATA_TABLE_TD_CLASS}>{connectorLabel(row.connectorId)}</td>
                          <td className={DATA_TABLE_TD_CLASS}>{renderActions(row)}</td>
                        </tr>
                        {tab === "OPEN" && isOpen && events.length > 0 ? (
                          <tr className={DATA_TABLE_TR_CLASS}>
                            <td colSpan={mainColSpan} className={DATA_TABLE_TD_CLASS}>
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
                      <td colSpan={mainColSpan} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                        {emptyMessage}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
          </div>
        }
      />

      <ModalShell
        open={Boolean(archiveModal)}
        title={t("archiveTitle")}
        onClose={() => setArchiveModal(null)}
      >
        <div className="space-y-3">
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("archiveReasonLabel")}
            value={archiveReason}
            options={archiveReasonOptions}
            onChange={(v) => setArchiveReason(String(v ?? "qc"))}
          />
          {archiveReason === "other" ? (
            <FieldTextarea
              label={t("archiveCommentLabel")}
              value={archiveComment}
              onChange={(e) => setArchiveComment(e.target.value)}
              rows={3}
            />
          ) : null}
        </div>
        <ModalFooter
          onCancel={() => setArchiveModal(null)}
          onSubmit={() => void submitArchive()}
          submitLabel={tLis("act.archive")}
          cancelLabel={tLis("act.cancel")}
        />
      </ModalShell>

      <ModalShell
        open={Boolean(addToOrderModal)}
        title={t("addToOrderTitle")}
        onClose={() => setAddToOrderModal(null)}
      >
        <p className={`mb-3 text-[13px] ${TEXT_MUTED_CLASS}`}>{t("addToOrderHint")}</p>
        <Field
          label={t("labOrderId")}
          preset="shortText"
          value={labOrderIdHint}
          onChange={(e) => setLabOrderIdHint(e.target.value)}
        />
        <ModalFooter
          onCancel={() => setAddToOrderModal(null)}
          onSubmit={() => void submitAddToOrder()}
          submitLabel={tLis("act.addToOrder")}
          cancelLabel={tLis("act.cancel")}
        />
      </ModalShell>

      <ModalShell
        open={Boolean(conflictModal)}
        title={t("conflictTitle")}
        onClose={() => setConflictModal(null)}
      >
        <div className="space-y-3">
          <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{t("conflictHint")}</p>
          <label className="flex cursor-pointer items-start gap-2 text-[13px]">
            <input
              type="radio"
              name="conflictChoice"
              className={MODAL_INPUT_CLASS}
              checked={conflictChoice === "keep_existing"}
              onChange={() => setConflictChoice("keep_existing")}
            />
            <span>
              <span className="font-medium">{t("conflictExisting")}</span>
              <br />
              {conflictModal?.existing}
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2 text-[13px]">
            <input
              type="radio"
              name="conflictChoice"
              className={MODAL_INPUT_CLASS}
              checked={conflictChoice === "take_raw"}
              onChange={() => setConflictChoice("take_raw")}
            />
            <span>
              <span className="font-medium">{t("conflictIncoming")}</span>
              <br />
              {conflictModal?.incoming}
            </span>
          </label>
          <FieldTextarea
            label={t("conflictReasonLabel")}
            value={conflictReason}
            onChange={(e) => setConflictReason(e.target.value)}
            rows={2}
          />
          {/* conflictReason is captured for operator notes; API resolveConflict has no comment field yet. */}
        </div>
        <ModalFooter
          onCancel={() => setConflictModal(null)}
          onSubmit={() => void submitConflict()}
          submitLabel={tLis("act.confirm")}
          cancelLabel={tLis("act.cancel")}
        />
      </ModalShell>
    </div>
  );
}