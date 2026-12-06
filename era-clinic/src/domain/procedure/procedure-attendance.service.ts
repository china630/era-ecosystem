import type { ProcedureCheckInChannel, ProcedureOrder } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRequestTenant } from "@/lib/request-tenant";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { verifyGuestQrToken } from "@era/satellite-kit";
import { rescheduleProcedureOrder } from "@/lib/procedure-scheduling.service";
import {
  addMinutes,
  isWithinCheckInWindow,
  isWithinDynamicCheckInWindow,
  resolveCheckInDeadline,
} from "@/domain/procedure/procedure-check-in-window";
import { getSchedulingSettings } from "@/domain/settings/scheduling-settings";
import {
  AWAITING_PACKAGE_REASON,
  resolveProcedureCharge,
  postProcedureFolioCharge,
  logProcedureCharge,
} from "@/domain/procedure/procedure-charge.service";
import {
  extraNeedsPaperTicket,
  isClinicElektrawebDualRun,
} from "@/domain/procedure/extra-ticket";
import type { ResourceBusyDetails } from "@/domain/procedure/resource-busy-message";

export type { ResourceBusyDetails } from "@/domain/procedure/resource-busy-message";

async function stampHotelFolioReceived(externalRef: string) {
  const {
    PEER_SATELLITE_HOTEL,
    resolvePeerSatelliteBaseUrl,
    resolveSatelliteEventServiceToken,
  } = await import("@era/satellite-kit");
  const token = resolveSatelliteEventServiceToken();
  const { getClinicHotelOrganizationId } = await import("@/domain/physio/clinic-cutover.service");
  const hotelOrg =
    (await getClinicHotelOrganizationId()) ||
    process.env.ERA_HOTEL_ORGANIZATION_ID?.trim() ||
    "";
  if (!token || !hotelOrg) return;
  let hotelBase: string;
  try {
    hotelBase = (
      await resolvePeerSatelliteBaseUrl({
        organizationId: hotelOrg,
        satelliteKey: PEER_SATELLITE_HOTEL,
      })
    ).baseUrl;
  } catch {
    return;
  }
  await fetch(`${hotelBase}/api/internal/v1/folio-charges/received`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ organizationId: hotelOrg, externalRef }),
  }).catch(() => null);
}

export {
  isWithinCheckInWindow,
  addMinutes,
  resolveCheckInDeadline,
  isWithinDynamicCheckInWindow,
} from "@/domain/procedure/procedure-check-in-window";

export class ProcedureAttendanceError extends Error {
  constructor(
    message: string,
    public code:
      | "NOT_FOUND"
      | "INVALID_TRANSITION"
      | "QR_REQUIRED"
      | "QR_MISMATCH"
      | "CODE_REQUIRED"
      | "CODE_MISMATCH"
      | "CODE_DISABLED"
      | "CHECK_IN_MODE_MISMATCH"
      | "NOT_IN_CHECKIN_WINDOW"
      | "RESOURCE_BUSY"
      | "OVERRIDE_FORBIDDEN"
      | "TICKET_REQUIRED"
      | "MIXED_PATIENT"
      | "CABIN_REQUIRED",
    public details?: ResourceBusyDetails,
  ) {
    super(message);
    this.name = "ProcedureAttendanceError";
  }
}

/** Audit / overrideReason stamp for SA plan-fact check-in (matrix A check-in). */
export const SA_PLAN_FACT_CHECK_IN_REASON = "SA_PLAN_FACT_CHECK_IN";
/** Matrix SA A NO_SHOW. */
export const SA_ADMIN_NO_SHOW_REASON = "SA_ADMIN_NO_SHOW";
/** Matrix SA A Restore (undo mistaken check-in / no-show). */
export const SA_ADMIN_RESTORE_REASON = "SA_ADMIN_RESTORE";
/** SA past OPEN day attended (no cabin / no live window). */
export const SA_OPEN_DAY_ATTENDED_REASON = "SA_OPEN_DAY_ATTENDED";
/** SA past OPEN day missed — cancel without FIXED NO_SHOW burn. */
export const SA_OPEN_MISSED_REASON = "SA_OPEN_MISSED";

/** Nest / BFF body for attendance errors (includes RESOURCE_BUSY details). */
export function attendanceErrorBody(err: ProcedureAttendanceError): {
  error: string;
  code: ProcedureAttendanceError["code"];
  details?: ResourceBusyDetails;
} {
  return {
    error: err.message,
    code: err.code,
    ...(err.details ? { details: err.details } : {}),
  };
}

export type AttendanceActor = {
  userId: string;
  canOverrideCheckIn: boolean;
};

async function getGrace() {
  try {
    const tenant = await requireRequestTenant();
    const derivedMode: "QR" | "MANUAL" =
      tenant?.checkInRequiresQr === false ? "MANUAL" : "QR";
    const procedureCheckInMode: "QR" | "CODE" | "MANUAL" =
      tenant?.procedureCheckInMode ?? derivedMode;
    return {
      beforeMin: tenant?.procedureCheckInGraceBeforeMin ?? 5,
      afterMin: tenant?.procedureCheckInGraceAfterMin ?? 15,
      checkInRequiresQr: procedureCheckInMode === "QR",
      procedureCheckInMode,
    };
  } catch {
    return {
      beforeMin: 5,
      afterMin: 15,
      checkInRequiresQr: true,
      procedureCheckInMode: "QR",
    };
  }
}

/** Effective endsAt for an order (fallback: scheduledAt + type duration). */
export async function resolveOrderEndsAt(order: {
  id: string;
  scheduledAt: Date;
  endsAt: Date | null;
  procedureTypeId?: string | null;
}): Promise<Date> {
  if (order.endsAt) return order.endsAt;
  let durationMin = 15;
  if (order.procedureTypeId) {
    const pt = await prisma.procedureType.findUnique({
      where: { id: order.procedureTypeId },
      select: { durationMin: true },
    });
    if (pt?.durationMin) durationMin = pt.durationMin;
  }
  return addMinutes(order.scheduledAt, durationMin);
}

