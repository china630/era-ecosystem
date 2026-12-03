import { prisma } from "@/lib/prisma";
import { requireRequestTenant } from "@/lib/request-tenant";
import { getResourceCalendar } from "@/lib/procedure-scheduling.service";
import { dispatchSatelliteEvent } from "@/lib/dispatch-satellite-event";
import {
  SATELLITE_CLINIC_CAPACITY_CHANGED,
} from "@era/contracts";

import { assertCapacityBookingAllowed as assertCap } from "@/lib/capacity-booking-gates";
import { bakuDateKey, bakuDayBounds } from "@/lib/baku-day";
import {
  DEFAULT_CRITICAL_PCT,
  DEFAULT_PROCS_PER_GUEST_WEEK,
  DEFAULT_WARN_PCT,
  LEGACY_GUEST_CRITICAL_EQ,
  LEGACY_GUEST_WARN_EQ,
  clampGuestEq,
  clampPct,
  clampProcsPerGuest,
  parseGuestEqMode,
  resolveCapacityRisk,
  type CapacityGuestEqMode,
  type CapacityRiskDriver,
  type CapacityRiskLevel,
  type CapacityThresholds,
} from "@/lib/capacity-thresholds";

export const DEFAULT_DAILY_PROCEDURE_SLOTS = 1000;
/** @deprecated use tenant capacityProcsPerGuestWeek / DEFAULT_PROCS_PER_GUEST_WEEK */
export const PROCEDURES_PER_GUEST_WEEK = DEFAULT_PROCS_PER_GUEST_WEEK;
/** @deprecated classic band — not an active default; use tenant settings */
export const RISK_GUEST_WEEK_MIN = LEGACY_GUEST_WARN_EQ;
/** @deprecated classic band — not an active default; use tenant settings */
export const RISK_GUEST_WEEK_MAX = LEGACY_GUEST_CRITICAL_EQ;

export type { CapacityRiskLevel, CapacityGuestEqMode, CapacityRiskDriver };

/** Deny medical-package booking when capacity risk is critical. */
export function assertCapacityBookingAllowed(summary: {
  bookingAllowed: boolean;
  riskLevel: CapacityRiskLevel;
}): void {
  assertCap(summary);
}

export type CapacitySummary = {
  weekStart: string;
  weekEnd: string;
  from: string;
  to: string;
  scheduledSlots: number;
  dailyCapacitySlots: number;
  proceduresPerGuestWeek: number;
  guestEquivalent: number;
  totalSlots: number;
  occupiedSlots: number;
  remainingSlots: number;
  remainingPct: number;
  warnPct: number;
  criticalPct: number;
  riskLevel: CapacityRiskLevel;
  riskBandMin: number | null;
  riskBandMax: number | null;
  guestEqMode: CapacityGuestEqMode;
  riskDriver: CapacityRiskDriver;
  bookingAllowed: boolean;
  message: string;
};

const BAKU_WEEKDAY: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function addBakuDays(ymd: string, days: number): string {
  const { start } = bakuDayBounds(ymd);
  return bakuDateKey(new Date(start.getTime() + days * 86_400_000));
}

function bakuWeekday(ymd: string): number {
  const { start } = bakuDayBounds(ymd);
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Baku",
    weekday: "short",
  }).format(start);
  return BAKU_WEEKDAY[label] ?? 1;
}

function startOfWeek(d: Date): Date {
  const ymd = bakuDateKey(d);
  const dow = bakuWeekday(ymd);
  const diff = dow === 0 ? -6 : 1 - dow;
  return bakuDayBounds(addBakuDays(ymd, diff)).start;
}

function envPct(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw == null || raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? clampPct(n, fallback) : fallback;
}

function thresholdsFromTenant(tenant: {
  capacityWarnPct?: number | null;
  capacityCriticalPct?: number | null;
  capacityProcsPerGuestWeek?: number | null;
  capacityGuestWarnEq?: number | null;
  capacityGuestCriticalEq?: number | null;
  capacityGuestEqMode?: string | null;
}): CapacityThresholds {
  const warnFromTenant = clampPct(
    Number(tenant.capacityWarnPct ?? DEFAULT_WARN_PCT),
    DEFAULT_WARN_PCT,
  );
  const critFromTenant = clampPct(
    Number(tenant.capacityCriticalPct ?? DEFAULT_CRITICAL_PCT),
    DEFAULT_CRITICAL_PCT,
  );
  return {
    // Deploy env still may override tenant (ops knobs on staging/prod).
    warnPct: envPct("CLINIC_CAPACITY_WARN_PCT", warnFromTenant),
    criticalPct: envPct("CLINIC_CAPACITY_CRITICAL_PCT", critFromTenant),
    procsPerGuestWeek: clampProcsPerGuest(
      Number(tenant.capacityProcsPerGuestWeek ?? DEFAULT_PROCS_PER_GUEST_WEEK),
    ),
    guestWarnEq: clampGuestEq(tenant.capacityGuestWarnEq),
    guestCriticalEq: clampGuestEq(tenant.capacityGuestCriticalEq),
    guestEqMode: parseGuestEqMode(tenant.capacityGuestEqMode),
  };
}

