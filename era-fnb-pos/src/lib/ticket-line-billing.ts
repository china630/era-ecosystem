import type { TicketLineOp } from "@prisma/client";

export function isBillableTicketLine(line: {
  kitchenStatus: string;
  lineOp?: TicketLineOp | null;
}): boolean {
  if (line.kitchenStatus === "VOID") return false;
  const op = line.lineOp ?? "NONE";
  return op === "NONE";
}