/**
 * True when an active booking overlaps (endsAt, endsAt+gap] on this resource
 * (the planned turnover gap into the next slot).
 */
export async function isNextGapOccupied(
  resourceId: string | null | undefined,
  endsAt: Date,
  gapMinutes: number,
  excludeOrderId?: string,
): Promise<boolean> {
  if (!resourceId || gapMinutes <= 0) return false;
  const gapEnd = addMinutes(endsAt, gapMinutes);
  const hit = await prisma.resourceBooking.findFirst({
    where: {
      resourceId,
      startsAt: { lt: gapEnd },
      endsAt: { gt: endsAt },
      ...(excludeOrderId ? { procedureOrderId: { not: excludeOrderId } } : {}),
      procedureOrder: { status: { notIn: ["CANCELLED", "NO_SHOW", "UNPAID_MISSED"] } },
    },
    select: { id: true },
  });
  return Boolean(hit);
}

/**
 * Unified check-in window for QR / MANUAL / OVERRIDE:
 * - OPEN / SAME_DAY (active): clinic open hours on the scheduled Baku day
 * - STRICT FIXED: scheduledAt - beforeMin ... endsAt, plus gap grace when next slot free
 */
export async function assertCheckInWindow(
  order: {
    id: string;
    scheduledAt: Date;
    endsAt: Date | null;
    resourceId?: string | null;
    procedureTypeId?: string | null;
    schedulingMode?: string | null;
  },
  _channel: ProcedureCheckInChannel,
  now = new Date(),
) {
  const {
    resolveCheckInWindowSettings,
    isOpenSchedulingMode,
    isWithinClinicDayHours,
    orderIsTodayBaku,
  } = await import("@/domain/procedure/open-attendance");
  const window = await resolveCheckInWindowSettings(now);
  const flexible =
    isOpenSchedulingMode(order.schedulingMode) ||
    (window.sameDayActive && orderIsTodayBaku(order.scheduledAt, now));
  if (flexible) {
    if (!orderIsTodayBaku(order.scheduledAt, now)) {
      throw new ProcedureAttendanceError(
        "Open / same-day check-in is only allowed on the scheduled clinic day",
        "NOT_IN_CHECKIN_WINDOW",
      );
    }
    if (
      !isWithinClinicDayHours(now, window.dayStartHour, window.dayEndHour)
    ) {
      throw new ProcedureAttendanceError(
        `Check-in only during clinic hours ${window.dayStartHour}:00–${window.dayEndHour}:00`,
        "NOT_IN_CHECKIN_WINDOW",
      );
    }
    return;
  }

  const { beforeMin } = await getGrace();
  const gap = await resolveOrderResourceGap(order.procedureTypeId);
  const endsAt = await resolveOrderEndsAt(order);
  const nextOccupied = await isNextGapOccupied(
    order.resourceId,
    endsAt,
    gap,
    order.id,
  );
  if (
    !isWithinDynamicCheckInWindow(
      order.scheduledAt,
      endsAt,
      now,
      beforeMin,
      gap,
      nextOccupied,
    )
  ) {
    const deadline = resolveCheckInDeadline(endsAt, gap, nextOccupied);
    throw new ProcedureAttendanceError(
      `Check-in only allowed from ${beforeMin} min before start until ${deadline.toISOString()} (endsAt${nextOccupied ? "" : ` + ${gap}m gap`})`,
      "NOT_IN_CHECKIN_WINDOW",
    );
  }
}

/** Client/API helper: whether check-in is still open for this order. */
export async function getCheckInOpenState(
  order: {
    id: string;
    scheduledAt: Date;
    endsAt: Date | null;
    resourceId?: string | null;
    procedureTypeId?: string | null;
    schedulingMode?: string | null;
    status: string;
  },
  now = new Date(),
): Promise<{ open: boolean; deadline: Date; endsAt: Date; resourceGapMinutes: number }> {
  const {
    resolveCheckInWindowSettings,
    isOpenSchedulingMode,
    isWithinClinicDayHours,
    orderIsTodayBaku,
  } = await import("@/domain/procedure/open-attendance");
  const window = await resolveCheckInWindowSettings(now);
  const gap = await resolveOrderResourceGap(order.procedureTypeId);
  const endsAt = await resolveOrderEndsAt(order);
  const flexible =
    isOpenSchedulingMode(order.schedulingMode) ||
    (window.sameDayActive && orderIsTodayBaku(order.scheduledAt, now));
  if (flexible) {
    const { bakuDateKey, parseBakuDateTime } = await import("@/lib/baku-day");
    const deadline = parseBakuDateTime(
      bakuDateKey(order.scheduledAt),
      `${String(window.dayEndHour).padStart(2, "0")}:00`,
    );
    const open =
      order.status === "SCHEDULED" &&
      orderIsTodayBaku(order.scheduledAt, now) &&
      isWithinClinicDayHours(now, window.dayStartHour, window.dayEndHour);
    return { open, deadline, endsAt, resourceGapMinutes: gap };
  }

  const { beforeMin } = await getGrace();
  const nextOccupied = await isNextGapOccupied(
    order.resourceId,
    endsAt,
    gap,
    order.id,
  );
  const deadline = resolveCheckInDeadline(endsAt, gap, nextOccupied);
  const open =
    order.status === "SCHEDULED" &&
    isWithinDynamicCheckInWindow(
      order.scheduledAt,
      endsAt,
      now,
      beforeMin,
      gap,
      nextOccupied,
    );
  return { open, deadline, endsAt, resourceGapMinutes: gap };
}

async function resolveOrderResourceGap(
  procedureTypeId?: string | null,
): Promise<number> {
  if (!procedureTypeId) return 5;
  const pt = await prisma.procedureType.findUnique({
    where: { id: procedureTypeId },
    select: { resourceGapMinutes: true },
  });
  return pt?.resourceGapMinutes ?? 5;
}

