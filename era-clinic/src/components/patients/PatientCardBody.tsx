"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { History, Pencil, Printer, RefreshCw } from "lucide-react";
import { EpisodeJournalPanel } from "@/components/patients/EpisodeJournalPanel";
import { useLocale, useTranslations } from "next-intl";
import { PatientContraindicationsPanel } from "@/components/PatientContraindicationsPanel";
import { PatientCardClinicalSections } from "@/components/PatientCardClinicalSections";
import { PatientCardDiagnoses } from "@/components/patients/PatientCardDiagnoses";
import { PatientCardComplaints } from "@/components/patients/PatientCardComplaints";
import { PatientCardAnamnesis } from "@/components/patients/PatientCardAnamnesis";
import { day1ProgramToast } from "@/lib/day1-program-toast";
import {
  NAFTA_LANE_GATE,
  laneDenied,
  normalizeLaneGate,
  type LaneGatePolicy,
} from "@/domain/sanatorium/lane-gate-policy";
import { PatientCardCareTeam } from "@/components/patients/PatientCardCareTeam";
import { PatientCardLabUnreleased } from "@/components/patients/PatientCardLabUnreleased";
import { PrintLanguageDialog } from "@/components/print/PrintLanguageDialog";
import { birthDateToInputValue } from "@/domain/patient/patient-demographics";
import { bakuDateDisplay, bakuDateKey } from "@/lib/baku-day";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  FieldGroupBox,
  TAB_ITEM_ACTIVE_CLASS,
  TAB_ITEM_CLASS,
  TAB_STRIP_CLASS,
  DatePicker,
  Field,
  FieldRow,
  FieldSelect,
  ModalFooter,
  ModalShell,
  countryLabel,
  countryOptions,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TABLE_ROW_ICON_BTN_CLASS,
  TEXT_DANGER_CLASS,
  TEXT_MUTED_CLASS,
  TEXT_SUCCESS_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { useClinicAuth } from "@/hooks/useClinicAuth";
import type { PractitionerAuthorRef } from "@/domain/staff/practitioner-label";

function identityValue(value: string | null | undefined): string {
  const text = value?.trim();
  return text ? text : "—";
}

export type PatientSex = "MALE" | "FEMALE" | "UNKNOWN";
export type PatientBloodGroup =
  | "A_POS"
  | "A_NEG"
  | "B_POS"
  | "B_NEG"
  | "AB_POS"
  | "AB_NEG"
  | "O_POS"
  | "O_NEG"
  | "UNKNOWN";

export type PatientCardPatient = {
  id: string;
  refCode: string;
  firstName?: string;
  middleName?: string | null;
  lastName?: string;
  fullName: string;
  phone?: string | null;
  nationality?: string | null;
  sex?: PatientSex;
  birthDate?: string | null;
  ageYears?: number | null;
  bloodGroup?: PatientBloodGroup;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  globalPersonId?: string | null;
  anamnesisText?: string | null;
  identifiersSummary?: Array<{ type: string; issuingCountry: string | null; isPrimary: boolean }>;
};

type EpisodeOption = {
  id: string;
  label: string;
  status: string;
  anamnesisText: string | null;
  autoPaidLabMisses?: string | null;
  packageApplyMisses?: string | null;
  anamnesisByPractitioner?: PractitionerAuthorRef;
  programCode: string | null;
  roomNumber: string | null;
  patientOrigin: string;
  courseKind?: "AMBULATORY" | "STAFF_BENEFIT" | null;
  reservationId?: string | null;
  courseWindowEditable?: boolean;
  stayStartsOn?: string | null;
  stayEndsOn?: string | null;
  stayNights?: number | null;
};

const BLOOD_LABELS: Record<PatientBloodGroup, string> = {
  A_POS: "A+",
  A_NEG: "A-",
  B_POS: "B+",
  B_NEG: "B-",
  AB_POS: "AB+",
  AB_NEG: "AB-",
  O_POS: "O+",
  O_NEG: "O-",
  UNKNOWN: "—",
};

function formatStayDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) && !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "—";
  return bakuDateDisplay(iso);
}

function maskPersonId(id: string | null | undefined): string {
  if (!id) return "—";
  if (id.length <= 8) return id;
  return `${id.slice(0, 4)}…${id.slice(-4)}`;
}

