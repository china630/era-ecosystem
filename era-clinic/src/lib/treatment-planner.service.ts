import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { listClinicDays, nextWorkingYmd } from "@/domain/planning/clinic-day";
import { loadPeakRulesForRange } from "@/domain/planning/peak-rules.service";
import { mapProcedureWindows } from "@/domain/planning/procedure-day-window";
import {
  addBakuDays,
  bakuDateKey,
  bakuDayBounds,
  bakuHourMinute,
  parseBakuDateTime,
} from "@/lib/baku-day";
import { loadEpisodeDailyCaps, quotaForGuestDay } from "@/domain/sanatorium/block-daily-cap";
import {
  DEFAULT_WORK_HOURS,
  alignDurationToSlotMinutes,
  getSchedulingSettings,
  getTenantWorkHours,
  type TenantWorkHours,
} from "@/domain/settings/scheduling-settings";
import { cabinMatchesGuest } from "@/domain/procedure/resource-sex";
import { replaceProcedureAllocations } from "@/domain/procedure/procedure-allocation.service";
import { updateProcedureOrderIfPresent } from "@/domain/procedure/procedure-order-if-present";
import { orderCountsForWallClockRest } from "@/domain/procedure/open-attendance";
import {
  guestDayOccupancyStatusOr,
  occupancyNotInIds,
} from "@/domain/planning/guest-day-occupancy";
import { isAbsentOnYmd, resolveDutyCandidates } from "@/domain/staff/staff-kind";
import type { RotationContextSlot } from "@/lib/procedure-rotation.service";
import {
  nextSearchStart,
  orderScarceSeriesFirst,
  scanProcedureSlots,
  type PlacementFailure,
  type ScanAllocation,
  type ScanOrder,
  type ScanStaff,
} from "@/lib/procedure-slot-scan";
import { resolveProcedureSubstitution } from "@/lib/procedure-substitution.service";
import { sortLinesExamPrefixFirst } from "@/lib/sanatorium-day1";

type PlannedSlot = {
  procedureCode: string;
  procedureName: string;
  durationMin: number;
  resourceCode?: string | null;
  resourceKind?: "ROOM" | "EQUIPMENT" | null;
  procedureTypeId?: string;
  physicalRole: "LOCATION" | "EQUIPMENT";
  bodyPart?: string | null;
  afterLunchAllowed: boolean;
  beforeLunchAllowed: boolean;
  minGapMinutes: number;
  sequenceIndex: number;
  extendedStartHour?: number | null;
  extendedEndHour?: number | null;
  dayStartHour?: number | null;
  dayEndHour?: number | null;
};

function bakuWallTime(ref: Date, hour: number, minute = 0): Date {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return parseBakuDateTime(bakuDateKey(ref), `${hh}:${mm}`);
}

import { effectivePatientRestMinutes } from "@/domain/procedure/resource-occupancy";

/** @internal exported for unit tests — patient rest layer (not cabin idle). */
export function effectiveProcedureGapMinutes(
  templateGap: number | null | undefined,
  patientRestMinutes: number,
): number {
  return effectivePatientRestMinutes(templateGap, patientRestMinutes);
}

/**
 * Validates minimum gap between consecutive same-day patient procedures.
 * Required rest = preceding procedure's patientRestMinutes (layer 3).
 */
export async function validatePatientConsecutiveGap(input: {
  patientRefId: string;
  startAt: Date;
  endAt: Date;
  excludeOrderId?: string;
  /** Rest after the candidate itself when it becomes previous for a later slot (unused for pair check). */
  candidatePatientRestMinutes?: number;
}): Promise<string | null> {
  const { start, end } = bakuDayBounds(bakuDateKey(input.startAt));
  const orders = await prisma.procedureOrder.findMany({
    where: {
      patientRefId: input.patientRefId,
      scheduledAt: { gte: start, lt: end },
      AND: [
        { status: { notIn: ["CANCELLED", "NO_SHOW", "PROPOSED", "UNPAID_MISSED"] } },
        {
          OR: [{ status: { not: "PENDING_PAY" } }, { resourceId: { not: null } }],
        },
      ],
      ...(input.excludeOrderId ? { id: { not: input.excludeOrderId } } : {}),
    },
    select: {
      scheduledAt: true,
      endsAt: true,
      procedureType: { select: { patientRestMinutes: true } },
    },
    orderBy: { scheduledAt: "asc" },
  });

  type Slot = { start: Date; end: Date; restAfter: number };
  const timeline: Slot[] = [
    ...orders.map((o) => ({
      start: o.scheduledAt,
      end: o.endsAt ?? o.scheduledAt,
      restAfter: o.procedureType?.patientRestMinutes ?? 15,
    })),
    {
      start: input.startAt,
      end: input.endAt,
      restAfter: input.candidatePatientRestMinutes ?? 15,
    },
  ].sort((a, b) => a.start.getTime() - b.start.getTime());

  for (let i = 1; i < timeline.length; i++) {
    const prev = timeline[i - 1]!;
    const curr = timeline[i]!;
    const need = Math.max(0, prev.restAfter);
    if (need <= 0) continue;
    const gapMs = curr.start.getTime() - prev.end.getTime();
    if (gapMs < need * 60_000) {
      return `Minimum ${need} min patient rest required between consecutive procedures`;
    }
  }
  return null;
}

/** @internal exported for unit tests */
export async function hasProcedureSameDay(
  patientRefId: string,
  procedureCode: string,
  day: Date,
  excludeOrderId?: string,
): Promise<boolean> {
  const { start, end } = bakuDayBounds(bakuDateKey(day));
  const count = await prisma.procedureOrder.count({
    where: {
      patientRefId,
      procedureCode,
      scheduledAt: { gte: start, lt: end },
      OR: guestDayOccupancyStatusOr(),
      ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
    },
  });
  return count > 0;
}

