import { prisma } from "@/lib/prisma";
import { bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";
import { openLabEpisodeOrNoneWhere } from "@/domain/ops/open-episode-scope";
import { countOverdueScheduledProcedures } from "@/domain/procedure/procedure-attendance.service";
import { getCapacitySummary } from "@/lib/capacity.service";

export type ClinicKpis = {
  from: string;
  to: string;
  appointments: {
    total: number;
    noShow: number;
    noShowRate: number | null;
    checkedIn: number;
    completed: number;
  };
  procedures: {
    total: number;
    completed: number;
    pendingPay: number;
    completionRate: number | null;
  };
  labsOpenLive: number;
  overdueProcedures: number;
  overdueCapped: boolean;
  capacity: {
    remainingPct: number;
    riskLevel: string;
    bookingAllowed: boolean;
  };
};

/** CLI-68 / MED-P1-11 home strip — six owner-facing KPI cells (no LTV/XLSX yet). */
export async function computeClinicKpis(range?: { from?: string; to?: string }): Promise<ClinicKpis> {
  const fromYmd = range?.from?.trim() || todayBakuYmd();
  const toYmd = range?.to?.trim() || fromYmd;
  const lo = fromYmd <= toYmd ? fromYmd : toYmd;
  const hi = fromYmd <= toYmd ? toYmd : fromYmd;
  const { start } = bakuDayBounds(lo);
  const { end } = bakuDayBounds(hi);
  const dayFilter = { gte: start, lt: end };

  const [groups, procedureGroups, labsOpenLive, overdueProcedures, capacity] = await Promise.all([
    prisma.appointment.groupBy({
      by: ["status"],
      where: { scheduledAt: dayFilter },
      _count: { _all: true },
    }),
    prisma.procedureOrder.groupBy({
      by: ["status"],
      where: { scheduledAt: dayFilter },
      _count: { _all: true },
    }),
    prisma.labOrder.count({
      where: {
        status: { in: ["ORDERED", "COLLECTED", "IN_PROGRESS", "RESULT_READY"] },
        ...openLabEpisodeOrNoneWhere,
      },
    }),
    countOverdueScheduledProcedures(),
    getCapacitySummary(start),
  ]);

  const byStatus: Record<string, number> = {};
  for (const g of groups) byStatus[g.status] = g._count._all;

  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
  const noShow = byStatus.NO_SHOW ?? 0;
  const denominator = total - (byStatus.CANCELLED ?? 0);
  const noShowRate = denominator > 0 ? Math.round((noShow / denominator) * 1000) / 1000 : null;

  const procBy: Record<string, number> = {};
  for (const g of procedureGroups) procBy[g.status] = g._count._all;
  const procTotal = Object.entries(procBy).reduce(
    (sum, [status, n]) => (status === "CANCELLED" ? sum : sum + n),
    0,
  );
  const procCompleted = procBy.COMPLETED ?? 0;
  const pendingPay = procBy.PENDING_PAY ?? 0;
  const completionRate =
    procTotal > 0 ? Math.round((procCompleted / procTotal) * 1000) / 1000 : null;

  return {
    from: lo,
    to: hi,
    appointments: {
      total,
      noShow,
      noShowRate,
      checkedIn: byStatus.CHECKED_IN ?? 0,
      completed: byStatus.COMPLETED ?? 0,
    },
    procedures: {
      total: procTotal,
      completed: procCompleted,
      pendingPay,
      completionRate,
    },
    labsOpenLive,
    overdueProcedures,
    overdueCapped: overdueProcedures >= 100,
    capacity: {
      remainingPct: capacity.remainingPct,
      riskLevel: capacity.riskLevel,
      bookingAllowed: capacity.bookingAllowed,
    },
  };
}
