"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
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
  MODAL_FIELD_LABEL_CLASS,
  MODAL_INPUT_CLASS,
  MODAL_WIDE_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { defaultReportRangeBaku } from "@/lib/baku-day";
import type { BonusSchedule } from "@/domain/reports/bonus-schedule";
import { BONUS_CATEGORIES, type BonusCategory } from "@/domain/reports/bonus-schedule";
import type { TurnoverByCategory } from "@/domain/reports/bonus-compute";
import {
  compareReportNumber,
  compareReportText,
  reportSortMark,
  sliceReportPage,
  toggleReportSort,
  type ReportSortDir,
} from "@/components/reports/report-list-chrome";

type Person = { id: string; fullName: string; staffKind: string };
type MonthLine = {
  practitionerId: string;
  name: string;
  coefficient: number;
  turnoverByCategory: TurnoverByCategory;
  turnover: number;
  bonus: number;
};
type Month = {
  lines: MonthLine[];
  completedTurnover: number;
  procedureCompletedExtraAzN: number;
  bonusProcedureTurnover: number;
  fundTurnover: number;
  fundBonus: number;
  total: number;
};

type SortKey = "name" | "coef" | "turnover" | "bonus" | BonusCategory;

const COL_COUNT = 2 + BONUS_CATEGORIES.length + 2;

function emptyCats(): TurnoverByCategory {
  return Object.fromEntries(BONUS_CATEGORIES.map((key) => [key, 0])) as TurnoverByCategory;
}

function withDoctors(schedule: BonusSchedule): BonusSchedule {
  const extra = [schedule.labPractitionerId, schedule.usPractitionerId].filter(
    (id): id is string => Boolean(id) && !schedule.memberIds.includes(id as string),
  );
  if (extra.length === 0) return schedule;
  return {
    ...schedule,
    memberIds: [...schedule.memberIds, ...extra],
    coefficients: {
      ...schedule.coefficients,
      ...Object.fromEntries(extra.map((id) => [id, schedule.coefficients[id] ?? 100])),
    },
  };
}

function normalizeLine(raw: Partial<MonthLine> & { practitionerId: string; name: string }): MonthLine {
  const cats = { ...emptyCats(), ...(raw.turnoverByCategory ?? {}) };
  const turnover =
    typeof raw.turnover === "number"
      ? raw.turnover
      : BONUS_CATEGORIES.reduce((sum, key) => sum + (cats[key] ?? 0), 0);
  return {
    practitionerId: raw.practitionerId,
    name: raw.name,
    coefficient: typeof raw.coefficient === "number" ? raw.coefficient : 100,
    turnoverByCategory: cats,
    turnover,
    bonus: typeof raw.bonus === "number" ? raw.bonus : 0,
  };
}

