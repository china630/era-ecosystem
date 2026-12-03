import { prisma } from "@/lib/prisma";
import { CLINIC_PRESET } from "@/domain/presets/clinic-presets";
import { countOverdueScheduledProcedures } from "@/domain/procedure/procedure-attendance.service";
import { bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";
import { labOrderLaneWhere } from "@/domain/lab/lab-order-lane";
import { loadDiagnosticLaneCodes, loadMenuSurfaceCodes } from "@/domain/lab/lab-order-lane.server";
import { requireRequestTenant } from "@/lib/request-tenant";
import {
  openEpisodeOrNoneWhere,
  openLabEpisodeOrNoneWhere,
} from "@/domain/ops/open-episode-scope";
import {
  HOME_PROCEDURE_TYPE_TOP,
  foldProcedureStatusSplit,
  takeProcedureTypeTop,
  type ProcedureStatusSplitMaps,
} from "@/domain/ops/procedure-status-split";

export { bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";
export {
  HOME_PROCEDURE_STATUS_ROWS,
  HOME_PROCEDURE_TYPE_TOP,
} from "@/domain/ops/procedure-status-split";

function countsByKey(
  rows: Array<{ status: string; _count: { _all: number } }>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    out[row.status] = row._count._all;
  }
  return out;
}

export type OpsDaySummary = {
  date: string;
  appointments: {
    total: number;
    byStatus: Record<string, number>;
    noShowRate: number | null;
  };
  procedures: {
    /** Excludes CANCELLED (legacy; home no longer shows the 1455 tile). */
    total: number;
    cancelled: number;
    pendingPay: number;
    byStatus: Record<string, number>;
    /** Period status counts: all / package / extras. */
    byStatusSplit: ProcedureStatusSplitMaps;
    byType: Array<{
      procedureTypeId: string | null;
      code: string;
      name: string;
      count: number;
    }>;
    byTypeTop: number;
    byTypeTruncated: boolean;
    byTypeTotalKinds: number;
  };
  visits: { inProgress: number; completedToday: number };
  labs: { open: number; resultReady: number; completedToday: number };
  diagnostics: { open: number; resultReady: number };
  queue: { waiting: number; called: number };
  overdueProcedures: number;
  /** True when overdue count hit the former silent UI ceiling. */
  overdueCapped: boolean;
  inpatient?: { occupiedBeds: number; freeBeds: number };
};

export async function getOpsDaySummary(
  dateYmd?: string,
  locale = "en",
  range?: { from?: string; to?: string },
): Promise<OpsDaySummary> {
  const fromYmd = (range?.from ?? dateYmd)?.trim() || todayBakuYmd();
  const toYmd = (range?.to ?? dateYmd)?.trim() || fromYmd;
  const date = toYmd;
  const { start } = bakuDayBounds(fromYmd <= toYmd ? fromYmd : toYmd);
  const { end } = bakuDayBounds(fromYmd <= toYmd ? toYmd : fromYmd);
  const dayFilter = { gte: start, lt: end };
  const diagnosticCodes = await loadDiagnosticLaneCodes();
  const surfaces = await loadMenuSurfaceCodes();
  const labLane =
    labOrderLaneWhere({
      kinds: ["lab_panel"],
      unclassified: true,
      diagnosticCodes,
      surfaceDiagnosticCodes: surfaces.diagnostic,
      surfaceLabCodes: surfaces.lab,
    }) ?? {};
  const diagnosticLane =
    labOrderLaneWhere({
      kinds: ["imaging", "functional", "endoscopy"],
      diagnosticCodes,
      surfaceDiagnosticCodes: surfaces.diagnostic,
      surfaceLabCodes: surfaces.lab,
    }) ?? {};

  const liveLabWhere = {
    AND: [labLane, openLabEpisodeOrNoneWhere],
  };
  const liveDiagWhere = {
    AND: [diagnosticLane, openLabEpisodeOrNoneWhere],
  };

  const [
    appointmentGroups,
    procedureGroups,
    procedureTypeRows,
    visitsInProgress,
    visitsCompletedToday,
    labsOpen,
    labsResultReady,
    labsCompletedToday,
    diagnosticsOpen,
    diagnosticsResultReady,
    queueWaiting,
    queueCalled,
    overdueCount,
    tenant,
  ] = await Promise.all([
    prisma.appointment.groupBy({
      by: ["status"],
      where: { scheduledAt: dayFilter },
      _count: { _all: true },
    }),
    prisma.procedureOrder.groupBy({
      by: ["status", "inPackage"],
      where: { scheduledAt: dayFilter },
      _count: { _all: true },
    }),
    prisma.procedureOrder.groupBy({
      by: ["procedureTypeId", "procedureCode"],
      where: {
        scheduledAt: dayFilter,
        status: { not: "CANCELLED" },
      },
      _count: { _all: true },
    }),
    prisma.visit.count({
      where: {
        status: "IN_PROGRESS",
        ...openEpisodeOrNoneWhere,
      },
    }),
    prisma.visit.count({
      where: {
        status: "COMPLETED",
        completedAt: dayFilter,
      },
    }),
    prisma.labOrder.count({
      where: {
        status: { in: ["ORDERED", "COLLECTED", "IN_PROGRESS"] },
        ...liveLabWhere,
      },
    }),
    prisma.labOrder.count({
      where: { status: "RESULT_READY", ...liveLabWhere },
    }),
    prisma.labOrder.count({
      where: {
        AND: [
          {
            status: { in: ["COMPLETED", "PUBLISHED"] },
            OR: [{ completedAt: dayFilter }, { publishedAt: dayFilter }],
          },
          labLane,
        ],
      },
    }),
    prisma.labOrder.count({
      where: {
        status: { in: ["ORDERED", "COLLECTED", "IN_PROGRESS"] },
        ...liveDiagWhere,
      },
    }),
    prisma.labOrder.count({
      where: { status: "RESULT_READY", ...liveDiagWhere },
    }),
    prisma.queueTicket.count({ where: { status: "WAITING" } }),
    prisma.queueTicket.count({ where: { status: "CALLED" } }),
    countOverdueScheduledProcedures(),
    requireRequestTenant().then((t) => ({ enabledPresets: t.enabledPresets })),
  ]);

  const appointmentByStatus = countsByKey(appointmentGroups);
  const appointmentTotal = Object.values(appointmentByStatus).reduce((a, b) => a + b, 0);
  const noShowCount = appointmentByStatus.NO_SHOW ?? 0;
  const appointmentDenom = appointmentTotal - (appointmentByStatus.CANCELLED ?? 0);
  const noShowRate =
    appointmentDenom > 0 ? Math.round((noShowCount / appointmentDenom) * 1000) / 1000 : null;
  const byStatusSplit = foldProcedureStatusSplit(
    procedureGroups.map((row) => ({
      status: row.status,
      inPackage: row.inPackage === true,
      count: row._count._all,
    })),
  );
  const procedureByStatus = byStatusSplit.total;
  const procedureCancelled = procedureByStatus.CANCELLED ?? 0;
  const procedurePendingPay = procedureByStatus.PENDING_PAY ?? 0;
  const procedureTotal = Object.entries(procedureByStatus).reduce(
    (sum, [status, n]) => (status === "CANCELLED" ? sum : sum + n),
    0,
  );

  const { loadCatalogDisplayNameMap } = await import(
    "@/domain/catalog/catalog-display-name.service"
  );
  const catalogNames = await loadCatalogDisplayNameMap(
    procedureTypeRows.map((r) => r.procedureCode),
    locale,
  );
  const byTypeAll = procedureTypeRows.map((r) => ({
    procedureTypeId: r.procedureTypeId,
    code: r.procedureCode,
    name: catalogNames.get(r.procedureCode) || r.procedureCode,
    count: r._count._all,
  }));
  const byTypeTop = takeProcedureTypeTop(byTypeAll, HOME_PROCEDURE_TYPE_TOP);

  const overdueCapped = overdueCount >= 100;
  const summary: OpsDaySummary = {
    date,
    appointments: {
      total: appointmentTotal,
      byStatus: appointmentByStatus,
      noShowRate,
    },
    procedures: {
      total: procedureTotal,
      cancelled: procedureCancelled,
      pendingPay: procedurePendingPay,
      byStatus: procedureByStatus,
      byStatusSplit,
      byType: byTypeTop.rows,
      byTypeTop: HOME_PROCEDURE_TYPE_TOP,
      byTypeTruncated: byTypeTop.truncated,
      byTypeTotalKinds: byTypeTop.totalKinds,
    },
    visits: {
      inProgress: visitsInProgress,
      completedToday: visitsCompletedToday,
    },
    labs: {
      open: labsOpen,
      resultReady: labsResultReady,
      completedToday: labsCompletedToday,
    },
    diagnostics: {
      open: diagnosticsOpen,
      resultReady: diagnosticsResultReady,
    },
    queue: {
      waiting: queueWaiting,
      called: queueCalled,
    },
    overdueProcedures: overdueCount,
    overdueCapped,
  };

  const presets = tenant?.enabledPresets ?? [];
  if (presets.includes(CLINIC_PRESET.INPATIENT_DAY)) {
    const [occupiedBeds, totalBeds] = await Promise.all([
      prisma.bedAssignment.count({ where: { dischargedAt: null } }),
      prisma.bed.count(),
    ]);
    summary.inpatient = {
      occupiedBeds,
      freeBeds: Math.max(0, totalBeds - occupiedBeds),
    };
  }

  return summary;
}

export async function countExecutiveRangeMetrics(range: { start: Date; end: Date }) {
  const visitWhere = {
    createdAt: { gte: range.start, lt: range.end },
  };
  const [visitsToday, openLabOrders] = await Promise.all([
    prisma.visit.count({ where: visitWhere }),
    // Live open work only — not historical CLOSED-course backlog.
    prisma.labOrder.count({
      where: {
        status: { in: ["ORDERED", "COLLECTED", "IN_PROGRESS", "RESULT_READY"] },
        ...openLabEpisodeOrNoneWhere,
      },
    }),
  ]);
  return { visitsToday, openLabOrders };
}
