/**
 * Pure resource occupancy with per-type cabin idle after endsAt.
 * ADR: clinic-scheduling-time-layers — occupying tail model.
 */

/** Guest-in-cabin half-open window [bookStart, bookEnd). */
export function allocationOverlapsProcedure(
  bookStart: Date,
  bookEnd: Date,
  candStart: Date,
  candEnd: Date,
): boolean {
  return bookStart < candEnd && bookEnd > candStart;
}

/**
 * Slot phase for matrix paint: procedure body vs cabin-rest tail.
 * Rest = [bookEnd, bookEnd + gap) — not free emerald, not guest bar.
 */
export function allocationCabinPhase(
  bookStart: Date,
  bookEnd: Date,
  resourceGapMinutes: number,
  candStart: Date,
  candEnd: Date,
): "procedure" | "cabin_rest" | null {
  if (allocationOverlapsProcedure(bookStart, bookEnd, candStart, candEnd)) {
    return "procedure";
  }
  const gap = Math.max(0, resourceGapMinutes);
  if (gap <= 0) return null;
  const occupiedEnd = new Date(bookEnd.getTime() + gap * 60_000);
  // Half-open [bookEnd, occupiedEnd)
  if (candStart >= bookEnd && candStart < occupiedEnd && bookEnd < candEnd) {
    return "cabin_rest";
  }
  return null;
}

/** Does booking [bookStart, bookEnd + resourceGap) overlap candidate [candStart, candEnd)? */
export function allocationOccupiesCandidate(
  bookStart: Date,
  bookEnd: Date,
  resourceGapMinutes: number,
  candStart: Date,
  candEnd: Date,
): boolean {
  return allocationCabinPhase(bookStart, bookEnd, resourceGapMinutes, candStart, candEnd) != null;
}

/** Patient rest layer: template may only raise rest above type default. */
export function effectivePatientRestMinutes(
  templateGap: number | null | undefined,
  patientRestMinutes: number,
): number {
  return Math.max(templateGap ?? 0, patientRestMinutes);
}
