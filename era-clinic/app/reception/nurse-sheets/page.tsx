"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DatePicker,
  EraListFilterBar,
  EraListWorkspace,
  Field,
  LIST_PAGE_SHELL_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_DANGER_CLASS,
  TEXT_MUTED_CLASS,
  TEXT_SUCCESS_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { todayBakuYmd } from "@/lib/baku-day";

const ACCENT_SURFACE_CLASS = "bg-[#2980B9]/10 text-[#2980B9]";

const STATUS_CHIP: Record<string, string> = {
  SCHEDULED: ACCENT_SURFACE_CLASS,
  CHECKED_IN: `bg-[#27AE60]/10 ${TEXT_SUCCESS_CLASS}`,
  IN_PROGRESS: "bg-sky-500/10 text-sky-700",
  COMPLETED: "bg-slate-500/10 text-slate-700",
  NO_SHOW: "bg-amber-500/10 text-amber-800",
  CANCELLED: `bg-[#E74C3C]/10 ${TEXT_DANGER_CLASS}`,
  PENDING_PAY: "bg-amber-500/10 text-amber-800",
  PROPOSED: "bg-slate-500/10 text-slate-700",
};

type HomeCabin = { id: string; code: string; name: string };
type StaffRow = {
  practitionerId: string;
  fullName: string;
  staffKind: string;
  homeCabin: HomeCabin | null;
  sessionCount: number;
  procedures?: Array<{ code: string; name: string }>;
};
type ProcedureOption = { value: string; label: string };
type SessionRow = {
  id: string;
  time: string;
  procedureName: string;
  patient: string;
  hotelRoom: string;
  cabin: string;
  status: string;
  note: string;
};

type SortKey = "fullName" | "cabin" | "sessionCount";
type SortDir = "asc" | "desc";

function sortArrow(active: boolean, dir: SortDir) {
  if (!active) return "↕";
  return dir === "asc" ? "↑" : "↓";
}

function procedureStatusLabel(
  t: (key: string) => string,
  status: string | null | undefined,
): string {
  switch (status) {
    case "SCHEDULED":
      return t("orderStatus.SCHEDULED");
    case "CHECKED_IN":
      return t("orderStatus.CHECKED_IN");
    case "COMPLETED":
      return t("orderStatus.COMPLETED");
    case "CANCELLED":
      return t("orderStatus.CANCELLED");
    case "NO_SHOW":
      return t("orderStatus.NO_SHOW");
    case "PROPOSED":
      return t("orderStatus.PROPOSED");
    case "PENDING_PAY":
      return t("orderStatus.PENDING_PAY");
    default:
      return status?.trim() || "—";
  }
}

function PrintIconButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`${SECONDARY_BUTTON_CLASS} !px-2`}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M7 8V4h10v4M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M7 13h10v7H7v-7Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

