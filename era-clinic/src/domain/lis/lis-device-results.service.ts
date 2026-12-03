import type { LisResultSetRequest } from "@era/contracts";
import { prisma } from "@/lib/prisma";
import { mapResultSetToRawLines } from "@/domain/lab/lab-raw-results-mapper";
import { storeRawResults } from "@/domain/lab/lab-raw-results.service";
import { distributeForPatient } from "@/domain/lab/lab-distributor.service";
import type { LisMatchMethod } from "@/domain/lab/lab-release-policy";
import type { ResultLineInput } from "@/domain/lab/lab-order-write.service";

export type DeviceResultsIngestOutcome = {
  appliedCodes: string[];
  storedCodes: string[];
  unrecognizedCodes: string[];
  publish: { done: boolean; reasons: string[] };
  orderStatus?: string | null;
  hasCritical?: boolean;
};

/** v0.4: staff/machine ingest writes only to LabRawResult buffer. */
export async function ingestDeviceLines(params: {
  organizationId: string;
  connectorId?: string | null;
  body: LisResultSetRequest & { labOrderId?: string; deviceAlarms?: string[] };
  labOrderId?: string | null;
  patientRefId: string;
  visitId?: string | null;
  clinicalEpisodeId?: string | null;
  sourceLabOrderId?: string | null;
  sourceSpecimenId?: string | null;
  lisResultSetId?: string | null;
  matchMethod?: LisMatchMethod;
  approvalUserId?: string | null;
  deviceName?: string | null;
}): Promise<DeviceResultsIngestOutcome> {
  const labOrderIdHint = params.labOrderId ?? params.body.labOrderId ?? params.sourceLabOrderId ?? null;
  const lines = mapResultSetToRawLines({
    organizationId: params.organizationId,
    connectorId: params.connectorId,
    body: params.body,
    enteredByUserId: params.approvalUserId,
    labOrderIdHint,
    lisResultSetId: params.lisResultSetId,
    patientRefId: params.patientRefId,
    source: params.approvalUserId ? "MANUAL" : "INSTRUMENT",
  });
  const outcome = await storeRawResults(lines);
  await distributeForPatient(params.organizationId, params.patientRefId);
  return {
    appliedCodes: [],
    storedCodes: outcome.ids,
    unrecognizedCodes: [],
    publish: { done: false, reasons: ["BUFFERED"] },
    orderStatus: null,
    hasCritical: false,
  };
}

type ResolvedLine = {
  deviceCode: string;
  analyteCode: string | null;
  value: string;
  recognition: "RECOGNIZED" | "UNRECOGNIZED";
};

async function resolveCodeMaps(
  organizationId: string,
  deviceId: string,
): Promise<Map<string, { analyteCode: string; unitFactor: number | null; unitOffset: number | null }>> {
  const maps = await prisma.lisCodeMap.findMany({
    where: { organizationId, deviceId },
  });
  const out = new Map<string, { analyteCode: string; unitFactor: number | null; unitOffset: number | null }>();
  for (const m of maps) {
    out.set(m.deviceCode, {
      analyteCode: m.analyteCode,
      unitFactor: m.unitFactor != null ? Number(m.unitFactor) : null,
      unitOffset: m.unitOffset != null ? Number(m.unitOffset) : null,
    });
  }
  return out;
}

function applyUnitConversion(value: string, factor: number | null, offset: number | null): string {
  const n = Number(value);
  if (!Number.isFinite(n) || factor == null) return value;
  const off = offset ?? 0;
  return String(n * factor + off);
}

export async function resolveIngestDeviceLines(
  organizationId: string,
  deviceId: string,
  body: LisResultSetRequest,
): Promise<ResolvedLine[]> {
  const codeMap = await resolveCodeMaps(organizationId, deviceId);
  const catalogCodes = new Set(
    (
      await prisma.diagnosticAnalyte.findMany({
        where: { organizationId },
        select: { code: true },
        distinct: ["code"],
      })
    ).map((r) => r.code),
  );

  return body.lines.map((line) => {
    const mapped = codeMap.get(line.deviceCode);
    let analyteCode = line.analyteCode ?? mapped?.analyteCode ?? null;
    let value = line.value;
    if (mapped && !line.analyteCode && !line.unitConverted) {
      value = applyUnitConversion(value, mapped.unitFactor, mapped.unitOffset);
    }
    if (!analyteCode) {
      const guess = line.deviceCode;
      if (catalogCodes.has(guess)) analyteCode = guess;
    }
    const recognition =
      analyteCode && catalogCodes.has(analyteCode) ? ("RECOGNIZED" as const) : ("UNRECOGNIZED" as const);
    return {
      deviceCode: line.deviceCode,
      analyteCode: recognition === "RECOGNIZED" ? analyteCode : null,
      value,
      recognition,
    };
  });
}

export type { ResultLineInput };