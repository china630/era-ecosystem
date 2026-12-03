import { prisma } from "@/lib/prisma";
import { recalculateTicketTotals } from "@/lib/ticket-helpers";

/**
 * Merge source ticket lines into target; source marked merged and closed (stub F3).
 */
export async function mergeTicketsIntoTarget(
  organizationId: string,
  targetTicketId: string,
  sourceTicketId: string,
) {
  if (targetTicketId === sourceTicketId) {
    throw new Error("Cannot merge ticket into itself");
  }
  return prisma.$transaction(async (tx) => {
    const [target, source] = await Promise.all([
      tx.ticket.findFirst({
        where: { id: targetTicketId, organizationId },
        include: { lines: true },
      }),
      tx.ticket.findFirst({
        where: { id: sourceTicketId, organizationId },
        include: { lines: true },
      }),
    ]);
    if (!target || !source) throw new Error("Ticket not found");
    if (!["OPEN", "HELD"].includes(target.status) || !["OPEN", "HELD"].includes(source.status)) {
      throw new Error("Both tickets must be open");
    }
    if (target.outletId !== source.outletId) {
      throw new Error("Tickets must be on the same outlet");
    }
    await tx.ticketLine.updateMany({
      where: { ticketId: sourceTicketId, organizationId },
      data: { ticketId: targetTicketId, movedFromTicketId: sourceTicketId },
    });
    await tx.ticket.update({
      where: { id: sourceTicketId },
      data: {
        status: "CLOSED",
        mergedIntoTicketId: targetTicketId,
        closedAt: new Date(),
      },
    });
    await recalculateTicketTotals(targetTicketId);
    return { targetTicketId, sourceTicketId, linesMoved: source.lines.length };
  });
}

export async function moveTicketLineToTicket(
  organizationId: string,
  sourceTicketId: string,
  lineId: string,
  targetTicketId: string,
) {
  return prisma.$transaction(async (tx) => {
    const line = await tx.ticketLine.findFirst({
      where: { id: lineId, ticketId: sourceTicketId, organizationId },
    });
    if (!line) throw new Error("Line not found");
    const [source, target] = await Promise.all([
      tx.ticket.findFirst({ where: { id: sourceTicketId, organizationId } }),
      tx.ticket.findFirst({ where: { id: targetTicketId, organizationId } }),
    ]);
    if (!source || !target) throw new Error("Ticket not found");
    if (!["OPEN", "HELD"].includes(source.status) || !["OPEN", "HELD"].includes(target.status)) {
      throw new Error("Both tickets must be open");
    }
    if (source.outletId !== target.outletId) {
      throw new Error("Tickets must be on the same outlet");
    }
    await tx.ticketLine.update({
      where: { id: lineId },
      data: { ticketId: targetTicketId, movedFromTicketId: sourceTicketId },
    });
    await recalculateTicketTotals(sourceTicketId);
    await recalculateTicketTotals(targetTicketId);
    return { lineId, sourceTicketId, targetTicketId };
  });
}