export default function ReceptionNurseSheetsPage() {
  const t = useTranslations("receptionSheets");
  const tc = useTranslations("common");
  const locale = useLocale();

  const [date, setDate] = useState(todayBakuYmd());
  const [q, setQ] = useState("");
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [procedures, setProcedures] = useState<ProcedureOption[]>([]);
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sortKey, setSortKey] = useState<SortKey>("fullName");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [procedureCode, setProcedureCode] = useState("");

  const [modalStaff, setModalStaff] = useState<StaffRow | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const loadDay = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/reception/nurse-sheets/day?date=${encodeURIComponent(date)}&lang=${encodeURIComponent(locale)}`,
      );
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})));
        return;
      }
      const body = (await res.json()) as {
        staff?: StaffRow[];
        procedures?: { code: string; name: string }[];
        unassignedSessionCount?: number;
      };
      setStaff(body.staff ?? []);
      setProcedures(
        (body.procedures ?? []).map((row) => ({ value: row.code, label: row.name })),
      );
      setUnassignedCount(body.unassignedSessionCount ?? 0);
      setSelected(new Set());
      setModalStaff(null);
      setSessions([]);
    } catch {
      showApiError({ error: t("loadFailed") });
    } finally {
      setLoading(false);
    }
  }, [date, locale, t]);

  useEffect(() => {
    void loadDay();
  }, [loadDay]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let rows = staff;
    if (procedureCode) {
      rows = rows.filter((row) =>
        (row.procedures ?? []).some((proc) => proc.code === procedureCode),
      );
    }
    if (needle) {
      rows = rows.filter(
        (row) =>
          row.fullName.toLowerCase().includes(needle) ||
          (row.homeCabin?.name ?? "").toLowerCase().includes(needle) ||
          (row.homeCabin?.code ?? "").toLowerCase().includes(needle) ||
          (row.procedures ?? []).some(
            (proc) =>
              proc.name.toLowerCase().includes(needle) ||
              proc.code.toLowerCase().includes(needle),
          ),
      );
    }
    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (sortKey === "sessionCount") {
        return (a.sessionCount - b.sessionCount) * dir;
      }
      if (sortKey === "cabin") {
        const ac = a.homeCabin?.name || a.homeCabin?.code || "";
        const bc = b.homeCabin?.name || b.homeCabin?.code || "";
        return ac.localeCompare(bc, locale, { sensitivity: "base" }) * dir;
      }
      return a.fullName.localeCompare(b.fullName, locale, { sensitivity: "base" }) * dir;
    });
  }, [staff, q, procedureCode, sortKey, sortDir, locale]);

  useEffect(() => {
    setSelected(new Set());
  }, [procedureCode]);

  const selectedPrintableCount = useMemo(
    () =>
      filtered.filter((row) => selected.has(row.practitionerId) && row.sessionCount > 0).length,
    [filtered, selected],
  );

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir("asc");
  }

  function toggleOne(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function selectAllVisible() {
    setSelected(new Set(filtered.map((row) => row.practitionerId)));
  }

  function clearSelection() {
    setSelected(new Set());
  }

  function openPrint(params: URLSearchParams) {
    window.open(`/print/reception-day?${params.toString()}`, "_blank", "noopener");
  }

  function printOne(practitionerId: string) {
    const params = new URLSearchParams({
      date,
      lang: locale,
      autoprint: "1",
      slice: "STAFF",
      practitionerId,
    });
    openPrint(params);
  }

  function printSelected() {
    const printable = filtered.filter(
      (row) => selected.has(row.practitionerId) && row.sessionCount > 0,
    );
    if (printable.length === 0) {
      showApiError({ error: t("nothingToPrint") });
      return;
    }
    if (printable.length > 1) {
      const ok = window.confirm(t("confirmPrintN", { count: printable.length }));
      if (!ok) return;
    }
    const params = new URLSearchParams({
      date,
      lang: locale,
      autoprint: "1",
      bundle: "staff",
      ids: printable.map((row) => row.practitionerId).join(","),
    });
    openPrint(params);
  }

  function printProcedure() {
    if (!procedureCode) {
      showApiError({ error: t("pickProcedure") });
      return;
    }
    const params = new URLSearchParams({
      date,
      lang: locale,
      autoprint: "1",
      slice: "PROCEDURE",
      procedureCode,
    });
    openPrint(params);
  }

  async function openModal(row: StaffRow) {
    setModalStaff(row);
    setSessions([]);
    setSessionsLoading(true);
    try {
      const res = await fetch(
        `/api/reception/nurse-sheets/sessions?date=${encodeURIComponent(date)}&practitionerId=${encodeURIComponent(row.practitionerId)}&lang=${encodeURIComponent(locale)}`,
      );
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})));
        return;
      }
      const body = (await res.json()) as { sessions?: SessionRow[] };
      setSessions(body.sessions ?? []);
    } catch {
      showApiError({ error: t("loadFailed") });
    } finally {
      setSessionsLoading(false);
    }
  }

  function closeModal() {
    setModalStaff(null);
    setSessions([]);
  }

  function cabinLabel(row: StaffRow) {
    if (!row.homeCabin) return t("noCabin");
    return row.homeCabin.name || row.homeCabin.code;
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => {
              setDate(todayBakuYmd());
              setQ("");
              setProcedureCode("");
              setSelected(new Set());
            }}
            actionsExtra={
              <div className="flex flex-wrap items-center justify-end gap-2 pb-0.5">
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={selectAllVisible}>
                  {t("selectAll")}
                </button>
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={clearSelection}>
                  {t("clearAll")}
                </button>
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  disabled={selectedPrintableCount === 0}
                  onClick={printSelected}
                >
                  {t("printSelected")}
                  {selectedPrintableCount > 0 ? ` (${selectedPrintableCount})` : ""}
                </button>
              </div>
            }
          >
            <DatePicker
              label={t("date")}
              value={date}
              onChange={setDate}
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
            />
            <Field
              label={t("search")}
              preset="shortText"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("searchPlaceholder")}
            />
            <CatalogField
              kind="SEARCHABLE"
              label={t("procedure")}
              value={procedureCode}
              options={procedures}
              onChange={(value) => setProcedureCode(typeof value === "string" ? value : "")}
              emptyLabel={t("procedureEmpty")}
            />
            <div className="flex items-end gap-2 pb-0.5">
              <PrintIconButton
                label={t("printProcedure")}
                disabled={!procedureCode}
                onClick={printProcedure}
              />
            </div>
          </EraListFilterBar>
        }
        table={
          <>
            {unassignedCount > 0 ? (
              <p className={`px-3 py-2 text-[12px] ${TEXT_MUTED_CLASS}`}>
                {t("unassignedHint", { count: unassignedCount })}
              </p>
            ) : null}
            {loading ? (
              <p className={`px-3 py-4 text-[13px] ${TEXT_MUTED_CLASS}`}>{t("loading")}</p>
            ) : filtered.length === 0 ? (
              <p className={`px-3 py-4 text-[13px] ${TEXT_MUTED_CLASS}`}>{t("empty")}</p>
            ) : (
              <table className={DATA_TABLE_CLASS}>
                <thead>
                  <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                    <th className={DATA_TABLE_TH_LEFT_CLASS} aria-label={t("select")} />
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 font-medium"
                        onClick={() => toggleSort("fullName")}
                        aria-sort={
                          sortKey === "fullName"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        {t("colName")} {sortArrow(sortKey === "fullName", sortDir)}
                      </button>
                    </th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 font-medium"
                        onClick={() => toggleSort("cabin")}
                        aria-sort={
                          sortKey === "cabin"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        {t("colCabin")} {sortArrow(sortKey === "cabin", sortDir)}
                      </button>
                    </th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colProcedures")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 font-medium"
                        onClick={() => toggleSort("sessionCount")}
                        aria-sort={
                          sortKey === "sessionCount"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        {t("colSessions")} {sortArrow(sortKey === "sessionCount", sortDir)}
                      </button>
                    </th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colActions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => {
                    const checked = selected.has(row.practitionerId);
                    const procs = row.procedures ?? [];
                    const procNames =
                      procs.map((p) => p.name || p.code).filter(Boolean).join(", ") || "—";
                    const procTitle =
                      procs
                        .map((p) => `${p.name || p.code}${p.code ? ` (${p.code})` : ""}`)
                        .filter(Boolean)
                        .join(", ") || undefined;
                    return (
                      <tr
                        key={row.practitionerId}
                        className="cursor-pointer border-b border-[var(--era-border,#e5e7eb)] hover:bg-[var(--era-surface-muted,#f8fafc)]"
                        onClick={() => void openModal(row)}
                      >
                        <td className={DATA_TABLE_TD_CLASS} onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={checked}
                            aria-label={t("selectRow", { name: row.fullName })}
                            onChange={(e) => toggleOne(row.practitionerId, e.target.checked)}
                          />
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.fullName}</td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          <span className={row.homeCabin ? undefined : TEXT_MUTED_CLASS}>
                            {cabinLabel(row)}
                          </span>
                        </td>
                        <td className={DATA_TABLE_TD_CLASS} title={procTitle}>
                          <span className="line-clamp-2">{procNames}</span>
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.sessionCount}</td>
                        <td className={DATA_TABLE_TD_CLASS} onClick={(e) => e.stopPropagation()}>
                          <PrintIconButton
                            label={t("print")}
                            disabled={row.sessionCount === 0}
                            onClick={() => printOne(row.practitionerId)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </>
        }
      />

      <ModalShell
        open={Boolean(modalStaff)}
        onClose={closeModal}
        maxWidthClass="max-w-4xl"
        title={
          modalStaff
            ? t("modalTitle", {
                name: modalStaff.fullName,
                cabin: cabinLabel(modalStaff),
                date,
              })
            : t("title")
        }
        footer={
          <ModalFooter
            onCancel={closeModal}
            cancelLabel={tc("close")}
            submitLabel={t("printSheet")}
            onSubmit={() => {
              if (modalStaff) printOne(modalStaff.practitionerId);
            }}
            submitDisabled={!modalStaff}
          />
        }
      >
        {sessionsLoading ? (
          <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{t("loading")}</p>
        ) : sessions.length === 0 ? (
          <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{t("sessionsEmpty")}</p>
        ) : (
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colTime")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colProcedure")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colStatus")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colPatient")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colRoom")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colCabin")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colNote")}</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((row) => (
                <tr key={row.id} className="border-b border-[var(--era-border,#e5e7eb)]">
                  <td className={DATA_TABLE_TD_CLASS}>{row.time}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.procedureName}</td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    <span
                      className={`inline-flex rounded-md px-2 py-0.5 text-[12px] ${STATUS_CHIP[row.status] ?? "bg-slate-500/10 text-slate-700"}`}
                    >
                      {procedureStatusLabel(t, row.status)}
                    </span>
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.patient}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.hotelRoom}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.cabin}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ModalShell>
    </div>
  );
}