async function resolvePatientFromQr(qrToken: string): Promise<string> {
  const payload = await verifyGuestQrToken(qrToken.trim());
  if (!payload?.globalPersonId) {
    throw new ProcedureAttendanceError("Invalid or expired guest QR token", "QR_MISMATCH");
  }
  const patient = await prisma.patientRef.findFirst({
    where: { globalPersonId: payload.globalPersonId },
  });
  if (!patient) {
    throw new ProcedureAttendanceError("Guest not registered in clinic", "QR_MISMATCH");
  }
  return patient.id;
}

/**
 * Who holds the cabin for check-in capacity.
 * Counts CHECKED_IN, plus SCHEDULED that already stamped actual_* (in-flight seat /
 * race), so two concurrent check-ins cannot both win a capacity-1 cabin.
 */
export async function findCabinCheckInBlocker(
  resourceId: string,
  excludeOrderId: string,
  now = new Date(),
): Promise<ResourceBusyDetails | null> {
  const resource = await prisma.resource.findUnique({
    where: { id: resourceId },
    select: { id: true, name: true, capacity: true },
  });
  if (!resource) return null;
  const capacity = resource.capacity ?? 1;
  const blockers = await prisma.procedureOrder.findMany({
    where: {
      resourceId,
      id: { not: excludeOrderId },
      OR: [
        { status: "CHECKED_IN" },
        {
          status: "SCHEDULED",
          actualStartsAt: { not: null },
          OR: [{ actualEndsAt: null }, { actualEndsAt: { gt: now } }],
        },
      ],
    },
    select: {
      id: true,
      status: true,
      actualEndsAt: true,
      endsAt: true,
      checkedInAt: true,
      patientRef: { select: { fullName: true } },
    },
    orderBy: [{ checkedInAt: "asc" }, { actualStartsAt: "asc" }],
    take: capacity,
  });
  if (blockers.length < capacity) return null;
  const first = blockers[0]!;
  const end = first.actualEndsAt ?? first.endsAt;
  return {
    resourceId: resource.id,
    resourceName: resource.name,
    blockingOrderId: first.id,
    blockingGuestName: first.patientRef?.fullName?.trim() || null,
    blockingActualEndsAt: end ? end.toISOString() : null,
  };
}

async function assertCabinFreeForCheckIn(resourceId: string, excludeOrderId: string) {
  const details = await findCabinCheckInBlocker(resourceId, excludeOrderId);
  if (!details) return;
  throw new ProcedureAttendanceError(
    "Resource already has a checked-in procedure",
    "RESOURCE_BUSY",
    details,
  );
}

/**
 * Failed check-in used to stamp actual_* before assert. Clear residue on SCHEDULED
 * rows that never reached checked_in_at, and restore plan occupancy window.
 */
export async function clearFailedCheckInResidue(orderId: string): Promise<boolean> {
  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: {
      procedureType: {
        select: {
          durationMin: true,
          resourceKind: true,
          requirements: { select: { role: true } },
        },
      },
      allocations: {
        where: { role: "STAFF", practitionerId: { not: null } },
        select: { practitionerId: true },
        take: 1,
      },
    },
  });
  if (!order) return false;
  if (order.status !== "SCHEDULED") return false;
  if (!order.actualStartsAt || order.checkedInAt) return false;

  const durationMin =
    order.procedureType?.durationMin ??
    (order.endsAt
      ? Math.max(
          5,
          Math.round((order.endsAt.getTime() - order.scheduledAt.getTime()) / 60_000),
        )
      : 30);
  const planEnds =
    order.endsAt ?? new Date(order.scheduledAt.getTime() + durationMin * 60_000);

  await prisma.procedureOrder.update({
    where: { id: orderId },
    data: { actualStartsAt: null, actualEndsAt: null },
  });

  if (order.resourceId) {
    const { replaceProcedureAllocations } = await import(
      "@/domain/procedure/procedure-allocation.service"
    );
    const physicalReq = order.procedureType?.requirements?.find(
      (req) => req.role === "LOCATION" || req.role === "EQUIPMENT",
    );
    const physicalRole: "LOCATION" | "EQUIPMENT" =
      physicalReq?.role === "LOCATION"
        ? "LOCATION"
        : physicalReq?.role === "EQUIPMENT"
          ? "EQUIPMENT"
          : order.procedureType?.resourceKind === "ROOM"
            ? "LOCATION"
            : "EQUIPMENT";
    const staffId = order.allocations[0]?.practitionerId ?? null;
    await replaceProcedureAllocations(orderId, [
      {
        role: physicalRole,
        resourceId: order.resourceId,
        startsAt: order.scheduledAt,
        endsAt: planEnds,
      },
      ...(staffId
        ? [
            {
              role: "STAFF" as const,
              practitionerId: staffId,
              startsAt: order.scheduledAt,
              endsAt: planEnds,
            },
          ]
        : []),
    ]);
  }
  return true;
}

