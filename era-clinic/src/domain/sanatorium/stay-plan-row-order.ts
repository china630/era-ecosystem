/**
 * StayDayGrid row order: package blocks by template procedureOrder,
 * within block by first-mark index, paid/unpaid extras after all package rows.
 */

export type StayPlanBlockOrder = {
  code: string;
  order: number;
};

export type StayPlanSortableRow = {
  key: string;
  procedureCode: string;
  inPackage: boolean;
  /** Package block key; fallback procedureCode when missing. */
  packageQuotaCode?: string | null;
};

export function stayPlanBlockKey(row: {
  inPackage: boolean;
  packageQuotaCode?: string | null;
  procedureCode: string;
}): string {
  if (!row.inPackage) return "";
  const stamped = row.packageQuotaCode?.trim();
  return stamped || row.procedureCode;
}

/**
 * Sort stay-grid rows. `firstAt` = index of first mark for that row key in plan.marks.
 * Unknown package blocks sort after known blocks (stable by firstAt), before extras.
 */
export function sortStayPlanRows<T extends StayPlanSortableRow>(
  rows: T[],
  blockOrder: StayPlanBlockOrder[],
  firstAt: Map<string, number>,
): T[] {
  const rank = new Map<string, number>();
  for (const row of blockOrder) {
    if (!rank.has(row.code)) rank.set(row.code, row.order);
  }
  const UNKNOWN_PACKAGE = Number.MAX_SAFE_INTEGER - 1;
  const EXTRA = Number.MAX_SAFE_INTEGER;

  return [...rows].sort((a, b) => {
    const aPkg = a.inPackage;
    const bPkg = b.inPackage;
    const aRank = aPkg
      ? (rank.get(stayPlanBlockKey(a)) ?? UNKNOWN_PACKAGE)
      : EXTRA;
    const bRank = bPkg
      ? (rank.get(stayPlanBlockKey(b)) ?? UNKNOWN_PACKAGE)
      : EXTRA;
    if (aRank !== bRank) return aRank - bRank;
    const ia = firstAt.get(a.key) ?? 9999;
    const ib = firstAt.get(b.key) ?? 9999;
    if (ia !== ib) return ia - ib;
    return a.procedureCode.localeCompare(b.procedureCode);
  });
}

/** True when this row starts a new package block vs the previous row (for dashed separator). */
export function stayPlanRowStartsBlock(
  row: StayPlanSortableRow,
  prev: StayPlanSortableRow | null,
): boolean {
  if (!prev) return false;
  if (!row.inPackage) {
    // First extra after package rows gets a separator; extras among themselves do not.
    return prev.inPackage;
  }
  if (!prev.inPackage) return false;
  return stayPlanBlockKey(row) !== stayPlanBlockKey(prev);
}
