/**
 * CLI-62 — open attendance day-buckets + same-day check-in helpers.
 * ADR: docs/adr/clinic-open-attendance.md
 */
import { prisma } from "@/lib/prisma";
import { requireRequestTenant } from "@/lib/request-tenant";
import {
  addBakuDays,
  bakuDateKey,
  bakuDayBounds,
  bakuHourMinute,
  parseBakuDateTime,
  todayBakuYmd,
} from "@/lib/baku-day";
import { listClinicDays, nextWorkingYmd } from "@/domain/planning/clinic-day";
import {
  packageBlockIsFull,
  packageBlockDayUseIsFull,
} from "@/domain/sanatorium/daily-package-cap";
import {
  loadEpisodeDailyCaps,
  quotaForGuestDay,
  type EpisodeDailyCaps,
} from "@/domain/sanatorium/block-daily-cap";
import { getTenantWorkHours } from "@/domain/settings/scheduling-settings";
import { requestOrganizationId } from "@/lib/request-organization";
import { cabinMatchesGuest } from "@/domain/procedure/resource-sex";
import {
  findSkilledFreePractitioner,
  listPhysicalRequirementResources,
  replaceProcedureAllocations,
} from "@/domain/procedure/procedure-allocation.service";

export type ProcedureSchedulingMode = "FIXED" | "OPEN";
export type ProcedureCheckInWindowMode = "STRICT" | "SAME_DAY";

import {
  compareOpenUnseatedFirst,
  isOpenSchedulingMode,
  isOpenUnseatedOrder,
} from "@/domain/procedure/open-attendance-order";

export {
  compareOpenUnseatedFirst,
  isOpenSchedulingMode,
  isOpenUnseatedOrder,
};

/**
 * OPEN without a cabin is a civil-day pin only (`scheduledAt` = day anchor, not an
 * appointment clock). It must not participate in FIXED wall-clock rest / overlap.
 * After nurse seat (`resourceId` set) it behaves like any timed row.
 */
export function orderCountsForWallClockRest(input: {
  status: string;
  schedulingMode?: string | null;
  resourceId?: string | null;
}): boolean {
  if (input.status === "NO_SHOW" || input.status === "PROPOSED") return false;
  if (isOpenSchedulingMode(input.schedulingMode) && !input.resourceId) return false;
  return true;
}

/** OPEN day-bucket rows burn quota only after attendance. */
export function openAttendanceBurnsQuota(status: string): boolean {
  return status === "CHECKED_IN" || status === "COMPLETED";
}

export async function resolveCheckInWindowSettings(now = new Date()): Promise<{
  mode: ProcedureCheckInWindowMode;
  sameDayUntil: Date | null;
  sameDayActive: boolean;
  dayStartHour: number;
  dayEndHour: number;
}> {
  const tenant = await requireRequestTenant();
  const mode: ProcedureCheckInWindowMode =
    tenant?.procedureCheckInWindow === "SAME_DAY" ? "SAME_DAY" : "STRICT";
  const sameDayUntil = tenant?.procedureCheckInSameDayUntil ?? null;
  const hours = await getTenantWorkHours();
  const today = todayBakuYmd(now);
  let sameDayActive = mode === "SAME_DAY";
  if (sameDayActive && sameDayUntil) {
    const untilYmd = bakuDateKey(sameDayUntil);
    if (today > untilYmd) sameDayActive = false;
  }
  return {
    mode,
    sameDayUntil,
    sameDayActive,
    dayStartHour: hours.dayStartHour,
    dayEndHour: hours.dayEndHour,
  };
}

/** True when check-in may ignore slot grace and use clinic open hours for this Baku day. */
export function isWithinClinicDayHours(
  now: Date,
  dayStartHour: number,
  dayEndHour: number,
): boolean {
  const ymd = bakuDateKey(now);
  const start = parseBakuDateTime(
    ymd,
    `${String(dayStartHour).padStart(2, "0")}:00`,
  );
  const end = parseBakuDateTime(
    ymd,
    `${String(dayEndHour).padStart(2, "0")}:00`,
  );
  const t = now.getTime();
  return t >= start.getTime() && t < end.getTime();
}

export function orderIsTodayBaku(
  scheduledAt: Date,
  now = new Date(),
): boolean {
  return bakuDateKey(scheduledAt) === todayBakuYmd(now);
}

