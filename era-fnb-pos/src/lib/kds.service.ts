import { prisma } from "@/lib/prisma";
import { createPrintJob } from "@/lib/print-job";

const KDS_LINE_INCLUDE = {
  ticket: { include: { table: true, outlet: true } },
} as const;

export function listKdsActiveTicketLines() {
  return prisma.ticketLine.findMany({
    where: { kitchenStatus: { in: ["NEW", "FIRED", "IN_PREP"] } },
    include: KDS_LINE_INCLUDE,
    orderBy: { ticket: { openedAt: "asc" } },
    take: 100,
  });
}

export function findTicketLineById(lineId: string) {
  return prisma.ticketLine.findUnique({
    where: { id: lineId },
    include: KDS_LINE_INCLUDE,
  });
}

export async function updateTicketLineKitchenStatus(
  lineId: string,
  kitchenStatus: "IN_PREP" | "DONE",
) {
  const updated = await prisma.ticketLine.update({
    where: { id: lineId },
    data: { kitchenStatus },
    include: KDS_LINE_INCLUDE,
  });
  if (kitchenStatus === "DONE") {
    await createPrintJob({
      organizationId: updated.organizationId,
      ticketId: updated.ticketId,
      type: "KITCHEN_READY",
      payload: {
        lineId: updated.id,
        description: updated.description,
        qty: updated.qty,
        station: "MAIN",
        table: updated.ticket?.table?.code ?? null,
        outlet: updated.ticket?.outlet?.code ?? null,
      },
    });
  }
  return updated;
}
