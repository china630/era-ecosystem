import { prisma } from "@/lib/prisma";

export async function enqueueDistribution(
  organizationId: string,
  params: { patientRefId?: string | null; rawResultId?: string | null; reason: string },
): Promise<void> {
  const patientRefId = params.patientRefId?.trim() || null;
  try {
    await prisma.labDistributionJob.create({
      data: {
        organizationId,
        patientRefId,
        rawResultId: params.rawResultId ?? null,
        reason: params.reason,
        status: "PENDING",
      },
    });
  } catch {
    /* unique partial index: one PENDING job per patient */
  }
}