"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { loadHotelRevenueCodes } from "@/lib/hotel-revenue-client";
import {
  ALL_CLINIC_PRESETS,
  CLINIC_PRESET,
  type ClinicPresetCode,
} from "@/domain/presets/clinic-presets";
import {
  NAFTA_LANE_GATE,
  normalizeLaneGate,
  type LaneGatePolicy,
  type LaneId,
} from "@/domain/sanatorium/lane-gate-policy";
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  CatalogField,
  DatePicker,
  Field,
  FilterChips,
  FORM_STACK_CLASS,
  LINK_ACCENT_CLASS,
  MODAL_CHECKBOX_CLASS,
  MODAL_FIELD_LABEL_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TABLE_ROW_ICON_BTN_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { PrintSettingsPanel } from "@/components/print/PrintSettingsPanel";
import { AuditExemptPanel } from "@/components/admin/AuditExemptPanel";
import { CronNightJobsPanel } from "@/components/admin/CronNightJobsPanel";
import { ProcedureDayClosePanel } from "@/components/admin/ProcedureDayClosePanel";

const PRESET_LABELS: Record<ClinicPresetCode, string> = {
  [CLINIC_PRESET.OUTPATIENT]: "Outpatient",
  [CLINIC_PRESET.INPATIENT_DAY]: "Inpatient day",
  [CLINIC_PRESET.SANATORIUM_CLINICAL]: "Sanatorium clinical",
  [CLINIC_PRESET.WELLNESS]: "Wellness",
};

type CardLimits = {
  patientCardResultsPreview: number;
  patientCardPlanPreview: number;
  patientCardHistoryPageSize: number;
  patientCardPlanPageSize: number;
};

type BathModeRow = { code: string; baths: number; rest: number };

type WorkHours = {
  dayStartHour: number;
  dayEndHour: number;
  lunchStartHour: number;
  lunchEndHour: number;
  closedWeekdays: number[];
  saturdayEndHour: number;
  shortenedDayEndHour: number;
  bathDayModes: BathModeRow[];
  defaultBathMode: string;
  closedDaySpendsOwedRest: boolean;
  closedDayResetsOpenStreak: boolean;
  weeklyNaftalanCap: number;
};

type LabTenantPolicy = {
  labStabilityDefaultHours: number;
  labAutoPublishDefault: boolean;
  labUnreleasedArchiveDays: number;
  lisUnmatchedAutoArchiveDays: number;
  lisUnmatchedRetentionDays: number;
  lisUnmatchedHighlightHours: number;
  lisUnmatchedAutoArchiveHours: number;
  lisUnmatchedLocalRetentionDays: number;
  lisUnmatchedArchiveOnCheckout: boolean;
  lisUnmatchedCheckoutGraceHours: number;
};

const LAB_POLICY_DEFAULTS: LabTenantPolicy = {
  labStabilityDefaultHours: 2,
  labAutoPublishDefault: false,
  labUnreleasedArchiveDays: 30,
  lisUnmatchedAutoArchiveDays: 7,
  lisUnmatchedRetentionDays: 90,
  lisUnmatchedHighlightHours: 24,
  lisUnmatchedAutoArchiveHours: 72,
  lisUnmatchedLocalRetentionDays: 30,
  lisUnmatchedArchiveOnCheckout: true,
  lisUnmatchedCheckoutGraceHours: 24,
};

type SchedulingDefaults = {
  schedulingSlotMinutes: number;
  defaultProcedureGapMinutes: number;
  defaultAppointmentSlotMinutes: number;
  procedureCheckInMode: "QR" | "CODE" | "MANUAL";
  procedureCheckInWindow: "STRICT" | "SAME_DAY";
  procedureCheckInSameDayUntil: string;
  receptionProcedureCheckIn: boolean;
  peakModeEnabled: boolean;
  peakDayEndHour: number;
  programSchedulingMode: "AFTER_CHECKUP" | "ON_CHECKIN";
  doctorBonusPercentInHouse: number;
  doctorBonusPercentWalkIn: number;
  hotelFolioRevenueCode: string;
  noShowKeepsCharge: boolean;
  noShowBurnsQuota: boolean;
  patientCardArchiveShowNonExecuted: boolean;
  capacityWarnPct: number;
  capacityCriticalPct: number;
  capacityProcsPerGuestWeek: number;
  capacityGuestWarnEq: number | null;
  capacityGuestCriticalEq: number | null;
  capacityGuestEqMode: "off" | "warn" | "block";
  extraProcedureRoute: "PLAN_BEFORE_PAY" | "HOLD_UNTIL_PAY";
};

const CARD_DEFAULTS: CardLimits = {
  patientCardResultsPreview: 5,
  patientCardPlanPreview: 15,
  patientCardHistoryPageSize: 25,
  patientCardPlanPageSize: 25,
};

function modesFrom(raw: unknown): BathModeRow[] {
  if (!Array.isArray(raw) || raw.length === 0) return WORK_DEFAULTS.bathDayModes;
  return raw
    .map((row) => ({
      code: String((row as BathModeRow).code ?? "").toUpperCase(),
      baths: Number((row as BathModeRow).baths) || 1,
      rest: Number((row as BathModeRow).rest) || 0,
    }))
    .filter((row) => row.code);
}

const WORK_DEFAULTS: WorkHours = {
  dayStartHour: 9,
  dayEndHour: 18,
  lunchStartHour: 13,
  lunchEndHour: 14,
  closedWeekdays: [0],
  saturdayEndHour: 13,
  shortenedDayEndHour: 13,
  bathDayModes: [
    { code: "2", baths: 2, rest: 1 },
    { code: "3", baths: 3, rest: 1 },
    { code: "4", baths: 4, rest: 1 },
    { code: "5", baths: 5, rest: 1 },
    { code: "ALTERNATING", baths: 1, rest: 1 },
  ],
  defaultBathMode: "3",
  closedDaySpendsOwedRest: true,
  closedDayResetsOpenStreak: true,
  weeklyNaftalanCap: 5,
};

