"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { History, Maximize2, Minimize2, X } from "lucide-react";
import { OccupiedRoomFilter } from "@/components/sanatorium/OccupiedRoomFilter";
import {
  APP_SHELL_CLASS,
  CARD_CONTAINER_CLASS,
  DatePicker,
  EraListFilterBar,
  FIELD_SECTION_CLASS,
  Field,
  FieldSelect,
  ModalFooter,
  ModalShell,
  PageHeader,
  TABLE_ROW_ICON_BTN_CLASS,
  ViewportOverlay,
  DANGER_BUTTON_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  SUCCESS_BUTTON_CLASS,
  SUBSECTION_SURFACE_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { useClinicAuth } from "@/hooks/useClinicAuth";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  ResourceDayMatrix,
  cabinLabel,
  type OpenAttendanceLane,
  type Slot,
  type ResourceRow,
  type TimeHorizon,
} from "@/components/sanatorium/ResourceDayMatrix";
import { ProcedureOrderTracePanel } from "@/components/sanatorium/ProcedureOrderTracePanel";
import { bakuDateTimeDisplay, bakuTimeLabel } from "@/lib/baku-day";
import { localizeSlotDecision } from "@/lib/slot-decision-ui";
import { formatCheckInBusyMessage } from "@/lib/check-in-busy-ui";

