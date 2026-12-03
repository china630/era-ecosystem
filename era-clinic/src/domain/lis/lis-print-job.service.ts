import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { encryptText, decryptText } from "@/lib/pii-crypto";
import {
  ensureDefaultLabelTemplate,
  renderLabelTemplate,
  type LabelRenderContext,
} from "@/domain/lis/lis-label.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { bakuDateTimeDisplay } from "@/lib/baku-day";

const ONLINE_WINDOW_MS = 90_000;
const JOB_TTL_MS = 10 * 60 * 1000;

type DbLike = Prisma.TransactionClient | typeof prisma;

export async function pickOnlineConnector(organizationId: string) {
  const since = new Date(Date.now() - ONLINE_WINDOW_MS);
  return prisma.lisConnector.findFirst({
    where: {
      organizationId,
      status: "ACTIVE",
      lastSeenAt: { gte: since },
      printerName: { not: null },
    },
    orderBy: { lastSeenAt: "desc" },
  });
}

async function labelContextForSpecimen(
  organizationId: string,
  specimenId: string,
  copies: number,
): Promise<LabelRenderContext> {
  const specimen = await prisma.labSpecimen.findFirst({
    where: { id: specimenId, organizationId },
    include: {
      labOrder: { include: { patientRef: { select: { fullName: true, birthDate: true } } } },
    },
  });
  if (!specimen) throw new Error("Specimen not found");
  const patient = specimen.labOrder.patientRef;
  const shortName =
    patient?.fullName?.split(/\s+/).slice(0, 2).join(" ")?.slice(0, 24) ?? "Guest";
  const birthYear = patient?.birthDate ? String(patient.birthDate.getUTCFullYear()) : "—";
  return {
    barcode: specimen.barcode,
    labelCode: specimen.labelCode,
    patientShort: shortName,
    birthYear,
    containerLabel: specimen.containerType,
    collectedAt: bakuDateTimeDisplay(specimen.collectedAt ?? new Date()),
    copies,
  };
}

export async function enqueueSpecimenPrintJob(
  db: DbLike,
  params: {
    organizationId: string;
    specimenId: string;
    requestedByUserId: string;
    copies: number;
    connectorId?: string;
  },
): Promise<string> {
  const connector =
    params.connectorId != null
      ? await prisma.lisConnector.findFirst({
          where: { id: params.connectorId, organizationId: params.organizationId, status: "ACTIVE" },
        })
      : await pickOnlineConnector(params.organizationId);
  if (!connector) throw new Error("No online LIS connector with printer");
  const templateId = await ensureDefaultLabelTemplate(params.organizationId);
  const template = await prisma.lisLabelTemplate.findUniqueOrThrow({ where: { id: templateId } });
  const ctx = await labelContextForSpecimen(
    params.organizationId,
    params.specimenId,
    params.copies,
  );
  const payload = renderLabelTemplate(template.body, ctx);
  const payloadCipher = encryptText(payload);
  const job = await db.lisPrintJob.create({
    data: {
      organizationId: params.organizationId,
      connectorId: connector.id,
      specimenId: params.specimenId,
      templateId,
      payloadCipher,
      copies: params.copies,
      status: "QUEUED",
      requestedByUserId: params.requestedByUserId,
      expiresAt: new Date(Date.now() + JOB_TTL_MS),
    },
  });
  return job.id;
}

export async function expireStalePrintJobs(organizationId: string): Promise<number> {
  const now = new Date();
  const res = await prisma.lisPrintJob.updateMany({
    where: {
      organizationId,
      status: { in: ["QUEUED", "SENT"] },
      expiresAt: { lt: now },
    },
    data: { status: "EXPIRED" },
  });
  return res.count;
}

export async function pollNextPrintJob(
  connectorId: string,
  organizationId: string,
  waitSec: number,
): Promise<{
  id: string;
  payloadBase64: string;
  language: string;
  copies: number;
  specimen: { barcode: string; containerLabel: string };
} | null> {
  const deadline = Date.now() + Math.min(Math.max(waitSec, 0), 30) * 1000;
  while (Date.now() <= deadline) {
    await expireStalePrintJobs(organizationId);
    const job = await prisma.lisPrintJob.findFirst({
      where: { connectorId, organizationId, status: "QUEUED" },
      orderBy: { createdAt: "asc" },
      include: { specimen: true, template: true },
    });
    if (job) {
      const plain = decryptText(job.payloadCipher);
      if (!plain) {
        await prisma.lisPrintJob.update({
          where: { id: job.id },
          data: { status: "FAILED", error: "Decrypt failed" },
        });
        continue;
      }
      await prisma.lisPrintJob.update({
        where: { id: job.id },
        data: { status: "SENT" },
      });
      return {
        id: job.id,
        payloadBase64: Buffer.from(plain, "utf8").toString("base64"),
        language: job.template.language,
        copies: job.copies,
        specimen: {
          barcode: job.specimen.barcode,
          containerLabel: job.specimen.containerType,
        },
      };
    }
    if (waitSec <= 0) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

export async function ackPrintJob(
  connectorId: string,
  organizationId: string,
  jobId: string,
  status: "PRINTED" | "FAILED",
  error?: string,
): Promise<void> {
  const job = await prisma.lisPrintJob.findFirst({
    where: { id: jobId, connectorId, organizationId },
  });
  if (!job) throw new Error("Print job not found");
  await prisma.lisPrintJob.update({
    where: { id: jobId },
    data: {
      status,
      error: error ?? null,
      ackedAt: new Date(),
      payloadCipher: status === "PRINTED" ? "" : job.payloadCipher,
    },
  });
  if (status === "PRINTED") {
    await prisma.labSpecimen.update({
      where: { id: job.specimenId },
      data: { lastPrintedAt: new Date(), printCount: { increment: 1 } },
    });
  }
  await recordClinicAudit(
    { userId: job.requestedByUserId },
    "LisPrintJob",
    jobId,
    `ack_${status.toLowerCase()}`,
    error ? { error } : undefined,
  );
}