/**
 * Whether a resource-matrix bar should be cleared for a calendar slot.
 *
 * Hotel stay close sets episode CLOSED first, then marks past/today FIXED
 * SCHEDULED → NO_SHOW (booking kept). CLOSED alone must not wipe NO_SHOW /
 * COMPLETED / CHECKED_IN evidence from `/sanatorium/resources`.
 */
export function resourceMatrixSlotGone(input: {
  orderStatus?: string | null;
  episodeStatus?: string | null;
}): boolean {
  const status = input.orderStatus?.trim() || "";
  if (!status) return true;
  if (
    status === "CANCELLED" ||
    status === "UNPAID_MISSED" ||
    status === "PROPOSED"
  ) {
    return true;
  }
  // CLOSED episode is normal after checkout — keep seated evidence statuses.
  void input.episodeStatus;
  return false;
}