const SCHED_DEFAULTS: SchedulingDefaults = {
  schedulingSlotMinutes: 5,
  defaultProcedureGapMinutes: 5,
  defaultAppointmentSlotMinutes: 30,
  procedureCheckInMode: "QR",
  procedureCheckInWindow: "STRICT",
  procedureCheckInSameDayUntil: "",
  receptionProcedureCheckIn: true,
  peakModeEnabled: false,
  peakDayEndHour: 22,
  programSchedulingMode: "AFTER_CHECKUP",
  doctorBonusPercentInHouse: 0,
  doctorBonusPercentWalkIn: 0,
  hotelFolioRevenueCode: "",
  noShowKeepsCharge: true,
  noShowBurnsQuota: true,
  patientCardArchiveShowNonExecuted: true,
  capacityWarnPct: 15,
  capacityCriticalPct: 0,
  capacityProcsPerGuestWeek: 8,
  capacityGuestWarnEq: null,
  capacityGuestCriticalEq: null,
  capacityGuestEqMode: "off",
  extraProcedureRoute: "PLAN_BEFORE_PAY",
};

function parseGuestEqModeUi(raw: unknown): "off" | "warn" | "block" {
  const s = String(raw ?? "off").trim().toLowerCase();
  if (s === "warn" || s === "block") return s;
  return "off";
}

