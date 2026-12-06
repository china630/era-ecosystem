"use client";

import { ColorLegend, TEXT_DANGER_CLASS, TEXT_MUTED_CLASS, TEXT_SUCCESS_CLASS } from "@era/satellite-kit/ui";
import { bakuHourMinute, bakuTimeLabel, todayBakuYmd } from "@/lib/baku-day";
import { matrixNowLineLeft } from "@/components/sanatorium/matrix-now-line";
import { buildSegments } from "@/components/sanatorium/resource-matrix-segments";

export { buildSegments } from "@/components/sanatorium/resource-matrix-segments";

export type MatrixSlot = {
  time: string;
  endsAt?: string;
  occupied: boolean;
  blocked?: boolean;
  lunch?: boolean;
  /** Outside this cabin's bookable window (peak darkening). */
  outside?: boolean;
  /**
   * Cabin turnover after endsAt (resourceGap). Held, but not guest procedure —
   * paint as rest, not the white patient bar.
   */
  cabinRest?: boolean;
  procedureOrderId?: string;
  patientName?: string;
  roomNumber?: string;
  procedureName?: string;
  status?: string;
  patientRefId?: string;
  patientRefCode?: string;
  procedureCode?: string;
  resourceCode?: string;
  resourceName?: string;
  staffPractitionerId?: string;
  staffName?: string;
  manuallyAdjusted?: boolean;
  /** FIXED timed cabin vs OPEN day-bucket (from ProcedureOrder). */
  schedulingMode?: string;
  /** Outpatient appointment visit (when mapped from Appointment). */
  visitId?: string | null;
  /** Reception length in minutes. Procedure cells leave this empty. */
  durationMinutes?: number;
  /** Type resourceGapMinutes when this slot is under an allocation. */
  resourceGapMinutes?: number;
};

export type MatrixResourceRow = {
  resourceId: string;
  code: string;
  name: string;
  slots: MatrixSlot[];
};

export function cabinLabel(name: string | undefined, code: string | undefined): string {
  return name?.trim() || code?.trim() || "—";
}
export type Slot = MatrixSlot;
export type ResourceRow = MatrixResourceRow;

export type TimeHorizon = "full" | "rest" | "+1h" | "+3h";

/** Day-queue painted across a cabin's morning and afternoon. Not a booked slot. */
export type OpenAttendanceLane = {
  procedureCode: string;
  procedureName: string;
  resourceCodes: string[];
  waiting: number;
  inCabin: number;
  arrivedBeforeLunch: number;
  arrivedAfterLunch: number;
  capacity: number;
};

export type ResourceDayMatrixLabels = {
  free: string;
  empty: string;
  staff: string;
  now: string;
  dragHint: string;
  legendFree: string;
  legendScheduled: string;
  legendCompleted: string;
  legendBlocked: string;
  legendLunch: string;
  legendCabinRest?: string;
  legendOutside?: string;
  legendOpenQueue?: string;
  openQueueBefore?: (lane: OpenAttendanceLane) => string;
  openQueueAfter?: (lane: OpenAttendanceLane) => string;
  /** Short mark for the second and later cabins of the same procedure. */
  openQueueMark?: (lane: OpenAttendanceLane, which: "morning" | "afternoon") => string;
  /** Localized status chip on the bar (PENDING_PAY → unpaid, etc.). */
  statusLabel: (status: string) => string;
};

type Props = {
  date: string;
  resources: MatrixResourceRow[];
  labels: ResourceDayMatrixLabels;
  onDropFree: (resourceId: string, slotTimeIso: string) => void;
  onSelect?: (slot: MatrixSlot) => void;
  /** Click empty cell (e.g. create appointment). */
  onFreeClick?: (resourceId: string, slotTimeIso: string) => void;
  onDragStart?: (orderId: string) => void;
  resourceFilter?: string;
  patientFilter?: string;
  roomFilter?: string;
  timeHorizon?: TimeHorizon;
  dayStartHour?: number;
  openLanes?: OpenAttendanceLane[];
  /** CSS width per time column (appointments use wider cols). Default 1.75rem. */
  slotColumnWidth?: string;
};

function shortName(full?: string) {
  if (!full) return "…";
  return full.trim().split(/\s+/)[0] || "…";
}

function wallMinutes(isoOrDate: Date | string): number {
  const { hour, minute } = bakuHourMinute(isoOrDate);
  const h = hour === 24 ? 0 : hour;
  return h * 60 + minute;
}

function slotStartMinutesBaku(slot: MatrixSlot): number {
  return wallMinutes(slot.time);
}