/** @internal exported for unit tests */
export function skipLunch(slot: Date, hours: TenantWorkHours = DEFAULT_WORK_HOURS): Date {
  const { hour: h } = bakuHourMinute(slot);
  if (h >= hours.lunchStartHour && h < hours.lunchEndHour) {
    return bakuWallTime(slot, hours.lunchEndHour);
  }
  return slot;
}

/**
 * A procedure must finish before lunch OR start after it. If the [start, start+duration)
 * window would overlap the lunch break, push the start to lunch end.
 * @internal exported for unit tests
 */
export function avoidLunchOverlap(
  start: Date,
  durationMin: number,
  hours: TenantWorkHours = DEFAULT_WORK_HOURS,
): Date {
  const s = skipLunch(start, hours);
  const lunchStart = bakuWallTime(s, hours.lunchStartHour);
  const lunchEnd = bakuWallTime(s, hours.lunchEndHour);
  const end = new Date(s.getTime() + durationMin * 60_000);
  if (s.getTime() < lunchEnd.getTime() && end.getTime() > lunchStart.getTime()) {
    return bakuWallTime(s, hours.lunchEndHour);
  }
  return s;
}

/** @internal exported for unit tests */
export async function nextWorkSlot(
  cursor: Date,
  hours: TenantWorkHours = DEFAULT_WORK_HOURS,
  dayEndHour?: number,
): Promise<Date> {
  const endHour = dayEndHour ?? hours.dayEndHour;
  let d = new Date(cursor);
  d = skipLunch(d, hours);
  if (bakuHourMinute(d).hour >= endHour) {
    const nextYmd = addBakuDays(bakuDateKey(d), 1);
    d = bakuWallTime(bakuDayBounds(nextYmd).start, hours.dayStartHour);
  }
  if (bakuHourMinute(d).hour < hours.dayStartHour) {
    d = bakuWallTime(d, hours.dayStartHour);
  }
  const ymd = bakuDateKey(d);
  const days = await listClinicDays(ymd, addBakuDays(ymd, 21));
  const work = nextWorkingYmd(days, ymd);
  if (work && work !== ymd) {
    return bakuWallTime(bakuDayBounds(work).start, hours.dayStartHour);
  }
  return d;
}

async function expandProposedSlots(instanceId: string): Promise<{
  patientRefId: string;
  patientOrigin: "WALK_IN" | "IN_HOUSE";
  reservationId: string | null;
  clinicalEpisodeId: string | null;
  startsOn: Date;
  slots: PlannedSlot[];
}> {
  const settings = await getSchedulingSettings();
  const { schedulingSlotMinutes: slotMinutes } = settings;
  const instance = await prisma.programInstance.findUnique({
    where: { id: instanceId },
    include: {
      procedureLines: true,
      episode: { include: { patientRef: true } },
      template: { include: { procedures: true } },
    },
  });
  if (!instance?.episode?.patientRefId) {
    return {
      patientRefId: "",
      patientOrigin: "WALK_IN",
      reservationId: null,
      clinicalEpisodeId: null,
      startsOn: new Date(),
      slots: [],
    };
  }

  const patientRefId = instance.episode.patientRefId;
  const clinicalEpisodeId = instance.episodeId;
  const contraindications = await prisma.patientContraindication.findMany({
    where: { episodeId: clinicalEpisodeId },
  });
  const blockedParts = new Set(contraindications.map((c) => c.bodyPart));

  const types = await prisma.procedureType.findMany({
    include: { requirements: true },
  });
  const typeByCode = new Map(types.map((t) => [t.code, t]));

  /** Wave C: exam/intake codes get lowest sequenceIndex so doctor can confirm first 2–3. */
  const sortedLines = sortLinesExamPrefixFirst(instance.procedureLines);

  const planned: PlannedSlot[] = [];
  let seq = 0;
  for (const line of sortedLines) {
    const meta = instance.template.procedures.find(
      (p: { procedureCode: string }) => p.procedureCode === line.procedureCode,
    );
    let code = line.procedureCode;
    let pt = typeByCode.get(code);

    const sub = await resolveProcedureSubstitution({
      procedureCode: code,
      bodyPart: pt?.bodyPart ?? null,
      blockedParts,
    });
    if (sub.substituted) {
      code = sub.procedureCode;
      pt = typeByCode.get(code);
    } else if (pt?.bodyPart && blockedParts.has(pt.bodyPart)) {
      continue;
    }
    if (!pt) continue;

    const physicalReq = pt.requirements.find(
      (r) => r.role === "LOCATION" || r.role === "EQUIPMENT",
    );
    const physicalRole: "LOCATION" | "EQUIPMENT" =
      physicalReq?.role === "LOCATION"
        ? "LOCATION"
        : physicalReq?.role === "EQUIPMENT"
          ? "EQUIPMENT"
          : pt.resourceKind === "ROOM"
            ? "LOCATION"
            : "EQUIPMENT";

    for (let i = 0; i < line.quotaTotal; i++) {
      planned.push({
        procedureCode: code,
        procedureName: meta?.procedureName ?? pt.name ?? code,
        durationMin: alignDurationToSlotMinutes(pt.durationMin ?? slotMinutes, slotMinutes),
        resourceCode: physicalReq?.resourceCode ?? pt.resourceCode,
        resourceKind: physicalReq?.resourceKind ?? pt.resourceKind ?? null,
        procedureTypeId: pt.id,
        physicalRole,
        bodyPart: pt.bodyPart ?? null,
        afterLunchAllowed: pt.afterLunchAllowed ?? true,
        beforeLunchAllowed: pt.beforeLunchAllowed ?? true,
        minGapMinutes: effectiveProcedureGapMinutes(
          meta?.minGapMinutes,
          pt.patientRestMinutes ?? 15,
        ),
        sequenceIndex: seq++,
        extendedStartHour: pt.extendedStartHour,
        extendedEndHour: pt.extendedEndHour,
        dayStartHour: pt.dayStartHour,
        dayEndHour: pt.dayEndHour,
      });
    }
  }

  return {
    patientRefId,
    patientOrigin: instance.episode.patientOrigin,
    reservationId: instance.reservationId,
    clinicalEpisodeId,
    startsOn: instance.startsOn,
    slots: planned,
  };
}

