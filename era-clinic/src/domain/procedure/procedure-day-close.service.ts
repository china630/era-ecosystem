import { prisma } from "@/lib/prisma";
import { requireRequestTenant } from "@/lib/request-tenant";
import { getTenantWorkHours } from "@/domain/settings/scheduling-settings";
import {
  bakuDayBounds,
  todayBakuYmd,
} from "@/domain/ops/day-summary.service";
import { addBakuDays, bakuDateKey, bakuHourMinute, parseBakuDateTime } from "@/lib/baku-day";
import {
  markProcedureNoShow,
  SYSTEM_ATTENDANCE_ACTOR,
  addMinutes,
} from "@/domain/procedure/procedure-attendance.service";

export type NoShowSweepResult = {
  marked: number;
  failed: number;
  errors: Array<{ id: string; error: string }>;
  ymd: string;
  candidateCount: number;
};

export type NoShowSweepOpts = {
  /** Civil Asia/Baku day to close. Default: resolveNoShowSweepYmd(now). */
  ymd?: string;
  /**
   * When true, every FIXED SCHEDULED on that day is due (EOD / past day).
   * When false, mid-day autoNoShowAfterMin still applies for "today".
   */
  forceEod?: boolean;
  /** Count only — do not call markProcedureNoShow. */
  dryRun?: boolean;
};

/**
 * Night cron (configured HH:30 Baku) and pre-open window close the **previous** civil day.
 * After dayStartHour, sweeps target **today** (autoNoShowAfterMin / post-dayEndHour).
 */
export function resolveNoShowSweepYmd(
  now = new Date(),
  dayStartHour = 9,
): string {
  const today = todayBakuYmd(now);
  const { hour } = bakuHourMinute(now);
  if (hour < dayStartHour) return addBakuDays(today, -1);
  return today;
}

function isClosingPastDay(ymd: string, now: Date): boolean {
  return ymd < todayBakuYmd(now);
}

/**
 * End-of-day (or optional autoNoShowAfterMin) sweep for one Baku civil day:
 * SCHEDULED FIXED orders that never checked in → NO_SHOW (burns quota + may charge).
 * Keeps ResourceBooking so the matrix still shows the no-show bar.
 * OPEN day-buckets are never auto-NO_SHOW.
 */
export async function sweepNoShowScheduled(
  now = new Date(),
  opts: NoShowSweepOpts = {},
): Promise<NoShowSweepResult> {
  const tenant = await requireRequestTenant();
  const autoAfter = tenant?.autoNoShowAfterMin ?? null;
  const hours = await getTenantWorkHours();
  const ymd = opts.ymd ?? resolveNoShowSweepYmd(now, hours.dayStartHour);
  const forceEod =
    opts.forceEod === true || isClosingPastDay(ymd, now);
  const { start, end } = bakuDayBounds(ymd);

  const candidates = await prisma.procedureOrder.findMany({
    where: {
      status: "SCHEDULED",
      scheduledAt: { gte: start, lt: end },
      schedulingMode: "FIXED",
      NOT: { clinicalEpisode: { status: "CLOSED" } },
    },
    select: { id: true, scheduledAt: true, endsAt: true },
    take: 500,
    orderBy: { scheduledAt: "asc" },
  });

  let marked = 0;
  let failed = 0;
  const errors: Array<{ id: string; error: string }> = [];

  const { resolveCheckInWindowSettings } = await import(
    "@/domain/procedure/open-attendance"
  );
  const window = await resolveCheckInWindowSettings(now);

  for (const order of candidates) {
    if (!forceEod) {
      const effectiveAuto =
        window.sameDayActive && autoAfter != null ? null : autoAfter;
      const due = isNoShowDue(order, now, effectiveAuto, hours.dayEndHour);
      if (!due) continue;
    }
    if (opts.dryRun) {
      marked += 1;
      continue;
    }
    try {
      await markProcedureNoShow(order.id, SYSTEM_ATTENDANCE_ACTOR);
      marked += 1;
    } catch (err) {
      failed += 1;
      errors.push({
        id: order.id,
        error: err instanceof Error ? err.message : "no-show sweep failed",
      });
    }
  }

  return { marked, failed, errors, ymd, candidateCount: candidates.length };
}