/**
 * First working day in range where this code is not already pinned.
 * A different code may share the day. An in-package row also stops when its
 * block's distinct-code cap is full. Paid extras ignore that cap.
 * Returns null when nothing is left through horizonEndYmd.
 */
export function pickOpenAttendanceDay(input: {
  procedureCode: string;
  inPackage: boolean;
  quotaKey: string;
  dailyCap: number | null;
  /** DAILY_RATE unit cap; null = unused. */
  dailyUseCap?: number | null;
  startYmd: string;
  horizonEndYmd: string;
  workingYmds: string[];
  /** Baku YMD → procedure codes already on that day (package and extras). */
  codesOnDay: Map<string, Set<string>>;
  /** Baku YMD → quota block → in-package codes. Extras are not recorded here. */
  packageCodesOnDay: Map<string, Map<string, Set<string>>>;
}): string | null {
  for (const ymd of input.workingYmds) {
    if (ymd < input.startYmd || ymd > input.horizonEndYmd) continue;
    if (input.codesOnDay.get(ymd)?.has(input.procedureCode)) continue;
    const blockCodes = input.packageCodesOnDay.get(ymd)?.get(input.quotaKey);
    const day = parseBakuDateTime(ymd, "12:00");
    const slots = [...(blockCodes ?? [])].map((code) => ({
      code,
      start: day,
      inPackage: true,
      quotaKey: input.quotaKey,
    }));
    if (
      input.inPackage &&
      packageBlockDayUseIsFull({
        slots,
        day,
        quotaKey: input.quotaKey,
        cap: input.dailyUseCap,
      })
    ) {
      continue;
    }
    if (
      input.inPackage &&
      input.dailyCap != null &&
      packageBlockIsFull({
        slots,
        day,
        candidateCode: input.procedureCode,
        quotaKey: input.quotaKey,
        cap: input.dailyCap,
      })
    ) {
      continue;
    }
    return ymd;
  }
  return null;
}

/** Remember a placed code. In-package rows also fill the block-cap set. */
export function noteOpenAttendanceDay(
  codesOnDay: Map<string, Set<string>>,
  packageCodesOnDay: Map<string, Map<string, Set<string>>>,
  ymd: string,
  procedureCode: string,
  inPackage: boolean,
  quotaKey: string,
): void {
  const codes = codesOnDay.get(ymd) ?? new Set<string>();
  codes.add(procedureCode);
  codesOnDay.set(ymd, codes);
  if (!inPackage) return;
  const byQuota = packageCodesOnDay.get(ymd) ?? new Map<string, Set<string>>();
  const block = byQuota.get(quotaKey) ?? new Set<string>();
  block.add(procedureCode);
  byQuota.set(quotaKey, block);
  packageCodesOnDay.set(ymd, byQuota);
}

/**
 * Pin OPEN rows onto working days through the day before checkout. Different codes share a day.
 * The checkout day is included only when `checkoutMorning` is set.
 * The same code goes to the next working day. No cabin.
 * `scheduledAt` is the Baku civil-day anchor only (dayStartHour stamp) — UI hides
 * the clock; planners must use `orderCountsForWallClockRest` so the stamp never
 * blocks FIXED / paid-extra seating the same day.
 */