/**
 * @deprecated CLI-57 — do not pre-expand package into PROPOSED. Use package-assign API.
 * Returns 0 and does not create orders.
 */
export async function buildProposedPlan(_instanceId: string): Promise<number> {
  console.warn(
    "[clinic] buildProposedPlan is deprecated (CLI-57); use package-assign instead",
  );
  return 0;
}

/**
 * @deprecated CLI-57 — alias of buildProposedPlan no-op.
 */
export async function planProgramFifo(
  instanceId: string,
  _startsOn: Date,
): Promise<number> {
  return buildProposedPlan(instanceId);
}

/**
 * Place confirmed PROPOSED orders onto resources (FIFO).
 * Reads already-placed patient orders as rotation/compat context; does not move them.
 */
export type PlaceConfirmedResult = {
  placed: number;
  placedIds: string[];
  /** Procedure names whose type has no resolvable LOCATION/EQUIPMENT resource. */
  missingCabinNames: string[];
  failures: PlacementFailure[];
};

export type CabinScanBag = {
  rules?: Awaited<ReturnType<typeof prisma.procedureRule.findMany>>;
  types?: Awaited<
    ReturnType<typeof prisma.procedureType.findMany<{ include: { requirements: true } }>>
  >;
  rotationRules?: Awaited<ReturnType<typeof prisma.procedureRotationRule.findMany>>;
  compatibilityRules?: Awaited<ReturnType<typeof prisma.procedureCompatibilityRule.findMany>>;
  staffByTypeAndYmd?: Awaited<ReturnType<typeof loadStaffByDayForScan>>;
  staffStamp?: string;
  allocations?: Awaited<ReturnType<typeof loadOccupancyForScan>>;
  allocStamp?: string;
  /** Shared Saxla wall deadline (Date.now() absolute). */
  deadlineMs?: number;
};

