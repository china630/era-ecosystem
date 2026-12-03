/** Home period procedure status rows (fixed order). */
export const HOME_PROCEDURE_STATUS_ROWS = [
  "SCHEDULED",
  "CHECKED_IN",
  "COMPLETED",
  "CANCELLED",
  "PENDING_PAY",
  "NO_SHOW",
  "PROPOSED",
  "UNPAID_MISSED",
] as const;

/** Lab / diagnostic order statuses for Owner KPI status×package tables. */
export const HOME_LAB_STATUS_ROWS = [
  "ORDERED",
  "COLLECTED",
  "IN_PROGRESS",
  "RESULT_READY",
  "PUBLISHED",
  "COMPLETED",
  "CANCELLED",
] as const;

export type HomeProcedureStatusRow = (typeof HOME_PROCEDURE_STATUS_ROWS)[number];
export type HomeLabStatusRow = (typeof HOME_LAB_STATUS_ROWS)[number];

export type ProcedureStatusSplitMaps = {
  total: Record<string, number>;
  package: Record<string, number>;
  extra: Record<string, number>;
};

export type StatusPackageSplitMaps = ProcedureStatusSplitMaps;

export const HOME_PROCEDURE_TYPE_TOP = 20;

export function emptyStatusMap(
  catalog: readonly string[] = HOME_PROCEDURE_STATUS_ROWS,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const status of catalog) out[status] = 0;
  return out;
}

/**
 * Fold status × inPackage counts into total / package / extra maps.
 * Unknown statuses are kept on the maps (UI rows use the catalog).
 */
export function foldStatusPackageSplit(
  rows: Array<{ status: string; inPackage: boolean; count: number }>,
  catalog: readonly string[],
): StatusPackageSplitMaps {
  const total = emptyStatusMap(catalog);
  const pkg = emptyStatusMap(catalog);
  const extra = emptyStatusMap(catalog);
  for (const row of rows) {
    const n = row.count;
    if (!Number.isFinite(n) || n < 1) continue;
    total[row.status] = (total[row.status] ?? 0) + n;
    if (row.inPackage) {
      pkg[row.status] = (pkg[row.status] ?? 0) + n;
    } else {
      extra[row.status] = (extra[row.status] ?? 0) + n;
    }
  }
  return { total, package: pkg, extra };
}

/**
 * Fold Prisma groupBy(status, inPackage) into total / package / extra maps.
 * Unknown statuses are kept on the maps (UI rows use HOME_PROCEDURE_STATUS_ROWS).
 */
export function foldProcedureStatusSplit(
  rows: Array<{ status: string; inPackage: boolean; count: number }>,
): ProcedureStatusSplitMaps {
  return foldStatusPackageSplit(rows, HOME_PROCEDURE_STATUS_ROWS);
}

export function foldLabStatusSplit(
  rows: Array<{ status: string; inPackage: boolean; count: number }>,
): StatusPackageSplitMaps {
  return foldStatusPackageSplit(rows, HOME_LAB_STATUS_ROWS);
}

export function takeProcedureTypeTop<T extends { count: number }>(
  rows: T[],
  top = HOME_PROCEDURE_TYPE_TOP,
): { rows: T[]; truncated: boolean; totalKinds: number } {
  const sorted = [...rows].sort((a, b) => b.count - a.count);
  const totalKinds = sorted.length;
  const sliced = sorted.slice(0, Math.max(0, top));
  return {
    rows: sliced,
    truncated: totalKinds > sliced.length,
    totalKinds,
  };
}