/** Inventory remaining % over resource×slot grid for [from, to). */
export async function computeSlotInventory(from: Date, to: Date) {
  let totalSlots = 0;
  let occupiedSlots = 0;
  const resources = await prisma.resource.findMany({ select: { id: true, capacity: true } });
  const capById = new Map(resources.map((r) => [r.id, Math.max(1, r.capacity)]));

  let ymd = bakuDateKey(from);
  const toInstant = to.getTime();
  while (bakuDayBounds(ymd).start.getTime() < toInstant) {
    const { start: day } = bakuDayBounds(ymd);
    const calendar = await getResourceCalendar(day);
    for (const row of calendar) {
      const cap = capById.get(row.resourceId) ?? 1;
      for (const slot of row.slots) {
        totalSlots += cap;
        if (slot.occupied) occupiedSlots += 1;
      }
    }
    ymd = addBakuDays(ymd, 1);
  }
  const remainingSlots = Math.max(0, totalSlots - occupiedSlots);
  const remainingPct =
    totalSlots > 0 ? Math.round((remainingSlots / totalSlots) * 1000) / 10 : 100;
  return { totalSlots, occupiedSlots, remainingSlots, remainingPct };
}

function buildMessage(summary: Omit<CapacitySummary, "message">): string {
  const slotPart = `${summary.remainingPct}% slots left (${summary.remainingSlots}/${summary.totalSlots})`;
  const guestPart =
    summary.riskBandMax != null
      ? `~${summary.guestEquivalent} guest-eq (mode=${summary.guestEqMode}, band≥${summary.riskBandMax})`
      : `~${summary.guestEquivalent} guest-eq (mode=${summary.guestEqMode})`;

  if (summary.riskLevel === "critical") {
    if (summary.riskDriver === "guestEq") {
      return `Clinic guest-equivalent critical for ${summary.from}…${summary.to}: ${guestPart}. Medical package bookings blocked. Slots remaining ${summary.remainingPct}%.`;
    }
    if (summary.riskDriver === "both") {
      return `Clinic capacity exhausted for ${summary.from}…${summary.to}: ${slotPart}; also ${guestPart}. Medical package bookings blocked.`;
    }
    return `Clinic capacity exhausted for ${summary.from}…${summary.to}: ${slotPart}. Medical package bookings blocked.`;
  }
  if (summary.riskLevel === "warning") {
    if (summary.riskDriver === "guestEq") {
      return `Clinic load high for ${summary.from}…${summary.to}: ${guestPart}. Slots remaining ${summary.remainingPct}%. Prefer delaying new medical packages.`;
    }
    return `Clinic capacity low for ${summary.from}…${summary.to}: ${slotPart} (warn ≤${summary.warnPct}%). Prefer delaying new medical packages.`;
  }
  return `Clinic capacity OK for ${summary.from}…${summary.to}: ${summary.remainingPct}% slots remaining.`;
}

export async function getCapacitySummary(
  refDate = new Date(),
): Promise<CapacitySummary> {
  const tenant = await requireRequestTenant();
  const thresholds = thresholdsFromTenant(tenant);

  const dailyCapacitySlots = Number(
    process.env.CLINIC_DAILY_PROCEDURE_SLOTS ?? DEFAULT_DAILY_PROCEDURE_SLOTS,
  );

  const weekStart = startOfWeek(refDate);
  const weekStartYmd = bakuDateKey(weekStart);
  const weekEndYmd = addBakuDays(weekStartYmd, 7);
  const weekEnd = bakuDayBounds(weekEndYmd).start;

  const scheduledSlots = await prisma.procedureOrder.count({
    where: {
      scheduledAt: { gte: weekStart, lt: weekEnd },
      AND: [
        { status: { notIn: ["CANCELLED", "NO_SHOW", "UNPAID_MISSED"] } },
        {
          OR: [{ status: { not: "PENDING_PAY" } }, { resourceId: { not: null } }],
        },
      ],
    },
  });

  const inventory = await computeSlotInventory(weekStart, weekEnd);
  const resolved = resolveCapacityRisk({
    remainingPct: inventory.remainingPct,
    scheduledSlots,
    thresholds,
  });

  const base = {
    weekStart: weekStartYmd,
    weekEnd: weekEndYmd,
    from: weekStartYmd,
    to: weekEndYmd,
    scheduledSlots,
    dailyCapacitySlots,
    proceduresPerGuestWeek: thresholds.procsPerGuestWeek,
    guestEquivalent: resolved.guestEquivalent,
    totalSlots: inventory.totalSlots,
    occupiedSlots: inventory.occupiedSlots,
    remainingSlots: inventory.remainingSlots,
    remainingPct: inventory.remainingPct,
    warnPct: thresholds.warnPct,
    criticalPct: thresholds.criticalPct,
    riskLevel: resolved.riskLevel,
    riskBandMin: resolved.riskBandMin,
    riskBandMax: resolved.riskBandMax,
    guestEqMode: thresholds.guestEqMode,
    riskDriver: resolved.riskDriver,
    bookingAllowed: resolved.bookingAllowed,
  };

  return { ...base, message: buildMessage(base) };
}

/** Publish capacity changed event when risk level differs from last published. */
export async function evaluateAndPublishCapacity(refDate = new Date()) {
  const summary = await getCapacitySummary(refDate);
  const tenant = await requireRequestTenant();
  const prev = tenant?.lastCapacityRiskLevel ?? null;

  if (prev === summary.riskLevel) {
    return { summary, published: false };
  }

  if (tenant) {
    await prisma.tenant.update({
      where: { id: tenant.id },
      data: { lastCapacityRiskLevel: summary.riskLevel },
    });
  }

  await dispatchSatelliteEvent({
    type: SATELLITE_CLINIC_CAPACITY_CHANGED,
    payload: {
      from: summary.from,
      to: summary.to,
      riskLevel: summary.riskLevel,
      remainingPct: summary.remainingPct,
      remainingSlots: summary.remainingSlots,
      totalSlots: summary.totalSlots,
      occupiedSlots: summary.occupiedSlots,
      bookingAllowed: summary.bookingAllowed,
      guestEquivalent: summary.guestEquivalent,
      guestEqMode: summary.guestEqMode,
      riskDriver: summary.riskDriver,
      message: summary.message,
    },
  });

  return { summary, published: true };
}