export async function placeConfirmedProcedures(
  orderIds: string[],
  opts?: {
    confirmedByUserId?: string;
    atomic?: boolean;
    scheduleBefore?: Date | null;
    startAt?: Date | null;
    pinYmdByOrderId?: Record<string, string>;
    /** Include the checkout calendar day, and stop that day at 12:00. */
    checkoutMorning?: boolean;
    /** When true, a pin on a closed day is a miss — do not remap to the next working day. */
    pinStrict?: boolean;
    /** Reused across cabin chunks of one save so rules, staff and occupancy load once. */
    cabinBag?: CabinScanBag;
    /** Absolute Date.now() deadline for the scan hunt. */
    deadlineMs?: number;
    /**
     * Extra order ids omitted from guest-day occupancy (same_day / day_full).
     * Day-series Save parks unpinned PROPOSED stubs while seating pinned siblings —
     * those stubs must not poison the pin day even if still stamped on it.
     */
    occupancyExcludeIds?: string[];
  },
): Promise<PlaceConfirmedResult> {
  if (orderIds.length === 0) return { placed: 0, placedIds: [], missingCabinNames: [], failures: [] };

  const settings = await getSchedulingSettings();
  const { schedulingSlotMinutes: slotMinutes } = settings;
  const workHours = await getTenantWorkHours();

  const orders = await prisma.procedureOrder.findMany({
    where: { id: { in: orderIds }, status: "PROPOSED" },
    include: { procedureType: { include: { requirements: true } } },
    orderBy: [{ sequenceIndex: "asc" }, { scheduledAt: "asc" }],
  });
  if (orders.length === 0) return { placed: 0, placedIds: [], missingCabinNames: [], failures: [] };

  const patient = await prisma.patientRef.findUnique({
    where: { id: orders[0].patientRefId },
    select: { sex: true },
  });
  const guestSex = patient?.sex ?? null;

  const patientRefId = orders[0].patientRefId;
  const episodeId = orders[0].clinicalEpisodeId;
  const dailyCaps = episodeId ? await loadEpisodeDailyCaps(episodeId) : null;
  if (episodeId) {
    const { procedureLaneDenial } = await import("@/domain/sanatorium/lane-gates");
    const denied = await procedureLaneDenial(episodeId);
    if (denied) {
      return {
        placed: 0,
        placedIds: [],
        missingCabinNames: [],
        failures: orders.map((order) => ({
          orderId: order.id,
          procedureCode: order.procedureCode,
          procedureName: order.procedureName,
          reason: "anamnesis",
          ymd: bakuDateKey(order.scheduledAt),
        })),
      };
    }
  }
  const bag = opts?.cabinBag;
  const rules = bag?.rules ?? (await prisma.procedureRule.findMany());
  if (bag && !bag.rules) bag.rules = rules;
  const orderCodes = [...new Set(orders.map((row) => row.procedureCode))];
  const types =
    bag?.types ??
    (await prisma.procedureType.findMany({
      // With a shared bag, load the full catalog once for later chunks; otherwise only this batch.
      where: bag || orderCodes.length === 0 ? undefined : { code: { in: orderCodes } },
      include: { requirements: true },
    }));
  if (bag && !bag.types) bag.types = types;
  const typeByCode = new Map(types.map((t) => [t.code, t]));

  const occupancyNotIn = occupancyNotInIds(orderIds, opts?.occupancyExcludeIds);
  const existing = await prisma.procedureOrder.findMany({
    where: {
      patientRefId,
      id: { notIn: occupancyNotIn },
      OR: guestDayOccupancyStatusOr(),
    },
    select: {
      id: true,
      status: true,
      procedureCode: true,
      bodyPart: true,
      scheduledAt: true,
      endsAt: true,
      inPackage: true,
      packageQuotaCode: true,
      resourceId: true,
      schedulingMode: true,
      procedureType: { select: { patientRestMinutes: true } },
    },
    orderBy: { scheduledAt: "asc" },
  });

  const patientSlots = existing.map((row) => {
    const quota = quotaForGuestDay(dailyCaps, {
      inPackage: row.inPackage === true,
      packageQuotaCode: row.packageQuotaCode,
      procedureCode: row.procedureCode,
    });
    return {
      code: row.procedureCode,
      bodyPart: row.bodyPart,
      start: row.scheduledAt,
      end: row.endsAt ?? row.scheduledAt,
      patientRestMinutes: row.procedureType?.patientRestMinutes ?? 15,
      inPackage: row.inPackage === true,
      quotaKey: quota.quotaKey,
      countsForRest: orderCountsForWallClockRest({
        status: row.status,
        schedulingMode: row.schedulingMode,
        resourceId: row.resourceId,
      }),
      holdsGuestDay: false,
    };
  });
  const rotationContext: RotationContextSlot[] = existing
    .filter((row) =>
      orderCountsForWallClockRest({
        status: row.status,
        schedulingMode: row.schedulingMode,
        resourceId: row.resourceId,
      }),
    )
    .map((row) => ({
      procedureCode: row.procedureCode,
      bodyPart: row.bodyPart,
      startAt: row.scheduledAt,
      endAt: row.endsAt ?? row.scheduledAt,
    }));

  const now =
    opts?.startAt && !Number.isNaN(opts.startAt.getTime())
      ? opts.startAt
      : nextSearchStart(new Date(), workHours.dayStartHour, workHours.dayEndHour);
  const today = bakuDateKey(now);
  let horizonEndYmd = addBakuDays(today, 21);
  if (opts?.scheduleBefore && !Number.isNaN(opts.scheduleBefore.getTime())) {
    horizonEndYmd = bakuDateKey(opts.scheduleBefore);
  }
  const noonCheckoutYmd =
    opts?.checkoutMorning && opts.scheduleBefore && !Number.isNaN(opts.scheduleBefore.getTime())
      ? bakuDateKey(opts.scheduleBefore)
      : undefined;
  if (noonCheckoutYmd) horizonEndYmd = addBakuDays(noonCheckoutYmd, 1);
  const pinYmdByOrderId = { ...(opts?.pinYmdByOrderId ?? {}) };
  for (const pin of Object.values(pinYmdByOrderId)) {
    if (pin && pin >= horizonEndYmd) horizonEndYmd = addBakuDays(pin, 1);
  }
  const clinicDays = await listClinicDays(today, addBakuDays(horizonEndYmd, 7));
  const peakRules = await loadPeakRulesForRange(
    today,
    addBakuDays(horizonEndYmd, 7),
    orders[0]!.organizationId,
  );
  const closedYmds = new Set(clinicDays.filter((day) => !day.working).map((day) => day.ymd));
  if (!opts?.pinStrict) {
    for (const [orderId, pin] of Object.entries(pinYmdByOrderId)) {
      if (!pin || !closedYmds.has(pin)) continue;
      const next = nextWorkingYmd(clinicDays, pin);
      if (next) pinYmdByOrderId[orderId] = next;
    }
  }
  for (const pin of Object.values(pinYmdByOrderId)) {
    if (pin && pin >= horizonEndYmd) horizonEndYmd = addBakuDays(pin, 1);
  }

  const [rotationRules, compatibilityRules] = bag?.rotationRules && bag.compatibilityRules
    ? [bag.rotationRules, bag.compatibilityRules]
    : await Promise.all([
        prisma.procedureRotationRule.findMany({ where: { active: true } }),
        prisma.procedureCompatibilityRule.findMany({ where: { active: true } }),
      ]);
  if (bag) {
    bag.rotationRules = rotationRules;
    bag.compatibilityRules = compatibilityRules;
  }

  const untyped: PlacementFailure[] = [];
  const scanOrders: Array<
    ScanOrder & {
      resourceCodeList: string[];
      extendedStartHour: number | null;
      extendedEndHour: number | null;
    }
  > = [];
  const resourceCodes = new Set<string>();
  for (const order of orders) {
    const pt = order.procedureType ?? typeByCode.get(order.procedureCode);
    if (!pt) {
      untyped.push({
        orderId: order.id,
        procedureCode: order.procedureCode,
        procedureName: order.procedureName?.trim() || order.procedureCode,
        reason: "no_slot",
        ymd: order.scheduledAt ? bakuDateKey(order.scheduledAt) : undefined,
      });
      continue;
    }
    const physicalReq = pt.requirements?.find(
      (req) => req.role === "LOCATION" || req.role === "EQUIPMENT",
    );
    const physicalRole: "LOCATION" | "EQUIPMENT" =
      physicalReq?.role === "LOCATION"
        ? "LOCATION"
        : physicalReq?.role === "EQUIPMENT"
          ? "EQUIPMENT"
          : pt.resourceKind === "ROOM"
            ? "LOCATION"
            : "EQUIPMENT";
    const codes = new Set<string>();
    for (const req of pt.requirements ?? []) {
      if (req.role !== "LOCATION" && req.role !== "EQUIPMENT") continue;
      const code = req.resourceCode?.trim();
      if (code) codes.add(code);
    }
    if (codes.size === 0 && pt.resourceCode?.trim()) codes.add(pt.resourceCode.trim());
    for (const code of codes) resourceCodes.add(code);
    const staffReq =
      pt.requirements?.find((req) => req.role === "STAFF" && req.staffMode === "SOFT") ??
      pt.requirements?.find((req) => req.role === "STAFF");
    const typeHours = {
      ...workHours,
      dayStartHour: pt.dayStartHour ?? workHours.dayStartHour,
      dayEndHour: pt.dayEndHour ?? workHours.dayEndHour,
    };
    scanOrders.push({
      id: order.id,
      organizationId: order.organizationId,
      procedureCode: order.procedureCode,
      procedureName: order.procedureName?.trim() || order.procedureCode,
      bodyPart: order.bodyPart ?? pt.bodyPart ?? null,
      inPackage: order.inPackage === true,
      ...(() => {
        const quota = quotaForGuestDay(dailyCaps, {
          inPackage: order.inPackage === true,
          packageQuotaCode: order.packageQuotaCode,
          procedureCode: order.procedureCode,
        });
        return {
          quotaKey: quota.quotaKey,
          dailyCap: order.inPackage ? quota.dailyCap : quota.shareGuestDayCap ? quota.dailyCap : null,
          dailyUseCap: order.inPackage ? quota.dailyUseCap : null,
          shareGuestDayCap: quota.shareGuestDayCap,
        };
      })(),
      durationMin: alignDurationToSlotMinutes(pt.durationMin ?? slotMinutes, slotMinutes),
      dayEndHour: 0,
      patientRestMinutes: pt.patientRestMinutes ?? 15,
      resourceGapMinutes: pt.resourceGapMinutes ?? 5,
      afterLunchAllowed: pt.afterLunchAllowed ?? true,
      beforeLunchAllowed: pt.beforeLunchAllowed ?? true,
      typeHours,
      physicalRole,
      resources: [],
      staffMode: staffReq?.staffMode === "SOFT" ? "SOFT" : "HARD",
      procedureTypeId: pt.id,
      preferredStaffId: order.preferredPractitionerId ?? null,
      preferredStaffName: null,
      resourceCodeList: [...codes].sort(),
      extendedStartHour: pt.extendedStartHour ?? null,
      extendedEndHour: pt.extendedEndHour ?? null,
      pinYmd: pinYmdByOrderId[order.id],
    });
  }

  const resourceRows = resourceCodes.size
    ? await prisma.resource.findMany({ where: { code: { in: [...resourceCodes] } } })
    : [];
  const resourceByCode = new Map(resourceRows.map((row) => [row.code, row]));
  const sexFailures: PlacementFailure[] = [];
  for (const order of scanOrders) {
    const listed = order.resourceCodeList
      .map((code) => resourceByCode.get(code))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    const matching = listed.filter((row) => cabinMatchesGuest(row.sexAudience, guestSex));
    if (listed.length > 0 && matching.length === 0) {
      sexFailures.push({
        orderId: order.id,
        procedureCode: order.procedureCode,
        procedureName: order.procedureName,
        reason: "cabin_sex",
        ymd: today,
      });
    }
    order.resources = matching.map((row) => ({
      id: row.id,
      capacity: row.capacity,
      role: order.physicalRole,
    }));
    const resource = resourceByCode.get(order.resourceCodeList[0] ?? "");
    const windows = mapProcedureWindows({
      days: clinicDays,
      peaks: peakRules,
      procedure: {
        extendedStartHour: order.extendedStartHour,
        extendedEndHour: order.extendedEndHour,
      },
      resource: resource
        ? {
            extendedStartHour: resource.extendedStartHour,
            extendedEndHour: resource.extendedEndHour,
          }
        : null,
      peakModeEnabled: workHours.peakModeEnabled,
    });
    const dayWindowByYmd = new Map<string, { startHour: number; endHour: number }>();
    let maxEnd = order.typeHours.dayEndHour;
    let minStart = order.typeHours.dayStartHour;
    for (const [ymd, win] of windows) {
      if (win.closed) {
        dayWindowByYmd.set(ymd, { startHour: 0, endHour: 0 });
        continue;
      }
      dayWindowByYmd.set(ymd, { startHour: win.startHour, endHour: win.endHour });
      maxEnd = Math.max(maxEnd, win.endHour);
      minStart = Math.min(minStart, win.startHour);
    }
    order.dayWindowByYmd = dayWindowByYmd;
    order.dayEndHour = maxEnd;
    void minStart;
  }

  const typeIds = [...new Set(scanOrders.map((order) => order.procedureTypeId))];
  const staffRange = `${today}|${horizonEndYmd}`;
  let staffByTypeAndYmd = bag?.staffByTypeAndYmd && bag.staffStamp === staffRange
    ? bag.staffByTypeAndYmd
    : new Map();
  const covered = new Set(
    [...staffByTypeAndYmd.keys()].map((key) => key.slice(0, key.lastIndexOf("|"))),
  );
  const missingTypes = typeIds.filter((id) => !covered.has(id));
  if (missingTypes.length > 0 || bag?.staffStamp !== staffRange) {
    const loaded = await loadStaffByDayForScan(
      bag?.staffStamp === staffRange ? missingTypes : typeIds,
      today,
      horizonEndYmd,
    );
    if (bag?.staffStamp !== staffRange) staffByTypeAndYmd = loaded;
    else for (const [key, people] of loaded) staffByTypeAndYmd.set(key, people);
  }
  if (bag) {
    bag.staffByTypeAndYmd = staffByTypeAndYmd;
    bag.staffStamp = staffRange;
  }
  await ensurePreferredStaffInPool(
    staffByTypeAndYmd,
    scanOrders.map((order) => ({
      procedureTypeId: order.procedureTypeId,
      preferredStaffId: order.preferredStaffId,
    })),
    today,
    horizonEndYmd,
  );
  const preferredIds = [
    ...new Set(scanOrders.map((order) => order.preferredStaffId).filter((id): id is string => Boolean(id))),
  ];
  if (preferredIds.length > 0) {
    const named = await prisma.practitioner.findMany({
      where: { id: { in: preferredIds } },
      select: { id: true, fullName: true },
    });
    const nameById = new Map(named.map((row) => [row.id, row.fullName]));
    for (const order of scanOrders) {
      if (order.preferredStaffId) order.preferredStaffName = nameById.get(order.preferredStaffId) ?? null;
    }
  }
  const staffIds = [...new Set([...staffByTypeAndYmd.values()].flat().map((person) => person.id))];
  const resourceIds = [...new Set(scanOrders.flatMap((order) => order.resources.map((row) => row.id)))];
  const allocStamp = `${today}|${horizonEndYmd}|${resourceIds.slice().sort().join(",")}|${staffIds.slice().sort().join(",")}`;
  const allocations =
    bag?.allocations && bag.allocStamp === allocStamp
      ? bag.allocations
      : await loadOccupancyForScan(resourceIds, staffIds, today, horizonEndYmd);
  if (bag) {
    bag.allocations = allocations;
    bag.allocStamp = allocStamp;
  }

  const deadlineMs =
    opts?.deadlineMs ??
    (bag?.deadlineMs != null && Number.isFinite(bag.deadlineMs) ? bag.deadlineMs : undefined);
  if (deadlineMs != null && bag && bag.deadlineMs == null) bag.deadlineMs = deadlineMs;

  const scanStarted = Date.now();
  const scanned = scanProcedureSlots({
    orders: orderScarceSeriesFirst(
      scanOrders.filter((order) => !sexFailures.some((row) => row.orderId === order.id)),
      {
        now,
        slotMinutes,
        horizonEndYmd,
        noonCheckoutYmd,
        closedYmds,
        allocations,
      },
    ),
    now,
    slotMinutes,
    packageCap: 12,
    horizonEndYmd,
    noonCheckoutYmd,
    closedYmds,
    staffByTypeAndYmd,
    rules,
    rotationRules,
    compatibilityRules,
    patientSlots,
    rotationContext,
    allocations,
    deadlineMs,
  });

  const failures = [...untyped, ...sexFailures, ...scanned.failures];
  const missingCabinNames = [
    ...new Set(failures.filter((row) => row.reason === "no_cabin").map((row) => row.procedureName)),
  ];
  const attemptsSum = scanned.failures.reduce((sum, row) => sum + (row.attempts ?? 0), 0);
  const capOrBudget = scanned.failures.some((row) => row.hitAttemptCap) || scanned.budgetHit === true;
  if (capOrBudget || attemptsSum > 200) {
    console.info("[clinic] placeConfirmedProcedures scan", {
      placed: scanned.planned.length,
      failed: scanned.failures.length,
      attemptsSum,
      ms: Date.now() - scanStarted,
      budgetHit: scanned.budgetHit === true,
    });
  }
  if (opts?.atomic && failures.length > 0) {
    return { placed: 0, placedIds: [], missingCabinNames, failures };
  }

  // Prefer confirming DOCTOR; else earliest episode care doctor (package Saxla
  // often runs as reception — still attribute to the care-team physician).
  let prescribedByPractitionerId: string | null = null;
  if (opts?.confirmedByUserId) {
    const actor = await prisma.practitioner.findFirst({
      where: { userId: opts.confirmedByUserId, active: true },
      select: { id: true, staffKind: true },
    });
    if (actor?.staffKind === "DOCTOR") prescribedByPractitionerId = actor.id;
  }
  if (!prescribedByPractitionerId && episodeId) {
    const { resolveEpisodePrescriberId } = await import(
      "@/domain/sanatorium/episode-care-team.service"
    );
    prescribedByPractitionerId = await resolveEpisodePrescriberId(
      episodeId,
      opts?.confirmedByUserId,
    );
  }
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const written: string[] = [];
  for (const row of scanned.planned) {
    const order = orderById.get(row.orderId);
    const accessCode = order?.accessCode?.trim() || (await generateUniqueAccessCode(row.organizationId));
    // Keep an existing stamp (package create / doctor prescribe); only fill when null.
    const stampPrescriber =
      order?.prescribedByPractitionerId ?? prescribedByPractitionerId ?? null;
    const seated = await updateProcedureOrderIfPresent(
      row.orderId,
      {
        status: "SCHEDULED",
        scheduledAt: row.slotStart,
        endsAt: row.slotEnd,
        resourceId: row.resourceId,
        confirmedAt: new Date(),
        confirmedByUserId: opts?.confirmedByUserId,
        ...(stampPrescriber ? { prescribedByPractitionerId: stampPrescriber } : {}),
        accessCode,
        bodyPart: row.bodyPart ?? undefined,
      },
      "placeConfirmedProcedures",
    );
    if (!seated) continue;
    written.push(row.orderId);
    await replaceProcedureAllocations(row.orderId, [
      {
        role: row.physicalRole,
        resourceId: row.resourceId,
        startsAt: row.slotStart,
        endsAt: row.slotEnd,
      },
      {
        role: "STAFF",
        practitionerId: row.staffId,
        startsAt: row.slotStart,
        endsAt: row.slotEnd,
      },
    ]);
  }

  return {
    placed: written.length,
    placedIds: written,
    missingCabinNames,
    failures,
  };
}

