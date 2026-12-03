import { postRoomCharge } from "@/lib/pms-bridge-client";
import { roomChargeBlockedReason, resolveTicketSettlement } from "@/lib/billing-router";
import { getTicketForRoomCharge } from "@/lib/ticket.service";
import { isUuid } from "@/lib/ticket-helpers";
import { discountedLineAmounts } from "@/lib/ticket-line-amounts";
import { fnbTicketLineRef, resolveHotelRevenueCode } from "@era/satellite-kit";
import { TicketPaymentRouteError } from "@/lib/services/ticket-payment-route-error";

export type FolioChargeResult = { ok: true } | { ok: false; status: number; body: unknown };

/**
 * Posts closed-ticket line amounts to hotel folio (same contract as room-charge endpoint).
 */
export async function postClosedTicketToHotelFolio(
  ticketId: string,
  opts: { reservationId?: string; roomNumber?: string },
): Promise<FolioChargeResult> {
  const ticket = await getTicketForRoomCharge(ticketId);
  if (!ticket) {
    throw new TicketPaymentRouteError("Ticket not found", 404, "NOT_FOUND");
  }

  const linked = ticket.roomChargeReservationId;
  const reservationId =
    opts.reservationId ?? (linked && isUuid(linked) ? linked : undefined);
  const roomNumber =
    opts.roomNumber ?? ticket.roomNumberLabel ?? (linked && !isUuid(linked) ? linked : undefined);

  if (!reservationId && !roomNumber) {
    throw new TicketPaymentRouteError(
      "No room charge guest linked (reservationId or roomNumber)",
      400,
      "ROOM_GUEST_REQUIRED",
    );
  }

  const ticketForBilling = {
    ...ticket,
    roomChargeReservationId: ticket.roomChargeReservationId ?? reservationId ?? roomNumber ?? null,
  };
  const roomBlock = roomChargeBlockedReason(ticketForBilling);
  if (roomBlock) {
    throw new TicketPaymentRouteError(roomBlock, 400, "ROOM_CHARGE_BLOCKED");
  }

  const settlement = await resolveTicketSettlement(ticketForBilling);
  if (settlement !== "HOTEL_FOLIO") {
    throw new TicketPaymentRouteError(
      "Room charge only for in-house hotel guests",
      400,
      "NOT_IN_HOUSE",
    );
  }

  if (ticket.lines.length === 0) {
    throw new TicketPaymentRouteError("Finance SKU is required", 400, "NO_LINES");
  }
  for (const line of ticket.lines) {
    const productSku = line.menuItem?.financeSku?.trim();
    if (!productSku) {
      throw new TicketPaymentRouteError(
        `Finance SKU is required for ${line.description}`,
        400,
        "SKU_REQUIRED",
      );
    }
  }

  const amounts = discountedLineAmounts(
    ticket.lines.map((line) => ({
      id: line.id,
      qty: Number(line.qty),
      unitPriceAzn: Number(line.unitPriceAzn),
    })),
    Number(ticket.totalAzn),
  );

  let last: { ok: boolean; status: number; body: unknown } | null = null;

  for (const line of ticket.lines) {
    const productSku = line.menuItem?.financeSku?.trim() ?? "";
    let revenueCode = "";
    try {
      revenueCode = resolveHotelRevenueCode({
        category: line.menuItem?.category?.revenueCode,
        satellite: ticket.outlet.revenueCenterCode,
      });
    } catch {
      throw new TicketPaymentRouteError(
        `Revenue code is required for ${line.description}`,
        400,
        "REVENUE_CODE",
      );
    }
    const lineAmount = amounts.get(line.id) ?? 0;
    const lineKey = fnbTicketLineRef(ticket.id, line.id);
    last = await postRoomCharge(
      {
        reservationId,
        roomNumber,
        revenueCode,
        amount: lineAmount,
        qty: line.qty,
        productSku,
        warehouseCode: ticket.outlet.financeWarehouseCode ?? undefined,
        description: `${line.qty}x ${line.description}`,
        outletCode: ticket.outlet.code,
        externalTicketId: lineKey,
      },
      lineKey,
    );
    if (!last.ok) break;
  }

  if (!last?.ok) {
    return { ok: false, status: last?.status ?? 502, body: last?.body ?? { error: "folio_failed" } };
  }
  return { ok: true };
}