export async function checkInProcedureOrder(
  orderId: string,
  actor: AttendanceActor,
  input: { qrToken?: string; accessCode?: string; overrideReason?: string },
) {
  const order = await prisma.procedureOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new ProcedureAttendanceError("Procedure not found", "NOT_FOUND");
  if (order.status !== "SCHEDULED") {
    throw new ProcedureAttendanceError(
      `Cannot check in from status ${order.status}`,
      "INVALID_TRANSITION",
    );
  }

  let channel: ProcedureCheckInChannel;
  let overrideReason: string | null = null;
  const grace = await getGrace();
  const mode = grace.procedureCheckInMode;

  if (input.overrideReason?.trim()) {
    if (!actor.canOverrideCheckIn) {
      throw new ProcedureAttendanceError(
        "Check-in override requires doctor or clinic admin",
        "OVERRIDE_FORBIDDEN",
      );
    }
    channel = "OVERRIDE";
    overrideReason = input.overrideReason.trim();
  } else if (input.accessCode?.trim()) {
    if (mode !== "CODE") {
      throw new ProcedureAttendanceError(
        "Code check-in is disabled for this clinic mode",
        "CODE_DISABLED",
      );
    }
    const normalized = input.accessCode.trim().toUpperCase();
    if (!order.accessCode || order.accessCode.toUpperCase() !== normalized) {
      throw new ProcedureAttendanceError(
        "Access code does not match this procedure",
        "CODE_MISMATCH",
      );
    }
    channel = "CODE";
  } else if (input.qrToken?.trim()) {
    if (mode !== "QR") {
      throw new ProcedureAttendanceError(
        "QR check-in is disabled for this clinic mode",
        "CHECK_IN_MODE_MISMATCH",
      );
    }
    const patientRefId = await resolvePatientFromQr(input.qrToken);
    if (patientRefId !== order.patientRefId) {
      throw new ProcedureAttendanceError(
        "QR guest does not match this procedure patient",
        "QR_MISMATCH",
      );
    }
    channel = "QR";
  } else if (mode === "MANUAL") {
    channel = "MANUAL";
  } else if (mode === "CODE") {
    throw new ProcedureAttendanceError("Access code required for check-in", "CODE_REQUIRED");
  } else {
    throw new ProcedureAttendanceError(
      "Guest QR required for check-in (or override with reason)",
      "QR_REQUIRED",
    );
  }

  await assertCheckInWindow(order, channel);

  // Undo residue from a prior failed check-in (actual stamped before assert).
  await clearFailedCheckInResidue(orderId);

  const now = new Date();
  const {
    isOpenSchedulingMode,
    resolveCheckInWindowSettings,
    orderIsTodayBaku,
    seatOpenAttendanceNow,
    rebaseFixedOccupancyToNow,
  } = await import("@/domain/procedure/open-attendance");

  const fresh = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: orderId } });

  try {
    if (isOpenSchedulingMode(fresh.schedulingMode)) {
      // OPEN picks a free cabin internally; re-assert after stamp (race).
      await seatOpenAttendanceNow(orderId, now);
      const afterSeat = await prisma.procedureOrder.findUniqueOrThrow({
        where: { id: orderId },
      });
      if (afterSeat.resourceId) {
        await assertCabinFreeForCheckIn(afterSeat.resourceId, orderId);
      }
    } else {
      const window = await resolveCheckInWindowSettings(now);
      const sameDay =
        window.sameDayActive && orderIsTodayBaku(fresh.scheduledAt, now);
      // Plan cabin required for same-day; on-time FIXED also stamps actual on that cabin.
      const cabinId = fresh.resourceId;
      if (sameDay && !cabinId) {
        throw new ProcedureAttendanceError(
          "Same-day check-in requires a seated cabin — assign on the resource matrix first",
          "RESOURCE_BUSY",
        );
      }
      if (cabinId) {
        // Assert BEFORE writing fact occupancy (no dirty SCHEDULED+actual on busy).
        await assertCabinFreeForCheckIn(cabinId, orderId);
        await rebaseFixedOccupancyToNow(orderId, cabinId, now);
        // Race: another check-in won the cabin between assert and write.
        await assertCabinFreeForCheckIn(cabinId, orderId);
      }
    }
  } catch (err) {
    await clearFailedCheckInResidue(orderId).catch(() => false);
    if (err instanceof ProcedureAttendanceError) throw err;
    throw new ProcedureAttendanceError(
      err instanceof Error ? err.message : "Unable to seat procedure for check-in",
      "RESOURCE_BUSY",
    );
  }

  const seated = await prisma.procedureOrder.findUniqueOrThrow({
    where: { id: orderId },
  });

  const charge = await resolveProcedureCharge(seated, { burnQuota: false });
  if (
    extraNeedsPaperTicket({
      amountNet: charge.amountNet,
      inPackage: seated.inPackage === true,
      packageIncluded: seated.inPackage === true,
    }) &&
    !seated.extraTicketIssuedAt
  ) {
    await clearFailedCheckInResidue(orderId).catch(() => false);
    throw new ProcedureAttendanceError(
      "Extra procedure requires an issued ticket (3 copies) before check-in",
      "TICKET_REQUIRED",
    );
  }

  let durationMin = 30;
  if (seated.procedureTypeId) {
    const pt = await prisma.procedureType.findUnique({
      where: { id: seated.procedureTypeId },
      select: { durationMin: true },
    });
    if (pt?.durationMin) durationMin = pt.durationMin;
  } else if (seated.endsAt) {
    durationMin = Math.max(
      5,
      Math.round((seated.endsAt.getTime() - seated.scheduledAt.getTime()) / 60_000),
    );
  }
  const actualEndsFallback = new Date(now.getTime() + durationMin * 60_000);

  const updated = await prisma.procedureOrder.update({
    where: { id: orderId },
    data: {
      status: "CHECKED_IN",
      checkedInAt: now,
      checkedInByUserId: actor.userId,
      checkInChannel: channel,
      checkInOverrideReason: overrideReason,
      // If seating path did not stamp actual (no cabin), still record fact clock.
      actualStartsAt: seated.actualStartsAt ?? now,
      actualEndsAt: seated.actualEndsAt ?? actualEndsFallback,
    },
    include: { patientRef: true },
  });

  if (seated.reservationId && seated.extraTicketId) {
    await stampHotelFolioReceived(seated.extraTicketId);
  }

  await recordClinicAudit(
    { userId: actor.userId },
    "ProcedureOrder",
    orderId,
    "PROCEDURE_CHECK_IN",
    {
      before: { status: order.status },
      after: {
        status: "CHECKED_IN",
        checkInChannel: channel,
        checkInOverrideReason: overrideReason,
        schedulingMode: seated.schedulingMode,
        resourceId: seated.resourceId,
      },
    },
  );

  return updated;
}