export async function pinOpenAttendanceOrders(
  orderIds: string[],
  opts?: {
    confirmedByUserId?: string;
    scheduleBefore?: Date;
    startAt?: Date;
    /** When set (reseat/recalc), pin each order to that Baku YMD instead of consecutive days. */
    pinYmdByOrderId?: Record<string, string>;
    /** Stay endsOn is the checkout day. It is inside the horizon only after the guest agrees. */
    checkoutMorning?: boolean;
  },
): Promise<{
  placed: number;
  placedIds: string[];
  missingCabinNames: string[];
  failures: Array<{
    orderId: string;
    procedureCode: string;
    procedureName: string;
    reason: string;
    ymd?: string;
  }>;
}> {
  if (orderIds.length === 0) {
    return { placed: 0, placedIds: [], missingCabinNames: [], failures: [] };
  }
  const orders = await prisma.procedureOrder.findMany({
    where: { id: { in: orderIds } },
    include: {
      procedureType: { select: { id: true, durationMin: true, openAttendance: true } },
      clinicalEpisode: { select: { programInstance: { select: { endsOn: true } } } },
    },
  });
  if (orders.length === 0) {
    return { placed: 0, placedIds: [], missingCabinNames: [], failures: [] };
  }

  const workHours = await getTenantWorkHours();
  const now =
    opts?.startAt && !Number.isNaN(opts.startAt.getTime())
      ? opts.startAt
      : new Date();
  let cursorYmd = bakuDateKey(now);
  let horizonEndYmd = addBakuDays(cursorYmd, 21);
  if (opts?.scheduleBefore && !Number.isNaN(opts.scheduleBefore.getTime())) {
    const checkoutYmd = bakuDateKey(opts.scheduleBefore);
    horizonEndYmd = opts.checkoutMorning ? checkoutYmd : addBakuDays(checkoutYmd, -1);
  } else {
    for (const order of orders) {
      const endsOn = order.clinicalEpisode?.programInstance?.endsOn;
      if (endsOn && !Number.isNaN(endsOn.getTime())) {
        const ymd = addBakuDays(bakuDateKey(endsOn), opts?.checkoutMorning ? 0 : -1);
        if (ymd < horizonEndYmd) horizonEndYmd = ymd;
      }
    }
  }
  for (const pin of Object.values(opts?.pinYmdByOrderId ?? {})) {
    if (pin && pin > horizonEndYmd) horizonEndYmd = pin;
  }
  const clinicDays = await listClinicDays(cursorYmd, addBakuDays(horizonEndYmd, 7));
  if (!clinicDays.some((d) => d.working && d.ymd === cursorYmd)) {
    const next = nextWorkingYmd(clinicDays, cursorYmd);
    if (next) cursorYmd = next;
  }
  const workingYmds = clinicDays.filter((day) => day.working).map((day) => day.ymd);
  const codesOnDay = new Map<string, Set<string>>();
  const packageCodesOnDay = new Map<string, Map<string, Set<string>>>();
  const episodeIds = [
    ...new Set(orders.map((row) => row.clinicalEpisodeId).filter((id): id is string => Boolean(id))),
  ];
  const capsByEpisode = new Map<string, EpisodeDailyCaps>();
  for (const episodeId of episodeIds) {
    if (orders.some((row) => row.clinicalEpisodeId === episodeId && row.inPackage)) {
      capsByEpisode.set(episodeId, await loadEpisodeDailyCaps(episodeId));
    }
  }
  if (episodeIds.length > 0) {
    const existing = await prisma.procedureOrder.findMany({
      where: {
        clinicalEpisodeId: { in: episodeIds },
        id: { notIn: orderIds },
        schedulingMode: "OPEN",
        status: { notIn: ["CANCELLED", "NO_SHOW", "UNPAID_MISSED"] },
      },
      select: {
        procedureCode: true,
        scheduledAt: true,
        inPackage: true,
        packageQuotaCode: true,
        clinicalEpisodeId: true,
      },
    });
    for (const row of existing) {
      const ymd = bakuDateKey(row.scheduledAt);
      const quota = quotaForGuestDay(
        row.clinicalEpisodeId ? capsByEpisode.get(row.clinicalEpisodeId) ?? null : null,
        {
          inPackage: row.inPackage,
          packageQuotaCode: row.packageQuotaCode,
          procedureCode: row.procedureCode,
        },
      );
      noteOpenAttendanceDay(
        codesOnDay,
        packageCodesOnDay,
        ymd,
        row.procedureCode,
        row.inPackage,
        quota.quotaKey,
      );
    }
  }

  const { resolveEpisodePrescriberId } = await import(
    "@/domain/sanatorium/episode-care-team.service"
  );
  const prescriberByEpisode = new Map<string, string | null>();
  for (const eid of episodeIds) {
    prescriberByEpisode.set(
      eid,
      await resolveEpisodePrescriberId(eid, opts?.confirmedByUserId),
    );
  }

  const placedIds: string[] = [];
  const failures: Array<{
    orderId: string;
    procedureCode: string;
    procedureName: string;
    reason: string;
    ymd?: string;
  }> = [];

  // Preserve caller order (modal / prescribe sequence), not DB findMany order.
  const byId = new Map(orders.map((row) => [row.id, row]));
  const ordered = orderIds
    .map((id) => byId.get(id))
    .filter((row): row is (typeof orders)[number] => Boolean(row));

  for (const order of ordered) {
    const pinned = opts?.pinYmdByOrderId?.[order.id];
    const quota = quotaForGuestDay(
      order.clinicalEpisodeId ? capsByEpisode.get(order.clinicalEpisodeId) ?? null : null,
      {
        inPackage: order.inPackage,
        packageQuotaCode: order.packageQuotaCode,
        procedureCode: order.procedureCode,
      },
    );
    let ymd: string | null = pinned ?? null;
    if (pinned) {
      const day = clinicDays.find((d) => d.ymd === pinned);
      if (!day?.working) {
        ymd = nextWorkingYmd(clinicDays, pinned);
      }
    } else {
      ymd = pickOpenAttendanceDay({
        procedureCode: order.procedureCode,
        inPackage: order.inPackage,
        quotaKey: quota.quotaKey,
        dailyCap: quota.dailyCap,
        dailyUseCap: quota.dailyUseCap,
        startYmd: cursorYmd,
        horizonEndYmd,
        workingYmds,
        codesOnDay,
        packageCodesOnDay,
      });
    }
    if (!ymd || ymd > horizonEndYmd || !clinicDays.some((d) => d.ymd === ymd && d.working)) {
      failures.push({
        orderId: order.id,
        procedureCode: order.procedureCode,
        procedureName: order.procedureName,
        reason: "no_slot",
        ymd: ymd ?? horizonEndYmd,
      });
      continue;
    }
    const duration = order.procedureType?.durationMin ?? 30;
    const scheduledAt = parseBakuDateTime(
      ymd,
      `${String(workHours.dayStartHour).padStart(2, "0")}:00`,
    );
    const endsAt = new Date(scheduledAt.getTime() + duration * 60_000);
    const procedureTypeId = order.procedureTypeId ?? order.procedureType?.id ?? null;
    // OPEN is a day queue, not an exclusive wall-clock seat — SOFT + roster/skill.
    const staffId = procedureTypeId
      ? await resolveStaffForOpenAttendancePin({
          procedureTypeId,
          startsAt: scheduledAt,
          endsAt,
          preferredPractitionerId: order.preferredPractitionerId,
          excludeOrderId: order.id,
        })
      : null;
    if (!staffId) {
      failures.push({
        orderId: order.id,
        procedureCode: order.procedureCode,
        procedureName: order.procedureName,
        reason: "staff_missing",
        ymd,
      });
      continue;
    }
    const accessCode =
      order.accessCode?.trim() ||
      (await generateUniqueAccessCode(order.organizationId));
    const { updateProcedureOrderIfPresent } = await import(
      "@/domain/procedure/procedure-order-if-present"
    );
    const stampPrescriber =
      order.prescribedByPractitionerId ??
      (order.clinicalEpisodeId
        ? (prescriberByEpisode.get(order.clinicalEpisodeId) ?? null)
        : null);
    const written = await updateProcedureOrderIfPresent(
      order.id,
      {
        status: "SCHEDULED",
        schedulingMode: "OPEN",
        scheduledAt,
        endsAt,
        resourceId: null,
        confirmedAt: new Date(),
        confirmedByUserId: opts?.confirmedByUserId,
        ...(stampPrescriber ? { prescribedByPractitionerId: stampPrescriber } : {}),
        accessCode,
      },
      "pinOpenAttendance",
    );
    if (!written) continue;
    await replaceProcedureAllocations(order.id, [
      {
        role: "STAFF",
        practitionerId: staffId,
        startsAt: scheduledAt,
        endsAt,
      },
    ]);
    placedIds.push(order.id);
    noteOpenAttendanceDay(
      codesOnDay,
      packageCodesOnDay,
      ymd,
      order.procedureCode,
      order.inPackage,
      quota.quotaKey,
    );
  }

  return {
    placed: placedIds.length,
    placedIds,
    missingCabinNames: [],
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

/**
 * Nurse for an OPEN day-bucket: day override → APPROVED post → preferred skill →
 * skilled pool when unposted. SOFT so many OPEN rows can share one nurse that day.
 */
export async function resolveStaffForOpenAttendancePin(input: {
  procedureTypeId: string;
  startsAt: Date;
  endsAt: Date;
  preferredPractitionerId?: string | null;
  excludeOrderId?: string;
}): Promise<string | null> {
  const staff = await findSkilledFreePractitioner({
    procedureTypeId: input.procedureTypeId,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    preferPractitionerId: input.preferredPractitionerId,
    excludeOrderId: input.excludeOrderId,
    staffMode: "SOFT",
    skillWhenUnposted: true,
  });
  return staff?.id ?? null;
}

async function pickStaffForSeat(
  procedureTypeId: string,
  preferredPractitionerId?: string | null,
  window?: { startsAt: Date; endsAt: Date; excludeOrderId?: string },
): Promise<string | null> {
  if (window) {
    const fromRoster = await resolveStaffForOpenAttendancePin({
      procedureTypeId,
      startsAt: window.startsAt,
      endsAt: window.endsAt,
      preferredPractitionerId,
      excludeOrderId: window.excludeOrderId,
    });
    if (fromRoster) return fromRoster;
  }
  if (preferredPractitionerId) {
    const preferred = await prisma.practitionerSkill.findFirst({
      where: {
        procedureTypeId,
        practitionerId: preferredPractitionerId,
        practitioner: { active: true },
      },
      select: { practitionerId: true },
    });
    if (preferred) return preferred.practitionerId;
  }
  const skill = await prisma.practitionerSkill.findFirst({
    where: { procedureTypeId, practitioner: { active: true } },
    select: { practitionerId: true },
    orderBy: { practitionerId: "asc" },
  });
  return skill?.practitionerId ?? null;
}

/**
 * Stamp factual occupancy on check-in. Never rewrites plan scheduledAt/endsAt.
 * Keeps plan STAFF / cabin from allocations when present; otherwise picks.
 */
async function applyActualOccupancyOnCheckIn(input: {
  orderId: string;
  resourceId: string;
  durationMin: number;
  physicalRole: "LOCATION" | "EQUIPMENT";
  procedureTypeId: string | null;
  preferredPractitionerId?: string | null;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const actualEndsAt = new Date(now.getTime() + input.durationMin * 60_000);

  const existingStaff = await prisma.procedureAllocation.findFirst({
    where: { procedureOrderId: input.orderId, role: "STAFF", practitionerId: { not: null } },
    select: { practitionerId: true },
  });
  let staffId = existingStaff?.practitionerId ?? null;
  if (!staffId && input.procedureTypeId) {
    staffId = await pickStaffForSeat(input.procedureTypeId, input.preferredPractitionerId, {
      startsAt: now,
      endsAt: actualEndsAt,
      excludeOrderId: input.orderId,
    });
  }

  const { updateProcedureOrderIfPresent } = await import(
    "@/domain/procedure/procedure-order-if-present"
  );
  const moved = await updateProcedureOrderIfPresent(
    input.orderId,
    {
      resourceId: input.resourceId,
      actualStartsAt: now,
      actualEndsAt,
      manuallyAdjusted: true,
    },
    "applyActualOccupancyOnCheckIn",
  );
  if (!moved) return;
  await replaceProcedureAllocations(input.orderId, [
    {
      role: input.physicalRole,
      resourceId: input.resourceId,
      startsAt: now,
      endsAt: actualEndsAt,
    },
    ...(staffId
      ? [
          {
            role: "STAFF" as const,
            practitionerId: staffId,
            startsAt: now,
            endsAt: actualEndsAt,
          },
        ]
      : []),
  ]);
  return {
    id: input.orderId,
    actualStartsAt: now,
    actualEndsAt,
    resourceId: input.resourceId,
  };
}

/**
 * Seat an OPEN order onto its planned cabin (or a free matching cabin) starting now.
 * Plan scheduledAt/endsAt stay; factual window goes to actualStartsAt/actualEndsAt.
 */
export async function seatOpenAttendanceNow(orderId: string, now = new Date()) {
  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: {
      procedureType: { include: { requirements: true } },
      patientRef: { select: { sex: true } },
      allocations: {
        where: { role: { in: ["LOCATION", "EQUIPMENT"] } },
        select: { resourceId: true, role: true },
      },
    },
  });
  if (!order) throw new Error("Procedure not found");
  const pt = order.procedureType;
  if (!pt) throw new Error("Procedure type missing");
  const duration = pt.durationMin ?? 30;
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

  const plannedCabin =
    order.resourceId ??
    order.allocations.find((row) => row.resourceId)?.resourceId ??
    null;

  async function cabinFreeNow(resourceId: string, capacity: number): Promise<boolean> {
    const busy = await prisma.procedureOrder.count({
      where: {
        resourceId,
        id: { not: orderId },
        OR: [
          { status: "CHECKED_IN" },
          {
            status: "SCHEDULED",
            actualStartsAt: { not: null },
            OR: [{ actualEndsAt: null }, { actualEndsAt: { gt: now } }],
          },
        ],
      },
    });
    if (busy >= capacity) return false;
    const overlap = await prisma.resourceBooking.findFirst({
      where: {
        resourceId,
        startsAt: { lt: new Date(now.getTime() + duration * 60_000) },
        endsAt: { gt: now },
        procedureOrder: {
          status: { notIn: ["CANCELLED", "NO_SHOW", "UNPAID_MISSED", "PROPOSED"] },
          id: { not: orderId },
        },
      },
      select: { id: true },
    });
    return !overlap;
  }

  let chosen: string | null = null;
  if (plannedCabin) {
    const planned = await prisma.resource.findUnique({
      where: { id: plannedCabin },
      select: { id: true, capacity: true },
    });
    if (planned && (await cabinFreeNow(planned.id, planned.capacity ?? 1))) {
      chosen = planned.id;
    }
  }
  if (!chosen) {
    const candidates = await listPhysicalRequirementResources(pt);
    const guestSex = order.patientRef?.sex ?? null;
    const matching = candidates.filter((row) =>
      cabinMatchesGuest(row.sexAudience, guestSex),
    );
    if (matching.length === 0) {
      throw new Error("No matching cabin for open attendance seat");
    }
    for (const resource of matching) {
      if (!(await cabinFreeNow(resource.id, resource.capacity ?? 1))) continue;
      chosen = resource.id;
      break;
    }
  }
  if (!chosen) throw new Error("All matching cabins are busy");
  void requestOrganizationId;
  return applyActualOccupancyOnCheckIn({
    orderId,
    resourceId: chosen,
    durationMin: duration,
    physicalRole,
    procedureTypeId: pt.id,
    preferredPractitionerId: order.preferredPractitionerId,
    now,
  });
}

/** Rebase FIXED occupancy to now on the same cabin; keep scheduledAt/endsAt as plan. */
export async function rebaseFixedOccupancyToNow(
  orderId: string,
  resourceId: string,
  now = new Date(),
) {
  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: { procedureType: { include: { requirements: true } } },
  });
  if (!order) throw new Error("Procedure not found");
  const pt = order.procedureType;
  const duration =
    pt?.durationMin ??
    (order.endsAt
      ? Math.max(
          5,
          Math.round((order.endsAt.getTime() - order.scheduledAt.getTime()) / 60_000),
        )
      : 30);
  const physicalReq = pt?.requirements?.find(
    (req) => req.role === "LOCATION" || req.role === "EQUIPMENT",
  );
  const physicalRole: "LOCATION" | "EQUIPMENT" =
    physicalReq?.role === "LOCATION"
      ? "LOCATION"
      : physicalReq?.role === "EQUIPMENT"
        ? "EQUIPMENT"
        : pt?.resourceKind === "ROOM"
          ? "LOCATION"
          : "EQUIPMENT";
  return applyActualOccupancyOnCheckIn({
    orderId,
    resourceId,
    durationMin: duration,
    physicalRole,
    procedureTypeId: pt?.id ?? null,
    preferredPractitionerId: order.preferredPractitionerId,
    now,
  });
}

