import { prisma } from "@/lib/prisma";

export type CreatePrintJobInput = {
  organizationId: string;
  ticketId?: string | null;
  printerId?: string | null;
  type?: string;
  payload: Record<string, unknown>;
};

/** Optional queue stub — persists PrintJob for adisyon / fiscal follow-up (F9). */
export async function createPrintJob(input: CreatePrintJobInput) {
  return prisma.printJob.create({
    data: {
      organizationId: input.organizationId,
      ticketId: input.ticketId ?? null,
      printerId: input.printerId ?? null,
      type: input.type ?? "ADISYON",
      status: "QUEUED",
      payload: input.payload,
    },
  });
}