/**
 * Platform SuperAdmin only: check-in with **fact = plan** (no window, no rebase to now).
 * `checkedInAt` = wall clock; `actualStartsAt`/`actualEndsAt` = scheduled window.
 * When plan end is already past → complete immediately after check-in.
 */
export async function adminPlanCheckInProcedureOrder(
  orderId: string,
  actor: AttendanceActor & { isPlatformSuperAdmin: boolean },
) {
  if (!actor.isPlatformSuperAdmin) {
    throw new ProcedureAttendanceError(
      "Admin plan check-in requires platform super-admin",
      "OVERRIDE_FORBIDDEN",
    );
  }

  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: {
      procedureType: {
        select: {
          durationMin: true,
          resourceKind: true,
          requirements: { select: { role: true } },
        },
      },
      allocations: {
        where: { role: "STAFF", practitionerId: { not: null } },
        select: { practitionerId: true },
        take: 1,
      },
    },
  });
  if (!order) throw new ProcedureAttendanceError("Procedure not found", "NOT_FOUND");
  if (order.status !== "SCHEDULED") {
    throw new ProcedureAttendanceError(
      `Cannot check in from status ${order.status}`,
      "INVALID_TRANSITION",
    );
  }
  if (!order.resourceId) {
    throw new ProcedureAttendanceError(
      "Admin plan check-in requires a seated cabin on the plan",
      "CABIN_REQUIRED",
    );
  }

  await clearFailedCheckInResidue(orderId);

  const charge = await resolveProcedureCharge(order, { burnQuota: false });
  if (
    extraNeedsPaperTicket({
      amountNet: charge.amountNet,
      inPackage: order.inPackage === true,
      packageIncluded: order.inPackage === true,
    }) &&
    !order.extraTicketIssuedAt
  ) {
    throw new ProcedureAttendanceError(
      "Extra procedure requires an issued ticket (3 copies) before check-in",
      "TICKET_REQUIRED",
    );
  }

  const planEnds = await resolveOrderEndsAt(order);
  const now = new Date();
  const pastEnded = planEnds.getTime() <= now.getTime();
  // Live occupancy only when fact stays CHECKED_IN. Past-end path completes
  // immediately (historical plan fact) and must not refuse because the cabin
  // is busy with today's guest.
  if (!pastEnded && order.resourceId) {
    await assertCabinFreeForCheckIn(order.resourceId, orderId);
  }

  const { replaceProcedureAllocations } = await import(
    "@/domain/procedure/procedure-allocation.service"
  );
  const physicalReq = order.procedureType?.requirements?.find(
    (req) => req.role === "LOCATION" || req.role === "EQUIPMENT",
  );
  const physicalRole: "LOCATION" | "EQUIPMENT" =
    physicalReq?.role === "LOCATION"
      ? "LOCATION"
      : physicalReq?.role === "EQUIPMENT"
        ? "EQUIPMENT"
        : order.procedureType?.resourceKind === "ROOM"
          ? "LOCATION"
          : "EQUIPMENT";
  const staffId = order.allocations[0]?.practitionerId ?? null;
  try {
    await replaceProcedureAllocations(orderId, [
      {
        role: physicalRole,
        resourceId: order.resourceId,
        startsAt: order.scheduledAt,
        endsAt: planEnds,
      },
      ...(staffId
        ? [
            {
              role: "STAFF" as const,
              practitionerId: staffId,
              startsAt: order.scheduledAt,
              endsAt: planEnds,
            },
          ]
        : []),
    ]);

    if (!pastEnded && order.resourceId) {
      await assertCabinFreeForCheckIn(order.resourceId, orderId);
    }

    const checkedIn = await prisma.procedureOrder.update({
      where: { id: orderId },
      data: {
        status: "CHECKED_IN",
        checkedInAt: now,
        checkedInByUserId: actor.userId,
        checkInChannel: "OVERRIDE",
        checkInOverrideReason: SA_PLAN_FACT_CHECK_IN_REASON,
        actualStartsAt: order.scheduledAt,
        actualEndsAt: planEnds,
        endsAt: order.endsAt ?? planEnds,
      },
      include: { patientRef: true },
    });

    if (order.reservationId && order.extraTicketId) {
      await stampHotelFolioReceived(order.extraTicketId);
    }

    await recordClinicAudit(
      { userId: actor.userId },
      "ProcedureOrder",
      orderId,
      "PROCEDURE_ADMIN_PLAN_CHECK_IN",
      {
        before: { status: "SCHEDULED" },
        after: {
          status: "CHECKED_IN",
          mode: "plan_fact",
          checkInChannel: "OVERRIDE",
          checkInOverrideReason: SA_PLAN_FACT_CHECK_IN_REASON,
          scheduledAt: order.scheduledAt.toISOString(),
          actualStartsAt: order.scheduledAt.toISOString(),
          actualEndsAt: planEnds.toISOString(),
          resourceId: order.resourceId,
          pastEnded,
        },
      },
    );

    if (pastEnded) {
      const { completeProcedureOrder } = await import(
        "@/domain/procedure/procedure-completion.service"
      );
      return completeProcedureOrder(orderId, actor, {});
    }
    return checkedIn;
  } catch (err) {
    await clearFailedCheckInResidue(orderId).catch(() => false);
    if (err instanceof ProcedureAttendanceError) throw err;
    throw new ProcedureAttendanceError(
      err instanceof Error ? err.message : "Unable to apply plan-fact check-in",
      "RESOURCE_BUSY",
    );
  }
}

/**
 * Platform SuperAdmin — past-day attendance outcome (nurse Late / list / matrix).
 * WAS: OPEN day-fact → COMPLETED (cabin optional); FIXED seated → A check-in.
 * WAS_NOT: OPEN → CANCELLED (no NO_SHOW burn); FIXED seated → A NO_SHOW.
 * Refuses while ordinary check-in window is still open.
 */
