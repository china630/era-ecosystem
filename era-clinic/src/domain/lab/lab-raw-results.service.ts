import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isClinicPatientRefCode, legacyRefCodeToExternalRef } from "@/domain/patient/patient-ref-code";
import { normalizeBarcodeCandidate, isValidSpecimenBarcode } from "@/domain/lis/luhn";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { enqueueDistribution as enqueueDistributionJob } from "@/domain/lab/lab-distribution-enqueue.service";
import { processDueDistributionJobs, distributeForPatient } from "@/domain/lab/lab-distributor.service";

export type RawResultSource = "INSTRUMENT" | "MANUAL";

export type StoreRawResultLineInput = {
  organizationId: string;
  source: RawResultSource;
  enteredByUserId?: string | null;
  connectorId?: string | null;
  lisDeviceId?: string | null;
  deviceName?: string | null;
  vendor?: string | null;
  model?: string | null;
  firmware?: string | null;
  protocol?: string | null;
  patientIdRaw?: string | null;
  sampleKey?: string | null;
  labOrderIdHint?: string | null;
  deviceCode: string;
  deviceObxName?: string | null;
  valueRaw: string;
  unitRaw?: string | null;
  refRaw?: string | null;
  deviceFlags?: string[];
  observedAt: Date;
  unitConverted?: boolean;
  /** Manual/staff idempotency token */
  idempotencyKey?: string | null;
  lisResultSetId?: string | null;
  /** When caller already resolved the patient, skip lookup. */
  patientRefId?: string | null;
};

export function buildRawResultDedupeKey(line: StoreRawResultLineInput): string {
  if (line.idempotencyKey && line.source === "MANUAL") {
    const raw = `${line.organizationId}|manual|${line.idempotencyKey}|${line.deviceCode}`;
    return createHash("sha256").update(raw).digest("hex");
  }
  const deviceKey = line.lisDeviceId ?? line.connectorId ?? "none";
  const observedIso = line.observedAt.toISOString();
  const raw = [
    line.organizationId,
    line.source,
    deviceKey,
    line.sampleKey ?? "",
    line.deviceCode,
    observedIso,
    line.valueRaw,
  ].join("|");
  return createHash("sha256").update(raw).digest("hex");
}

async function resolvePatientRefId(
  organizationId: string,
  patientIdRaw: string | null | undefined,
  labOrderIdHint: string | null | undefined,
  sampleKey: string | null | undefined,
): Promise<string | null> {
  const raw = (patientIdRaw ?? "").trim();
  if (labOrderIdHint) {
    const order = await prisma.labOrder.findFirst({
      where: { id: labOrderIdHint, organizationId },
      select: { patientRefId: true },
    });
    if (order) return order.patientRefId;
  }

  if (raw) {
    if (isClinicPatientRefCode(raw)) {
      const hit = await prisma.patientRef.findFirst({
        where: { organizationId, refCode: raw.toUpperCase() },
        select: { id: true },
      });
      if (hit) return hit.id;
    }
    const legacy = legacyRefCodeToExternalRef(raw);
    if (legacy) {
      const hit = await prisma.patientRef.findFirst({
        where: { organizationId, refCode: legacy },
        select: { id: true },
      });
      if (hit) return hit.id;
    }
    const digits = raw.replace(/\D/g, "");
    if (digits.length === 6) {
      const refCode = `P-${digits}`;
      const hit = await prisma.patientRef.findFirst({
        where: { organizationId, refCode },
        select: { id: true },
      });
      if (hit) return hit.id;
    }
    const hit = await prisma.patientRef.findFirst({
      where: { organizationId, refCode: raw },
      select: { id: true },
    });
    if (hit) return hit.id;
  }

  const barcode = normalizeBarcodeCandidate(sampleKey ?? undefined, sampleKey ?? undefined);
  if (barcode && isValidSpecimenBarcode(barcode)) {
    const specimen = await prisma.labSpecimen.findFirst({
      where: { organizationId, barcode },
      include: { labOrder: { select: { patientRefId: true } } },
    });
    if (specimen?.labOrder) return specimen.labOrder.patientRefId;
  }

  return null;
}

