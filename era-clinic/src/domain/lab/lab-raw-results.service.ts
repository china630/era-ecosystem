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
  /** Optional ERA analyte when caller already knows the map (e.g. MANUAL board edit). */
  analyteCode?: string | null;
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
      analyteCode: line.analyteCode ?? null,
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

/** Re-open archived buffer row for rematch (web LIS restore). */
export async function restoreRawResult(
  rawId: string,
  organizationId: string,
  actorUserId: string | null,
): Promise<void> {
  const prev = await prisma.labRawResult.findFirst({
    where: { id: rawId, organizationId, distState: "CLOSED" },
  });
  if (!prev) throw new Error("Not found");
  const nextState = prev.patientRefId ? "PENDING" : "UNMATCHED";
  await prisma.labRawResult.update({
    where: { id: rawId },
    data: {
      distState: nextState,
      closeReason: null,
      closedByUserId: null,
    },
  });
  await recordClinicAudit(
    { userId: actorUserId },
    "LabRawResult",
    rawId,
    "raw_result_restore",
    { from: "CLOSED", to: nextState },
  );
  if (prev.patientRefId) {
    await enqueueDistributionJob(organizationId, {
      patientRefId: prev.patientRefId,
      rawResultId: rawId,
      reason: "restore",
    });
    await distributeForPatient(organizationId, prev.patientRefId);
  }
}

export type AppendRawResultVersionInput = {
  organizationId: string;
  patientRefId: string;
  deviceCode: string;
  valueRaw: string;
  editedByUserId: string;
  unitRaw?: string | null;
  analyteCode?: string | null;
  labOrderIdHint?: string | null;
  editReason?: string | null;
  lisDeviceId?: string | null;
  deviceName?: string | null;
  observedAt?: Date;
  idempotencyKey?: string | null;
};

export type AppendRawResultVersionResult = {
  id: string;
  supersededId: string | null;
  duplicate: boolean;
};

/** Append-only amendment: supersedes the current head for patient+deviceCode (§3.I). */
export async function appendRawResultVersion(
  input: AppendRawResultVersionInput,
): Promise<AppendRawResultVersionResult> {
  const observedAt = input.observedAt ?? new Date();
  const current = await prisma.labRawResult.findFirst({
    where: {
      organizationId: input.organizationId,
      patientRefId: input.patientRefId,
      deviceCode: input.deviceCode,
      supersededAt: null,
    },
    orderBy: { receivedAt: "desc" },
  });

  if (current && current.valueRaw === input.valueRaw) {
    return { id: current.id, supersededId: null, duplicate: true };
  }

  const idempotencyKey =
    input.idempotencyKey ??
    `amend:${current?.id ?? "new"}:${input.deviceCode}:${observedAt.toISOString()}:${input.valueRaw}`;
  const dedupeKey = buildRawResultDedupeKey({
    organizationId: input.organizationId,
    source: "MANUAL",
    deviceCode: input.deviceCode,
    valueRaw: input.valueRaw,
    observedAt,
    idempotencyKey,
  });

  const existing = await prisma.labRawResult.findUnique({ where: { dedupeKey } });
  if (existing) {
    return { id: existing.id, supersededId: current?.id ?? null, duplicate: true };
  }

  const originRawResultId = current?.originRawResultId ?? current?.id ?? null;

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.labRawResult.create({
      data: {
        organizationId: input.organizationId,
        source: "MANUAL",
        enteredByUserId: input.editedByUserId,
        editedByUserId: input.editedByUserId,
        editedAt: new Date(),
        editReason: input.editReason ?? null,
        lisDeviceId: input.lisDeviceId ?? current?.lisDeviceId ?? null,
        deviceName: input.deviceName ?? current?.deviceName ?? null,
        patientRefId: input.patientRefId,
        labOrderIdHint: input.labOrderIdHint ?? current?.labOrderIdHint ?? null,
        deviceCode: input.deviceCode,
        analyteCode: input.analyteCode ?? current?.analyteCode ?? null,
        valueRaw: input.valueRaw,
        unitRaw: input.unitRaw ?? current?.unitRaw ?? null,
        observedAt,
        distState: "PENDING",
        distAttempts: 0,
        supersedesId: current?.id ?? null,
        originRawResultId,
        dedupeKey,
      },
    });
    const resolvedOrigin = originRawResultId ?? row.id;
    if (!originRawResultId) {
      await tx.labRawResult.update({
        where: { id: row.id },
        data: { originRawResultId: resolvedOrigin },
      });
    }
    if (current) {
      await tx.labRawResult.update({
        where: { id: current.id },
        data: { supersededAt: new Date(), supersededById: row.id },
      });
    }
    return { ...row, originRawResultId: resolvedOrigin };
  });

  await enqueueDistributionJob(input.organizationId, {
    patientRefId: input.patientRefId,
    rawResultId: created.id,
    reason: "amend",
  });
  await processDueDistributionJobs(input.organizationId);

  await recordClinicAudit(
    { userId: input.editedByUserId },
    "LabRawResult",
    created.id,
    "raw_result_amend",
    {
      supersededId: current?.id ?? null,
      deviceCode: input.deviceCode,
      valueRaw: input.valueRaw,
      editReason: input.editReason ?? null,
    },
  );

  return {
    id: created.id,
    supersededId: current?.id ?? null,
    duplicate: false,
  };
}

export async function correctLabOrderResultsViaBuffer(params: {
  organizationId: string;
  orderId: string;
  patientRefId: string;
  editedByUserId: string;
  lines: Array<{ code: string; value: string; unit?: string; editReason?: string }>;
  lisDeviceId?: string | null;
  deviceName?: string | null;
  idempotencyKey?: string | null;
}): Promise<{ amendments: AppendRawResultVersionResult[]; duplicates: number }> {
  const amendments: AppendRawResultVersionResult[] = [];
  let duplicates = 0;
  for (const [idx, line] of params.lines.entries()) {
    const lineKey = params.idempotencyKey
      ? `${params.idempotencyKey}:${line.code}:${idx}`
      : undefined;
    const result = await appendRawResultVersion({
      organizationId: params.organizationId,
      patientRefId: params.patientRefId,
      labOrderIdHint: params.orderId,
      deviceCode: line.code,
      analyteCode: line.code,
      valueRaw: line.value,
      unitRaw: line.unit ?? null,
      editedByUserId: params.editedByUserId,
      editReason: line.editReason ?? "order_correction",
      lisDeviceId: params.lisDeviceId ?? null,
      deviceName: params.deviceName ?? null,
      idempotencyKey: lineKey,
    });
    amendments.push(result);
    if (result.duplicate) duplicates += 1;
  }
  await distributeForPatient(params.organizationId, params.patientRefId);
  return { amendments, duplicates };
}