/**
 * All past FIXED SCHEDULED (before today start) on OPEN episodes → NO_SHOW.
 * Does not touch OPEN scheduling mode or CLOSED courses.
 */
export async function sweepNoShowBackfillPast(
  now = new Date(),
  opts: {
    dryRun?: boolean;
    take?: number;
    /** Exclusive upper civil day (default today). Use yesterday when paired with yesterday mode. */
    beforeYmd?: string;
  } = {},
): Promise<NoShowSweepResult> {
  const beforeYmd = opts.beforeYmd ?? todayBakuYmd(now);
  const { start: cutoff } = bakuDayBounds(beforeYmd);
  const take = opts.take ?? 500;
  const candidates = await prisma.procedureOrder.findMany({
    where: {
      status: "SCHEDULED",
      scheduledAt: { lt: cutoff },
      schedulingMode: "FIXED",
      NOT: { clinicalEpisode: { status: "CLOSED" } },
    },
    select: { id: true, scheduledAt: true, endsAt: true },
    take,
    orderBy: { scheduledAt: "asc" },
  });

  let marked = 0;
  let failed = 0;
  const errors: Array<{ id: string; error: string }> = [];

  for (const order of candidates) {
    if (opts.dryRun) {
      marked += 1;
      continue;
    }
    try {
      await markProcedureNoShow(order.id, SYSTEM_ATTENDANCE_ACTOR);
      marked += 1;
    } catch (err) {
      failed += 1;
      errors.push({
        id: order.id,
        error: err instanceof Error ? err.message : "no-show backfill failed",
      });
    }
  }

  return {
    marked,
    failed,
    errors,
    ymd: addBakuDays(beforeYmd, -1),
    candidateCount: candidates.length,
  };
}

function isNoShowDue(
  order: { scheduledAt: Date; endsAt: Date | null },
  now: Date,
  autoAfterMin: number | null,
  dayEndHour: number,
): boolean {
  if (autoAfterMin != null && autoAfterMin > 0) {
    return addMinutes(order.scheduledAt, autoAfterMin).getTime() < now.getTime();
  }
  const dayEnd = parseBakuDateTime(
    bakuDateKey(order.scheduledAt),
    `${String(dayEndHour).padStart(2, "0")}:00`,
  );
  return now.getTime() >= dayEnd.getTime();
}

/** Combined day-close: auto-complete elapsed CHECKED_IN then sweep NO_SHOW. */
export async function runProcedureDayClose(now = new Date()) {
  const { autoCompleteElapsedCheckedIn } = await import(
    "@/domain/procedure/procedure-completion.service"
  );
  const completed = await autoCompleteElapsedCheckedIn(now);
  const noShows = await sweepNoShowScheduled(now);
  const unpaidMissed = await sweepUnpaidMissed(now);
  return { completed, noShows, unpaidMissed };
}

/**
 * After the clinic day ends, unpaid extras leave the cheque list and free any
 * cabin. Passes (ADR clinic-extra-procedure-route):
 * 1) day's seated rows (closing civil day)
 * 2) any row with scheduledAt before that day
 * 3) unseated rows created before that day
 * Future-dated seated rows stay. Checkout still closes the whole episode. Not NO_SHOW.
 */
export type UnpaidMissedPass = {
  reason: "unpaid_missed" | "unpaid_missed_overdue" | "unpaid_missed_unseated";
  where: {
    resourceId?: { not: null } | null;
    scheduledAt?: { gte: Date; lt: Date } | { lt: Date };
    createdAt?: { lt: Date };
  };
};

/** Pure scopes for day-end unpaid extras. Empty when before dayEndHour (unless forced). */
export function unpaidMissedSweepPasses(
  now: Date,
  dayStart: Date,
  dayEnd: Date,
  dayEndHourBoundary: Date,
): UnpaidMissedPass[] {
  if (now.getTime() < dayEndHourBoundary.getTime()) return [];
  return [
    {
      reason: "unpaid_missed",
      where: {
        resourceId: { not: null },
        scheduledAt: { gte: dayStart, lt: dayEnd },
      },
    },
    {
      reason: "unpaid_missed_overdue",
      where: { scheduledAt: { lt: dayStart } },
    },
    {
      reason: "unpaid_missed_unseated",
      where: { resourceId: null, createdAt: { lt: dayStart } },
    },
  ];
}