export async function adminPastAttendProcedureOrder(
  orderId: string,
  actor: AttendanceActor & { isPlatformSuperAdmin: boolean },
  input: { outcome: "WAS" | "WAS_NOT" },
) {
  if (!actor.isPlatformSuperAdmin) {
    throw new ProcedureAttendanceError(
      "Past attend requires platform super-admin",
      "OVERRIDE_FORBIDDEN",
    );
  }
  const outcome = input.outcome;
  if (outcome !== "WAS" && outcome !== "WAS_NOT") {
    throw new ProcedureAttendanceError("outcome must be WAS or WAS_NOT", "INVALID_TRANSITION");
  }

  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: {
      procedureType: {
        select: {
          durationMin: true,
          resourceKind: true,
          requirements: { select: { role: true } },
        },
      },
      allocations: {
        where: { role: "STAFF", practitionerId: { not: null } },
        select: { practitionerId: true },
        take: 1,
      },
    },
  });
  if (!order) throw new ProcedureAttendanceError("Procedure not found", "NOT_FOUND");
  if (order.status !== "SCHEDULED") {
    throw new ProcedureAttendanceError(
      `Cannot past-attend from status ${order.status}`,
      "INVALID_TRANSITION",
    );
  }

  const windowState = await getCheckInOpenState(order);
  if (windowState.open) {
    throw new ProcedureAttendanceError(
      "Ordinary check-in is still open — use Check-in / A check-in",
      "NOT_IN_CHECKIN_WINDOW",
    );
  }

  const isOpen = order.schedulingMode === "OPEN";

  if (outcome === "WAS_NOT") {
    if (isOpen) {
      const updated = await cancelProcedureOrder(orderId, actor, SA_OPEN_MISSED_REASON);
      await recordClinicAudit(
        { userId: actor.userId },
        "ProcedureOrder",
        orderId,
        "PROCEDURE_ADMIN_OPEN_MISSED",
        {
          before: { status: "SCHEDULED", schedulingMode: "OPEN" },
          after: { status: "CANCELLED", reason: SA_OPEN_MISSED_REASON },
        },
      );
      return updated;
    }
    return adminNoShowProcedureOrder(orderId, actor);
  }

  // WAS
  if (!isOpen) {
    if (!order.resourceId) {
      throw new ProcedureAttendanceError(
        "FIXED past attend requires a seated cabin — use matrix seat then A check-in",
        "CABIN_REQUIRED",
      );
    }
    return adminPlanCheckInProcedureOrder(orderId, actor);
  }

  await clearFailedCheckInResidue(orderId);

  const charge = await resolveProcedureCharge(order, { burnQuota: false });
  if (
    extraNeedsPaperTicket({
      amountNet: charge.amountNet,
      inPackage: order.inPackage === true,
      packageIncluded: order.inPackage === true,
    }) &&
    !order.extraTicketIssuedAt
  ) {
    throw new ProcedureAttendanceError(
      "Extra procedure requires an issued ticket (3 copies) before check-in",
      "TICKET_REQUIRED",
    );
  }

  const planEnds = await resolveOrderEndsAt(order);
  const now = new Date();
  const checkedIn = await prisma.procedureOrder.update({
    where: { id: orderId },
    data: {
      status: "CHECKED_IN",
      checkedInAt: now,
      checkedInByUserId: actor.userId,
      checkInChannel: "OVERRIDE",
      checkInOverrideReason: SA_OPEN_DAY_ATTENDED_REASON,
      actualStartsAt: order.scheduledAt,
      actualEndsAt: planEnds,
      endsAt: order.endsAt ?? planEnds,
    },
    include: { patientRef: true },
  });

  if (order.reservationId && order.extraTicketId) {
    await stampHotelFolioReceived(order.extraTicketId);
  }

  await recordClinicAudit(
    { userId: actor.userId },
    "ProcedureOrder",
    orderId,
    "PROCEDURE_ADMIN_OPEN_DAY_ATTENDED",
    {
      before: { status: "SCHEDULED", schedulingMode: "OPEN" },
      after: {
        status: "CHECKED_IN",
        checkInChannel: "OVERRIDE",
        checkInOverrideReason: SA_OPEN_DAY_ATTENDED_REASON,
        actualStartsAt: order.scheduledAt.toISOString(),
        actualEndsAt: planEnds.toISOString(),
        resourceId: order.resourceId,
      },
    },
  );

  const { completeProcedureOrder } = await import(
    "@/domain/procedure/procedure-completion.service"
  );
  return completeProcedureOrder(orderId, actor, {});
}

/**
 * Platform SuperAdmin — matrix A NO_SHOW.
 * FIXED + seated only (OPEN day-buckets stay on EOD / cancel paths).
 */
export async function adminNoShowProcedureOrder(
  orderId: string,
  actor: AttendanceActor & { isPlatformSuperAdmin: boolean },
) {
  if (!actor.isPlatformSuperAdmin) {
    throw new ProcedureAttendanceError(
      "Admin no-show requires platform super-admin",
      "OVERRIDE_FORBIDDEN",
    );
  }
  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      schedulingMode: true,
      resourceId: true,
    },
  });
  if (!order) throw new ProcedureAttendanceError("Procedure not found", "NOT_FOUND");
  if (order.status !== "SCHEDULED") {
    throw new ProcedureAttendanceError(
      `Cannot mark no-show from status ${order.status}`,
      "INVALID_TRANSITION",
    );
  }
  if (order.schedulingMode === "OPEN") {
    throw new ProcedureAttendanceError(
      "A NO_SHOW applies to FIXED seated procedures only",
      "INVALID_TRANSITION",
    );
  }
  if (!order.resourceId) {
    throw new ProcedureAttendanceError(
      "A NO_SHOW requires a seated cabin on the plan",
      "CABIN_REQUIRED",
    );
  }

  const updated = await markProcedureNoShow(orderId, actor);
  await recordClinicAudit(
    { userId: actor.userId },
    "ProcedureOrder",
    orderId,
    "PROCEDURE_ADMIN_NO_SHOW",
    {
      before: { status: "SCHEDULED" },
      after: {
        status: "NO_SHOW",
        reason: SA_ADMIN_NO_SHOW_REASON,
        overQuota: updated.overQuota,
        folioCharged: updated.folioCharged,
      },
    },
  );
  return updated;
}