const ACCESS_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

  function randomAccessCode(): string {
    let out = "";
    for (let i = 0; i < 5; i++) {
    out += ACCESS_CODE_ALPHABET[Math.floor(Math.random() * ACCESS_CODE_ALPHABET.length)]!;
    }
    return out;
  }

  async function generateUniqueAccessCode(organizationId: string): Promise<string> {
    for (let attempt = 0; attempt < 50; attempt++) {
      const code = randomAccessCode();
      const exists = await prisma.procedureOrder.findFirst({
        where: { organizationId, accessCode: code },
        select: { id: true },
      });
      if (!exists) return code;
    }
    throw new Error("Unable to generate unique procedure access code");
  }

export async function loadOccupancyForScan(
  resourceIds: string[],
  staffIds: string[],
  fromYmd: string,
  horizonEndYmd: string,
): Promise<ScanAllocation[]> {
  if (resourceIds.length === 0 && staffIds.length === 0) return [];
  const from = bakuDayBounds(fromYmd).start;
  const to = bakuDayBounds(horizonEndYmd).start;
  const lookback = new Date(from.getTime() - 240 * 60_000);
  const rows = await prisma.procedureAllocation.findMany({
    where: {
      startsAt: { lt: to },
      endsAt: { gt: lookback },
      procedureOrder: { status: { notIn: ["CANCELLED", "NO_SHOW", "PROPOSED", "UNPAID_MISSED"] } },
      OR: [
        ...(resourceIds.length
          ? [{ role: { in: ["LOCATION" as const, "EQUIPMENT" as const] }, resourceId: { in: resourceIds } }]
          : []),
        ...(staffIds.length ? [{ role: "STAFF" as const, practitionerId: { in: staffIds } }] : []),
      ],
    },
    select: {
      role: true,
      resourceId: true,
      practitionerId: true,
      startsAt: true,
      endsAt: true,
      procedureOrderId: true,
      procedureOrder: {
        select: {
          procedureTypeId: true,
          procedureType: { select: { resourceGapMinutes: true } },
        },
      },
    },
  });
  return rows.map((row) => ({
    role: row.role,
    resourceId: row.resourceId,
    practitionerId: row.practitionerId,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    procedureOrderId: row.procedureOrderId,
    resourceGapMinutes: row.procedureOrder.procedureType?.resourceGapMinutes ?? 5,
    procedureTypeId: row.procedureOrder.procedureTypeId ?? null,
  }));
}

