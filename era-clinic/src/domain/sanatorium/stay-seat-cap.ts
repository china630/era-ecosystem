/**
 * Max seat qty = free working days in the stay tail (today … day before checkout),
 * minus days already holding this procedure code.
 * Checkout morning is outside the default horizon; pass includeCheckoutMorning to
 * count that civil day as one extra bucket (Saxla / checkout-ask preflight).
 */
import { prisma } from "@/lib/prisma";
import { addBakuDays, bakuDateKey, todayBakuYmd } from "@/lib/baku-day";
import { resolveEpisodeScheduleBefore } from "@/domain/sanatorium/episode-schedule-horizon";

export type StaySeatCap = {
  /** Working days available for a new pin of this code (0 when none). */
  remainingSeatDays: number;
  /** Inclusive working-day horizon used (today … last). */
  horizonStartYmd: string;
  horizonEndYmd: string | null;
  checkoutYmd: string | null;
};

export type StaySeatCapOpts = {
  /**
   * When true, the checkout civil day is inside the horizon (until 12:00 seating).
   * Default false — guest must agree via checkout-morning ask first.
   */
  includeCheckoutMorning?: boolean;
};

/** Working days today … checkout−1 (Asia/Baku). Checkout day only with includeCheckoutMorning. */
export async function countRemainingOpenSeatDays(
  episodeId: string,
  procedureCode?: string | null,
  opts?: StaySeatCapOpts,
): Promise<StaySeatCap> {
  const empty: StaySeatCap = {
    remainingSeatDays: 0,
    horizonStartYmd: todayBakuYmd(),
    horizonEndYmd: null,
    checkoutYmd: null,
  };
  const endsOn = await resolveEpisodeScheduleBefore(episodeId);
  if (!endsOn) return empty;
  const checkoutYmd = bakuDateKey(endsOn);
  const today = todayBakuYmd();
  const horizonEndYmd = opts?.includeCheckoutMorning
    ? checkoutYmd
    : addBakuDays(checkoutYmd, -1);
  if (horizonEndYmd < today) {
    return { ...empty, checkoutYmd, horizonEndYmd };
  }
  const { listClinicDays } = await import("@/domain/planning/clinic-day");
  // listClinicDays is half-open [from, to) — pass day after last inclusive day.
  const clinicDays = await listClinicDays(today, addBakuDays(horizonEndYmd, 1));
  const working = clinicDays.filter((d) => d.working).map((d) => d.ymd);
  if (working.length === 0) {
    return { remainingSeatDays: 0, horizonStartYmd: today, horizonEndYmd, checkoutYmd };
  }
  const occupied = new Set<string>();
  if (procedureCode) {
    // Seated / day-pinned only — matches stay-plan marks (PROPOSED has no day yet).
    const live = await prisma.procedureOrder.findMany({
      where: {
        clinicalEpisodeId: episodeId,
        procedureCode,
        status: {
          in: ["SCHEDULED", "CHECKED_IN", "COMPLETED", "NO_SHOW", "PENDING_PAY"],
        },
      },
      select: { scheduledAt: true },
    });
    for (const row of live) {
      const ymd = bakuDateKey(row.scheduledAt);
      if (ymd >= today && ymd <= horizonEndYmd) occupied.add(ymd);
    }
  }
  const free = working.filter((ymd) => !occupied.has(ymd)).length;
  return {
    remainingSeatDays: free,
    horizonStartYmd: today,
    horizonEndYmd,
    checkoutYmd,
  };
}

/** Soft calendar size: working days left in the default tail (no checkout morning). */
export async function countRemainingStayWorkingDays(episodeId: string): Promise<number> {
  const cap = await countRemainingOpenSeatDays(episodeId, null);
  return cap.remainingSeatDays;
}

/** Live non-cancelled orders for a procedure code on the episode (package + paid). */
export async function countLiveProcedureOrders(
  episodeId: string,
  procedureCode: string,
): Promise<number> {
  return prisma.procedureOrder.count({
    where: {
      clinicalEpisodeId: episodeId,
      procedureCode,
      status: { notIn: ["CANCELLED", "UNPAID_MISSED"] },
    },
  });
}

/**
 * How many more seats of this code may be added in the stay tail.
 * OPEN and FIXED share one rule: free day-buckets today…checkout−1
 * (optionally + checkout morning for Saxla preflight / ask path).
 */
export async function remainingUnifiedStayQty(
  episodeId: string,
  procedureCode: string,
  _openAttendance: boolean,
  opts?: StaySeatCapOpts,
): Promise<number> {
  return (await countRemainingOpenSeatDays(episodeId, procedureCode, opts)).remainingSeatDays;
}