export async function storeRawResults(
  lines: StoreRawResultLineInput[],
): Promise<{ accepted: number; duplicates: number; ids: string[] }> {
  if (lines.length === 0) return { accepted: 0, duplicates: 0, ids: [] };
  const organizationId = lines[0]!.organizationId;
  const rows: Prisma.LabRawResultCreateManyInput[] = [];
  const patientIds = new Set<string>();

  for (const line of lines) {
    const patientRefId =
      line.patientRefId ??
      (await resolvePatientRefId(
        organizationId,
        line.patientIdRaw,
        line.labOrderIdHint,
        line.sampleKey,
      ));
    if (patientRefId) patientIds.add(patientRefId);
    rows.push({
      organizationId,
      source: line.source,
      enteredByUserId: line.enteredByUserId ?? null,
      connectorId: line.connectorId ?? null,
      lisDeviceId: line.lisDeviceId ?? null,
      deviceName: line.deviceName ?? null,
      vendor: line.vendor ?? null,
      model: line.model ?? null,
      firmware: line.firmware ?? null,
      protocol: line.protocol ?? null,
      patientIdRaw: line.patientIdRaw ?? null,
      patientRefId,
      sampleKey: line.sampleKey ?? null,
      labOrderIdHint: line.labOrderIdHint ?? null,
      deviceCode: line.deviceCode,
      deviceObxName: line.deviceObxName ?? null,
      valueRaw: line.valueRaw,
      unitRaw: line.unitRaw ?? null,
      refRaw: line.refRaw ?? null,
      deviceFlagsJson:
        line.deviceFlags && line.deviceFlags.length > 0 ? JSON.stringify(line.deviceFlags) : null,
      observedAt: line.observedAt,
      unitConverted: line.unitConverted ?? false,
      distState: patientRefId ? "PENDING" : "UNMATCHED",
      dedupeKey: buildRawResultDedupeKey(line),
    });
  }

  const create = await prisma.labRawResult.createMany({ data: rows, skipDuplicates: true });
  const dedupeKeys = rows.map((r) => r.dedupeKey);
  const stored = await prisma.labRawResult.findMany({
    where: { dedupeKey: { in: dedupeKeys } },
    select: { id: true, patientRefId: true, dedupeKey: true },
  });

  for (const pid of patientIds) {
    await enqueueDistributionJob(organizationId, { patientRefId: pid, reason: "insert" });
  }
  for (const row of stored) {
    if (!row.patientRefId) {
      await enqueueDistributionJob(organizationId, { rawResultId: row.id, reason: "insert" });
    }
  }

  await processDueDistributionJobs(organizationId);

  return {
    accepted: create.count,
    duplicates: lines.length - create.count,
    ids: stored.map((s) => s.id),
  };
}

export async function listRawResults(params: {
  organizationId: string;
  state?: string;
  limit?: number;
}) {
  const take = Math.min(params.limit ?? 100, 500);
  const where: Prisma.LabRawResultWhereInput = {
    organizationId: params.organizationId,
    ...(params.state ? { distState: params.state } : {}),
  };
  return prisma.labRawResult.findMany({
    where,
    orderBy: { receivedAt: "desc" },
    take,
  });
}

export async function reassignRawResult(
  rawId: string,
  organizationId: string,
  patch: { patientRefId?: string; labOrderIdHint?: string },
  actorUserId: string | null,
): Promise<void> {
  const prev = await prisma.labRawResult.findFirst({
    where: { id: rawId, organizationId },
  });
  if (!prev) throw new Error("Not found");
  const patientRefId = patch.patientRefId ?? prev.patientRefId;
  await prisma.labRawResult.update({
    where: { id: rawId },
    data: {
      patientRefId,
      patientIdRaw: patch.patientRefId ? prev.patientIdRaw : prev.patientIdRaw,
      labOrderIdHint: patch.labOrderIdHint ?? prev.labOrderIdHint,
      distState: patientRefId ? "PENDING" : "UNMATCHED",
      distAttempts: 0,
    },
  });
  await recordClinicAudit(
    { userId: actorUserId },
    "LabRawResult",
    rawId,
    "raw_result_reassign",
    { from: prev.patientRefId, to: patientRefId },
  );
  if (patientRefId) {
    await enqueueDistributionJob(organizationId, { patientRefId, rawResultId: rawId, reason: "manual" });
    await distributeForPatient(organizationId, patientRefId);
  }
}

export async function closeRawResult(
  rawId: string,
  organizationId: string,
  reason: string,
  actorUserId: string | null,
  comment?: string,
): Promise<void> {
  await prisma.labRawResult.updateMany({
    where: { id: rawId, organizationId, distState: { not: "CLOSED" } },
    data: {
      distState: "CLOSED",
      closeReason: comment ? `${reason}: ${comment}` : reason,
      closedByUserId: actorUserId,
    },
  });
}