function barClass(status?: string) {
  switch (status) {
    case "COMPLETED":
      return "border-slate-300 bg-slate-100 text-slate-800";
    case "NO_SHOW":
      return "border-amber-400 bg-amber-50 text-amber-900";
    case "CANCELLED":
      return `border-2 border-[#E74C3C]/40 bg-[#E74C3C]/10 ${TEXT_DANGER_CLASS}`;
    case "PENDING_PAY":
      return "border-amber-500/50 bg-amber-50 text-amber-950";
    case "CHECKED_IN":
      return `border-[#27AE60]/40 bg-[#27AE60]/10 ${TEXT_SUCCESS_CLASS}`;
    case "SCHEDULED":
    default:
      return "border-[#2980B9]/40 bg-[#2980B9]/10 text-[#2980B9]";
  }
}

function patientMatches(slot: MatrixSlot, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    (slot.patientName ?? "").toLowerCase().includes(q) ||
    (slot.patientRefId ?? "").toLowerCase().includes(q) ||
    (slot.patientRefCode ?? "").toLowerCase().includes(q)
  );
}

function roomMatches(slot: MatrixSlot, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (slot.roomNumber ?? "").trim().toLowerCase() === q;
}

function rowHasPatient(row: MatrixResourceRow, patientQuery: string, roomQuery: string): boolean {
  const patient = patientQuery.trim();
  const room = roomQuery.trim();
  if (!patient && !room) return true;
  return row.slots.some(
    (s) =>
      !s.lunch &&
      (s.occupied || s.blocked) &&
      patientMatches(s, patient) &&
      roomMatches(s, room),
  );
}

/** Keep only bars for the matched patient; clear other bookings on the row. */
function applyPatientFilter(
  row: MatrixResourceRow,
  patientQuery: string,
  roomQuery: string,
): MatrixResourceRow {
  const patient = patientQuery.trim();
  const room = roomQuery.trim();
  if (!patient && !room) return row;
  return {
    ...row,
    slots: row.slots.map((slot) => {
      if (slot.lunch) return slot;
      if (!(slot.occupied || slot.blocked) || (patientMatches(slot, patient) && roomMatches(slot, room))) {
        return slot;
      }
      return {
        ...slot,
        occupied: false,
        blocked: false,
        procedureOrderId: undefined,
        patientName: undefined,
        roomNumber: undefined,
        procedureName: undefined,
        procedureCode: undefined,
        status: undefined,
        staffName: undefined,
      };
    }),
  };
}

function filterSlotsByHorizon(
  slots: MatrixSlot[],
  _date: string,
  horizon: TimeHorizon,
  _dayStartHour: number,
): MatrixSlot[] {
  if (horizon === "full" || slots.length === 0) return slots;
  // Always anchor to wall-clock (Baku): now − 5 min, floored to the 5-min grid.
  // Same rule for today and other dates — so "rest / +1h / +3h" never silently
  // restart at 09:00 just because the operator opened a future day.
  const nowMin = wallMinutes(new Date());
  const anchorMin = Math.floor((nowMin - 5) / 5) * 5;
  const endMin =
    horizon === "+1h"
      ? anchorMin + 60
      : horizon === "+3h"
        ? anchorMin + 180
        : Number.POSITIVE_INFINITY;
  return slots.filter((slot) => {
    const start = slotStartMinutesBaku(slot);
    return start >= anchorMin && start <= endMin;
  });
}

function alignRowSlots(row: MatrixResourceRow, timeSlots: MatrixSlot[]): MatrixSlot[] {
  const byTime = new Map(row.slots.map((s) => [s.time, s]));
  return timeSlots.map(
    (ts) =>
      byTime.get(ts.time) ?? {
        ...ts,
        occupied: false,
        blocked: false,
        lunch: ts.lunch,
        outside: ts.outside,
      },
  );
}

function halfRanges(slots: MatrixSlot[]): { morning: [number, number] | null; afternoon: [number, number] | null } {
  const lunch = slots.flatMap((slot, index) => (slot.lunch ? [index] : []));
  if (lunch.length > 0) {
    const first = lunch[0];
    const last = lunch[lunch.length - 1];
    return {
      morning: first > 0 ? [0, first] : null,
      afternoon: last + 1 < slots.length ? [last + 1, slots.length] : null,
    };
  }
  const split = slots.findIndex((slot) => slotStartMinutesBaku(slot) >= 13 * 60);
  if (split < 0) return { morning: slots.length ? [0, slots.length] : null, afternoon: null };
  if (split === 0) return { morning: null, afternoon: slots.length ? [0, slots.length] : null };
  return { morning: [0, split], afternoon: [split, slots.length] };
}