export default function BonusReportPage() {
  const t = useTranslations("bonusReport");
  const tc = useTranslations("nav");
  const common = useTranslations("common");
  const initialRange = defaultReportRangeBaku();
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [schedule, setSchedule] = useState<BonusSchedule | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [month, setMonth] = useState<Month | null>(null);
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<BonusSchedule | null>(null);
  const [pickId, setPickId] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>("bonus");
  const [sortDir, setSortDir] = useState<ReportSortDir>("desc");

  async function load(nextFrom = from, nextTo = to) {
    setBusy(true);
    const res = await fetch(`/api/reports/bonus?from=${nextFrom}&to=${nextTo}`);
    const body = await res.json();
    setBusy(false);
    if (!res.ok) {
      showApiError(body, t("loadFailed"));
      return;
    }
    const data = body.data ?? body;
    setSchedule(withDoctors(data.schedule));
    setPeople(data.people ?? []);
    const rawMonth = data.month;
    setMonth(
      rawMonth
        ? {
            lines: (rawMonth.lines ?? []).map((line: MonthLine) => normalizeLine(line)),
            completedTurnover: rawMonth.completedTurnover ?? 0,
            procedureCompletedExtraAzN: rawMonth.procedureCompletedExtraAzN ?? 0,
            bonusProcedureTurnover: rawMonth.bonusProcedureTurnover ?? 0,
            fundTurnover: rawMonth.fundTurnover ?? 0,
            fundBonus: rawMonth.fundBonus ?? 0,
            total: rawMonth.total ?? 0,
          }
        : null,
    );
    setPage(1);
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  useEffect(() => {
    setPage(1);
  }, [pageSize, sortKey, sortDir]);

  function openSettings() {
    if (!schedule) return;
    setDraft(withDoctors(structuredClone(schedule)));
    setPickId("");
    setSettingsOpen(true);
  }

  function closeSettings() {
    setSettingsOpen(false);
    setDraft(null);
    setPickId("");
  }

  async function save() {
    if (!draft) return;
    const res = await fetch("/api/reports/bonus", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(withDoctors(draft)),
    });
    const body = await res.json();
    if (!res.ok) {
      showApiError(body, t("save"));
      return;
    }
    showSuccess(t("saved"));
    closeSettings();
    await load();
  }

  function addMember() {
    if (!draft || !pickId || draft.memberIds.includes(pickId)) return;
    setDraft({
      ...draft,
      memberIds: [...draft.memberIds, pickId],
      coefficients: { ...draft.coefficients, [pickId]: draft.coefficients[pickId] ?? 100 },
    });
    setPickId("");
  }

  function removeMember(id: string) {
    if (!draft) return;
    const coefficients = { ...draft.coefficients };
    delete coefficients[id];
    setDraft({
      ...draft,
      memberIds: draft.memberIds.filter((row) => row !== id),
      coefficients,
      labPractitionerId: draft.labPractitionerId === id ? null : draft.labPractitionerId,
      usPractitionerId: draft.usPractitionerId === id ? null : draft.usPractitionerId,
    });
  }

  const sortedLines = useMemo(() => {
    const lines = month?.lines ?? [];
    const copy = [...lines];
    copy.sort((a, b) => {
      if (sortKey === "name") return compareReportText(a.name, b.name, sortDir);
      if (sortKey === "coef") return compareReportNumber(a.coefficient, b.coefficient, sortDir);
      if (sortKey === "turnover") return compareReportNumber(a.turnover, b.turnover, sortDir);
      if (sortKey === "bonus") return compareReportNumber(a.bonus, b.bonus, sortDir);
      return compareReportNumber(
        a.turnoverByCategory[sortKey] ?? 0,
        b.turnoverByCategory[sortKey] ?? 0,
        sortDir,
      );
    });
    return copy;
  }, [month?.lines, sortKey, sortDir]);

  const paged = sliceReportPage(sortedLines, page, pageSize);

  function onSort(key: SortKey) {
    const next = toggleReportSort(sortKey, sortDir, key, key === "name" ? "asc" : "desc");
    setSortKey(next.key);
    setSortDir(next.dir);
  }

  const nameById = new Map(people.map((p) => [p.id, p.fullName]));
  const staffOptions = people.map((p) => ({ value: p.id, label: p.fullName }));
  const sheet = draft ?? schedule;
  const available = sheet
    ? staffOptions.filter((p) => !sheet.memberIds.includes(p.value))
    : staffOptions;

  const numTd = `${DATA_TABLE_TD_CLASS} tabular-nums`;

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader
        title={tc("bonusReport")}
        subtitle={t("subtitle")}
        actions={
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={openSettings}>
            {t("settings")}
          </button>
        }
      />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={common("filterReset")}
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
              placeholder={common("datePlaceholder")}
              openCalendarLabel={common("openCalendar")}
            />
            <DatePicker
              label={t("to")}
              value={to}
              onChange={setTo}
              placeholder={common("datePlaceholder")}
              openCalendarLabel={common("openCalendar")}
            />
          </EraListFilterBar>
        }
        toolbar={
          <div className="space-y-2">
            {!schedule ? (
              <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{common("loading")}</p>
            ) : month && month.lines.length === 0 ? (
              <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{t("emptyRoster")}</p>
            ) : null}
            {month ? (
              <div className="flex flex-wrap gap-3 text-[13px]">
                <div className="rounded-lg border border-[#D5DADF] px-3 py-2">
                  <p className={`mb-0 text-[11px] ${TEXT_MUTED_CLASS}`}>{t("headerCompletedExtras")}</p>
                  <p className="mb-0 font-semibold tabular-nums">
                    {month.procedureCompletedExtraAzN.toFixed(2)} AZN
                  </p>
                </div>
                <div className="rounded-lg border border-[#D5DADF] px-3 py-2">
                  <p className={`mb-0 text-[11px] ${TEXT_MUTED_CLASS}`}>{t("headerCompletedTurnover")}</p>
                  <p className="mb-0 font-semibold tabular-nums">
                    {month.completedTurnover.toFixed(2)} AZN
                  </p>
                </div>
                <div className="rounded-lg border border-[#D5DADF] px-3 py-2">
                  <p className={`mb-0 text-[11px] ${TEXT_MUTED_CLASS}`}>{t("headerFund")}</p>
                  <p className="mb-0 font-semibold tabular-nums">
                    {month.fundTurnover.toFixed(2)} AZN
                  </p>
                </div>
                <div className="rounded-lg border border-[#D5DADF] px-3 py-2">
                  <p className={`mb-0 text-[11px] ${TEXT_MUTED_CLASS}`}>{t("headerPayout")}</p>
                  <p className="mb-0 font-semibold tabular-nums">{month.total.toFixed(2)} AZN</p>
                </div>
              </div>
            ) : null}
            {month ? (
              <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>
                {t("reconcileTitle")}:{" "}
                {t("reconcileBody", {
                  procedureAzN: month.procedureCompletedExtraAzN.toFixed(2),
                  bonusProcAzN: month.bonusProcedureTurnover.toFixed(2),
                })}
              </p>
            ) : null}
            <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{t("emptyCategoryHint")}</p>
          </div>
        }
        table={
          <div className="overflow-x-auto">
            <table className={DATA_TABLE_CLASS}>
              <thead>
                <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                  {(
                    [
                      ["name", t("name")],
                      ["coef", t("coef")],
                      ...BONUS_CATEGORIES.map((key) => [key, t(key)] as const),
                      ["turnover", t("turnover")],
                      ["bonus", t("bonus")],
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
                {!month || sortedLines.length === 0 ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS} colSpan={COL_COUNT}>
                      {busy ? common("loading") : t("empty")}
                    </td>
                  </tr>
                ) : (
                  <>
                    {paged.map((line) => (
                      <tr key={line.practitionerId} className={DATA_TABLE_TR_CLASS}>
                        <td className={DATA_TABLE_TD_CLASS}>{line.name}</td>
                        <td className={numTd}>{line.coefficient}</td>
                        {BONUS_CATEGORIES.map((key) => {
                          const value = line.turnoverByCategory[key] ?? 0;
                          const empty = !(value > 0);
                          return (
                            <td
                              key={key}
                              className={`${numTd}${empty ? ` ${TEXT_MUTED_CLASS}` : ""}`}
                            >
                              {empty ? t("emptyCategoryCell") : value}
                            </td>
                          );
                        })}
                        <td className={numTd}>{line.turnover}</td>
                        <td className={numTd}>{line.bonus}</td>
                      </tr>
                    ))}
                    <tr className={DATA_TABLE_TR_CLASS}>
                      <td className={DATA_TABLE_TD_CLASS}>{t("fundRow")}</td>
                      <td className={numTd} />
                      {BONUS_CATEGORIES.map((key) => (
                        <td key={key} className={numTd} />
                      ))}
                      <td className={numTd}>{month.fundTurnover.toFixed(2)}</td>
                      <td className={numTd}>{month.fundBonus.toFixed(2)}</td>
                    </tr>
                    <tr className={DATA_TABLE_TR_CLASS}>
                      <td className={`${DATA_TABLE_TD_CLASS} font-semibold`}>{t("categoryTotals")}</td>
                      <td className={numTd} />
                      {BONUS_CATEGORIES.map((key) => {
                        const sum = sortedLines.reduce(
                          (acc, line) => acc + (line.turnoverByCategory[key] ?? 0),
                          0,
                        );
                        return (
                          <td key={key} className={`${numTd} font-semibold`}>
                            {sum > 0 ? `${sum.toFixed(2)} AZN` : "0 AZN"}
                          </td>
                        );
                      })}
                      <td className={`${numTd} font-semibold`}>
                        {sortedLines
                          .reduce((acc, line) => acc + line.turnover, 0)
                          .toFixed(2)}{" "}
                        AZN
                      </td>
                      <td className={`${numTd} font-semibold`}>
                        {sortedLines.reduce((acc, line) => acc + line.bonus, 0).toFixed(2)} AZN
                      </td>
                    </tr>
                    <tr className={DATA_TABLE_TR_CLASS}>
                      <td className={`${DATA_TABLE_TD_CLASS} font-semibold`}>{t("total")}</td>
                      <td className={numTd} />
                      {BONUS_CATEGORIES.map((key) => (
                        <td key={key} className={numTd} />
                      ))}
                      <td className={numTd} />
                      <td className={`${numTd} font-semibold`}>{month.total.toFixed(2)} AZN</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        }
        footer={
          <ListPaginationFooter
            page={page}
            pageSize={pageSize}
            total={sortedLines.length}
            loading={busy}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            labels={{
              rowsPerPage: common("rowsPerPage"),
              pageOf: common("pageOf"),
              prev: common("prev"),
              next: common("next"),
            }}
          />
        }
      />

      <ModalShell
        open={settingsOpen && draft != null}
        title={t("settings")}
        onClose={closeSettings}
        maxWidthClass={MODAL_WIDE_CLASS}
        closeLabel={common("close")}
        footer={
          <ModalFooter
            onCancel={closeSettings}
            onSubmit={() => void save()}
            cancelLabel={common("close")}
            submitLabel={t("save")}
          />
        }
      >
        {draft ? (
          <div className="space-y-5 text-[13px]">
            <section className="grid gap-3 sm:grid-cols-3">
              <label>
                <span className={MODAL_FIELD_LABEL_CLASS}>{t("vat")}</span>
                <input
                  className={MODAL_INPUT_CLASS}
                  type="number"
                  value={draft.vatPercent}
                  onChange={(e) => setDraft({ ...draft, vatPercent: Number(e.target.value) })}
                />
              </label>
              <label>
                <span className={MODAL_FIELD_LABEL_CLASS}>{t("profit")}</span>
                <input
                  className={MODAL_INPUT_CLASS}
                  type="number"
                  value={draft.profitTaxPercent}
                  onChange={(e) =>
                    setDraft({ ...draft, profitTaxPercent: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                <span className={MODAL_FIELD_LABEL_CLASS}>{t("fund")}</span>
                <input
                  className={MODAL_INPUT_CLASS}
                  type="number"
                  value={draft.fundPercent}
                  onChange={(e) => setDraft({ ...draft, fundPercent: Number(e.target.value) })}
                />
              </label>
            </section>

            <section className="grid gap-3 sm:grid-cols-2">
              <CatalogField
                kind="SEARCHABLE"
                label={t("labDoctor")}
                value={draft.labPractitionerId ?? ""}
                options={[{ value: "", label: t("none") }, ...staffOptions]}
                onChange={(value) =>
                  setDraft(withDoctors({ ...draft, labPractitionerId: String(value) || null }))
                }
              />
              <CatalogField
                kind="SEARCHABLE"
                label={t("usDoctor")}
                value={draft.usPractitionerId ?? ""}
                options={[{ value: "", label: t("none") }, ...staffOptions]}
                onChange={(value) =>
                  setDraft(withDoctors({ ...draft, usPractitionerId: String(value) || null }))
                }
              />
            </section>

            <section className="space-y-2">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-64 flex-1">
                  <CatalogField
                    kind="SEARCHABLE"
                    label={t("addMember")}
                    value={pickId}
                    options={[{ value: "", label: t("none") }, ...available]}
                    onChange={(value) => setPickId(String(value ?? ""))}
                  />
                </div>
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={!pickId}
                  onClick={addMember}
                >
                  {t("add")}
                </button>
              </div>
              <table className={`${DATA_TABLE_CLASS} w-full`}>
                <thead>
                  <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("name")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("coef")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS} />
                  </tr>
                </thead>
                <tbody>
                  {draft.memberIds.length === 0 ? (
                    <tr className={DATA_TABLE_TR_CLASS}>
                      <td className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`} colSpan={3}>
                        {t("emptyRoster")}
                      </td>
                    </tr>
                  ) : (
                    draft.memberIds.map((id) => (
                      <tr key={id} className={DATA_TABLE_TR_CLASS}>
                        <td className={DATA_TABLE_TD_CLASS}>{nameById.get(id) ?? id}</td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          <input
                            className={`${MODAL_INPUT_CLASS} w-[6ch]`}
                            type="number"
                            value={draft.coefficients[id] ?? 100}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                coefficients: {
                                  ...draft.coefficients,
                                  [id]: Number(e.target.value),
                                },
                              })
                            }
                          />
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          <button
                            type="button"
                            className={SECONDARY_BUTTON_CLASS}
                            onClick={() => removeMember(id)}
                          >
                            {t("remove")}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              {(["walkIn", "inHouse"] as const).map((group) => (
                <div key={group}>
                  <p className={`${MODAL_FIELD_LABEL_CLASS} mb-2`}>
                    {group === "walkIn" ? t("walkIn") : t("inHouse")}
                  </p>
                  <table className={`${DATA_TABLE_CLASS} w-full`}>
                    <thead>
                      <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                        <th className={DATA_TABLE_TH_LEFT_CLASS} />
                        <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("refer")}</th>
                        <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("perform")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {BONUS_CATEGORIES.map((key) => (
                        <tr key={key} className={DATA_TABLE_TR_CLASS}>
                          <td className={DATA_TABLE_TD_CLASS}>{t(key)}</td>
                          {(["refer", "perform"] as const).map((side) => (
                            <td key={side} className={DATA_TABLE_TD_CLASS}>
                              <input
                                className={`${MODAL_INPUT_CLASS} w-[6ch]`}
                                type="number"
                                value={draft[group][key][side]}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    [group]: {
                                      ...draft[group],
                                      [key]: {
                                        ...draft[group][key],
                                        [side]: Number(e.target.value),
                                      },
                                    },
                                  })
                                }
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </section>
          </div>
        ) : null}
      </ModalShell>
    </div>
  );
}
