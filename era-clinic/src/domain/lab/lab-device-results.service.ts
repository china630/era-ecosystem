import { createHash } from "node:crypto";
import type { LabDeviceResultRecognition, LabDeviceResultRelease, LabResultFlag, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { recordClinicAudit } from "@/lib/satellite-audit";

export type StoreDeviceLineInput = {
  organizationId: string;
  patientRefId: string;
  rawResultId?: string | null;
  visitId?: string | null;
  clinicalEpisodeId?: string | null;
  sourceLabOrderId?: string | null;
  sourceSpecimenId?: string | null;
  lisResultSetId?: string | null;
  lisDeviceId?: string | null;
  deviceName?: string | null;
  connectorId?: string | null;
  deviceCode: string;
  analyteCode?: string | null;
  recognition: LabDeviceResultRecognition;
  value: string;
  unit?: string | null;
  refMin?: string | null;
  refMax?: string | null;
  flag?: LabResultFlag;
  deviceFlags?: string[];
  observedAt: Date;
  idempotencyKey: string;
};

export function buildDeviceResultDedupeKey(
  organizationId: string,
  idempotencyKey: string,
  deviceCode: string,
): string {
  const raw = `${organizationId}|${idempotencyKey}|${deviceCode}`;
  return createHash("sha256").update(raw).digest("hex");
}

export async function storeDeviceLines(
  lines: StoreDeviceLineInput[],
): Promise<{ storedIds: string[]; duplicateCount: number }> {
  if (lines.length === 0) return { storedIds: [], duplicateCount: 0 };
  const orgId = lines[0]!.organizationId;
  const data: Prisma.LabDeviceResultCreateManyInput[] = lines.map((line) => ({
    organizationId: line.organizationId,
    patientRefId: line.patientRefId,
    visitId: line.visitId ?? null,
    clinicalEpisodeId: line.clinicalEpisodeId ?? null,
    sourceLabOrderId: line.sourceLabOrderId ?? null,
    sourceSpecimenId: line.sourceSpecimenId ?? null,
    lisResultSetId: line.lisResultSetId ?? null,
    lisDeviceId: line.lisDeviceId ?? null,
    deviceName: line.deviceName ?? null,
    connectorId: line.connectorId ?? null,
    deviceCode: line.deviceCode,
    analyteCode: line.analyteCode ?? null,
    recognition: line.recognition,
    release: "UNRELEASED",
    value: line.value,
    unit: line.unit ?? null,
    refMin: line.refMin ?? null,
    refMax: line.refMax ?? null,
    flag: line.flag ?? "NORMAL",
    deviceFlagsJson:
      line.deviceFlags && line.deviceFlags.length > 0
        ? JSON.stringify(line.deviceFlags)
        : null,
    observedAt: line.observedAt,
    rawResultId: line.rawResultId ?? null,
    dedupeKey: buildDeviceResultDedupeKey(orgId, line.idempotencyKey, line.deviceCode),
  }));

  const result = await prisma.labDeviceResult.createMany({
    data,
    skipDuplicates: true,
  });

  const dedupeKeys = data.map((d) => d.dedupeKey);
  const rows = await prisma.labDeviceResult.findMany({
    where: { dedupeKey: { in: dedupeKeys } },
    select: { id: true, dedupeKey: true },
  });

  return {
    storedIds: rows.map((r) => r.id),
    duplicateCount: lines.length - result.count,
  };
}

/** After code-map save, promote matching UNRECOGNIZED storage rows for this device. */
export async function rematchUnrecognizedAfterCodeMaps(
  organizationId: string,
  lisDeviceId: string,
  maps: Array<{ deviceCode: string; analyteCode: string }>,
): Promise<number> {
  if (maps.length === 0) return 0;
  let updated = 0;
  for (const m of maps) {
    const deviceCode = String(m.deviceCode || "").trim();
    const analyteCode = String(m.analyteCode || "").trim();
    if (!deviceCode || !analyteCode) continue;
    const res = await prisma.labDeviceResult.updateMany({
      where: {
        organizationId,
        lisDeviceId,
        deviceCode,
        recognition: "UNRECOGNIZED",
        release: "UNRELEASED",
      },
      data: {
        analyteCode,
        recognition: "RECOGNIZED",
      },
    });
    updated += res.count;
  }
  return updated;
}

export async function listRecentUnrecognized(
  organizationId: string,
  limit = 50,
) {
  const take = Math.min(Math.max(1, Math.floor(limit)), 200);
  return prisma.labDeviceResult.findMany({
    where: {
      organizationId,
      recognition: "UNRECOGNIZED",
      release: "UNRELEASED",
    },
    orderBy: { receivedAt: "desc" },
    take,
    select: {
      id: true,
      deviceCode: true,
      deviceName: true,
      lisDeviceId: true,
      receivedAt: true,
      patientRefId: true,
    },
  });
}

export type ReassignUnreleasedInput = {
  patientRefId: string;
  visitId?: string | null;
  clinicalEpisodeId?: string | null;
};

export async function reassignUnreleasedDeviceResult(
  id: string,
  input: ReassignUnreleasedInput,
  actorUserId: string | null,
  organizationId?: string,
): Promise<{ ok: true; patientChanged: boolean } | { ok: false; reason: "not_found" | "not_unreleased" }> {
  const org = organizationId ?? requestOrganizationId();
  const existing = await prisma.labDeviceResult.findFirst({
    where: { id, organizationId: org },
    select: {
      id: true,
      release: true,
      patientRefId: true,
      visitId: true,
      clinicalEpisodeId: true,
      sourceLabOrderId: true,
      sourceSpecimenId: true,
    },
  });
  if (!existing) return { ok: false, reason: "not_found" };
  if (existing.release !== "UNRELEASED") return { ok: false, reason: "not_unreleased" };

  const patientRefId = input.patientRefId.trim();
  const patientChanged = existing.patientRefId !== patientRefId;

  await prisma.labDeviceResult.update({
    where: { id: existing.id },
    data: {
      patientRefId,
      visitId: input.visitId !== undefined ? input.visitId : existing.visitId,
      clinicalEpisodeId:
        input.clinicalEpisodeId !== undefined ? input.clinicalEpisodeId : existing.clinicalEpisodeId,
      ...(patientChanged
        ? {
            sourceLabOrderId: null,
            sourceSpecimenId: null,
            ...(input.visitId === undefined ? { visitId: null } : {}),
            ...(input.clinicalEpisodeId === undefined ? { clinicalEpisodeId: null } : {}),
          }
        : {}),
    },
  });

  await recordClinicAudit(
    { userId: actorUserId },
    "LabDeviceResult",
    existing.id,
    "lab_device_result_reassigned",
    {
      fromPatientRefId: existing.patientRefId,
      toPatientRefId: patientRefId,
      patientChanged,
      clearedProvenance: patientChanged,
    },
  );

  return { ok: true, patientChanged };
}

export async function listUnreleasedForPatient(patientRefId: string, organizationId?: string) {
  const org = organizationId ?? requestOrganizationId();
  return prisma.labDeviceResult.findMany({
    where: {
      organizationId: org,
      patientRefId,
      release: "UNRELEASED",
    },
    orderBy: { receivedAt: "desc" },
  });
}

export type ClaimMap = { storageId: string; labOrderItemId: string }[];

export async function claimUnreleasedForItems(
  claims: ClaimMap,
  organizationId?: string,
): Promise<number> {
  if (claims.length === 0) return 0;
  const org = organizationId ?? requestOrganizationId();
  const now = new Date();
  let updated = 0;
  await prisma.$transaction(async (tx) => {
    for (const claim of claims) {
      const res = await tx.labDeviceResult.updateMany({
        where: {
          id: claim.storageId,
          organizationId: org,
          release: "UNRELEASED",
        },
        data: {
          release: "RELEASED",
          releasedLabOrderItemId: claim.labOrderItemId,
          releasedAt: now,
        },
      });
      updated += res.count;
    }
  });
  return updated;
}

export async function archiveExpiredUnreleased(
  organizationId: string,
  archiveDays: number,
): Promise<number> {
  const cutoff = new Date(Date.now() - archiveDays * 24 * 60 * 60 * 1000);
  const result = await prisma.labDeviceResult.updateMany({
    where: {
      organizationId,
      release: "UNRELEASED",
      receivedAt: { lt: cutoff },
    },
    data: {
      release: "ARCHIVED",
      archivedAt: new Date(),
      archiveReason: "auto",
    },
  });
  return result.count;
}

export async function manualArchiveUnreleased(
  ids: string[],
  actorUserId: string | null,
  organizationId?: string,
): Promise<number> {
  if (ids.length === 0) return 0;
  const org = organizationId ?? requestOrganizationId();
  const result = await prisma.labDeviceResult.updateMany({
    where: {
      id: { in: ids },
      organizationId: org,
      release: "UNRELEASED",
    },
    data: {
      release: "ARCHIVED",
      archivedAt: new Date(),
      archiveReason: "manual",
    },
  });
  if (result.count > 0) {
    await recordClinicAudit(
      { userId: actorUserId },
      "LabDeviceResult",
      ids.join(","),
      "lab_device_result_archived",
      { count: result.count, reason: "manual" },
    );
  }
  return result.count;
}

export async function restoreUnreleased(
  ids: string[],
  actorUserId: string | null,
  organizationId?: string,
): Promise<number> {
  const org = organizationId ?? requestOrganizationId();
  const result = await prisma.labDeviceResult.updateMany({
    where: {
      id: { in: ids },
      organizationId: org,
      release: "ARCHIVED",
    },
    data: {
      release: "UNRELEASED",
      archivedAt: null,
      archiveReason: null,
    },
  });
  if (result.count > 0) {
    await recordClinicAudit(
      { userId: actorUserId },
      "LabDeviceResult",
      ids.join(","),
      "lab_device_result_restored",
      { count: result.count },
    );
  }
  return result.count;
}

export async function findFreshUnreleasedByAnalyte(params: {
  organizationId: string;
  patientRefId: string;
  visitId?: string | null;
  clinicalEpisodeId?: string | null;
  analyteCode: string;
  stabilityHours: number | null;
  now?: Date;
}) {
  if (params.stabilityHours == null) return null;
  const now = params.now ?? new Date();
  const cutoff = new Date(now.getTime() - params.stabilityHours * 60 * 60 * 1000);
  return prisma.labDeviceResult.findFirst({
    where: {
      organizationId: params.organizationId,
      patientRefId: params.patientRefId,
      analyteCode: params.analyteCode,
      recognition: "RECOGNIZED",
      release: "UNRELEASED",
      observedAt: { gte: cutoff },
      ...(params.visitId
        ? { visitId: params.visitId }
        : params.clinicalEpisodeId
          ? { clinicalEpisodeId: params.clinicalEpisodeId }
          : {}),
    },
    orderBy: { observedAt: "desc" },
  });
}