export type OpenAttendanceBand = {
  procedureCode: string;
  procedureName: string;
  resourceCodes: string[];
  /** Still unseated for the whole civil day. Same number on both halves. */
  waiting: number;
  /** CHECKED_IN right now. */
  inCabin: number;
  /** CHECKED_IN or COMPLETED with a check-in before lunch. */
  arrivedBeforeLunch: number;
  /** CHECKED_IN or COMPLETED with a check-in at or after lunch start. */
  arrivedAfterLunch: number;
  /** Seats across the cabins of this procedure. */
  capacity: number;
};

type OpenAttendanceRow = {
  procedureCode: string;
  procedureName: string;
  status: string;
  resourceId: string | null;
  checkedInAt: Date | null;
  procedureTypeId: string | null;
};

/** Group a civil day's OPEN rows into per-procedure queue bands. */
export function summarizeOpenAttendanceBands(
  rows: OpenAttendanceRow[],
  resourceCodesByTypeId: Map<string, string[]>,
  capacityByResourceCode: Map<string, number>,
  lunchStartHour: number,
): OpenAttendanceBand[] {
  const byCode = new Map<string, OpenAttendanceBand>();
  for (const row of rows) {
    let band = byCode.get(row.procedureCode);
    if (!band) {
      const codes = row.procedureTypeId
        ? resourceCodesByTypeId.get(row.procedureTypeId) ?? []
        : [];
      const capacity = codes.reduce(
        (sum, code) => sum + (capacityByResourceCode.get(code) ?? 1),
        0,
      );
      band = {
        procedureCode: row.procedureCode,
        procedureName: row.procedureName,
        resourceCodes: codes,
        waiting: 0,
        inCabin: 0,
        arrivedBeforeLunch: 0,
        arrivedAfterLunch: 0,
        capacity,
      };
      byCode.set(row.procedureCode, band);
    }
    if (row.status === "SCHEDULED" && !row.resourceId) {
      band.waiting += 1;
      continue;
    }
    if (row.status === "CHECKED_IN") band.inCabin += 1;
    if (row.status !== "CHECKED_IN" && row.status !== "COMPLETED") continue;
    if (!row.checkedInAt) continue;
    const { hour } = bakuHourMinute(row.checkedInAt);
    if (hour < lunchStartHour) band.arrivedBeforeLunch += 1;
    else band.arrivedAfterLunch += 1;
  }
  return [...byCode.values()].filter(
    (band) =>
      band.resourceCodes.length > 0 &&
      (band.waiting > 0 || band.inCabin > 0 || band.arrivedBeforeLunch > 0 || band.arrivedAfterLunch > 0),
  );
}