const emptyForm = {
  firstName: "",
  middleName: "",
  lastName: "",
  fullName: "",
  phone: "",
  nationality: "",
  sex: "UNKNOWN" as PatientSex,
  birthDate: "",
  bloodGroup: "UNKNOWN" as PatientBloodGroup,
  emergencyContactName: "",
  emergencyContactPhone: "",
  finCode: "",
  passportNumber: "",
  issuingCountry: "",
};

export type PatientCardTab = "doctor" | "diagnostics" | "plan" | "package";

const CARD_TABS: PatientCardTab[] = ["doctor", "diagnostics", "plan", "package"];

export function tabFromCardPanel(panel?: string | null): PatientCardTab {
  if (panel === "plan") return "plan";
  if (panel === "diagnostics" || panel === "intake") return "diagnostics";
  if (panel === "package" || panel === "chart") return "package";
  return "doctor";
}

type Props = {
  patientId: string;
  panel?: string | null;
  initialEpisodeId?: string | null;
  showBackLink?: boolean;
  onPatientLoaded?: (patient: PatientCardPatient) => void;
  /** Fires when the care-team list for the selected episode loads or changes. */
  onCareTeamSize?: (episodeId: string, count: number) => void;
};

export function PatientCardBody({
  patientId,
  panel,
  initialEpisodeId,
  showBackLink = true,
  onPatientLoaded,
  onCareTeamSize,
}: Props) {
  const t = useTranslations("patientRegistry");
  const tc = useTranslations("common");
  const { auth } = useClinicAuth();
  const isSuperAdmin = Boolean(auth?.isPlatformSuperAdmin);
  const canViewLabUnreleased = Boolean(auth?.permissions?.includes("lab.unreleased.view"));
  const [patient, setPatient] = useState<PatientCardPatient | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeOption[]>([]);
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(null);
  const [anamnesis, setAnamnesis] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [ciOpen, setCiOpen] = useState(false);
  const [ciCount, setCiCount] = useState(0);
  const [careTeamCount, setCareTeamCount] = useState(0);
  const [complaintCount, setComplaintCount] = useState(0);
  const [diagnosisCount, setDiagnosisCount] = useState(0);
  const [laneGate, setLaneGate] = useState<LaneGatePolicy>(NAFTA_LANE_GATE);
  const [clinicalRefreshKey, setClinicalRefreshKey] = useState(0);
  const [cardTab, setCardTab] = useState<PatientCardTab>(() => tabFromCardPanel(panel));
  const [printOpen, setPrintOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [mdmStatus, setMdmStatus] = useState<string | null>(null);
  const [courseEndsDraft, setCourseEndsDraft] = useState("");
  const [courseEndsSaving, setCourseEndsSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const locale = useLocale();
  const nationalityOptions = useMemo(
    () => countryOptions(locale, form.nationality),
    [locale, form.nationality],
  );
  const issuingCountryOptions = useMemo(
    () => countryOptions(locale, form.issuingCountry),
    [locale, form.issuingCountry],
  );

  const selectedEpisode = useMemo(
    () => episodes.find((e) => e.id === selectedEpisodeId) ?? null,
    [episodes, selectedEpisodeId],
  );

  useEffect(() => {
    if (!selectedEpisode?.stayEndsOn) {
      setCourseEndsDraft("");
      return;
    }
    setCourseEndsDraft(bakuDateKey(selectedEpisode.stayEndsOn) || "");
  }, [selectedEpisode?.id, selectedEpisode?.stayEndsOn]);

  async function saveCourseWindow() {
    if (!selectedEpisodeId || !courseEndsDraft) return;
    setCourseEndsSaving(true);
    try {
      const res = await fetch(`/api/sanatorium/episodes/${selectedEpisodeId}/course-window`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endsOn: courseEndsDraft }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("courseEndsSaveFailed"));
        return;
      }
      showSuccess(t("courseEndsSaved"));
      await loadEpisodes();
      setClinicalRefreshKey((n) => n + 1);
    } finally {
      setCourseEndsSaving(false);
    }
  }

  function originDisplay(e: EpisodeOption): string {
    if (e.courseKind === "STAFF_BENEFIT") return t("originStaff");
    if (e.courseKind === "AMBULATORY" || e.patientOrigin === "WALK_IN") {
      return t("originAmbulatory");
    }
    if (e.patientOrigin === "IN_HOUSE") return t("originInHouse");
    return e.patientOrigin;
  }

  async function retryPackageApply() {
    if (!selectedEpisodeId) return;
    const res = await fetch(`/api/sanatorium/episodes/${selectedEpisodeId}/package-apply`, {
      method: "POST",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, tc("saveFailed"));
      return;
    }
    const row = (data.data ?? data) as {
      skipped?: string;
      createdVisitCodes?: string[];
      createdLabCodes?: string[];
      skippedVisitCodes?: string[];
      skippedLabCodes?: string[];
    };
    const skipped = [
      ...(row.skippedVisitCodes ?? []),
      ...(row.skippedLabCodes ?? []),
    ];
    const created = [
      ...(row.createdVisitCodes ?? []),
      ...(row.createdLabCodes ?? []),
    ];
    if (skipped.length > 0) {
      showApiError({ error: t("packageApplyMiss", { codes: skipped.join(", ") }) });
    }
    if (created.length > 0) {
      showSuccess(skipped.length > 0 ? t("packageApplyPartial") : t("retryPackageDone"));
    } else if (skipped.length === 0) {
      showSuccess(t("retryPackageDone"));
    }
    setClinicalRefreshKey((n) => n + 1);
    await loadEpisodes();
  }

  const episodeReadOnly = selectedEpisode?.status !== "OPEN";
  const anamnesisOk = Boolean(anamnesis.trim());
  const careTeamOk = careTeamCount > 0;
  const studiesUnlocked = !laneDenied(laneGate, "procedures", {
    anamnesisText: anamnesis,
    complaintCount,
    diagnosisCount,
  });
  const labsUnlocked = !laneDenied(laneGate, "labs", {
    anamnesisText: anamnesis,
    complaintCount,
    diagnosisCount,
  });

  const sexLabel = useCallback(
    (sex: PatientSex | undefined) => {
      switch (sex) {
        case "MALE":
          return t("sexMale");
        case "FEMALE":
          return t("sexFemale");
        default:
          return t("sexUnknown");
      }
    },
    [t],
  );

  const loadEpisodes = useCallback(async () => {
    if (!patientId) return;
    const res = await fetch(`/api/patients/${patientId}/episodes`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      showApiError(data, t("episodeHistoryLoadFailed"));
      return;
    }
    const parsed = await res.json();
    const items = (parsed.data?.items ?? parsed.items ?? []) as EpisodeOption[];
    setEpisodes(items);
    setLaneGate(normalizeLaneGate(parsed.data?.laneGate ?? parsed.laneGate));
    if (items.length > 0) {
      const preferred =
        items.find((item) => item.id === initialEpisodeId) ??
        items.find((item) => item.status === "OPEN") ??
        items[0];
      setSelectedEpisodeId(preferred.id);
      setAnamnesis(preferred.anamnesisText ?? "");
    } else {
      setSelectedEpisodeId(null);
      setAnamnesis("");
    }
  }, [patientId, initialEpisodeId, t]);

  const load = useCallback(async () => {
    if (!patientId) return;
    const res = await fetch(`/api/patients/${patientId}`);
    if (!res.ok) return;
    const parsed = await res.json();
    const p = (parsed.data ?? parsed) as PatientCardPatient;
    setPatient(p);
    onPatientLoaded?.(p);
    setForm({
      firstName: p.firstName ?? "",
      middleName: p.middleName ?? "",
      lastName: p.lastName ?? "",
      fullName: p.fullName ?? "",
      phone: p.phone ?? "",
      nationality: p.nationality ?? "",
      sex: p.sex ?? "UNKNOWN",
      birthDate: birthDateToInputValue(p.birthDate),
      bloodGroup: p.bloodGroup ?? "UNKNOWN",
      emergencyContactName: p.emergencyContactName ?? "",
      emergencyContactPhone: p.emergencyContactPhone ?? "",
      finCode: "",
      passportNumber: "",
      issuingCountry: "",
    });
    await loadEpisodes();
  }, [patientId, onPatientLoaded, loadEpisodes]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setCardTab(tabFromCardPanel(panel));
  }, [panel]);

  const onCareTeamChange = useCallback((items: { id: string; practitioner?: { fullName?: string } }[]) => {
    setCareTeamCount((prev) => {
      if (prev === 0 && items.length > 0) {
        setClinicalRefreshKey((n) => n + 1);
      }
      return items.length;
    });
    if (selectedEpisodeId) onCareTeamSize?.(selectedEpisodeId, items.length);
  }, [onCareTeamSize, selectedEpisodeId]);

  function onAnamnesisSaved(payload: {
    anamnesisText: string | null;
    anamnesisByPractitioner: PractitionerAuthorRef;
    day1Program?: unknown;
  }) {
    if (!selectedEpisodeId) return;
    setAnamnesis(payload.anamnesisText ?? "");
    setEpisodes((prev) =>
      prev.map((e) =>
        e.id === selectedEpisodeId
          ? {
              ...e,
              anamnesisText: payload.anamnesisText,
              anamnesisByPractitioner: payload.anamnesisByPractitioner ?? e.anamnesisByPractitioner,
            }
          : e,
      ),
    );
    applyDay1Toast(payload.day1Program);
    setClinicalRefreshKey((n) => n + 1);
  }

  function applyDay1Toast(payload: unknown) {
    const toast = day1ProgramToast(
      payload as Parameters<typeof day1ProgramToast>[0],
    );
    if (!toast) return;
    if (toast.tone === "success") {
      showSuccess(t(toast.key));
      return;
    }
    const text =
      toast.key === "day1PackageNightsBelowMin"
        ? t(toast.key, toast.values)
        : toast.key === "day1TemplateNotFound"
          ? t(toast.key, toast.values)
          : t(toast.key);
    showApiError({ error: text }, text);
  }

  async function lookupMdm() {
    if (!form.fullName.trim()) {
      setMdmStatus(t("nameRequired"));
      return;
    }
    const res = await fetch("/api/mdm/person-lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fin: form.finCode.trim() || undefined,
        passport: form.passportNumber.trim() || undefined,
        issuingCountry: form.issuingCountry.trim() || undefined,
        fullName: form.fullName.trim(),
        phone: form.phone.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (data.globalPersonId) {
      setMdmStatus(t("mdmLinked", { id: maskPersonId(data.globalPersonId) }));
    } else {
      setMdmStatus(t("mdmNotFound"));
    }
  }

  async function mergeFinObtained() {
    if (!patient?.globalPersonId) return;
    const fin = window.prompt(t("mergeFinPrompt"));
    if (!fin?.trim()) return;
    const targetFin = fin.trim().toUpperCase();
    const lookupRes = await fetch("/api/mdm/person-lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fin: targetFin, fullName: patient.fullName }),
    });
    const lookup = await lookupRes.json();
    if (!lookup.globalPersonId) {
      showApiError({ error: t("mdmNotFound") });
      return;
    }
    const mergeRes = await fetch("/api/mdm/person-merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientRefId: patient.id,
        sourcePersonId: patient.globalPersonId,
        targetPersonId: lookup.globalPersonId,
        fin: targetFin,
        fullName: patient.fullName,
      }),
    });
    const merged = await mergeRes.json();
    if (!mergeRes.ok) {
      showApiError(merged, tc("saveFailed"));
      return;
    }
    showSuccess(t("mergeFinSuccess"));
    await load();
  }

  async function savePatient() {
    if (!patient) return;
    const res = await fetch(`/api/patients/${patient.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        middleName: form.middleName.trim() || null,
        phone: form.phone || null,
        nationality: form.nationality.trim() || null,
        sex: form.sex,
        birthDate: form.birthDate.trim() || null,
        bloodGroup: form.bloodGroup,
        emergencyContactName: form.emergencyContactName.trim() || null,
        emergencyContactPhone: form.emergencyContactPhone.trim() || null,
        finCode: form.finCode.trim() || null,
        passportNumber: form.passportNumber.trim() || null,
        issuingCountry: form.issuingCountry.trim() || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showApiError(data, tc("saveFailed"));
      return;
    }
    setEditOpen(false);
    showSuccess(tc("saved"));
    await load();
  }

  if (!patient) {
    return <p className={`p-6 text-sm ${TEXT_MUTED_CLASS}`}>{tc("loading")}</p>;
  }

  const ageLine =
    patient.ageYears != null ? t("ageYears", { age: patient.ageYears }) : t("ageUnknown");

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="mb-4 flex flex-wrap gap-2">
        {patient.globalPersonId &&
        patient.identifiersSummary?.some((i) => i.type === "PASSPORT") &&
        !patient.identifiersSummary?.some((i) => i.type === "AZ_FIN") &&
        isSuperAdmin ? (
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void mergeFinObtained()}>
            {t("finObtained")}
          </button>
        ) : null}
        {showBackLink ? (
          <Link href="/patients" className={SECONDARY_BUTTON_CLASS}>
            {t("backToList")}
          </Link>
        ) : null}
      </div>

      <div className="grid min-h-0 flex-1 gap-3 overflow-hidden lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="min-h-0 space-y-3 overflow-y-auto">
          <FieldGroupBox
            title={t("personalBox")}
            actions={
              <button
                type="button"
                className={TABLE_ROW_ICON_BTN_CLASS}
                aria-label={tc("edit")}
                onClick={() => setEditOpen(true)}
              >
                <Pencil className="h-4 w-4 text-[#2980B9]" aria-hidden />
              </button>
            }
          >
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
              <p>
                <span className="block text-[11px] font-medium text-slate-500">{t("fullName")}</span>
                <span className="font-semibold text-[#2C3E50]">{patient.fullName}</span>
              </p>
              <p>
                <span className="block text-[11px] font-medium text-slate-500">{t("refCode")}</span>
                <span className="font-semibold text-[#2C3E50]">{patient.refCode}</span>
              </p>
              <p>
                <span className="block text-[11px] font-medium text-slate-500">{t("phone")}</span>
                <span className="font-semibold text-[#2C3E50]">{identityValue(patient.phone)}</span>
              </p>
              <p>
                <span className="block text-[11px] font-medium text-slate-500">{t("nationality")}</span>
                <span className="font-semibold text-[#2C3E50]">
                  {patient.nationality ? countryLabel(patient.nationality, locale) : "—"}
                </span>
              </p>
              <p>
                <span className="block text-[11px] font-medium text-slate-500">{t("sex")}</span>
                <span className="font-semibold text-[#2C3E50]">{identityValue(sexLabel(patient.sex))}</span>
              </p>
              <p>
                <span className="block text-[11px] font-medium text-slate-500">{t("birthDate")}</span>
                <span className="font-semibold text-[#2C3E50]">
                  {birthDateToInputValue(patient.birthDate)
                    ? `${birthDateToInputValue(patient.birthDate)} (${ageLine})`
                    : "—"}
                </span>
              </p>
              <p>
                <span className="block text-[11px] font-medium text-slate-500">{t("bloodGroup")}</span>
                <span className="font-semibold text-[#2C3E50]">
                  {patient.bloodGroup && patient.bloodGroup !== "UNKNOWN"
                    ? BLOOD_LABELS[patient.bloodGroup]
                    : "—"}
                </span>
              </p>
              <p>
                <span className="block text-[11px] font-medium text-slate-500">{t("emergencyContact")}</span>
                <span className="font-semibold text-[#2C3E50]">
                  {identityValue(
                    [patient.emergencyContactName, patient.emergencyContactPhone]
                      .filter(Boolean)
                      .join(" · "),
                  )}
                </span>
              </p>
            </div>
            {isSuperAdmin ? (
              <p className="mt-2 text-[13px]">
                <span className="block text-[11px] font-medium text-slate-500">{t("mdmBadge")}</span>
                {patient.globalPersonId ? (
                  <span className={`font-semibold ${TEXT_SUCCESS_CLASS}`}>{maskPersonId(patient.globalPersonId)}</span>
                ) : (
                  <span className={`font-semibold ${TEXT_DANGER_CLASS}`}>{t("mdmMissing")}</span>
                )}
              </p>
            ) : null}
          </FieldGroupBox>
          <FieldGroupBox
            title={t("episodeBox")}
            actions={
              <div className="flex items-center gap-1">
                {selectedEpisodeId ? (
                  <button
                    type="button"
                    className={TABLE_ROW_ICON_BTN_CLASS}
                    aria-label={t("episodeHistory")}
                    title={t("episodeHistory")}
                    onClick={() => setHistoryOpen(true)}
                  >
                    <History className="h-4 w-4 text-[#2980B9]" aria-hidden />
                  </button>
                ) : null}
                {selectedEpisodeId ? (
                  <button
                    type="button"
                    className={TABLE_ROW_ICON_BTN_CLASS}
                    aria-label={t("printEpisodeSummary")}
                    title={t("printEpisodeSummary")}
                    onClick={() => setPrintOpen(true)}
                  >
                    <Printer className="h-4 w-4 text-[#2980B9]" aria-hidden />
                  </button>
                ) : null}
                {selectedEpisode?.status === "OPEN" ? (
                  <button
                    type="button"
                    className={TABLE_ROW_ICON_BTN_CLASS}
                    aria-label={t("retryPackageApply")}
                    title={t("retryPackageApply")}
                    onClick={() => void retryPackageApply()}
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${isSuperAdmin ? "text-[#E74C3C]" : "text-[#2980B9]"}`}
                      aria-hidden
                    />
                  </button>
                ) : null}
              </div>
            }
          >
            {selectedEpisode ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                <p>
                  <span className="block text-[11px] font-medium text-slate-500">{t("packageProgram")}</span>
                  <span className="font-semibold text-[#2C3E50]">{selectedEpisode.programCode ?? "—"}</span>
                </p>
                <p>
                  <span className="block text-[11px] font-medium text-slate-500">{t("packageRoom")}</span>
                  <span className="font-semibold text-[#2C3E50]">{selectedEpisode.roomNumber ?? "—"}</span>
                </p>
                <p>
                  <span className="block text-[11px] font-medium text-slate-500">{t("stayCheckIn")}</span>
                  <span className="font-semibold text-[#2C3E50]">{formatStayDate(selectedEpisode.stayStartsOn)}</span>
                </p>
                <p>
                  {selectedEpisode.courseWindowEditable && !episodeReadOnly ? null : (
                    <span className="block text-[11px] font-medium text-slate-500">
                      {selectedEpisode.courseWindowEditable ? t("courseEndsOn") : t("stayCheckOut")}
                    </span>
                  )}
                  {selectedEpisode.courseWindowEditable && !episodeReadOnly ? (
                    <span className="mt-1 flex flex-wrap items-end gap-2">
                      <DatePicker
                        label={t("courseEndsOn")}
                        value={courseEndsDraft}
                        onChange={(ymd) => setCourseEndsDraft(ymd)}
                        placeholder={tc("datePlaceholder")}
                        openCalendarLabel={tc("openCalendar")}
                      />
                      <button
                        type="button"
                        className={SECONDARY_BUTTON_CLASS}
                        disabled={
                          courseEndsSaving ||
                          !courseEndsDraft ||
                          courseEndsDraft === (bakuDateKey(selectedEpisode.stayEndsOn ?? "") || "")
                        }
                        onClick={() => void saveCourseWindow()}
                      >
                        {t("courseEndsSave")}
                      </button>
                    </span>
                  ) : (
                    <span className="font-semibold text-[#2C3E50]">
                      {formatStayDate(selectedEpisode.stayEndsOn)}
                    </span>
                  )}
                </p>
                <p>
                  <span className="block text-[11px] font-medium text-slate-500">{t("stayNights")}</span>
                  <span className="font-semibold text-[#2C3E50]">{selectedEpisode.stayNights ?? "—"}</span>
                </p>
                <p>
                  <span className="block text-[11px] font-medium text-slate-500">{t("packageOrigin")}</span>
                  <span className="font-semibold text-[#2C3E50]">{originDisplay(selectedEpisode)}</span>
                </p>
              </div>
            ) : (
              <p className={`text-sm ${TEXT_MUTED_CLASS}`}>—</p>
            )}
          </FieldGroupBox>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className={`${TAB_STRIP_CLASS} items-center`} role="tablist">
            {CARD_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={cardTab === tab}
                className={cardTab === tab ? TAB_ITEM_ACTIVE_CLASS : TAB_ITEM_CLASS}
                onClick={() => setCardTab(tab)}
              >
                {t(
                  tab === "doctor"
                    ? "cardTabDoctor"
                    : tab === "diagnostics"
                      ? "cardTabDiagnostics"
                      : tab === "plan"
                        ? "cardTabPlan"
                        : "cardTabPackage",
                )}
              </button>
            ))}
            <div id="episode-card-tab-actions" className="ml-auto flex items-center gap-2 pb-1" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">

        {selectedEpisode ? (
          <div className={cardTab === "doctor" ? "space-y-2" : "hidden"}>
            {selectedEpisode.autoPaidLabMisses ? (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                {t("autoPaidLabMiss", { codes: selectedEpisode.autoPaidLabMisses })}
              </p>
            ) : null}
            {selectedEpisode.packageApplyMisses ? (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                {t("packageApplyMiss", { codes: selectedEpisode.packageApplyMisses })}
              </p>
            ) : null}
            <PatientCardCareTeam
              episodeId={selectedEpisode.id}
              readOnly={episodeReadOnly}
              onTeamChange={onCareTeamChange}
            />
          </div>
        ) : null}

        {selectedEpisode && (careTeamOk || episodeReadOnly) ? (
          <div className={cardTab === "doctor" ? "space-y-4" : "hidden"}>
            <PatientCardAnamnesis
              episodeId={selectedEpisode.id}
              readOnly={episodeReadOnly}
              initialText={selectedEpisode.anamnesisText}
              initialAuthor={selectedEpisode.anamnesisByPractitioner ?? null}
              onSaved={onAnamnesisSaved}
            />

            <FieldGroupBox
              title={t("contraindicationsTitle")}
              badge={ciCount > 0 ? ciCount : undefined}
              className="bg-amber-50"
              actions={
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  aria-expanded={ciOpen}
                  onClick={() => setCiOpen((open) => !open)}
                >
                  {ciOpen ? t("contraindicationsCollapse") : t("contraindicationsExpand")}
                </button>
              }
            >
              <PatientContraindicationsPanel
                patientRefId={patient.id}
                episodeId={selectedEpisodeId}
                readOnly={episodeReadOnly}
                expanded={ciOpen}
                onCountChange={setCiCount}
              />
            </FieldGroupBox>

            <PatientCardComplaints
              patientRefId={patient.id}
              episodeId={selectedEpisodeId}
              readOnly={episodeReadOnly}
              onChanged={() => setClinicalRefreshKey((n) => n + 1)}
              onCountChange={setComplaintCount}
              onDay1Program={applyDay1Toast}
            />

            <PatientCardDiagnoses
              patientRefId={patient.id}
              episodeId={selectedEpisodeId}
              readOnly={episodeReadOnly}
              onCountChange={setDiagnosisCount}
              onDay1Program={(day1) => {
                applyDay1Toast(day1);
                setClinicalRefreshKey((n) => n + 1);
              }}
            />
          </div>
        ) : null}

        {cardTab === "doctor" && selectedEpisode && !careTeamOk && !episodeReadOnly ? (
          <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{t("careTeamGateHint")}</p>
        ) : null}

        {selectedEpisode &&
        (cardTab === "diagnostics" || cardTab === "plan" || cardTab === "package") ? (
          <div className="space-y-4">
            <PatientCardClinicalSections
              patientRefId={patient.id}
              episodeId={selectedEpisodeId}
              patientOrigin={selectedEpisode.patientOrigin}
              readOnly={episodeReadOnly}
              studiesUnlocked={studiesUnlocked}
              labsUnlocked={labsUnlocked}
              refreshKey={clinicalRefreshKey}
              section={cardTab}
              episodeClosed={selectedEpisode.status === "CLOSED"}
            />
            {cardTab === "diagnostics" && canViewLabUnreleased ? (
              <PatientCardLabUnreleased patientId={patientId} />
            ) : null}
          </div>
        ) : null}
          </div>
        </div>
      </div>

      <ModalShell open={editOpen} title={t("editPatient")} onClose={() => setEditOpen(false)}>
        <div className="space-y-4">
          <p className={`text-xs ${TEXT_MUTED_CLASS}`}>{t("demographicsHint")}</p>
          <FieldRow cols={3}>
            <Field
              label={t("firstName")}
              preset="shortText"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              required
            />
            <Field
              label={t("lastName")}
              preset="shortText"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              required
            />
            <Field
              label={t("middleName")}
              preset="shortText"
              value={form.middleName}
              onChange={(e) => setForm({ ...form, middleName: e.target.value })}
            />
          </FieldRow>
          <FieldRow cols={2}>
            <Field
              label={t("phone")}
              preset="phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <CatalogField
              kind="SEARCHABLE"
              label={t("nationality")}
              value={form.nationality}
              onChange={(v) =>
                setForm({ ...form, nationality: String(v ?? "").toUpperCase() })
              }
              options={nationalityOptions}
              emptyLabel={t("sexUnknown")}
            />
          </FieldRow>
          <FieldRow cols={2}>
            <FieldSelect
              label={t("sex")}
              preset="shortText"
              value={form.sex}
              onChange={(e) => setForm({ ...form, sex: e.target.value as PatientSex })}
            >
              <option value="UNKNOWN">{t("sexUnknown")}</option>
              <option value="MALE">{t("sexMale")}</option>
              <option value="FEMALE">{t("sexFemale")}</option>
            </FieldSelect>
            <DatePicker
              label={t("birthDate")}
              value={form.birthDate}
              onChange={(isoDate) => setForm({ ...form, birthDate: isoDate })}
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
            />
          </FieldRow>
          <FieldSelect
            label={t("bloodGroup")}
            preset="shortText"
            value={form.bloodGroup}
            onChange={(e) => setForm({ ...form, bloodGroup: e.target.value as PatientBloodGroup })}
          >
            <option value="UNKNOWN">{t("sexUnknown")}</option>
            {(Object.keys(BLOOD_LABELS) as PatientBloodGroup[])
              .filter((k) => k !== "UNKNOWN")
              .map((k) => (
                <option key={k} value={k}>
                  {BLOOD_LABELS[k]}
                </option>
              ))}
          </FieldSelect>
          <FieldRow cols={2}>
            <Field
              label={t("emergencyContactName")}
              preset="shortText"
              value={form.emergencyContactName}
              onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
            />
            <Field
              label={t("emergencyContactPhone")}
              preset="phone"
              value={form.emergencyContactPhone}
              onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
            />
          </FieldRow>
          {isSuperAdmin ? (
            <>
              <FieldRow cols={2} className="items-end">
                <Field
                  label={t("finCode")}
                  preset="fin"
                  value={form.finCode}
                  onChange={(e) => setForm({ ...form, finCode: e.target.value.toUpperCase() })}
                />
                <button
                  type="button"
                  className={`${SECONDARY_BUTTON_CLASS} self-end`}
                  onClick={() => void lookupMdm()}
                >
                  {t("mdmLookup")}
                </button>
              </FieldRow>
              {mdmStatus ? <p className={`text-xs ${TEXT_MUTED_CLASS}`}>{mdmStatus}</p> : null}
              <FieldRow cols={2}>
                <Field
                  label={t("passportNumber")}
                  preset="code"
                  value={form.passportNumber}
                  onChange={(e) => setForm({ ...form, passportNumber: e.target.value })}
                />
                {form.passportNumber.trim() ? (
                  <CatalogField
                    kind="SEARCHABLE"
                    label={t("issuingCountryPassport")}
                    value={form.issuingCountry}
                    onChange={(v) =>
                      setForm({ ...form, issuingCountry: String(v ?? "").toUpperCase() })
                    }
                    options={issuingCountryOptions}
                    emptyLabel={t("sexUnknown")}
                  />
                ) : (
                  <div />
                )}
              </FieldRow>
            </>
          ) : (
            <Field
              label={t("finCode")}
              preset="fin"
              value={form.finCode}
              onChange={(e) => setForm({ ...form, finCode: e.target.value.toUpperCase() })}
            />
          )}
        </div>
        <ModalFooter
          onCancel={() => setEditOpen(false)}
          onSubmit={() => void savePatient()}
          submitLabel={tc("save")}
        />
      </ModalShell>
      <PrintLanguageDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={t("printEpisodeSummary")}
        href={
          selectedEpisodeId
            ? `/print/episode/${patientId}?episode=${encodeURIComponent(selectedEpisodeId)}`
            : null
        }
      />
      {selectedEpisodeId ? (
        <EpisodeJournalPanel
          episodeId={selectedEpisodeId}
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          showProcedureTab={isSuperAdmin}
        />
      ) : null}
    </div>
  );
}

export { maskPersonId, BLOOD_LABELS };
