/**
 * Unified PackageAssign card trash: unlocked package and/or unpaid extras.
 * Paid / locked-only lanes stay non-trashable (folio reverse elsewhere).
 */

export function canTrashAssignLane(input: {
  hasUnlockedPackage: boolean;
  unpaidQty: number;
}): boolean {
  return input.hasUnlockedPackage || input.unpaidQty > 0;
}

/**
 * Unified stepper +: stay free days only — never `pkgLocked`.
 * Locked means package half cannot −/trash; doctor may still + (package rem or paid extra).
 */
export function lanePlusDisabled(input: { freeStayAdds: number }): boolean {
  return input.freeStayAdds < 1;
}

/**
 * Unified stepper −: peel unpaid extras, or package goal/draft above `minusFloor`
 * (kept / non-movable). `pkgLocked` alone must not freeze − after a + that only
 * grew rem/draft — floor already encodes consumed/kept sessions.
 */
export function laneMinusDisabled(input: {
  unpaidQty: number;
  totalGoal: number;
  minusFloor: number;
}): boolean {
  if (input.unpaidQty > 0) return false;
  return input.totalGoal <= input.minusFloor;
}

/**
 * First unified + that crosses into paid extras asks confirm once per lane
 * for the modal session. Skip when already acked, already on unpaid path, or
 * restoring a pending cut.
 */
export function needsFirstPaidExtraConfirm(input: {
  acked: boolean;
  hasUnpaidDraft: boolean;
  hasPendingUnpaid: boolean;
  restoringCut: boolean;
}): boolean {
  if (input.acked) return false;
  if (input.hasUnpaidDraft || input.hasPendingUnpaid || input.restoringCut) return false;
  return true;
}

export function extraCutKey(code: string, regimeKey: string): string {
  return `${code}|${regimeKey}`;
}

/** Drop all unpaid draft lines for code+regime. */
export function clearExtraDraftForLane<T extends { key: string; procedureCode: string; regimeKey?: string }>(
  draft: T[],
  code: string,
  regimeKey: string,
  regimeOf: (row: T) => string,
): T[] {
  return draft.filter((row) => !(row.procedureCode === code && regimeOf(row) === regimeKey));
}

/**
 * Mark every live pending row for this lane as cut (Saxla `removals`).
 * Returns next cut map; does not touch paid extras.
 */
export function cutAllPendingForLane(
  cut: Record<string, number>,
  code: string,
  regimeKey: string,
  pendingCount: number,
): Record<string, number> {
  const key = extraCutKey(code, regimeKey);
  if (pendingCount < 1) {
    const next = { ...cut };
    delete next[key];
    return next;
  }
  return { ...cut, [key]: pendingCount };
}