/** A named masseur stays in the pool on days they are not absent, even when the nurse roster posted someone else. */
export async function ensurePreferredStaffInPool(
  staffByTypeAndYmd: Map<string, ScanStaff[]>,
  orders: Array<{ procedureTypeId: string; preferredStaffId?: string | null }>,
  fromYmd: string,
  horizonEndYmd: string,
): Promise<void> {
  const ids = [...new Set(orders.map((order) => order.preferredStaffId).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0 || fromYmd >= horizonEndYmd) return;
  const people = await prisma.practitioner.findMany({
    where: { id: { in: ids }, active: true, staffKind: "MASSAGE" },
    select: { id: true, fullName: true, code: true },
  });
  if (people.length === 0) return;
  const personIds = people.map((person) => person.id);
  const typeIds = [
    ...new Set(orders.map((order) => order.procedureTypeId).filter((id): id is string => Boolean(id))),
  ];
  const from = bakuDayBounds(fromYmd).start;
  const to = bakuDayBounds(horizonEndYmd).start;
  const yearMonths = new Set<string>();
  {
    let cursor = fromYmd;
    while (cursor < horizonEndYmd) {
      yearMonths.add(cursor.slice(0, 7));
      cursor = addBakuDays(cursor, 1);
    }
  }
  const [absences, dayOffs, dutyHomes] = await Promise.all([
    prisma.staffAbsence.findMany({
      where: { practitionerId: { in: personIds }, startsOn: { lte: to }, endsOn: { gte: from } },
      select: { practitionerId: true, startsOn: true, endsOn: true },
    }),
    prisma.practitionerScheduleException.findMany({
      where: { practitionerId: { in: personIds }, kind: "DAY_OFF", date: { gte: from, lt: to } },
      select: { practitionerId: true, date: true },
    }),
    typeIds.length === 0 || yearMonths.size === 0
      ? Promise.resolve(
          [] as Array<{
            practitionerId: string | null;
            procedureTypeId: string;
            homeResourceId: string | null;
            roster: { yearMonth: string };
          }>,
        )
      : prisma.staffDutyLine.findMany({
          where: {
            practitionerId: { in: personIds },
            procedureTypeId: { in: typeIds },
            homeResourceId: { not: null },
            roster: {
              staffKind: "NURSE",
              status: "APPROVED",
              yearMonth: { in: [...yearMonths] },
            },
          },
          select: {
            practitionerId: true,
            procedureTypeId: true,
            homeResourceId: true,
            roster: { select: { yearMonth: true } },
          },
        }),
  ]);
  const absenceByPerson = new Map<string, Array<{ startsOn: Date; endsOn: Date }>>();
  for (const row of absences) {
    const list = absenceByPerson.get(row.practitionerId) ?? [];
    list.push(row);
    absenceByPerson.set(row.practitionerId, list);
  }
  const dayOffKey = new Set(dayOffs.map((row) => `${row.practitionerId}|${bakuDateKey(row.date)}`));
  /** yearMonth|procedureTypeId|practitionerId → home LOCATION */
  const homeByKey = new Map<string, string>();
  for (const row of dutyHomes) {
    if (!row.practitionerId || !row.homeResourceId) continue;
    homeByKey.set(
      `${row.roster.yearMonth}|${row.procedureTypeId}|${row.practitionerId}`,
      row.homeResourceId,
    );
  }
  const byId = new Map(people.map((person) => [person.id, person]));
  const ymds: string[] = [];
  let cursor = fromYmd;
  while (cursor < horizonEndYmd) {
    ymds.push(cursor);
    cursor = addBakuDays(cursor, 1);
  }
  for (const order of orders) {
    const person = order.preferredStaffId ? byId.get(order.preferredStaffId) : undefined;
    if (!person) continue;
    for (const ymd of ymds) {
      if (dayOffKey.has(`${person.id}|${ymd}`)) continue;
      if (isAbsentOnYmd(absenceByPerson.get(person.id) ?? [], ymd)) continue;
      const key = `${order.procedureTypeId}|${ymd}`;
      const homeResourceId =
        homeByKey.get(`${ymd.slice(0, 7)}|${order.procedureTypeId}|${person.id}`) ?? null;
      const list = staffByTypeAndYmd.get(key) ?? [];
      const existing = list.find((row) => row.id === person.id);
      if (existing) {
        if (!existing.homeResourceId && homeResourceId) {
          existing.homeResourceId = homeResourceId;
        }
      } else {
        list.push({
          id: person.id,
          fullName: person.fullName,
          code: person.code,
          homeResourceId,
        });
        staffByTypeAndYmd.set(key, list);
      }
    }
  }
}

export async function loadStaffByDayForScan(
  typeIds: string[],
  fromYmd: string,
  horizonEndYmd: string,
): Promise<Map<string, ScanStaff[]>> {
  const out = new Map<string, ScanStaff[]>();
  if (typeIds.length === 0 || fromYmd >= horizonEndYmd) return out;

  const skills = await prisma.practitionerSkill.findMany({
    where: {
      procedureTypeId: { in: typeIds },
      active: true,
      practitioner: { active: true, staffKind: { in: ["DOCTOR", "NURSE", "BATH", "MASSAGE"] } },
    },
    include: { practitioner: { select: { id: true, fullName: true, code: true } } },
  });
  const skilledByType = new Map<string, ScanStaff[]>();
  for (const typeId of typeIds) skilledByType.set(typeId, []);
  for (const skill of skills) {
    const list = skilledByType.get(skill.procedureTypeId) ?? [];
    list.push(skill.practitioner);
    skilledByType.set(skill.procedureTypeId, list);
  }
  const needsFallback = typeIds.some((typeId) => (skilledByType.get(typeId) ?? []).length === 0);
  const fallback = needsFallback
    ? await prisma.practitioner.findMany({
        where: { active: true, staffKind: { in: ["DOCTOR", "NURSE", "BATH", "MASSAGE"] } },
        orderBy: { code: "asc" },
        take: 20,
        select: { id: true, fullName: true, code: true },
      })
    : [];
  for (const typeId of typeIds) {
    if ((skilledByType.get(typeId) ?? []).length === 0) skilledByType.set(typeId, fallback);
  }

  const months = new Set<string>();
  let cursor = fromYmd;
  while (cursor < horizonEndYmd) {
    months.add(cursor.slice(0, 7));
    cursor = addBakuDays(cursor, 1);
  }
  const rosters = await prisma.staffDutyRoster.findMany({
    where: {
      organizationId: requestOrganizationId(),
      staffKind: "NURSE",
      yearMonth: { in: [...months] },
    },
    include: {
      lines: {
        include: { practitioner: { select: { id: true, code: true, fullName: true, active: true } } },
      },
      dayOverrides: {
        include: { practitioner: { select: { id: true, code: true, fullName: true, active: true } } },
      },
    },
  });
  const personIds = new Set<string>(fallback.map((person) => person.id));
  for (const roster of rosters) {
    for (const line of roster.lines) {
      if (line.practitioner?.active) personIds.add(line.practitioner.id);
    }
    for (const ov of roster.dayOverrides) {
      if (ov.practitioner?.active) personIds.add(ov.practitioner.id);
    }
  }
  const from = bakuDayBounds(fromYmd).start;
  const to = bakuDayBounds(horizonEndYmd).start;
  const [absences, dayOffs] = await Promise.all([
    personIds.size
      ? prisma.staffAbsence.findMany({
          where: { practitionerId: { in: [...personIds] }, startsOn: { lte: to }, endsOn: { gte: from } },
          select: { practitionerId: true, startsOn: true, endsOn: true },
        })
      : [],
    personIds.size
      ? prisma.practitionerScheduleException.findMany({
          where: {
            practitionerId: { in: [...personIds] },
            kind: "DAY_OFF",
            date: { gte: from, lt: to },
          },
          select: { practitionerId: true, date: true },
        })
      : [],
  ]);
  const absenceByPerson = new Map<string, Array<{ startsOn: Date; endsOn: Date }>>();
  for (const row of absences) {
    const list = absenceByPerson.get(row.practitionerId) ?? [];
    list.push(row);
    absenceByPerson.set(row.practitionerId, list);
  }
  const dayOffKey = new Set(dayOffs.map((row) => `${row.practitionerId}|${bakuDateKey(row.date)}`));

  const ymds: string[] = [];
  cursor = fromYmd;
  while (cursor < horizonEndYmd) {
    ymds.push(cursor);
    cursor = addBakuDays(cursor, 1);
  }
  for (const typeId of typeIds) {
    const skilled = skilledByType.get(typeId) ?? [];
    for (const ymd of ymds) {
      const yearMonth = ymd.slice(0, 7);
      const roster = rosters.find((row) => row.yearMonth === yearMonth) ?? null;
      const postedRows = (roster?.lines ?? []).filter(
        (line) => line.procedureTypeId === typeId && line.practitioner?.active,
      );
      const homeByPerson = new Map(
        postedRows.map((line) => [line.practitioner!.id, line.homeResourceId ?? null]),
      );
      const postedList = postedRows.map((line) => ({
        id: line.practitioner!.id,
        code: line.practitioner!.code,
        fullName: line.practitioner!.fullName,
        homeResourceId: homeByPerson.get(line.practitioner!.id) ?? null,
      }));
      const absentIds = postedList
        .filter(
          (person) =>
            dayOffKey.has(`${person.id}|${ymd}`) ||
            isAbsentOnYmd(absenceByPerson.get(person.id) ?? [], ymd),
        )
        .map((person) => person.id);
      const ov = roster?.dayOverrides.find(
        (row) => row.procedureTypeId === typeId && bakuDateKey(row.dutyDate) === ymd && row.practitioner?.active,
      );
      const dayOverride = ov?.practitioner
        ? {
            id: ov.practitioner.id,
            code: ov.practitioner.code,
            fullName: ov.practitioner.fullName,
            homeResourceId: homeByPerson.get(ov.practitioner.id) ?? null,
          }
        : null;
      const people = resolveDutyCandidates({
        rosterStatus: roster?.status ?? null,
        postedPractitionerId: postedList[0]?.id ?? null,
        posted: postedList[0] ?? null,
        postedStaff: postedList,
        absentIds,
        postedAbsent: postedList.length > 0 && absentIds.length === postedList.length,
        skilled,
        dayOverridePractitionerId: dayOverride?.id ?? null,
        dayOverride,
      }).map((person) => ({
        ...person,
        homeResourceId: person.homeResourceId ?? homeByPerson.get(person.id) ?? null,
      }));
      out.set(`${typeId}|${ymd}`, people);
    }
  }
  return out;
}