export async function sweepUnpaidMissed(
  now = new Date(),
  opts: { ymd?: string; dryRun?: boolean } = {},
): Promise<{
  marked: number;
  byPass: Record<string, number>;
  ymd: string;
}> {
  const hours = await getTenantWorkHours();
  const ymd = opts.ymd ?? resolveNoShowSweepYmd(now, hours.dayStartHour);
  const dayEndHourBoundary = parseBakuDateTime(
    ymd,
    `${String(hours.dayEndHour).padStart(2, "0")}:00`,
  );
  const { start, end } = bakuDayBounds(ymd);
  // Past civil day (e.g. 00:30 cron): treat EOD as already passed.
  const effectiveNow = isClosingPastDay(ymd, now) ? dayEndHourBoundary : now;
  const passes = unpaidMissedSweepPasses(effectiveNow, start, end, dayEndHourBoundary);
  if (passes.length === 0) return { marked: 0, byPass: {}, ymd };

  if (opts.dryRun) {
    return {
      marked: 0,
      byPass: { dryRun: passes.length },
      ymd,
    };
  }

  const {
    closeUnpaidExtras,
    hardDeleteAbandonedExtraProposals,
  } = await import("@/domain/sanatorium/extras-assign.service");
  const { closeUnpaidDiagnostics } = await import(
    "@/domain/sanatorium/diagnostics-extras.service"
  );
  const byPass: Record<string, number> = {};
  let marked = 0;
  const abandoned = await hardDeleteAbandonedExtraProposals({ createdBefore: start });
  byPass.unpaid_abandoned_proposed = abandoned;
  marked += abandoned;
  for (const pass of passes) {
    const n = await closeUnpaidExtras(pass.where, pass.reason);
    byPass[pass.reason] = n;
    marked += n;
  }
  const diagnostics = await closeUnpaidDiagnostics(
    { createdBefore: start },
    "unpaid_missed",
  );
  byPass.unpaid_missed_diagnostics = diagnostics.labs + diagnostics.visits;
  marked += diagnostics.labs + diagnostics.visits;
  return { marked, byPass, ymd };
}

export type ManualDayCloseMode = "yesterday" | "today" | "backfill_past" | "both";

/** Platform SuperAdmin manual day-close (session org; no orch pool). */
export async function runManualProcedureDayClose(input: {
  mode: ManualDayCloseMode;
  dryRun?: boolean;
  now?: Date;
}): Promise<{
  mode: ManualDayCloseMode;
  dryRun: boolean;
  yesterday?: NoShowSweepResult;
  today?: NoShowSweepResult;
  backfill?: NoShowSweepResult;
  unpaidMissed?: Awaited<ReturnType<typeof sweepUnpaidMissed>>;
}> {
  const now = input.now ?? new Date();
  const dryRun = Boolean(input.dryRun);
  const today = todayBakuYmd(now);
  const yesterday = addBakuDays(today, -1);
  const out: {
    mode: ManualDayCloseMode;
    dryRun: boolean;
    yesterday?: NoShowSweepResult;
    today?: NoShowSweepResult;
    backfill?: NoShowSweepResult;
    unpaidMissed?: Awaited<ReturnType<typeof sweepUnpaidMissed>>;
  } = { mode: input.mode, dryRun };

  if (input.mode === "yesterday" || input.mode === "both") {
    out.yesterday = await sweepNoShowScheduled(now, {
      ymd: yesterday,
      forceEod: true,
      dryRun,
    });
    out.unpaidMissed = await sweepUnpaidMissed(now, { ymd: yesterday, dryRun });
  }
  if (input.mode === "today") {
    out.today = await sweepNoShowScheduled(now, {
      ymd: today,
      forceEod: true,
      dryRun,
    });
    out.unpaidMissed = await sweepUnpaidMissed(now, { ymd: today, dryRun });
  }
  if (input.mode === "backfill_past" || input.mode === "both") {
    // `both`: exclude yesterday (already in out.yesterday) so dryRun counts do not double.
    out.backfill = await sweepNoShowBackfillPast(now, {
      dryRun,
      beforeYmd: input.mode === "both" ? yesterday : today,
    });
  }
  return out;
}