export async function loadOpenAttendanceForesight(date: Date): Promise<{
  waiting: number;
  inCabin: number;
  capacity: number;
  bands: OpenAttendanceBand[];
  rows: Array<{
    id: string;
    procedureCode: string;
    procedureName: string;
    patientRefId: string;
    status: string;
    resourceId: string | null;
  }>;
}> {
  const ymd = bakuDateKey(date);
  const { start, end } = bakuDayBounds(ymd);
  const hours = await getTenantWorkHours();
  const rows = await prisma.procedureOrder.findMany({
    where: {
      schedulingMode: "OPEN",
      scheduledAt: { gte: start, lt: end },
      status: { in: ["SCHEDULED", "CHECKED_IN", "COMPLETED"] },
      NOT: { clinicalEpisode: { status: "CLOSED" } },
    },
    select: {
      id: true,
      procedureCode: true,
      procedureName: true,
      patientRefId: true,
      status: true,
      resourceId: true,
      procedureTypeId: true,
      checkedInAt: true,
    },
    orderBy: { scheduledAt: "asc" },
    take: 500,
  });
  const typeIds = [
    ...new Set(rows.map((r) => r.procedureTypeId).filter((id): id is string => Boolean(id))),
  ];
  const resourceCodesByTypeId = new Map<string, string[]>();
  const capacityByResourceCode = new Map<string, number>();
  if (typeIds.length > 0) {
    const types = await prisma.procedureType.findMany({
      where: { id: { in: typeIds } },
      include: { requirements: true },
    });
    const codes = new Set<string>();
    for (const pt of types) {
      const ptCodes: string[] = [];
      for (const req of pt.requirements) {
        if (
          (req.role === "LOCATION" || req.role === "EQUIPMENT") &&
          req.resourceCode
        ) {
          ptCodes.push(req.resourceCode);
          codes.add(req.resourceCode);
        }
      }
      if (pt.resourceCode) {
        ptCodes.push(pt.resourceCode);
        codes.add(pt.resourceCode);
      }
      resourceCodesByTypeId.set(pt.id, [...new Set(ptCodes)]);
    }
    if (codes.size > 0) {
      const resources = await prisma.resource.findMany({
        where: { code: { in: [...codes] } },
        select: { code: true, capacity: true },
      });
      for (const resource of resources) {
        capacityByResourceCode.set(resource.code, resource.capacity ?? 1);
      }
    }
  }
  const bands = summarizeOpenAttendanceBands(
    rows,
    resourceCodesByTypeId,
    capacityByResourceCode,
    hours.lunchStartHour,
  );
  const waiting = bands.reduce((sum, band) => sum + band.waiting, 0);
  const inCabin = bands.reduce((sum, band) => sum + band.inCabin, 0);
  const capacity = bands.reduce((sum, band) => sum + band.capacity, 0);
  return {
    waiting,
    inCabin,
    capacity,
    bands,
    rows: rows.map((r) => ({
      id: r.id,
      procedureCode: r.procedureCode,
      procedureName: r.procedureName,
      patientRefId: r.patientRefId,
      status: r.status,
      resourceId: r.resourceId,
    })),
  };
}

