import type { Prisma } from "@prisma/client";

/**
 * ProcedureOrder rows that hold a guest Baku day for same_day / seating.
 * Unseated unpaid extras (PENDING_PAY without cabin) and mid-seat PROPOSED
 * extras count the same way package PROPOSED already did — otherwise a second
 * Save stacks placeholders on today.
 *
 * PROPOSED *does* block same_day. Day-series Save must park or exclude leftover
 * stubs before seating pinned siblings on the same Baku day.
 */
export function guestDayOccupancyStatusOr(): Prisma.ProcedureOrderWhereInput[] {
  return [
    {
      status: {
        notIn: ["CANCELLED", "PROPOSED", "PENDING_PAY", "UNPAID_MISSED"],
      },
    },
    { status: "PENDING_PAY" },
    { status: "PROPOSED" },
  ];
}

/** Ids omitted from guest-day occupancy while seating a pin batch. */
export function occupancyNotInIds(
  seatingOrderIds: string[],
  extraExcludeIds?: string[],
): string[] {
  return [...new Set([...seatingOrderIds, ...(extraExcludeIds ?? [])])];
}