function bakuYmd(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

type OrderCard = {
  id: string;
  patientName: string;
  patientRefId: string;
  patientRefCode: string;
  roomNumber: string | null;
  procedureName: string;
  procedureCode: string;
  status: string;
  schedulingMode?: string;
  scheduledAt: string;
  endsAt: string | null;
  durationMinutes: number;
  cabinName: string | null;
  cabinCode: string | null;
  staffName: string | null;
  inPackage: boolean;
  amountNet: number;
  quotaIndex: number | null;
  quotaTotal: number | null;
  checkInOpen?: boolean;
  checkInDeadline?: string;
  receptionProcedureCheckIn?: boolean;
};

function slotMoveError(
  data: { error?: string; code?: string },
  t: (key: string) => string,
) {
  return localizeSlotDecision(data, t);
}

export default function SanatoriumResourcesPage() {
  const { auth } = useClinicAuth();
  const t = useTranslations("sanatoriumResources");
  const tSettings = useTranslations("adminSettings");
  const tTrace = useTranslations("procedureTrace");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [date, setDate] = useState(() => bakuYmd());
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [resourceFilter, setResourceFilter] = useState("");
  const [patientFilter, setPatientFilter] = useState("");
  const [roomFilter, setRoomFilter] = useState("");
  const [timeHorizon, setTimeHorizon] = useState<TimeHorizon>("full");
  const [dragOrderId, setDragOrderId] = useState<string | null>(null);
  const [placing, setPlacing] = useState<{
    id: string;
    patientName?: string;
    procedureName?: string;
  } | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [detailSlot, setDetailSlot] = useState<Slot | null>(null);
  const [orderCard, setOrderCard] = useState<OrderCard | null>(null);
  const [traceOrderId, setTraceOrderId] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [dayClosed, setDayClosed] = useState(false);
  const [openLanes, setOpenLanes] = useState<OpenAttendanceLane[]>([]);
  const [checkInBusy, setCheckInBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/sanatorium/resources/calendar?date=${encodeURIComponent(date)}&locale=${encodeURIComponent(locale)}`,
    );
    const data = await res.json();
    const payload = data.data ?? data;
    setDayClosed(payload.closed === true);
    setResources(payload.resources ?? []);
    const bands = payload.openAttendance?.bands;
    setOpenLanes(Array.isArray(bands) ? bands : []);
  }, [date, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!detailSlot?.procedureOrderId) {
      setOrderCard(null);
      return;
    }
    let cancelled = false;
    void fetch(`/api/procedures/${detailSlot.procedureOrderId}`)
      .then(async (res) => (res.ok ? res.json() : null))
      .then((raw) => {
        if (cancelled || !raw) return;
        setOrderCard((raw.data ?? raw) as OrderCard);
      })
      .catch(() => {
        if (!cancelled) setOrderCard(null);
      });
    return () => {
      cancelled = true;
    };
  }, [detailSlot?.procedureOrderId]);

  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlacing(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [placing]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !placing) setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [fullscreen, placing]);

  async function dropOnSlot(resourceId: string, slotTime: string) {
    if (!dragOrderId) return;
    const scheduledAt = new Date(slotTime).toISOString();
    const res = await fetch(`/api/procedures/${dragOrderId}/reschedule`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scheduledAt, resourceId }),
    });
    const data = await res.json();
    setDragOrderId(null);
    if (!res.ok) {
      showApiError(slotMoveError(data, t), t("moveFailed"));
      return;
    }
    showSuccess(t("moved"));
    await load();
  }

  function beginPlace(slot: Slot) {
    if (!slot.procedureOrderId) return;
    setDetailSlot(null);
    setPlacing({
      id: slot.procedureOrderId,
      patientName: slot.patientName,
      procedureName: slot.procedureName ?? slot.procedureCode,
    });
  }

  async function confirmMove(startsAt: string, resourceId: string) {
    if (!placing) return;
    const res = await fetch(`/api/procedures/${placing.id}/reschedule`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scheduledAt: startsAt, resourceId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showApiError(slotMoveError(data, t), t("moveFailed"));
      return;
    }
    setPlacing(null);
    showSuccess(t("moved"));
    await load();
  }

  async function checkInFromMatrix() {
    if (!detailSlot?.procedureOrderId || checkInBusy) return;
    const staffLabel = (orderCard?.staffName ?? detailSlot.staffName)?.trim();
    if (!staffLabel) {
      const ok =
        typeof window !== "undefined"
          ? window.confirm(t("checkInNoStaffConfirm"))
          : true;
      if (!ok) return;
    }
    setCheckInBusy(true);
    try {
      const res = await fetch(`/api/procedures/${detailSlot.procedureOrderId}/check-in`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "matrix" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const busyMsg = formatCheckInBusyMessage(data, t);
        showApiError(busyMsg ? { ...data, error: busyMsg } : data, t("checkInFailed"));
        return;
      }
      showSuccess(t("checkInOk"));
      setDetailSlot(null);
      await load();
    } finally {
      setCheckInBusy(false);
    }
  }

  /** Platform SA: fact = plan window (no check-in day window / no rebase to now). */
  async function adminPlanCheckInFromMatrix() {
    if (!detailSlot?.procedureOrderId || checkInBusy) return;
    if (auth?.isPlatformSuperAdmin !== true) return;
    const staffLabel = (orderCard?.staffName ?? detailSlot.staffName)?.trim();
    if (!staffLabel) {
      const ok =
        typeof window !== "undefined"
          ? window.confirm(t("checkInNoStaffConfirm"))
          : true;
      if (!ok) return;
    }
    const confirmed =
      typeof window !== "undefined" ? window.confirm(t("adminPlanCheckInConfirm")) : true;
    if (!confirmed) return;
    setCheckInBusy(true);
    try {
      const res = await fetch(
        `/api/procedures/${detailSlot.procedureOrderId}/admin-plan-check-in`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const busyMsg = formatCheckInBusyMessage(data, t);
        const cabinMsg =
          data?.code === "CABIN_REQUIRED" ? t("adminPlanCheckInCabinRequired") : null;
        showApiError(
          cabinMsg
            ? { ...data, error: cabinMsg }
            : busyMsg
              ? { ...data, error: busyMsg }
              : data,
          t("adminPlanCheckInFailed"),
        );
        return;
      }
      showSuccess(
        data?.status === "COMPLETED" ? t("adminPlanCheckInCompleted") : t("adminPlanCheckInOk"),
      );
      setDetailSlot(null);
      await load();
    } finally {
      setCheckInBusy(false);
    }
  }

  async function adminNoShowFromMatrix() {
    if (!detailSlot?.procedureOrderId || checkInBusy) return;
    if (auth?.isPlatformSuperAdmin !== true) return;
    const confirmed =
      typeof window !== "undefined" ? window.confirm(t("adminNoShowConfirm")) : true;
    if (!confirmed) return;
    setCheckInBusy(true);
    try {
      const res = await fetch(`/api/procedures/${detailSlot.procedureOrderId}/admin-no-show`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const cabinMsg =
          data?.code === "CABIN_REQUIRED" ? t("adminNoShowCabinRequired") : null;
        showApiError(cabinMsg ? { ...data, error: cabinMsg } : data, t("adminNoShowFailed"));
        return;
      }
      showSuccess(t("adminNoShowOk"));
      setDetailSlot(null);
      await load();
    } finally {
      setCheckInBusy(false);
    }
  }

  async function adminRestoreFromMatrix() {
    if (!detailSlot?.procedureOrderId || checkInBusy) return;
    if (auth?.isPlatformSuperAdmin !== true) return;
    const confirmed =
      typeof window !== "undefined" ? window.confirm(t("adminRestoreConfirm")) : true;
    if (!confirmed) return;
    setCheckInBusy(true);
    try {
      const res = await fetch(`/api/procedures/${detailSlot.procedureOrderId}/admin-restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const busyMsg = formatCheckInBusyMessage(data, t);
        showApiError(busyMsg ? { ...data, error: busyMsg } : data, t("adminRestoreFailed"));
        return;
      }
      showSuccess(
        data?.folioPenaltyLeft ? t("adminRestoreOkPenaltyLeft") : t("adminRestoreOk"),
      );
      setDetailSlot(null);
      await load();
    } finally {
      setCheckInBusy(false);
    }
  }

  /** Stub — money path (virtual folio / settlement) not wired yet. */
  function adminPayStubFromMatrix() {
    if (auth?.isPlatformSuperAdmin !== true) return;
    const confirmed =
      typeof window !== "undefined" ? window.confirm(t("adminPayConfirm")) : true;
    if (!confirmed) return;
    showApiError({ error: t("adminPayNotWired") }, t("adminPayFailed"));
  }

  async function adminPastAttendFromMatrix(outcome: "WAS" | "WAS_NOT") {
    if (!detailSlot?.procedureOrderId || checkInBusy) return;
    if (auth?.isPlatformSuperAdmin !== true) return;
    const confirmed =
      typeof window !== "undefined"
        ? window.confirm(outcome === "WAS" ? t("adminWasConfirm") : t("adminWasNotConfirm"))
        : true;
    if (!confirmed) return;
    setCheckInBusy(true);
    try {
      const res = await fetch(`/api/procedures/${detailSlot.procedureOrderId}/admin-past-attend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const busyMsg = formatCheckInBusyMessage(data, t);
        showApiError(busyMsg ? { ...data, error: busyMsg } : data, t("adminPastAttendFailed"));
        return;
      }
      showSuccess(outcome === "WAS" ? t("adminWasOk") : t("adminWasNotOk"));
      setDetailSlot(null);
      await load();
    } finally {
      setCheckInBusy(false);
    }
  }

  async function confirmCancel() {
    if (!cancelId) return;
    const res = await fetch(`/api/procedures/${cancelId}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "reception_matrix" }),
    });
    const data = await res.json();
    setCancelId(null);
    if (!res.ok) {
      showApiError(data, t("cancelFailed"));
      return;
    }
    showSuccess(t("cancelled"));
    await load();
  }

  const filters = (
    <EraListFilterBar
      actionsExtra={
        <div className="flex flex-wrap gap-2">
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void load()}>
            {t("refresh")}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            onClick={() => setFullscreen((v) => !v)}
          >
            {fullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" aria-hidden />
                {t("exitFullscreen")}
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                {t("enterFullscreen")}
              </>
            )}
          </button>
        </div>
      }
    >
      <Field
        label={t("filterLookup")}
        preset="shortText"
        value={resourceFilter}
        onChange={(e) => {
          setResourceFilter(e.target.value);
          setPatientFilter(e.target.value);
        }}
        placeholder={t("filterLookupPlaceholder")}
      />
      <DatePicker
        label={t("date")}
        value={date}
        onChange={setDate}
        placeholder={tc("datePlaceholder")}
        openCalendarLabel={tc("openCalendar")}
      />
      <OccupiedRoomFilter
        label={t("filterRoom")}
        value={roomFilter}
        onChange={setRoomFilter}
        allLabel={tc("all")}
      />
      <FieldSelect
        label={t("filterHorizon")}
        preset="select"
        value={timeHorizon}
        onChange={(e) => setTimeHorizon(e.target.value as TimeHorizon)}
      >
        <option value="full">{t("horizonFull")}</option>
        <option value="rest">{t("horizonRest")}</option>
        <option value="+1h">{t("horizon1h")}</option>
        <option value="+3h">{t("horizon3h")}</option>
      </FieldSelect>
    </EraListFilterBar>
  );

  const matrix = (
    <>
    <ResourceDayMatrix
      date={date}
      resources={resources}
      openLanes={openLanes}
      resourceFilter={resourceFilter}
      patientFilter={patientFilter}
      roomFilter={roomFilter}
      timeHorizon={timeHorizon}
      labels={{
        free: t("free"),
        empty: t("empty"),
        staff: t("staff"),
        now: t("now"),
        dragHint: t("dragHint"),
        legendFree: t("legendFree"),
        legendScheduled: t("legendScheduled"),
        legendCompleted: t("legendCompleted"),
        legendBlocked: t("legendBlocked"),
        legendCabinRest: t("legendCabinRest"),
        legendLunch: t("legendLunch"),
        legendOutside: t("legendOutside"),
        legendOpenQueue: t("legendOpenQueue"),
        openQueueBefore: (lane) =>
          t("openQueueHalf", {
            half: t("openQueueBefore"),
            arrived: lane.arrivedBeforeLunch,
            inCabin: lane.inCabin,
            waiting: lane.waiting,
            capacity: lane.capacity,
            name: lane.procedureName,
          }),
        openQueueAfter: (lane) =>
          t("openQueueHalf", {
            half: t("openQueueAfter"),
            arrived: lane.arrivedAfterLunch,
            inCabin: lane.inCabin,
            waiting: lane.waiting,
            capacity: lane.capacity,
            name: lane.procedureName,
          }),
        openQueueMark: (lane, which) =>
          t("openQueueMark", {
            name: lane.procedureName,
            waiting: lane.waiting,
            half: t(which === "morning" ? "openQueueBefore" : "openQueueAfter"),
          }),
        statusLabel: (status) => procedureStatusLabel(t, status),
      }}
      onDragStart={setDragOrderId}
      onDropFree={(resourceId, slotTimeIso) => {
        if (placing) {
          void confirmMove(slotTimeIso, resourceId);
          return;
        }
        void dropOnSlot(resourceId, slotTimeIso);
      }}
      onFreeClick={
        placing
          ? (resourceId, slotTimeIso) => {
              void confirmMove(slotTimeIso, resourceId);
            }
          : undefined
      }
      onSelect={(slot) => {
        if (placing) return;
        setDetailSlot(slot);
      }}
    />
    </>
  );

  const placingBar = placing ? (
    <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-[13px] font-medium">
          {t("placingHint", {
            patient: placing.patientName ?? "—",
            procedure: placing.procedureName ?? "—",
          })}
        </p>
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setPlacing(null)}>
          {t("placingCancel")}
        </button>
      </div>
    </div>
  ) : null;

  const closedHint = dayClosed ? (
    <p className={`mb-3 text-sm ${SUBSECTION_SURFACE_CLASS}`}>{t("closedDayHint")}</p>
  ) : null;

  return (
    <>
      {!fullscreen ? (
        <>
          <PageHeader
            title={t("title")}
            subtitle={t("subtitle")}
            actions={
              auth?.isPlatformSuperAdmin ? <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                onClick={() => {
                  void fetch("/api/admin/schedule-recalc", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ apply: false }),
                  })
                    .then((res) => res.json())
                    .then((data) => {
                      if (!data || data.error) {
                        showApiError(data, t("title"));
                        return;
                      }
                      const count = (data.data?.moves ?? data.moves ?? []).length;
                      if (count === 0) {
                        showSuccess(tSettings("recalcScheduleDone", { count }));
                        return;
                      }
                      if (!window.confirm(tSettings("recalcScheduleDone", { count }))) return;
                      void fetch("/api/admin/schedule-recalc", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ apply: true }),
                      }).then(() => showSuccess(tSettings("recalcScheduleDone", { count })));
                    });
                }}
              >
                {tSettings("recalcSchedule")}
              </button> : null
            }
          />
          {closedHint}
          {placingBar}
          {filters}
          <div className={`${CARD_CONTAINER_CLASS} space-y-4 p-4`}>{matrix}</div>
        </>
      ) : (
        <ViewportOverlay
          className={`fixed inset-0 z-[180] flex flex-col ${APP_SHELL_CLASS}`}
          label={t("fullscreenTitle")}
        >
          <div
            className={`flex shrink-0 items-center justify-between gap-3 rounded-none border-x-0 border-t-0 bg-white px-4 py-3 sm:px-6 ${FIELD_SECTION_CLASS}`}
          >
            <div className="min-w-0">
              <h2 className="m-0 truncate text-lg font-semibold">{t("fullscreenTitle")}</h2>
              <p className={`m-0 truncate text-[13px] ${TEXT_MUTED_CLASS}`}>{date}</p>
            </div>
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              onClick={() => setFullscreen(false)}
              aria-label={t("exitFullscreen")}
            >
              <X className="h-4 w-4" aria-hidden />
              {t("exitFullscreen")}
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-4 py-3 sm:px-6">
            {closedHint}
            {placingBar}
            {filters}
            <div className={`${CARD_CONTAINER_CLASS} space-y-4 p-4`}>{matrix}</div>
          </div>
        </ViewportOverlay>
      )}

      <ModalShell
        open={Boolean(detailSlot)}
        title={orderCard?.patientName ?? detailSlot?.patientName ?? t("detailsTitle")}
        onClose={() => setDetailSlot(null)}
        closeLabel={tc("close")}
        headerActions={
          auth?.isPlatformSuperAdmin &&
          (orderCard?.id || detailSlot?.procedureOrderId) ? (
            <button
              type="button"
              className={TABLE_ROW_ICON_BTN_CLASS}
              aria-label={tTrace("openTrace")}
              title={tTrace("openTrace")}
              onClick={() =>
                setTraceOrderId(orderCard?.id ?? detailSlot?.procedureOrderId ?? null)
              }
            >
              <History className="h-4 w-4 text-[#2980B9]" aria-hidden />
            </button>
          ) : null
        }
        footer={
          detailSlot ? (
            <div className="flex w-full flex-col gap-2">
              {(() => {
                const status = orderCard?.status ?? detailSlot.status;
                const canMoveOrCancel =
                  status === "SCHEDULED" || status === "PENDING_PAY";
                const hasNurseCheckIn =
                  auth?.isPlatformSuperAdmin === true ||
                  (auth?.permissions ?? []).includes(
                    CLINIC_PERMISSION.API_PROCEDURES_CHECK_IN,
                  );
                // Setting gates reception; nurse/doctor check-in perm still sees the button.
                const canOfferCheckIn =
                  hasNurseCheckIn || orderCard?.receptionProcedureCheckIn !== false;
                const isSa = auth?.isPlatformSuperAdmin === true;
                const hasCabin =
                  orderCard != null
                    ? Boolean(orderCard.cabinName?.trim() || orderCard.cabinCode?.trim())
                    : true;
                const schedulingMode =
                  orderCard?.schedulingMode ?? detailSlot.schedulingMode ?? "FIXED";
                const isOpenBucket = schedulingMode === "OPEN";
                const showSaRow =
                  isSa &&
                  (status === "SCHEDULED" ||
                    status === "PENDING_PAY" ||
                    status === "CHECKED_IN" ||
                    status === "NO_SHOW");
                return (
                  <>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {canMoveOrCancel ? (
                        <>
                          <button
                            type="button"
                            className={`${DANGER_BUTTON_CLASS} !bg-white !text-[#E74C3C] !shadow-none border border-[#E74C3C] hover:!bg-[#E74C3C]/10`}
                            onClick={() => {
                              if (!detailSlot.procedureOrderId) return;
                              setCancelId(detailSlot.procedureOrderId);
                              setDetailSlot(null);
                            }}
                          >
                            {t("cancel")}
                          </button>
                          <button
                            type="button"
                            className={SECONDARY_BUTTON_CLASS}
                            onClick={() => beginPlace(detailSlot)}
                          >
                            {t("move")}
                          </button>
                        </>
                      ) : null}
                      {status === "PENDING_PAY" && canOfferCheckIn ? (
                        <button
                          type="button"
                          className={DANGER_BUTTON_CLASS}
                          disabled
                          title={t("unpaidBlock")}
                        >
                          {t("unpaidBlock")}
                        </button>
                      ) : null}
                      {status === "SCHEDULED" && canOfferCheckIn ? (
                        <button
                          type="button"
                          className={PRIMARY_BUTTON_CLASS}
                          disabled={orderCard?.checkInOpen !== true || checkInBusy}
                          title={
                            orderCard?.checkInOpen === true
                              ? undefined
                              : t("checkInClosed")
                          }
                          onClick={() => void checkInFromMatrix()}
                        >
                          {t("checkIn")}
                        </button>
                      ) : null}
                    </div>
                    {showSaRow ? (
                      <div
                        className="flex flex-wrap items-center justify-end gap-2 border-t border-[color:var(--era-border,#d0d7de)] pt-2"
                        aria-label={t("adminActionsRow")}
                      >
                        {status === "SCHEDULED" && !isOpenBucket ? (
                          <button
                            type="button"
                            className={SUCCESS_BUTTON_CLASS}
                            disabled={checkInBusy || !hasCabin}
                            title={
                              !hasCabin
                                ? t("adminPlanCheckInCabinRequired")
                                : t("adminPlanCheckInHint")
                            }
                            onClick={() => void adminPlanCheckInFromMatrix()}
                          >
                            {t("adminPlanCheckIn")}
                          </button>
                        ) : null}
                        {status === "SCHEDULED" && !isOpenBucket ? (
                          <button
                            type="button"
                            className={`${SECONDARY_BUTTON_CLASS} !bg-[#D68910] !text-white !border-[#D68910] hover:!bg-[#B9770E]`}
                            disabled={checkInBusy || !hasCabin}
                            title={
                              !hasCabin
                                ? t("adminNoShowCabinRequired")
                                : t("adminNoShowHint")
                            }
                            onClick={() => void adminNoShowFromMatrix()}
                          >
                            {t("adminNoShow")}
                          </button>
                        ) : null}
                        {status === "SCHEDULED" &&
                        isOpenBucket &&
                        orderCard?.checkInOpen !== true ? (
                          <>
                            <button
                              type="button"
                              className={SUCCESS_BUTTON_CLASS}
                              disabled={checkInBusy}
                              title={t("adminWasHint")}
                              onClick={() => void adminPastAttendFromMatrix("WAS")}
                            >
                              {t("adminWas")}
                            </button>
                            <button
                              type="button"
                              className={`${SECONDARY_BUTTON_CLASS} !bg-[#D68910] !text-white !border-[#D68910] hover:!bg-[#B9770E]`}
                              disabled={checkInBusy}
                              title={t("adminWasNotHint")}
                              onClick={() => void adminPastAttendFromMatrix("WAS_NOT")}
                            >
                              {t("adminWasNot")}
                            </button>
                          </>
                        ) : null}
                        {status === "PENDING_PAY" ? (
                          <button
                            type="button"
                            className={`${SECONDARY_BUTTON_CLASS} !bg-[#6C3483] !text-white !border-[#6C3483] hover:!bg-[#5B2C6F]`}
                            title={t("adminPayHint")}
                            onClick={() => adminPayStubFromMatrix()}
                          >
                            {t("adminPay")}
                          </button>
                        ) : null}
                        {status === "CHECKED_IN" || status === "NO_SHOW" ? (
                          <button
                            type="button"
                            className={`${SECONDARY_BUTTON_CLASS} !bg-[#566573] !text-white !border-[#566573] hover:!bg-[#455A64]`}
                            disabled={checkInBusy}
                            title={t("adminRestoreHint")}
                            onClick={() => void adminRestoreFromMatrix()}
                          >
                            {t("adminRestore")}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                );
              })()}
            </div>
          ) : null
        }
      >
        {detailSlot ? (
          <ProcedureCardBody
            card={orderCard}
            slot={detailSlot}
            statusLabel={(status) => procedureStatusLabel(t, status)}
            labels={{
              room: t("detailRoom"),
              procedure: t("detailProcedure"),
              time: t("detailTime"),
              cabin: t("detailCabin"),
              staff: t("staff"),
              staffMissing: t("staffMissing"),
              staffMissingHint: t("staffMissingHint"),
              status: t("detailStatus"),
              package: t("detailPackage"),
              paid: t("detailPaid"),
              quota: t("detailQuota"),
              minutes: t("minutesShort"),
            }}
          />
        ) : null}
      </ModalShell>

      <ModalShell open={Boolean(cancelId)} title={t("cancel")} onClose={() => setCancelId(null)}>
        <p className="text-[13px]">{t("cancelConfirm")}</p>
        <ModalFooter
          onCancel={() => setCancelId(null)}
          onSubmit={() => void confirmCancel()}
          submitLabel={t("cancel")}
        />
      </ModalShell>

      <ProcedureOrderTracePanel
        open={Boolean(traceOrderId)}
        orderId={traceOrderId}
        onClose={() => setTraceOrderId(null)}
      />
    </>
  );
}

function procedureStatusLabel(
  t: {
    (key: "orderStatus.SCHEDULED"): string;
    (key: "orderStatus.CHECKED_IN"): string;
    (key: "orderStatus.COMPLETED"): string;
    (key: "orderStatus.CANCELLED"): string;
    (key: "orderStatus.NO_SHOW"): string;
    (key: "orderStatus.PROPOSED"): string;
    (key: "orderStatus.PENDING_PAY"): string;
  },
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

function ProcedureCardBody({
  card,
  slot,
  statusLabel,
  labels,
}: {
  card: OrderCard | null;
  slot: Slot;
  statusLabel: (status: string | null | undefined) => string;
  labels: {
    room: string;
    procedure: string;
    time: string;
    cabin: string;
    staff: string;
    staffMissing: string;
    staffMissingHint: string;
    status: string;
    package: string;
    paid: string;
    quota: string;
    minutes: string;
  };
}) {
  const name = card?.procedureName ?? slot.procedureName ?? slot.procedureCode ?? "—";
  const code = card?.procedureCode ?? slot.procedureCode;
  const when = card?.scheduledAt ?? slot.time;
  const ends = card?.endsAt ?? slot.endsAt;
  const duration = card?.durationMinutes ?? slot.durationMinutes;
  const cabin = cabinLabel(
    card?.cabinName ?? slot.resourceName,
    card?.cabinCode ?? slot.resourceCode,
  );
  const staff = card?.staffName ?? slot.staffName;
  const status = card?.status ?? slot.status;
  const staffEmpty = !staff?.trim();
  return (
    <div className="space-y-3 text-[13px]">
      <div>
        <p className="m-0 text-base font-semibold">{name}</p>
        {code ? <p className={`m-0 ${TEXT_MUTED_CLASS}`}>{code}</p> : null}
      </div>
      <dl className="grid grid-cols-[8rem_1fr] gap-y-2">
        <dt className={TEXT_MUTED_CLASS}>{labels.room}</dt>
        <dd>{card?.roomNumber ?? "—"}</dd>
        <dt className={TEXT_MUTED_CLASS}>{labels.time}</dt>
        <dd>
          {bakuDateTimeDisplay(when)}
          {ends ? ` – ${bakuTimeLabel(ends)}` : ""}
          {duration ? ` · ${duration} ${labels.minutes}` : ""}
        </dd>
        <dt className={TEXT_MUTED_CLASS}>{labels.cabin}</dt>
        <dd>{cabin}</dd>
        <dt className={TEXT_MUTED_CLASS}>{labels.staff}</dt>
        <dd>
          {staffEmpty ? labels.staffMissing : staff}
          {staffEmpty ? (
            <p className={`m-0 mt-1 text-xs ${TEXT_MUTED_CLASS}`}>{labels.staffMissingHint}</p>
          ) : null}
        </dd>
        <dt className={TEXT_MUTED_CLASS}>{labels.status}</dt>
        <dd className="font-medium">{statusLabel(status)}</dd>
        {card ? (
          <>
            <dt className={TEXT_MUTED_CLASS}>{card.inPackage ? labels.package : labels.paid}</dt>
            <dd>
              {card.inPackage
                ? labels.package
                : `${Number.isFinite(card.amountNet) ? card.amountNet.toFixed(2) : "0.00"} AZN`}
            </dd>
          </>
        ) : null}
        {card?.quotaIndex && card.quotaTotal ? (
          <>
            <dt className={TEXT_MUTED_CLASS}>{labels.quota}</dt>
            <dd>
              {card.quotaIndex} / {card.quotaTotal}
            </dd>
          </>
        ) : null}
      </dl>
      {card ? (
        <p className={`m-0 ${TEXT_MUTED_CLASS}`}>
          {card.patientRefCode}
          {card.roomNumber ? ` · ${card.roomNumber}` : ""}
        </p>
      ) : null}
    </div>
  );
}