/**
 * Platform SuperAdmin — matrix A Restore.
 * CHECKED_IN | NO_SHOW → SCHEDULED. COMPLETED refused in v1.
 * Folio no-show penalty (if any) is left in place; response flags warning.
 */
export async function adminRestoreProcedureOrder(
  orderId: string,
  actor: AttendanceActor & { isPlatformSuperAdmin: boolean },
) {
  if (!actor.isPlatformSuperAdmin) {
    throw new ProcedureAttendanceError(
      "Admin restore requires platform super-admin",
      "OVERRIDE_FORBIDDEN",
    );
  }

  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: {
      procedureType: {
        select: {
          durationMin: true,
          resourceKind: true,
          requirements: { select: { role: true } },
        },
      },
      allocations: {
        where: { role: "STAFF", practitionerId: { not: null } },
        select: { practitionerId: true },
        take: 1,
      },
    },
  });
  if (!order) throw new ProcedureAttendanceError("Procedure not found", "NOT_FOUND");
  if (order.status === "COMPLETED") {
    throw new ProcedureAttendanceError(
      "A Restore cannot undo COMPLETED in this version",
      "INVALID_TRANSITION",
    );
  }
  if (order.status !== "CHECKED_IN" && order.status !== "NO_SHOW") {
    throw new ProcedureAttendanceError(
      `Cannot restore from status ${order.status}`,
      "INVALID_TRANSITION",
    );
  }

  const fromStatus = order.status;
  const planEnds = await resolveOrderEndsAt(order);
  const folioPenaltyLeft =
    fromStatus === "NO_SHOW" &&
    Boolean(order.reservationId) &&
    (Boolean(order.extraTicketIssuedAt) || Number(order.amountNet) > 0);

  if (order.resourceId) {
    await assertCabinFreeForCheckIn(order.resourceId, orderId);
  }

  const { replaceProcedureAllocations } = await import(
    "@/domain/procedure/procedure-allocation.service"
  );
  const physicalReq = order.procedureType?.requirements?.find(
    (req) => req.role === "LOCATION" || req.role === "EQUIPMENT",
  );
  const physicalRole: "LOCATION" | "EQUIPMENT" =
    physicalReq?.role === "LOCATION"
      ? "LOCATION"
      : physicalReq?.role === "EQUIPMENT"
        ? "EQUIPMENT"
        : order.procedureType?.resourceKind === "ROOM"
          ? "LOCATION"
          : "EQUIPMENT";
  const staffId = order.allocations[0]?.practitionerId ?? null;

  if (order.resourceId) {
    await replaceProcedureAllocations(orderId, [
      {
        role: physicalRole,
        resourceId: order.resourceId,
        startsAt: order.scheduledAt,
        endsAt: planEnds,
      },
      ...(staffId
        ? [
            {
              role: "STAFF" as const,
              practitionerId: staffId,
              startsAt: order.scheduledAt,
              endsAt: planEnds,
            },
          ]
        : []),
    ]);
    await assertCabinFreeForCheckIn(order.resourceId, orderId);
  }

  const restored = await prisma.procedureOrder.update({
    where: { id: orderId },
    data: {
      status: "SCHEDULED",
      checkedInAt: null,
      checkedInByUserId: null,
      checkInChannel: null,
      checkInOverrideReason: null,
      actualStartsAt: null,
      actualEndsAt: null,
      noShowAt: null,
      noShowByUserId: null,
      endsAt: order.endsAt ?? planEnds,
    },
    include: { patientRef: true, resourceBooking: true },
  });

  // Recount package quota after leaving NO_SHOW / CHECKED_IN counted set.
  if (order.clinicalEpisodeId) {
    const { resolveEntitlementInstance, syncEntitlementUsage } = await import(
      "@/domain/sanatorium/entitlement-usage.service"
    );
    const program = await resolveEntitlementInstance(order.clinicalEpisodeId);
    if (program) {
      const quotaCode =
        order.packageQuotaCode?.trim() || order.procedureCode;
      await syncEntitlementUsage({
        instanceId: program.id,
        episodeId: order.clinicalEpisodeId,
        quotaCode,
      });
    }
  }

  await recordClinicAudit(
    { userId: actor.userId },
    "ProcedureOrder",
    orderId,
    "PROCEDURE_ADMIN_RESTORE",
    {
      before: { status: fromStatus },
      after: {
        status: "SCHEDULED",
        reason: SA_ADMIN_RESTORE_REASON,
        folioPenaltyLeft,
      },
    },
  );

  return { ...restored, folioPenaltyLeft, restoredFrom: fromStatus };
}

