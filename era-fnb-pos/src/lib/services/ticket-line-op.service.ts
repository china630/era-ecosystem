import { TicketLineOp } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recalculateTicketTotals, voidTicketIfNoLiveLines } from "@/lib/ticket-helpers";
import { verifyManagerPin } from "@/lib/services/ticket-payments.service";
import { isBillableTicketLine } from "@/lib/ticket-line-billing";
import { findTicketById, findTicketLineOnTicket, listTicketLines } from "@/lib/ticket.service";

export class TicketLineOpError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = "TicketLineOpError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export type ApplyLineOpInput = {
  op: "VOID" | "IKRAM" | "ZAY";
  reasonId?: string;
  managerPin?: string;
};

export async function applyTicketLineOp(
  ticketId: string,
  lineId: string,
  organizationId: string,
  actorStaffCode: string,
  input: ApplyLineOpInput,
): Promise<{ ticketId: string; lineId: string; op: string; lines: Awaited<ReturnType<typeof listTicketLines>> }> {
  const ticket = await findTicketById(ticketId);
  if (!ticket) {
    throw new TicketLineOpError("Ticket not found", 404, "NOT_FOUND");
  }
  if (ticket.organizationId !== organizationId) {
    throw new TicketLineOpError("Ticket not found", 404, "NOT_FOUND");
  }
  if (!["OPEN", "HELD"].includes(ticket.status)) {
    throw new TicketLineOpError("Ticket is not open", 400, "TICKET_CLOSED");
  }

  const line = await findTicketLineOnTicket(ticketId, lineId);
  if (!line || line.kitchenStatus === "VOID") {
    throw new TicketLineOpError("Line not found", 404, "LINE_NOT_FOUND");
  }

  let reason: {
    id: string;
    kind: string;
    code: string;
    requiresManager: boolean;
    labelEn: string;
  } | null = null;

  if (input.reasonId?.trim()) {
    reason = await prisma.lineOpReason.findFirst({
      where: {
        id: input.reasonId.trim(),
        organizationId,
        active: true,
        OR: [{ outletId: null }, { outletId: ticket.outletId }],
      },
      select: {
        id: true,
        kind: true,
        code: true,
        requiresManager: true,
        labelEn: true,
      },
    });
    if (!reason) {
      throw new TicketLineOpError("Reason not found", 404, "REASON_NOT_FOUND");
    }
    if (reason.kind !== input.op && reason.kind !== "ANY") {
      throw new TicketLineOpError("Reason kind mismatch", 400, "REASON_KIND");
    }
  }

  const needsPin =
    reason?.requiresManager === true || input.op === "IKRAM" || input.op === "ZAY";
  if (needsPin) {
    await verifyManagerPin(organizationId, input.managerPin);
  }

  const op = input.op as TicketLineOp;
  const now = new Date();
  const update: {
    lineOp: TicketLineOp;
    lineOpReasonId: string | null;
    lineOpBy: string;
    lineOpAt: Date;
    kitchenStatus?: "VOID";
    notes?: string;
    priceOverrideBy?: string;
  } = {
    lineOp: op,
    lineOpReasonId: reason?.id ?? null,
    lineOpBy: actorStaffCode,
    lineOpAt: now,
  };

  if (op === "VOID") {
    update.kitchenStatus = "VOID";
    if (reason?.labelEn) update.notes = reason.labelEn;
  }
  if (op === "IKRAM" || op === "ZAY") {
    update.priceOverrideBy = actorStaffCode;
  }

  await prisma.ticketLine.update({
    where: { id: lineId },
    data: update,
  });

  await recalculateTicketTotals(ticketId);
  if (op === "VOID") {
    await voidTicketIfNoLiveLines(ticketId);
  }

  const lines = await listTicketLines(ticketId);
  const liveLines = lines.filter((l) => isBillableTicketLine(l));
  const liveCount = liveLines.length;

  return {
    ticketId,
    lineId,
    op,
    lines,
    ...(liveCount === 0 ? { ticketVoided: true } : {}),
  } as {
    ticketId: string;
    lineId: string;
    op: string;
    lines: typeof lines;
    ticketVoided?: boolean;
  };
}