function parseOptionalEq(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.min(10000, Math.floor(n));
}

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export default function ClinicAdminSettingsPage() {
  const t = useTranslations("adminSettings");
  const [revenueOptions, setRevenueOptions] = useState<{ value: string; label: string }[]>([]);
  const [revenueNotice, setRevenueNotice] = useState("");
  const tc = useTranslations("common");
  const tNav = useTranslations("nav");
  const [clinicName, setClinicName] = useState("");
  const [enabledPresets, setEnabledPresets] = useState<ClinicPresetCode[]>([
    CLINIC_PRESET.OUTPATIENT,
  ]);
  const [cardLimits, setCardLimits] = useState<CardLimits>(CARD_DEFAULTS);
  const [workHours, setWorkHours] = useState<WorkHours>(WORK_DEFAULTS);
  const [schedDefaults, setSchedDefaults] = useState<SchedulingDefaults>(SCHED_DEFAULTS);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftPresets, setDraftPresets] = useState<ClinicPresetCode[]>([
    CLINIC_PRESET.OUTPATIENT,
  ]);
  const [draftCard, setDraftCard] = useState<CardLimits>(CARD_DEFAULTS);
  const [draftWork, setDraftWork] = useState<WorkHours>(WORK_DEFAULTS);
  const [draftSched, setDraftSched] = useState<SchedulingDefaults>(SCHED_DEFAULTS);
  const [laneGate, setLaneGate] = useState<LaneGatePolicy>(NAFTA_LANE_GATE);
  const [draftLab, setDraftLab] = useState<LabTenantPolicy>(LAB_POLICY_DEFAULTS);
  const [chip, setChip] = useState("clinic");

  useEffect(() => {
    void fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d) => {
        const row = d.data ?? d;
        const name = row.clinicName ?? "Demo clinic";
        setClinicName(name);
        setDraft(name);
        const presets = (row.enabledPresets ?? [CLINIC_PRESET.OUTPATIENT]) as ClinicPresetCode[];
        setEnabledPresets(presets);
        setDraftPresets(presets);
        const limits: CardLimits = {
          patientCardResultsPreview:
            row.patientCardResultsPreview ?? CARD_DEFAULTS.patientCardResultsPreview,
          patientCardPlanPreview:
            row.patientCardPlanPreview ?? CARD_DEFAULTS.patientCardPlanPreview,
          patientCardHistoryPageSize:
            row.patientCardHistoryPageSize ?? CARD_DEFAULTS.patientCardHistoryPageSize,
          patientCardPlanPageSize:
            row.patientCardPlanPageSize ?? CARD_DEFAULTS.patientCardPlanPageSize,
        };
        setCardLimits(limits);
        setDraftCard(limits);
        const hours: WorkHours = {
          dayStartHour: row.dayStartHour ?? WORK_DEFAULTS.dayStartHour,
          dayEndHour: row.dayEndHour ?? WORK_DEFAULTS.dayEndHour,
          lunchStartHour: row.lunchStartHour ?? WORK_DEFAULTS.lunchStartHour,
          lunchEndHour: row.lunchEndHour ?? WORK_DEFAULTS.lunchEndHour,
          closedWeekdays: row.closedWeekdays ?? WORK_DEFAULTS.closedWeekdays,
          saturdayEndHour: row.saturdayEndHour ?? WORK_DEFAULTS.saturdayEndHour,
          shortenedDayEndHour: row.shortenedDayEndHour ?? WORK_DEFAULTS.shortenedDayEndHour,
          bathDayModes: modesFrom(row.bathDayModes),
          defaultBathMode: String(row.defaultBathMode ?? WORK_DEFAULTS.defaultBathMode).toUpperCase(),
          closedDaySpendsOwedRest: row.closedDaySpendsOwedRest !== false,
          closedDayResetsOpenStreak: row.closedDayResetsOpenStreak !== false,
          weeklyNaftalanCap:
            typeof row.weeklyNaftalanCap === "number" ? row.weeklyNaftalanCap : WORK_DEFAULTS.weeklyNaftalanCap,
        };
        setWorkHours(hours);
        setDraftWork(hours);
        const sched: SchedulingDefaults = {
          schedulingSlotMinutes:
            row.schedulingSlotMinutes ?? SCHED_DEFAULTS.schedulingSlotMinutes,
          defaultProcedureGapMinutes:
            row.defaultProcedureGapMinutes ?? SCHED_DEFAULTS.defaultProcedureGapMinutes,
          defaultAppointmentSlotMinutes:
            row.defaultAppointmentSlotMinutes ??
            SCHED_DEFAULTS.defaultAppointmentSlotMinutes,
          procedureCheckInMode:
            row.procedureCheckInMode ??
            (row.checkInRequiresQr === false ? "MANUAL" : "QR"),
          procedureCheckInWindow:
            row.procedureCheckInWindow === "SAME_DAY" ? "SAME_DAY" : "STRICT",
          procedureCheckInSameDayUntil: row.procedureCheckInSameDayUntil
            ? String(row.procedureCheckInSameDayUntil).slice(0, 10)
            : "",
          receptionProcedureCheckIn: row.receptionProcedureCheckIn !== false,
          peakModeEnabled: Boolean(row.peakModeEnabled ?? SCHED_DEFAULTS.peakModeEnabled),
          peakDayEndHour: row.peakDayEndHour ?? SCHED_DEFAULTS.peakDayEndHour,
          programSchedulingMode:
            row.programSchedulingMode === "ON_CHECKIN" ? "ON_CHECKIN" : "AFTER_CHECKUP",
          doctorBonusPercentInHouse: Number(row.doctorBonusPercentInHouse ?? 0),
          doctorBonusPercentWalkIn: Number(row.doctorBonusPercentWalkIn ?? 0),
          hotelFolioRevenueCode:
            row.hotelFolioRevenueCode ?? SCHED_DEFAULTS.hotelFolioRevenueCode,
          noShowKeepsCharge: row.noShowKeepsCharge !== false,
          noShowBurnsQuota: row.noShowBurnsQuota !== false,
          patientCardArchiveShowNonExecuted: row.patientCardArchiveShowNonExecuted !== false,
          capacityWarnPct:
            typeof row.capacityWarnPct === "number" ? row.capacityWarnPct : SCHED_DEFAULTS.capacityWarnPct,
          capacityCriticalPct:
            typeof row.capacityCriticalPct === "number"
              ? row.capacityCriticalPct
              : SCHED_DEFAULTS.capacityCriticalPct,
          capacityProcsPerGuestWeek:
            typeof row.capacityProcsPerGuestWeek === "number"
              ? row.capacityProcsPerGuestWeek
              : SCHED_DEFAULTS.capacityProcsPerGuestWeek,
          capacityGuestWarnEq: parseOptionalEq(row.capacityGuestWarnEq),
          capacityGuestCriticalEq: parseOptionalEq(row.capacityGuestCriticalEq),
          capacityGuestEqMode: parseGuestEqModeUi(row.capacityGuestEqMode),
          extraProcedureRoute:
            row.extraProcedureRoute === "HOLD_UNTIL_PAY" ? "HOLD_UNTIL_PAY" : "PLAN_BEFORE_PAY",
        };
        setSchedDefaults(sched);
        setLaneGate(normalizeLaneGate(row.laneGate));
        setDraftSched(sched);
        const lab: LabTenantPolicy = {
          labStabilityDefaultHours:
            typeof row.labStabilityDefaultHours === "number"
              ? row.labStabilityDefaultHours
              : LAB_POLICY_DEFAULTS.labStabilityDefaultHours,
          labAutoPublishDefault: Boolean(row.labAutoPublishDefault ?? false),
          labUnreleasedArchiveDays:
            typeof row.labUnreleasedArchiveDays === "number"
              ? row.labUnreleasedArchiveDays
              : LAB_POLICY_DEFAULTS.labUnreleasedArchiveDays,
          lisUnmatchedAutoArchiveDays:
            typeof row.lisUnmatchedAutoArchiveDays === "number"
              ? row.lisUnmatchedAutoArchiveDays
              : LAB_POLICY_DEFAULTS.lisUnmatchedAutoArchiveDays,
          lisUnmatchedRetentionDays:
            typeof row.lisUnmatchedRetentionDays === "number"
              ? row.lisUnmatchedRetentionDays
              : LAB_POLICY_DEFAULTS.lisUnmatchedRetentionDays,
          lisUnmatchedHighlightHours:
            typeof row.lisUnmatchedHighlightHours === "number"
              ? row.lisUnmatchedHighlightHours
              : LAB_POLICY_DEFAULTS.lisUnmatchedHighlightHours,
          lisUnmatchedAutoArchiveHours:
            typeof row.lisUnmatchedAutoArchiveHours === "number"
              ? row.lisUnmatchedAutoArchiveHours
              : LAB_POLICY_DEFAULTS.lisUnmatchedAutoArchiveHours,
          lisUnmatchedLocalRetentionDays:
            typeof row.lisUnmatchedLocalRetentionDays === "number"
              ? row.lisUnmatchedLocalRetentionDays
              : LAB_POLICY_DEFAULTS.lisUnmatchedLocalRetentionDays,
          lisUnmatchedArchiveOnCheckout: Boolean(
            row.lisUnmatchedArchiveOnCheckout ?? LAB_POLICY_DEFAULTS.lisUnmatchedArchiveOnCheckout,
          ),
          lisUnmatchedCheckoutGraceHours:
            typeof row.lisUnmatchedCheckoutGraceHours === "number"
              ? row.lisUnmatchedCheckoutGraceHours
              : LAB_POLICY_DEFAULTS.lisUnmatchedCheckoutGraceHours,
        };
        setDraftLab(lab);
      });
  }, []);

  useEffect(() => {
    void loadHotelRevenueCodes().then((loaded) => {
      setRevenueOptions(loaded.options);
      setRevenueNotice(loaded.notice ? tc(loaded.notice) : "");
    });
  }, [tc]);

  function togglePreset(code: ClinicPresetCode) {
    setDraftPresets((prev) => {
      if (prev.includes(code)) {
        const next = prev.filter((p) => p !== code);
        return next.length > 0 ? next : [CLINIC_PRESET.OUTPATIENT];
      }
      return [...prev, code];
    });
  }

  async function save() {
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clinicName: draft.trim() || clinicName,
        enabledPresets: draftPresets,
        ...draftCard,
        ...draftWork,
        ...draftSched,
        ...draftLab,
        laneGate,
        procedureCheckInSameDayUntil: draftSched.procedureCheckInSameDayUntil
          ? `${draftSched.procedureCheckInSameDayUntil}T12:00:00.000Z`
          : null,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      const row = d.data ?? d;
      setClinicName(row.clinicName ?? draft);
      setEnabledPresets(row.enabledPresets ?? draftPresets);
      setCardLimits({
        patientCardResultsPreview:
          row.patientCardResultsPreview ?? draftCard.patientCardResultsPreview,
        patientCardPlanPreview: row.patientCardPlanPreview ?? draftCard.patientCardPlanPreview,
        patientCardHistoryPageSize:
          row.patientCardHistoryPageSize ?? draftCard.patientCardHistoryPageSize,
        patientCardPlanPageSize: row.patientCardPlanPageSize ?? draftCard.patientCardPlanPageSize,
      });
      setWorkHours({
        dayStartHour: row.dayStartHour ?? draftWork.dayStartHour,
        dayEndHour: row.dayEndHour ?? draftWork.dayEndHour,
        lunchStartHour: row.lunchStartHour ?? draftWork.lunchStartHour,
        lunchEndHour: row.lunchEndHour ?? draftWork.lunchEndHour,
        closedWeekdays: row.closedWeekdays ?? draftWork.closedWeekdays,
        saturdayEndHour: row.saturdayEndHour ?? draftWork.saturdayEndHour,
        shortenedDayEndHour: row.shortenedDayEndHour ?? draftWork.shortenedDayEndHour,
        bathDayModes: modesFrom(row.bathDayModes),
        defaultBathMode: String(row.defaultBathMode ?? draftWork.defaultBathMode).toUpperCase(),
        closedDaySpendsOwedRest: row.closedDaySpendsOwedRest !== false,
        closedDayResetsOpenStreak: row.closedDayResetsOpenStreak !== false,
        weeklyNaftalanCap:
          typeof row.weeklyNaftalanCap === "number" ? row.weeklyNaftalanCap : draftWork.weeklyNaftalanCap,
      });
      setSchedDefaults({
        schedulingSlotMinutes:
          row.schedulingSlotMinutes ?? draftSched.schedulingSlotMinutes,
        defaultProcedureGapMinutes:
          row.defaultProcedureGapMinutes ?? draftSched.defaultProcedureGapMinutes,
        defaultAppointmentSlotMinutes:
          row.defaultAppointmentSlotMinutes ?? draftSched.defaultAppointmentSlotMinutes,
        procedureCheckInMode:
          row.procedureCheckInMode ?? draftSched.procedureCheckInMode,
        procedureCheckInWindow:
          row.procedureCheckInWindow === "SAME_DAY" ? "SAME_DAY" : "STRICT",
        procedureCheckInSameDayUntil: row.procedureCheckInSameDayUntil
          ? String(row.procedureCheckInSameDayUntil).slice(0, 10)
          : "",
        receptionProcedureCheckIn: row.receptionProcedureCheckIn !== false,
        peakModeEnabled: Boolean(row.peakModeEnabled ?? draftSched.peakModeEnabled),
        peakDayEndHour: row.peakDayEndHour ?? draftSched.peakDayEndHour,
        programSchedulingMode:
          row.programSchedulingMode === "ON_CHECKIN" ? "ON_CHECKIN" : "AFTER_CHECKUP",
        doctorBonusPercentInHouse: Number(
          row.doctorBonusPercentInHouse ?? draftSched.doctorBonusPercentInHouse,
        ),
        doctorBonusPercentWalkIn: Number(
          row.doctorBonusPercentWalkIn ?? draftSched.doctorBonusPercentWalkIn,
        ),
        hotelFolioRevenueCode:
          row.hotelFolioRevenueCode ?? draftSched.hotelFolioRevenueCode,
        noShowKeepsCharge: row.noShowKeepsCharge !== false,
        noShowBurnsQuota: row.noShowBurnsQuota !== false,
        patientCardArchiveShowNonExecuted: row.patientCardArchiveShowNonExecuted !== false,
        capacityWarnPct:
          typeof row.capacityWarnPct === "number" ? row.capacityWarnPct : draftSched.capacityWarnPct,
        capacityCriticalPct:
          typeof row.capacityCriticalPct === "number"
            ? row.capacityCriticalPct
            : draftSched.capacityCriticalPct,
        capacityProcsPerGuestWeek:
          typeof row.capacityProcsPerGuestWeek === "number"
            ? row.capacityProcsPerGuestWeek
            : draftSched.capacityProcsPerGuestWeek,
        capacityGuestWarnEq: parseOptionalEq(
          row.capacityGuestWarnEq !== undefined
            ? row.capacityGuestWarnEq
            : draftSched.capacityGuestWarnEq,
        ),
        capacityGuestCriticalEq: parseOptionalEq(
          row.capacityGuestCriticalEq !== undefined
            ? row.capacityGuestCriticalEq
            : draftSched.capacityGuestCriticalEq,
        ),
        capacityGuestEqMode: parseGuestEqModeUi(
          row.capacityGuestEqMode ?? draftSched.capacityGuestEqMode,
        ),
        extraProcedureRoute:
          row.extraProcedureRoute === "HOLD_UNTIL_PAY" ? "HOLD_UNTIL_PAY" : "PLAN_BEFORE_PAY",
      });
      setLaneGate(normalizeLaneGate(row.laneGate));
      const savedLab: LabTenantPolicy = {
        labStabilityDefaultHours:
          typeof row.labStabilityDefaultHours === "number"
            ? row.labStabilityDefaultHours
            : draftLab.labStabilityDefaultHours,
        labAutoPublishDefault: Boolean(row.labAutoPublishDefault ?? draftLab.labAutoPublishDefault),
        labUnreleasedArchiveDays:
          typeof row.labUnreleasedArchiveDays === "number"
            ? row.labUnreleasedArchiveDays
            : draftLab.labUnreleasedArchiveDays,
        lisUnmatchedAutoArchiveDays:
          typeof row.lisUnmatchedAutoArchiveDays === "number"
            ? row.lisUnmatchedAutoArchiveDays
            : draftLab.lisUnmatchedAutoArchiveDays,
        lisUnmatchedRetentionDays:
          typeof row.lisUnmatchedRetentionDays === "number"
            ? row.lisUnmatchedRetentionDays
            : draftLab.lisUnmatchedRetentionDays,
        lisUnmatchedHighlightHours:
          typeof row.lisUnmatchedHighlightHours === "number"
            ? row.lisUnmatchedHighlightHours
            : draftLab.lisUnmatchedHighlightHours,
        lisUnmatchedAutoArchiveHours:
          typeof row.lisUnmatchedAutoArchiveHours === "number"
            ? row.lisUnmatchedAutoArchiveHours
            : draftLab.lisUnmatchedAutoArchiveHours,
        lisUnmatchedLocalRetentionDays:
          typeof row.lisUnmatchedLocalRetentionDays === "number"
            ? row.lisUnmatchedLocalRetentionDays
            : draftLab.lisUnmatchedLocalRetentionDays,
        lisUnmatchedArchiveOnCheckout: Boolean(
          row.lisUnmatchedArchiveOnCheckout ?? draftLab.lisUnmatchedArchiveOnCheckout,
        ),
        lisUnmatchedCheckoutGraceHours:
          typeof row.lisUnmatchedCheckoutGraceHours === "number"
            ? row.lisUnmatchedCheckoutGraceHours
            : draftLab.lisUnmatchedCheckoutGraceHours,
      };
      setDraftLab(savedLab);
      setOpen(false);
      showSuccess(tc("saved"));
      window.location.reload();
    } else {
      showApiError({ error: tc("saveFailed") });
    }
  }

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Link href="/" className={SECONDARY_BUTTON_CLASS}>
            ← {tNav("home")}
          </Link>
        }
      />
      <FilterChips
        ariaLabel={t("settingsChips")}
        value={chip}
        onChange={setChip}
        alwaysVisibleIds={["clinic", "day", "procedures", "labs", "money", "card", "print"]}
        items={[
          { id: "clinic", label: t("chipClinic") },
          { id: "day", label: t("chipDay") },
          { id: "procedures", label: t("chipProcedures") },
          { id: "labs", label: t("chipLabs") },
          { id: "money", label: t("chipMoney") },
          { id: "card", label: t("chipCard") },
          { id: "print", label: t("chipPrint") },
        ]}
      />
      {chip === "labs" ? (
        <div className={`${CARD_CONTAINER_CLASS} mt-4 space-y-4 p-4`}>
          <h2 className="text-base font-semibold">{t("labPolicyTitle")}</h2>
          <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{t("labPolicyHint")}</p>
          <div className={FORM_STACK_CLASS}>
            <Field
              label={t("labStabilityDefaultHours")}
              hint={t("labStabilityDefaultHoursHint")}
              preset="count"
              type="number"
              min={0}
              max={720}
              value={String(draftLab.labStabilityDefaultHours)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  labStabilityDefaultHours: Number.isFinite(n) ? n : p.labStabilityDefaultHours,
                }));
              }}
            />
            <label className={`flex items-center gap-2 text-sm ${MODAL_FIELD_LABEL_CLASS}`}>
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={draftLab.labAutoPublishDefault}
                onChange={(e) =>
                  setDraftLab((p) => ({ ...p, labAutoPublishDefault: e.target.checked }))
                }
              />
              {t("labAutoPublishDefault")}
            </label>
            <Field
              label={t("labUnreleasedArchiveDays")}
              hint={t("labUnreleasedArchiveDaysHint")}
              preset="count"
              type="number"
              min={1}
              max={365}
              value={String(draftLab.labUnreleasedArchiveDays)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  labUnreleasedArchiveDays: Number.isFinite(n) ? n : p.labUnreleasedArchiveDays,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedAutoArchiveDays")}
              preset="count"
              type="number"
              min={1}
              max={365}
              value={String(draftLab.lisUnmatchedAutoArchiveDays)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedAutoArchiveDays: Number.isFinite(n) ? n : p.lisUnmatchedAutoArchiveDays,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedRetentionDays")}
              preset="count"
              type="number"
              min={1}
              max={365}
              value={String(draftLab.lisUnmatchedRetentionDays)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedRetentionDays: Number.isFinite(n) ? n : p.lisUnmatchedRetentionDays,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedHighlightHours")}
              preset="count"
              type="number"
              min={1}
              max={168}
              value={String(draftLab.lisUnmatchedHighlightHours)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedHighlightHours: Number.isFinite(n) ? n : p.lisUnmatchedHighlightHours,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedAutoArchiveHours")}
              hint={t("lisUnmatchedAutoArchiveHoursHint")}
              preset="count"
              type="number"
              min={1}
              max={720}
              value={String(draftLab.lisUnmatchedAutoArchiveHours)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedAutoArchiveHours: Number.isFinite(n) ? n : p.lisUnmatchedAutoArchiveHours,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedLocalRetentionDays")}
              hint={t("lisUnmatchedLocalRetentionDaysHint")}
              preset="count"
              type="number"
              min={1}
              max={365}
              value={String(draftLab.lisUnmatchedLocalRetentionDays)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedLocalRetentionDays: Number.isFinite(n)
                    ? n
                    : p.lisUnmatchedLocalRetentionDays,
                }));
              }}
            />
            <label className={`flex items-center gap-2 text-sm ${MODAL_FIELD_LABEL_CLASS}`}>
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={draftLab.lisUnmatchedArchiveOnCheckout}
                onChange={(e) =>
                  setDraftLab((p) => ({ ...p, lisUnmatchedArchiveOnCheckout: e.target.checked }))
                }
              />
              {t("lisUnmatchedArchiveOnCheckout")}
            </label>
            <Field
              label={t("lisUnmatchedCheckoutGraceHours")}
              hint={t("lisUnmatchedCheckoutGraceHoursHint")}
              preset="count"
              type="number"
              min={0}
              max={168}
              value={String(draftLab.lisUnmatchedCheckoutGraceHours)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedCheckoutGraceHours: Number.isFinite(n)
                    ? n
                    : p.lisUnmatchedCheckoutGraceHours,
                }));
              }}
            />
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void save()}>
              {tc("save")}
            </button>
          </div>
          <PrintSettingsPanel part="signers" />
        </div>
      ) : null}
      {chip === "print" ? <PrintSettingsPanel part="brand" /> : null}
      {chip === "labs" || chip === "print" ? null : (
      <table className={`${CARD_CONTAINER_CLASS} mt-4 w-full text-left text-sm`}>
        <thead>
          <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
            <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("field")}</th>
            <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("value")}</th>
            <th className={`${DATA_TABLE_TH_LEFT_CLASS} text-right`}>
              <button
                type="button"
                className={TABLE_ROW_ICON_BTN_CLASS}
                aria-label={tc("edit")}
                onClick={() => {
                  setDraft(clinicName);
                  setDraftPresets(enabledPresets);
                  setDraftCard(cardLimits);
                  setDraftWork(workHours);
                  setDraftSched(schedDefaults);
                  setOpen(true);
                }}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <style>{`tr[data-chip]:not([data-chip="${chip}"]){display:none}`}</style>
          <tr data-chip="clinic" className="border-b">
            <td className="p-3 font-medium">{t("clinicName")}</td>
            <td className="p-3">{clinicName}</td>
          </tr>
          <tr data-chip="clinic" className="border-b">
            <td className="p-3 font-medium">{t("enabledPresets")}</td>
            <td className="p-3">
              {enabledPresets.map((p) => PRESET_LABELS[p] ?? p).join(", ")}
            </td>
          </tr>
          <tr data-chip="day" className="border-b">
            <td className="p-3 font-medium">{t("workingHoursTitle")}</td>
            <td className="p-3">
              <Link href="/admin/working-hours" className={LINK_ACCENT_CLASS}>
                {t("openWorkingHours")}
              </Link>
            </td>
          </tr>
          <tr data-chip="procedures" className="border-b">
            <td className="p-3 font-medium">{t("bathModesTitle")}</td>
            <td className="p-3">
              <Link href="/admin/procedure-rules" className={LINK_ACCENT_CLASS}>
                {t("daySeriesMovedHint")}
              </Link>
            </td>
          </tr>
          <tr data-chip="money" className="border-b">
            <td className="p-3 font-medium">{t("hotelFolioRevenueCode")}</td>
            <td className="p-3">{schedDefaults.hotelFolioRevenueCode || "—"}</td>
          </tr>
          <tr data-chip="procedures" className="border-t border-slate-100">
            <td className="p-3 font-medium">{t("schedulingSlotMinutes")}</td>
            <td className="p-3">{schedDefaults.schedulingSlotMinutes} min</td>
          </tr>
          <tr data-chip="procedures" className="border-b">
            <td className="p-3 font-medium">{t("defaultProcedureGapMinutes")}</td>
            <td className="p-3">{schedDefaults.defaultProcedureGapMinutes} min</td>
          </tr>
          <tr data-chip="procedures" className="border-b">
            <td className="p-3 font-medium">{t("defaultAppointmentSlotMinutes")}</td>
            <td className="p-3">{schedDefaults.defaultAppointmentSlotMinutes} min</td>
          </tr>
          <tr data-chip="procedures" className="border-b">
            <td className="p-3 font-medium">{t("procedureCheckInMode")}</td>
            <td className="p-3">{schedDefaults.procedureCheckInMode}</td>
          </tr>
          <tr data-chip="procedures" className="border-b">
            <td className="p-3 font-medium">
              {t("programSchedulingMode", { defaultValue: "Program scheduling mode" })}
            </td>
            <td className="p-3">{schedDefaults.programSchedulingMode}</td>
          </tr>
          <tr data-chip="money" className="border-b">
            <td className="p-3 font-medium">{t("doctorBonusPercentInHouse")}</td>
            <td className="p-3">{schedDefaults.doctorBonusPercentInHouse}%</td>
          </tr>
          <tr data-chip="money" className="border-b">
            <td className="p-3 font-medium">{t("doctorBonusPercentWalkIn")}</td>
            <td className="p-3">{schedDefaults.doctorBonusPercentWalkIn}%</td>
          </tr>
          <tr data-chip="card" className="border-b">
            <td className="p-3 font-medium">{t("cardResultsPreview")}</td>
            <td className="p-3">{cardLimits.patientCardResultsPreview}</td>
          </tr>
          <tr data-chip="card" className="border-b">
            <td className="p-3 font-medium">{t("cardPlanPreview")}</td>
            <td className="p-3">{cardLimits.patientCardPlanPreview}</td>
          </tr>
          <tr data-chip="card" className="border-b">
            <td className="p-3 font-medium">{t("cardHistoryPageSize")}</td>
            <td className="p-3">{cardLimits.patientCardHistoryPageSize}</td>
          </tr>
          <tr data-chip="card">
            <td className="p-3 font-medium">{t("patientCardArchiveShowNonExecuted")}</td>
            <td className="p-3">
              {schedDefaults.patientCardArchiveShowNonExecuted
                ? t("settingOn")
                : t("settingOff")}
            </td>
          </tr>
        </tbody>
      </table>
      )}
      <ModalShell open={open} title={t("editClinic")} onClose={() => setOpen(false)}>
        <div className={FORM_STACK_CLASS}>
          <div className={chip === "clinic" ? "contents" : "hidden"}>
          <Field
            label={t("clinicName")}
            preset="shortText"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <fieldset className="space-y-2 text-[13px]">
            <legend className={MODAL_FIELD_LABEL_CLASS}>{t("enabledPresets")}</legend>
            {ALL_CLINIC_PRESETS.map((code) => (
              <label key={code} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className={MODAL_CHECKBOX_CLASS}
                  checked={draftPresets.includes(code)}
                  onChange={() => togglePreset(code)}
                />
                {PRESET_LABELS[code] ?? code}
              </label>
            ))}
          </fieldset>
          </div>
          <div className={chip === "day" ? "space-y-2" : "hidden"}>
            <p className="text-[13px] text-[#7F8C8D]">{t("workingHoursMovedHint")}</p>
            <Link href="/admin/working-hours" className={SECONDARY_BUTTON_CLASS}>
              {t("openWorkingHours")}
            </Link>
          </div>
          <div className={chip === "money" ? "contents" : "hidden"}>
          {revenueNotice ? <p className="text-sm text-[#B7950B]">{revenueNotice}</p> : null}
          <CatalogField
            kind="SEARCHABLE"
            label={t("hotelFolioRevenueCode")}
            options={revenueOptions}
            value={draftSched.hotelFolioRevenueCode}
            onChange={(v) =>
              setDraftSched((prev) => ({
                ...prev,
                hotelFolioRevenueCode: String(v ?? "").trim(),
              }))
            }
          />
          </div>
          <div className={chip === "procedures" ? "contents" : "hidden"}>
          <Field
            label={t("schedulingSlotMinutes")}
            preset="count"
            type="number"
            min={1}
            max={60}
            value={draftSched.schedulingSlotMinutes}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                schedulingSlotMinutes: Number(e.target.value) || prev.schedulingSlotMinutes,
              }))
            }
          />
          <Field
            label={t("defaultProcedureGapMinutes")}
            preset="count"
            type="number"
            min={0}
            max={240}
            value={draftSched.defaultProcedureGapMinutes}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                defaultProcedureGapMinutes: Number(e.target.value) || prev.defaultProcedureGapMinutes,
              }))
            }
          />
          <Field
            label={t("defaultAppointmentSlotMinutes")}
            preset="count"
            type="number"
            min={5}
            max={120}
            value={draftSched.defaultAppointmentSlotMinutes}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                defaultAppointmentSlotMinutes:
                  Number(e.target.value) || prev.defaultAppointmentSlotMinutes,
              }))
            }
          />
          <label className="flex flex-col gap-1 text-[13px]">
            <span className="text-sm opacity-80">{t("procedureCheckInMode")}</span>
            <select
              value={draftSched.procedureCheckInMode}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  procedureCheckInMode: e.target.value as
                    | "QR"
                    | "CODE"
                    | "MANUAL",
                }))
              }
              className="w-56 rounded border px-2 py-1"
            >
              <option value="QR">QR</option>
              <option value="CODE">CODE</option>
              <option value="MANUAL">MANUAL</option>
            </select>
          </label>
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("procedureCheckInWindow")}
            hint={t("procedureCheckInWindowHint")}
            value={draftSched.procedureCheckInWindow}
            emptyLabel={null}
            options={[
              { value: "STRICT", label: t("procedureCheckInWindowStrict") },
              { value: "SAME_DAY", label: t("procedureCheckInWindowSameDay") },
            ]}
            onChange={(next) => {
              const value = Array.isArray(next) ? next[0] : next;
              setDraftSched((prev) => ({
                ...prev,
                procedureCheckInWindow: value === "SAME_DAY" ? "SAME_DAY" : "STRICT",
              }));
            }}
          />
          {draftSched.procedureCheckInWindow === "SAME_DAY" ? (
            <DatePicker
              label={t("procedureCheckInSameDayUntil")}
              hint={t("procedureCheckInSameDayUntilHint")}
              value={draftSched.procedureCheckInSameDayUntil}
              onChange={(iso) =>
                setDraftSched((prev) => ({
                  ...prev,
                  procedureCheckInSameDayUntil: iso,
                }))
              }
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
            />
          ) : null}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draftSched.receptionProcedureCheckIn}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  receptionProcedureCheckIn: e.target.checked,
                }))
              }
            />
            <span>
              {t("receptionProcedureCheckIn")}
              <span className={`ml-1 block text-[12px] ${TEXT_MUTED_CLASS}`}>
                {t("receptionProcedureCheckInHint")}
              </span>
            </span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draftSched.noShowKeepsCharge}
              onChange={(e) =>
                setDraftSched((prev) => ({ ...prev, noShowKeepsCharge: e.target.checked }))
              }
            />
            {t("noShowKeepsCharge")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draftSched.noShowBurnsQuota}
              onChange={(e) =>
                setDraftSched((prev) => ({ ...prev, noShowBurnsQuota: e.target.checked }))
              }
            />
            {t("noShowBurnsQuota")}
          </label>
          <div className="space-y-3 rounded-lg border border-[#D5DADF] p-3">
            <p className="text-sm font-medium">{t("capacityThresholdsTitle")}</p>
            <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{t("capacityThresholdsHint")}</p>
            <Field
              label={t("capacityWarnPct")}
              preset="count"
              type="number"
              min={0}
              max={100}
              value={String(draftSched.capacityWarnPct)}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  capacityWarnPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                }))
              }
            />
            <Field
              label={t("capacityCriticalPct")}
              preset="count"
              type="number"
              min={0}
              max={100}
              value={String(draftSched.capacityCriticalPct)}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  capacityCriticalPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                }))
              }
            />
            <Field
              label={t("capacityProcsPerGuestWeek")}
              preset="count"
              type="number"
              min={1}
              max={40}
              value={String(draftSched.capacityProcsPerGuestWeek)}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  capacityProcsPerGuestWeek: Math.min(
                    40,
                    Math.max(1, Math.floor(Number(e.target.value) || 8)),
                  ),
                }))
              }
            />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("capacityGuestEqMode")}
              hint={t("capacityGuestEqModeHint")}
              value={draftSched.capacityGuestEqMode}
              emptyLabel={null}
              options={[
                { value: "off", label: t("capacityGuestEqModeOff") },
                { value: "warn", label: t("capacityGuestEqModeWarn") },
                { value: "block", label: t("capacityGuestEqModeBlock") },
              ]}
              onChange={(next) => {
                const value = Array.isArray(next) ? next[0] : next;
                setDraftSched((prev) => ({
                  ...prev,
                  capacityGuestEqMode: parseGuestEqModeUi(value),
                }));
              }}
            />
            {draftSched.capacityGuestEqMode !== "off" ? (
              <>
                <Field
                  label={t("capacityGuestWarnEq")}
                  preset="count"
                  type="number"
                  min={1}
                  max={10000}
                  value={
                    draftSched.capacityGuestWarnEq == null
                      ? ""
                      : String(draftSched.capacityGuestWarnEq)
                  }
                  onChange={(e) =>
                    setDraftSched((prev) => ({
                      ...prev,
                      capacityGuestWarnEq: parseOptionalEq(e.target.value),
                    }))
                  }
                />
                <Field
                  label={t("capacityGuestCriticalEq")}
                  preset="count"
                  type="number"
                  min={1}
                  max={10000}
                  value={
                    draftSched.capacityGuestCriticalEq == null
                      ? ""
                      : String(draftSched.capacityGuestCriticalEq)
                  }
                  onChange={(e) =>
                    setDraftSched((prev) => ({
                      ...prev,
                      capacityGuestCriticalEq: parseOptionalEq(e.target.value),
                    }))
                  }
                />
              </>
            ) : null}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draftSched.patientCardArchiveShowNonExecuted}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  patientCardArchiveShowNonExecuted: e.target.checked,
                }))
              }
            />
            <span>
              {t("patientCardArchiveShowNonExecuted")}
              <span className={`ml-1 block text-[12px] ${TEXT_MUTED_CLASS}`}>
                {t("patientCardArchiveShowNonExecutedHint")}
              </span>
            </span>
          </label>
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("extraProcedureRoute")}
            hint={t("extraProcedureRouteHint")}
            value={draftSched.extraProcedureRoute}
            emptyLabel={null}
            options={[
              { value: "PLAN_BEFORE_PAY", label: t("extraProcedureRouteShow") },
              { value: "HOLD_UNTIL_PAY", label: t("extraProcedureRouteHold") },
            ]}
            onChange={(next) => {
              const value = Array.isArray(next) ? next[0] : next;
              setDraftSched((prev) => ({
                ...prev,
                extraProcedureRoute: value === "HOLD_UNTIL_PAY" ? "HOLD_UNTIL_PAY" : "PLAN_BEFORE_PAY",
              }));
            }}
          />
          <div className="text-sm">
            <p className="mb-2 font-medium">{t("laneGate")}</p>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th />
                  {(["anamnesis", "complaints", "diagnoses"] as const).map((fact) => (
                    <th key={fact} className="px-2 text-left font-medium">{t(`laneFact_${fact}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(["procedures", "labs", "visits"] as LaneId[]).map((lane) => (
                  <tr key={lane}>
                    <td className="py-1 pr-2">{t(`lane_${lane}`)}</td>
                    {(["anamnesis", "complaints", "diagnoses"] as const).map((fact) => (
                      <td key={fact} className="px-2">
                        <input
                          type="checkbox"
                          checked={laneGate[lane][fact]}
                          onChange={(e) =>
                            setLaneGate((prev) => ({
                              ...prev,
                              [lane]: { ...prev[lane], [fact]: e.target.checked },
                            }))
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("programSchedulingMode")}
            value={draftSched.programSchedulingMode}
            emptyLabel={null}
            options={[
              {
                value: "AFTER_CHECKUP",
                label: t("programSchedulingModeAfterCheckup"),
              },
              {
                value: "ON_CHECKIN",
                label: t("programSchedulingModeOnCheckin"),
              },
            ]}
            onChange={(next) => {
              const v = Array.isArray(next) ? next[0] : next;
              setDraftSched((prev) => ({
                ...prev,
                programSchedulingMode:
                  v === "ON_CHECKIN" ? "ON_CHECKIN" : "AFTER_CHECKUP",
              }));
            }}
          />
          </div>
          <div className={chip === "money" ? "contents" : "hidden"}>
          <Field
            label={t("doctorBonusPercentInHouse")}
            preset="count"
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={draftSched.doctorBonusPercentInHouse}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                doctorBonusPercentInHouse: Number(e.target.value) || 0,
              }))
            }
          />
          <Field
            label={t("doctorBonusPercentWalkIn")}
            preset="count"
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={draftSched.doctorBonusPercentWalkIn}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                doctorBonusPercentWalkIn: Number(e.target.value) || 0,
              }))
            }
          />
          </div>
          <fieldset className={`grid gap-3 text-[13px] sm:grid-cols-2 ${chip === "card" ? "" : "hidden"}`}>
            <legend className={`${MODAL_FIELD_LABEL_CLASS} sm:col-span-2`}>{t("cardLimitsTitle")}</legend>
            {(
              [
                ["patientCardResultsPreview", "cardResultsPreview"],
                ["patientCardPlanPreview", "cardPlanPreview"],
                ["patientCardHistoryPageSize", "cardHistoryPageSize"],
              ] as const
            ).map(([key, labelKey]) => (
              <Field
                key={key}
                label={t(labelKey)}
                preset="count"
                type="number"
                min={key.includes("Page") ? 10 : 1}
                max={key.includes("Page") ? 100 : 50}
                value={draftCard[key]}
                onChange={(e) =>
                  setDraftCard((prev) => ({
                    ...prev,
                    [key]: Number(e.target.value) || prev[key],
                  }))
                }
              />
            ))}
          </fieldset>
        </div>
        <ModalFooter onCancel={() => setOpen(false)} onSubmit={() => void save()} submitLabel={tc("save")} />
      </ModalShell>
      <PrintSettingsPanel />
      <CronNightJobsPanel />
      <ProcedureDayClosePanel />
      <AuditExemptPanel />
    </>
  );
}