/**
 * Reseat movable OPEN sessions of each code in calendar order.
 * A new id in `appendIds` goes after sessions already on the plan.
 * Started, completed, paid, and hand-moved rows keep their day and occupy it.
 * Closed days are skipped. Sessions that do not fit stay put and come back as misses.
 */
export async function compactOpenRegimeQueues(
  episodeId: string,
  procedureCodes: string[],
  opts?: { appendIds?: string[]; checkoutMorning?: boolean },
): Promise<
  Array<{ orderId: string; procedureCode: string; procedureName: string; reason: string; ymd?: string }>
> {
  const codes = [...new Set(procedureCodes.map((code) => code.trim()).filter(Boolean))];
  if (codes.length === 0) return [];
  const append = new Set(opts?.appendIds ?? []);
  const episode = await prisma.clinicalEpisode.findUnique({
    where: { id: episodeId },
    select: { programInstance: { select: { endsOn: true } } },
  });
  const rows = await prisma.procedureOrder.findMany({
    where: {
      clinicalEpisodeId: episodeId,
      procedureCode: { in: codes },
      schedulingMode: "OPEN",
      status: { notIn: ["CANCELLED", "UNPAID_MISSED"] },
    },
    select: {
      id: true,
      procedureCode: true,
      procedureName: true,
      status: true,
      scheduledAt: true,
      createdAt: true,
      manuallyAdjusted: true,
      checkedInAt: true,
      inPackage: true,
    },
  });
  const today = todayBakuYmd();
  const checkoutYmd = episode?.programInstance?.endsOn
    ? bakuDateKey(episode.programInstance.endsOn)
    : null;
  const horizonEnd = checkoutYmd
    ? opts?.checkoutMorning
      ? checkoutYmd
      : addBakuDays(checkoutYmd, -1)
    : addBakuDays(today, 60);
  const failures: Array<{
    orderId: string;
    procedureCode: string;
    procedureName: string;
    reason: string;
    ymd?: string;
  }> = [];
  const pin: Record<string, string> = {};
  const movableIds: string[] = [];
  for (const code of codes) {
    const ofCode = rows.filter((row) => row.procedureCode === code);
    const movable = ofCode.filter((row) => {
      if (row.manuallyAdjusted || row.checkedInAt) return false;
      if (row.inPackage) return row.status === "PROPOSED" || row.status === "SCHEDULED";
      return row.status === "PENDING_PAY";
    });
    const movableIdsOfCode = new Set(movable.map((row) => row.id));
    const occupied = new Set(
      ofCode
        .filter((row) => !movableIdsOfCode.has(row.id))
        .map((row) => bakuDateKey(row.scheduledAt)),
    );
    const sorted = [...movable].sort((a, b) => {
      const aNew = append.has(a.id) ? 1 : 0;
      const bNew = append.has(b.id) ? 1 : 0;
      if (aNew !== bNew) return aNew - bNew;
      if (aNew === 1) return a.createdAt.getTime() - b.createdAt.getTime();
      const byDay = a.scheduledAt.getTime() - b.scheduledAt.getTime();
      return byDay !== 0 ? byDay : a.createdAt.getTime() - b.createdAt.getTime();
    });
    const startYmd = sorted.reduce((min, row) => {
      if (append.has(row.id)) return min;
      const ymd = bakuDateKey(row.scheduledAt);
      return ymd < min ? ymd : min;
    }, today);
    const from = startYmd < today ? today : startYmd;
    const clinicDays = await listClinicDays(from, horizonEnd);
    const working = clinicDays
      .filter((day) => day.working && day.ymd >= from && day.ymd <= horizonEnd)
      .map((day) => day.ymd);
    let cursor = 0;
    for (const row of sorted) {
      while (cursor < working.length && occupied.has(working[cursor]!)) cursor += 1;
      const ymd = working[cursor];
      if (!ymd) {
        failures.push({
          orderId: row.id,
          procedureCode: row.procedureCode,
          procedureName: row.procedureName,
          reason: "no_slot",
          ymd: horizonEnd,
        });
        continue;
      }
      occupied.add(ymd);
      cursor += 1;
      pin[row.id] = ymd;
      movableIds.push(row.id);
    }
  }
  if (movableIds.length > 0) {
    const seat = await pinOpenAttendanceOrders(movableIds, {
      pinYmdByOrderId: pin,
      scheduleBefore: episode?.programInstance?.endsOn ?? undefined,
      checkoutMorning: opts?.checkoutMorning,
    });
    failures.push(...seat.failures);
  }
  return failures;
}