function slotMinutesOf(slots: MatrixSlot[]): number {
  if (slots.length < 2) return 5;
  const minutes = Math.round(
    (new Date(slots[1].time).getTime() - new Date(slots[0].time).getTime()) / 60_000,
  );
  return minutes > 0 ? minutes : 5;
}

export function ResourceDayMatrix({
  date,
  resources,
  labels,
  onDropFree,
  onSelect,
  onFreeClick,
  onDragStart,
  resourceFilter = "",
  patientFilter = "",
  roomFilter = "",
  timeHorizon = "full",
  dayStartHour = 9,
  slotColumnWidth = "1.75rem",
  openLanes = [],
}: Props) {
  const filtered = resources
    .filter((row) => {
      const q = resourceFilter.trim().toLowerCase();
      const patient = patientFilter.trim();
      const sameLookup = q.length > 0 && q === patient.toLowerCase();
      if (sameLookup) {
        const cabin =
          row.name.toLowerCase().includes(q) || row.code.toLowerCase().includes(q);
        if (cabin) return true;
        return rowHasPatient(row, patient, roomFilter);
      }
      if (q && !(row.name.toLowerCase().includes(q) || row.code.toLowerCase().includes(q))) {
        return false;
      }
      return rowHasPatient(row, patient, roomFilter);
    })
    .map((row) => {
      const q = resourceFilter.trim().toLowerCase();
      const patient = patientFilter.trim();
      const sameLookup = q.length > 0 && q === patient.toLowerCase();
      if (sameLookup && (row.name.toLowerCase().includes(q) || row.code.toLowerCase().includes(q))) {
        return applyPatientFilter(row, "", roomFilter);
      }
      return applyPatientFilter(row, patientFilter, roomFilter);
    });

  const baseSlots = filtered[0]?.slots ?? resources[0]?.slots ?? [];
  const timeSlots = filterSlotsByHorizon(baseSlots, date, timeHorizon, dayStartHour);
  const colCount = timeSlots.length;
  const fullQueueRowIds = new Set<string>();
  const seenQueueCode = new Set<string>();
  for (const row of filtered) {
    for (const lane of openLanes) {
      if (!lane.resourceCodes.includes(row.code) || seenQueueCode.has(lane.procedureCode)) continue;
      seenQueueCode.add(lane.procedureCode);
      fullQueueRowIds.add(row.resourceId);
    }
  }
  const isToday = date === todayBakuYmd();
  const nowLineLeft =
    isToday && timeHorizon === "full"
      ? matrixNowLineLeft({
          slotTimes: timeSlots.map((slot) => slot.time),
          now: new Date(),
          slotColumnWidth,
        })
      : null;

  // Fixed narrow columns (scroll horizontally) — do not stretch with 1fr.
  const gridCols = `10rem repeat(${Math.max(colCount, 1)}, ${slotColumnWidth})`;

  return (
    <div className="space-y-3">
      <ColorLegend
        items={[
          {
            id: "free",
            label: labels.legendFree,
            swatchClassName: "bg-emerald-50 border-emerald-200",
          },
          {
            id: "scheduled",
            label: labels.legendScheduled,
            swatchClassName: "bg-[#2980B9]/20 border-[#2980B9]/40",
          },
          {
            id: "completed",
            label: labels.legendCompleted,
            swatchClassName: "bg-slate-100 border-slate-300",
          },
          {
            id: "blocked",
            label: labels.legendBlocked,
            swatchClassName: "bg-amber-50 border-amber-300",
          },
          ...(labels.legendCabinRest
            ? [
                {
                  id: "cabin-rest",
                  label: labels.legendCabinRest,
                  swatchClassName: "bg-slate-100 border-slate-400 border-dashed",
                },
              ]
            : []),
          {
            id: "lunch",
            label: labels.legendLunch,
            swatchClassName: "bg-slate-200 border-slate-300",
          },
          ...(labels.legendOutside
            ? [
                {
                  id: "outside",
                  label: labels.legendOutside,
                  swatchClassName: "bg-slate-200 border-slate-300",
                },
              ]
            : []),
          ...(labels.legendOpenQueue
            ? [
                {
                  id: "open-queue",
                  label: labels.legendOpenQueue,
                  swatchClassName: "bg-violet-200 border-violet-400",
                },
              ]
            : []),
        ]}
      />
      <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{labels.dragHint}</p>

      {filtered.length === 0 || colCount === 0 ? (
        <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{labels.empty}</p>
      ) : (
        <div className="relative max-h-[70vh] overflow-auto rounded border border-[#D5DADF]">
          <div className="relative min-w-max">
            <div style={{ display: "grid", gridTemplateColumns: gridCols }}>
              <div className={`sticky left-0 top-0 z-30 border-b border-r border-[#D5DADF] bg-white px-2 py-2 text-[11px] font-semibold ${TEXT_MUTED_CLASS}`} />
              {timeSlots.map((slot) => {
                const { minute } = bakuHourMinute(slot.time);
                return (
                  <div
                    key={slot.time}
                    className={`sticky top-0 z-20 border-b border-[#D5DADF] bg-[#F8FAFC] px-0.5 py-2 text-center text-[10px] font-medium ${TEXT_MUTED_CLASS}`}
                  >
                    {minute === 0 ? (
                      <span className="whitespace-nowrap">{bakuTimeLabel(slot.time)}</span>
                    ) : null}
                  </div>
                );
              })}

              {filtered.map((row) => {
                const rowSlots = alignRowSlots(row, timeSlots);
                const segments = buildSegments(rowSlots);
                const columnMinutes = slotMinutesOf(rowSlots);
                const rowMinutes = Math.max(1, colCount * columnMinutes);
                const lanes = openLanes.filter((lane) => lane.resourceCodes.includes(row.code));
                const halves = halfRanges(rowSlots);
                const laneText = (which: "morning" | "afternoon", full: boolean) =>
                  lanes
                    .map((lane) => {
                      if (!full && labels.openQueueMark) return labels.openQueueMark(lane, which);
                      return which === "morning"
                        ? labels.openQueueBefore?.(lane)
                        : labels.openQueueAfter?.(lane);
                    })
                    .filter(Boolean)
                    .join("\n");
                const showFullQueue = fullQueueRowIds.has(row.resourceId);
                const rowMin = lanes.length > 0 ? "min-h-[4.75rem]" : "min-h-[3.25rem]";
                return (
                  <div key={row.resourceId} className="contents">
                    <div className="sticky left-0 z-10 flex items-center border-b border-r border-[#D5DADF] bg-white px-2 py-1 text-[12px] font-semibold text-[#34495E]">
                      <span className="truncate" title={cabinLabel(row.name, row.code)}>
                        {cabinLabel(row.name, row.code)}
                      </span>
                    </div>
                    <div
                      className="relative grid"
                      style={{
                        gridColumn: `span ${colCount}`,
                        gridTemplateColumns: `repeat(${colCount}, ${slotColumnWidth})`,
                      }}
                    >
                    {lanes.length > 0
                      ? (["morning", "afternoon"] as const).map((which) => {
                          const range = halves[which];
                          const text = laneText(which, showFullQueue);
                          if (!range || !text) return null;
                          const [from, to] = range;
                          return (
                            <div
                              key={`${row.resourceId}-queue-${which}`}
                              className="pointer-events-none absolute inset-y-0 z-0 flex items-center overflow-hidden border-y border-violet-300 bg-violet-200 px-1.5 text-sm font-semibold leading-snug text-violet-950"
                              style={{
                                left: `${(from / colCount) * 100}%`,
                                width: `${((to - from) / colCount) * 100}%`,
                              }}
                              title={laneText(which, true)}
                            >
                              <span className={showFullQueue ? "line-clamp-3" : "truncate"}>
                                {laneText(which, showFullQueue).split("\n").join(" · ")}
                              </span>
                            </div>
                          );
                        })
                      : null}
                    {segments.map((seg) => {
                      if (seg.kind === "lunch" || seg.kind === "outside") {
                        return (
                          <div
                            key={`${row.resourceId}-${seg.kind}-${seg.slot.time}`}
                            className={`relative z-[1] ${rowMin} border-b border-r border-slate-300 bg-slate-200/80`}
                            style={{ gridColumn: "span 1" }}
                            title={
                              seg.kind === "lunch"
                                ? labels.legendLunch
                                : labels.legendOutside ?? labels.legendLunch
                            }
                          />
                        );
                      }
                      if (seg.kind === "blocked") {
                        return (
                          <div
                            key={`${row.resourceId}-blocked-${seg.slot.time}`}
                            className={`relative z-[1] ${rowMin} border-b border-r border-amber-300 bg-amber-50`}
                            style={{ gridColumn: "span 1" }}
                            title={labels.legendBlocked}
                          />
                        );
                      }
                      if (seg.kind === "cabin_rest") {
                        const restTitle =
                          labels.legendCabinRest ??
                          `Cabin rest${
                            seg.slot.resourceGapMinutes != null
                              ? ` (${seg.slot.resourceGapMinutes}m)`
                              : ""
                          }`;
                        return (
                          <div
                            key={`${row.resourceId}-rest-${seg.slot.time}`}
                            className="contents"
                          >
                            {Array.from({ length: seg.span }, (_, offset) => (
                              <div
                                key={`${row.resourceId}-rest-${seg.slot.time}-${offset}`}
                                className={`relative z-[1] ${rowMin} border-b border-r border-dashed border-slate-400 bg-[repeating-linear-gradient(-45deg,#f1f5f9,#f1f5f9_4px,#e2e8f0_4px,#e2e8f0_8px)]`}
                                style={{ gridColumn: "span 1" }}
                                title={restTitle}
                              />
                            ))}
                          </div>
                        );
                      }
                      if (seg.kind === "free") {
                        return (
                          <div
                            key={`${row.resourceId}-${seg.slot.time}`}
                            className={`relative z-[1] ${rowMin} border-b border-r ${
                              lanes.length > 0
                                ? "border-violet-100 bg-transparent"
                                : "border-emerald-100 bg-emerald-50/80"
                            } ${onFreeClick ? "cursor-pointer hover:bg-emerald-100/40" : ""}`}
                            style={{ gridColumn: "span 1" }}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => onDropFree(row.resourceId, seg.slot.time)}
                            onClick={() => onFreeClick?.(row.resourceId, seg.slot.time)}
                            title={labels.free}
                          />
                        );
                      }
                      const { slot, span } = seg;
                      const scheduled = slot.status === "SCHEDULED";
                      // Bar span is procedure slots only (cabin_rest is a sibling segment).
                      // Prefer grid span so white never undershoots and fakes an extra gap cell.
                      const paintedMinutes = span * columnMinutes;
                      const origin = new Date(rowSlots[0].time).getTime();
                      const start = new Date(slot.time).getTime();
                      const left = ((start - origin) / 60_000 / rowMinutes) * 100;
                      const width = (paintedMinutes / rowMinutes) * 100;
                      return (
                        <div
                          key={`${row.resourceId}-${slot.procedureOrderId}-${slot.time}`}
                          className="contents"
                        >
                          {Array.from({ length: span }, (_, offset) => (
                            <div
                              key={`${row.resourceId}-hold-${slot.time}-${offset}`}
                              className={`relative z-[1] ${rowMin} border-b border-r border-slate-200 bg-slate-50/80`}
                              style={{ gridColumn: "span 1" }}
                            />
                          ))}
                          <div
                            draggable={scheduled && Boolean(slot.procedureOrderId)}
                            onDragStart={() => {
                              if (slot.procedureOrderId) onDragStart?.(slot.procedureOrderId);
                            }}
                            className={`absolute z-[2] cursor-pointer overflow-hidden border px-1 py-0.5 text-[10px] leading-tight ${barClass(slot.status)} ${scheduled ? "cursor-grab" : ""}`}
                            style={{
                              gridColumn: "1 / -1",
                              left: `${left}%`,
                              width: `${width}%`,
                              top: 1,
                              bottom: 1,
                            }}
                            title={`${slot.patientName ?? ""}${
                              slot.roomNumber ? ` · ${slot.roomNumber}` : ""
                            }${slot.procedureName ? ` · ${slot.procedureName}` : ""}${
                              slot.staffName ? ` · ${labels.staff}: ${slot.staffName}` : ""
                            }${slot.status ? ` · ${labels.statusLabel(slot.status)}` : ""}`}
                            onClick={() =>
                              onSelect?.({
                                ...slot,
                                resourceName: row.name,
                                resourceCode: row.code,
                              })
                            }
                          >
                            <div className="truncate font-semibold">{shortName(slot.patientName)}</div>
                            {slot.roomNumber ? (
                              <div className="truncate">{slot.roomNumber}</div>
                            ) : null}
                            <div className={`truncate ${TEXT_MUTED_CLASS}`}>
                              {slot.procedureName ?? slot.procedureCode ?? ""}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    </div>
                  </div>
                );
              })}
            </div>
            {nowLineLeft != null ? (
              <div
                className="pointer-events-none absolute bottom-0 top-8 z-40 w-0.5 bg-[#E74C3C]"
                style={{
                  left: nowLineLeft,
                }}
                title={labels.now}
              >
                <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#E74C3C] px-1 text-[9px] text-white">
                  {bakuTimeLabel(new Date())}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