export async function markProcedureNoShow(orderId: string, actor: AttendanceActor) {
  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: { patientRef: true },
  });
  if (!order) throw new ProcedureAttendanceError("Procedure not found", "NOT_FOUND");
  if (order.status !== "SCHEDULED") {
    throw new ProcedureAttendanceError(
      `Cannot mark no-show from status ${order.status}`,
      "INVALID_TRANSITION",
    );
  }

  const charge = await resolveProcedureCharge(order);

  const now = new Date();
  // Keep ResourceBooking — NO_SHOW stays visible on the matrix as evidence.
  const updated = await prisma.procedureOrder.update({
    where: { id: orderId },
    data: {
      status: "NO_SHOW",
      noShowAt: now,
      noShowByUserId: actor.userId,
      amountNet: charge.amountNet,
    },
    include: { patientRef: true, resourceBooking: true },
  });

  const { getClinicSettings } = await import("@/domain/settings/settings.service");
  const clinicSettings = await getClinicSettings();
  if (clinicSettings.noShowKeepsCharge && order.reservationId && order.extraTicketId) {
    await stampHotelFolioReceived(order.extraTicketId);
  }

  await recordClinicAudit(
    { userId: actor.userId },
    "ProcedureOrder",
    orderId,
    "PROCEDURE_NO_SHOW",
    {
      before: { status: "SCHEDULED" },
      after: {
        status: "NO_SHOW",
        overQuota: charge.overQuota,
        amountNet: charge.amountNet,
      },
    },
  );

  const ticketId = `clinic-noshow-${order.id}`;
  if (
    charge.shouldChargeFolio &&
    order.reservationId &&
    !(await isClinicElektrawebDualRun()) &&
    !order.extraTicketIssuedAt
  ) {
    await postProcedureFolioCharge({
      reservationId: order.reservationId,
      amount: charge.amountNet,
      description: charge.overQuota
        ? `Over-quota procedure no-show ${order.procedureCode}`
        : `Procedure no-show ${order.procedureCode}`,
      externalTicketId: ticketId,
      procedureCode: order.procedureCode,
      qty: order.quantity,
    });
  }

  const settings = await getSchedulingSettings();
  const logChannel = charge.shouldChargeFolio
    ? "HOTEL_FOLIO"
    : settings.procedureOverQuotaPolicy === "BLOCK"
      ? "BLOCKED"
      : charge.overQuota || charge.amountNet > 0
        ? "LOCAL"
        : "WARN_ONLY";
  await logProcedureCharge({
    procedureOrderId: order.id,
    patientRefId: order.patientRefId,
    reservationId: order.reservationId,
    procedureCode: order.procedureCode,
    procedureName: order.procedureName,
    amountNet: charge.amountNet,
    overQuota: charge.overQuota,
    channel: logChannel,
    externalTicketId: charge.shouldChargeFolio ? ticketId : null,
    forceLog: charge.reason === AWAITING_PACKAGE_REASON,
  });

  return { ...updated, overQuota: charge.overQuota, folioCharged: charge.shouldChargeFolio };
}

export async function cancelProcedureOrder(
  orderId: string,
  actor: AttendanceActor,
  reason?: string,
) {
  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: { resourceBooking: true },
  });
  if (!order) throw new ProcedureAttendanceError("Procedure not found", "NOT_FOUND");
  if (!["PROPOSED", "SCHEDULED", "CHECKED_IN"].includes(order.status)) {
    throw new ProcedureAttendanceError(
      `Cannot cancel from status ${order.status}`,
      "INVALID_TRANSITION",
    );
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    if (order.resourceBooking) {
      await tx.resourceBooking.delete({ where: { id: order.resourceBooking.id } });
    }
    await tx.procedureAllocation.deleteMany({ where: { procedureOrderId: orderId } });
    return tx.procedureOrder.update({
      where: { id: orderId },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancelledByUserId: actor.userId,
        cancelReason: reason?.trim() || null,
        manuallyAdjusted: true,
      },
      include: { patientRef: true },
    });
  });

  await recordClinicAudit(
    { userId: actor.userId },
    "ProcedureOrder",
    orderId,
    "PROCEDURE_CANCEL",
    { before: { status: order.status }, after: { status: "CANCELLED", cancelReason: reason ?? null } },
  );

  return updated;
}

export async function receptionRescheduleProcedure(
  orderId: string,
  scheduledAt: Date,
  actor: AttendanceActor,
  opts?: { resourceId?: string; allowOtherDay?: boolean },
) {
  const updated = await rescheduleProcedureOrder(orderId, scheduledAt, opts);
  await prisma.procedureOrder.update({
    where: { id: orderId },
    data: { manuallyAdjusted: true },
  });
  await recordClinicAudit(
    { userId: actor.userId },
    "ProcedureOrder",
    orderId,
    "PROCEDURE_RESCHEDULE",
    {
      after: {
        scheduledAt: updated.scheduledAt.toISOString(),
        resourceId: updated.resourceId,
        manuallyAdjusted: true,
      },
    },
  );
  return updated;
}

export function mapAttendanceHttpStatus(err: ProcedureAttendanceError): number {
  switch (err.code) {
    case "NOT_FOUND":
      return 404;
    case "INVALID_TRANSITION":
    case "QR_REQUIRED":
    case "QR_MISMATCH":
    case "CODE_REQUIRED":
    case "CODE_MISMATCH":
    case "NOT_IN_CHECKIN_WINDOW":
    case "RESOURCE_BUSY":
    case "TICKET_REQUIRED":
      return 409;
    case "CODE_DISABLED":
    case "CHECK_IN_MODE_MISMATCH":
      return 400;
    case "OVERRIDE_FORBIDDEN":
      return 403;
    case "CABIN_REQUIRED":
      return 409;
    default:
      return 400;
  }
}

function overdueWhere(cutoff: Date) {
  return {
    status: "SCHEDULED" as const,
    scheduledAt: { lt: cutoff },
  };
}

export async function countOverdueScheduledProcedures(now = new Date()): Promise<number> {
  const { afterMin } = await getGrace();
  const cutoff = addMinutes(now, -afterMin);
  return prisma.procedureOrder.count({ where: overdueWhere(cutoff) });
}

export async function listOverdueScheduledProcedures(now = new Date()) {
  const { afterMin } = await getGrace();
  const cutoff = addMinutes(now, -afterMin);
  return prisma.procedureOrder.findMany({
    where: overdueWhere(cutoff),
    include: { patientRef: true },
    orderBy: { scheduledAt: "asc" },
    take: 100,
  });
}

export const SYSTEM_ATTENDANCE_ACTOR: AttendanceActor = {
  userId: "system:cron",
  canOverrideCheckIn: false,
};
