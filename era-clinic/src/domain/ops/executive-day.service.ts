import { prisma } from "@/lib/prisma";
import {
  foldLabStatusSplit,
  foldProcedureStatusSplit,
  type StatusPackageSplitMaps,
} from "@/domain/ops/procedure-status-split";

export type DayBlockStat = {
  /** Non-cancelled package qty in the schedule window. */
  free: number;
  /** Non-cancelled extra qty in the schedule window (not cash). */
  paid: number;
  total: number;
  /** Hero AZN = amountPaid (cash stamped in range). */
  amount: number;
  /** Extras with paidAt in range and amountNet > 0. */
  amountPaid: number;
  countPaidCash: number;
  /** COMPLETED extras with completedAt in range and amountNet > 0. */
  amountCompleted: number;
  countCompleted: number;
  /** Unpaid extras (no paidAt) in schedule window, amountNet > 0, not cancelled. */
  amountPending: number;
  countPending: number;
  byStatusSplit: StatusPackageSplitMaps;
};

export type ExecutiveDayBlocks = {
  procedures: DayBlockStat;
  diagnostics: DayBlockStat;
  labs: DayBlockStat;
};

function emptyStat(split: StatusPackageSplitMaps): DayBlockStat {
  return {
    free: 0,
    paid: 0,
    total: 0,
    amount: 0,
    amountPaid: 0,
    countPaidCash: 0,
    amountCompleted: 0,
    countCompleted: 0,
    amountPending: 0,
    countPending: 0,
    byStatusSplit: split,
  };
}

function moneyNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Package → free; non-package → paid qty. Money buckets use applyExtraMoney. */
export function addPackageLine(
  stat: DayBlockStat,
  input: { inPackage: boolean; amountNet?: number },
): void {
  stat.total += 1;
  if (input.inPackage) {
    stat.free += 1;
    return;
  }
  stat.paid += 1;
}

/** Credit honesty money buckets for one extra line (caller filters windows). */
export function applyExtraMoney(
  stat: DayBlockStat,
  input: {
    amountNet: number;
    paid?: boolean;
    completed?: boolean;
    pending?: boolean;
  },
): void {
  const amt = moneyNumber(input.amountNet);
  if (!(amt > 0)) return;
  if (input.paid) {
    stat.amountPaid += amt;
    stat.countPaidCash += 1;
  }
  if (input.completed) {
    stat.amountCompleted += amt;
    stat.countCompleted += 1;
  }
  if (input.pending) {
    stat.amountPending += amt;
    stat.countPending += 1;
  }
  stat.amount = stat.amountPaid;
}

export function isDiagnosticModality(
  kind: string | null | undefined,
  code: string | null | undefined,
): boolean {
  const foldedKind = (kind ?? "").toLowerCase();
  const foldedCode = (code ?? "").toUpperCase();
  return foldedKind === "imaging" || foldedKind === "functional" || foldedCode === "USG";
}

function bumpSplitCount(
  buckets: Map<string, number>,
  status: string,
  inPackage: boolean,
  count = 1,
): void {
  const key = `${status}\0${inPackage ? "1" : "0"}`;
  buckets.set(key, (buckets.get(key) ?? 0) + count);
}

function rowsFromBuckets(
  buckets: Map<string, number>,
): Array<{ status: string; inPackage: boolean; count: number }> {
  const rows: Array<{ status: string; inPackage: boolean; count: number }> = [];
  for (const [key, count] of buckets) {
    const [status, flag] = key.split("\0");
    rows.push({ status: status ?? "", inPackage: flag === "1", count });
  }
  return rows;
}

function foldProcedureGroups(
  groups: Array<{ status: string; inPackage: boolean; _count: { _all: number } }>,
  stat: DayBlockStat,
  buckets: Map<string, number>,
): void {
  for (const row of groups) {
    const count = row._count._all;
    bumpSplitCount(buckets, row.status, row.inPackage === true, count);
    if (row.status === "CANCELLED") continue;
    if (row.inPackage) {
      stat.free += count;
      stat.total += count;
    } else {
      stat.paid += count;
      stat.total += count;
    }
  }
}

function applyAggMoney(
  stat: DayBlockStat,
  paid: { _sum: { amountNet: unknown }; _count: { _all: number } },
  completed: { _sum: { amountNet: unknown }; _count: { _all: number } },
  pending: { _sum: { amountNet: unknown }; _count: { _all: number } },
): void {
  stat.amountPaid = moneyNumber(paid._sum.amountNet);
  stat.countPaidCash = paid._count._all;
  stat.amountCompleted = moneyNumber(completed._sum.amountNet);
  stat.countCompleted = completed._count._all;
  stat.amountPending = moneyNumber(pending._sum.amountNet);
  stat.countPending = pending._count._all;
  stat.amount = stat.amountPaid;
}

