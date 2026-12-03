import { prisma } from "@/lib/prisma";
import {
  foldLabStatusSplit,
  foldProcedureStatusSplit,
  type StatusPackageSplitMaps,
} from "@/domain/ops/procedure-status-split";

export type DayBlockStat = {
  free: number;
  paid: number;
  total: number;
  amount: number;
  byStatusSplit: StatusPackageSplitMaps;
};

export type ExecutiveDayBlocks = {
  procedures: DayBlockStat;
  diagnostics: DayBlockStat;
  labs: DayBlockStat;
};

function emptyStat(split: StatusPackageSplitMaps): DayBlockStat {
  return { free: 0, paid: 0, total: 0, amount: 0, byStatusSplit: split };
}

/** Package → free; non-package → paid qty (+ AZN when amountNet > 0). */
export function addPackageLine(
  stat: DayBlockStat,
  input: { inPackage: boolean; amountNet: number },
): void {
  stat.total += 1;
  if (input.inPackage) {
    stat.free += 1;
    return;
  }
  stat.paid += 1;
  const amt = Number(input.amountNet);
  if (Number.isFinite(amt) && amt > 0) stat.amount += amt;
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
): void {
  const key = `${status}\0${inPackage ? "1" : "0"}`;
  buckets.set(key, (buckets.get(key) ?? 0) + 1);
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

/**
 * Owner KPI money + status×package×extra for procedures / diagnostics / labs.
 * Free/paid counts follow `inPackage` (not amount>0 alone).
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

  const [procedureRows, labRows] = await Promise.all([
    prisma.procedureOrder.findMany({
      where: {
        scheduledAt: { gte: input.from, lt: input.to },
      },
      select: { amountNet: true, inPackage: true, status: true },
    }),
    prisma.labOrder.findMany({
      where: {
        OR: [
          { completedAt: { gte: input.from, lt: input.to } },
          { completedAt: null, createdAt: { gte: input.from, lt: input.to } },
        ],
      },
      select: {
        amountNet: true,
        inPackage: true,
        status: true,
        testCode: true,
        items: {
          orderBy: { sortOrder: "asc" },
          take: 1,
          select: {
            diagnosticService: {
              select: { modality: { select: { kind: true, code: true } } },
            },
          },
        },
      },
    }),
  ]);

  for (const row of procedureRows) {
    bumpSplitCount(procedureBuckets, row.status, row.inPackage === true);
    if (row.status === "CANCELLED") continue;
    addPackageLine(procedures, {
      inPackage: row.inPackage === true,
      amountNet: Number(row.amountNet),
    });
  }

  for (const row of labRows) {
    const modality = row.items[0]?.diagnosticService?.modality;
    const diagnostic =
      isDiagnosticModality(modality?.kind, modality?.code) ||
      row.testCode.toUpperCase().startsWith("USG");
    const targetStat = diagnostic ? diagnostics : labs;
    const targetBuckets = diagnostic ? diagBuckets : labBuckets;
    bumpSplitCount(targetBuckets, row.status, row.inPackage === true);
    if (row.status === "CANCELLED") continue;
    addPackageLine(targetStat, {
      inPackage: row.inPackage === true,
      amountNet: Number(row.amountNet),
    });
  }

  procedures.byStatusSplit = foldProcedureStatusSplit(rowsFromBuckets(procedureBuckets));
  diagnostics.byStatusSplit = foldLabStatusSplit(rowsFromBuckets(diagBuckets));
  labs.byStatusSplit = foldLabStatusSplit(rowsFromBuckets(labBuckets));

  return { procedures, diagnostics, labs };
}