/**
 * Owner KPI money + status×package×extra for procedures / diagnostics / labs.
 * Free/paid counts follow `inPackage` (schedule window). Hero AZN = paidAt cash.
 */
export async function executiveDayBlocks(input: {
  from: Date;
  to: Date;
}): Promise<ExecutiveDayBlocks> {
  const procedureBuckets = new Map<string, number>();
  const labBuckets = new Map<string, number>();
  const diagBuckets = new Map<string, number>();

  const procedures = emptyStat(foldProcedureStatusSplit([]));
  const diagnostics = emptyStat(foldLabStatusSplit([]));
  const labs = emptyStat(foldLabStatusSplit([]));

  const range = { gte: input.from, lt: input.to };
  const extraMoneyBase = {
    inPackage: false as const,
    amountNet: { gt: 0 },
  };

  const [
    procedureGroups,
    procedurePaid,
    procedureCompleted,
    procedurePending,
    imagingServices,
    labRows,
  ] = await Promise.all([
    prisma.procedureOrder.groupBy({
      by: ["status", "inPackage"],
      where: { scheduledAt: range },
      _count: { _all: true },
    }),
    prisma.procedureOrder.aggregate({
      where: { ...extraMoneyBase, paidAt: range },
      _sum: { amountNet: true },
      _count: { _all: true },
    }),
    prisma.procedureOrder.aggregate({
      where: {
        ...extraMoneyBase,
        status: "COMPLETED",
        completedAt: range,
      },
      _sum: { amountNet: true },
      _count: { _all: true },
    }),
    prisma.procedureOrder.aggregate({
      where: {
        ...extraMoneyBase,
        scheduledAt: range,
        paidAt: null,
        status: { not: "CANCELLED" },
      },
      _sum: { amountNet: true },
      _count: { _all: true },
    }),
    prisma.diagnosticService.findMany({
      where: {
        modality: {
          OR: [
            { kind: { in: ["imaging", "functional"] } },
            { code: { equals: "USG", mode: "insensitive" } },
          ],
        },
      },
      select: { id: true },
    }),
    prisma.labOrder.findMany({
      where: {
        OR: [
          { completedAt: range },
          { completedAt: null, createdAt: range },
          { paidAt: range },
        ],
      },
      select: {
        amountNet: true,
        inPackage: true,
        status: true,
        testCode: true,
        paidAt: true,
        completedAt: true,
        createdAt: true,
        items: {
          orderBy: { sortOrder: "asc" },
          take: 1,
          select: { diagnosticServiceId: true },
        },
      },
    }),
  ]);

  foldProcedureGroups(procedureGroups, procedures, procedureBuckets);
  applyAggMoney(procedures, procedurePaid, procedureCompleted, procedurePending);
  procedures.byStatusSplit = foldProcedureStatusSplit(rowsFromBuckets(procedureBuckets));

  const imagingIds = new Set(imagingServices.map((row) => row.id));

  for (const row of labRows) {
    const serviceId = row.items[0]?.diagnosticServiceId;
    const diagnostic =
      (serviceId != null && imagingIds.has(serviceId)) ||
      row.testCode.toUpperCase().startsWith("USG");
    const targetStat = diagnostic ? diagnostics : labs;
    const targetBuckets = diagnostic ? diagBuckets : labBuckets;
    const inSchedWindow =
      (row.completedAt != null &&
        row.completedAt >= input.from &&
        row.completedAt < input.to) ||
      (row.completedAt == null &&
        row.createdAt >= input.from &&
        row.createdAt < input.to);

    if (inSchedWindow) {
      bumpSplitCount(targetBuckets, row.status, row.inPackage === true);
      if (row.status !== "CANCELLED") {
        addPackageLine(targetStat, { inPackage: row.inPackage === true });
      }
    }

    if (row.inPackage === true || row.status === "CANCELLED") continue;
    const amt = Number(row.amountNet);
    const paid =
      row.paidAt != null && row.paidAt >= input.from && row.paidAt < input.to;
    const labDone =
      row.status === "COMPLETED" ||
      row.status === "PUBLISHED" ||
      row.status === "RESULT_READY";
    const completed =
      labDone &&
      row.completedAt != null &&
      row.completedAt >= input.from &&
      row.completedAt < input.to;
    const pending =
      inSchedWindow && row.paidAt == null && moneyNumber(amt) > 0;
    applyExtraMoney(targetStat, {
      amountNet: amt,
      paid,
      completed,
      pending,
    });
  }

  diagnostics.byStatusSplit = foldLabStatusSplit(rowsFromBuckets(diagBuckets));
  labs.byStatusSplit = foldLabStatusSplit(rowsFromBuckets(labBuckets));

  return { procedures, diagnostics, labs };
}
