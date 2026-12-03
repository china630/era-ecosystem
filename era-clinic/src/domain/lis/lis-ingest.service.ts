import { prisma } from "@/lib/prisma";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import type { LisResultSetRequest, LisResultSetResponse } from "@era/contracts";
import { normalizeBarcodeCandidate } from "@/domain/lis/luhn";
import { labAwaitingPaymentDenied } from "@/domain/lab/lab-order-pay-gate";
import { labResultsDenied } from "@/lib/lab-order-status-gates";
import { ingestDeviceLines } from "@/domain/lis/lis-device-results.service";
import type { LisMatchMethod } from "@/domain/lab/lab-release-policy";
import { recordClinicAudit } from "@/lib/satellite-audit";

function matchMethodFromRequest(body: LisResultSetRequest): LisMatchMethod {
  const m = body.match?.method;
  if (m === "BARCODE" || m === "PATIENT_REF" || m === "MANUAL") return m;
  return body.barcode ? "BARCODE" : "MANUAL";
}

async function applyDeviceIngest(params: {
  organizationId: string;
  connectorId: string;
  body: LisResultSetRequest & { deviceAlarms?: string[] };
  order: {
    id: string;
    patientRefId: string;
    visitId: string | null;
    clinicalEpisodeId: string | null;
  };
  inboundId: string;
  specimenId: string | null;
  approvalUserId: string | null;
}) {
  return ingestDeviceLines({
    organizationId: params.organizationId,
    connectorId: params.connectorId,
    body: params.body,
    labOrderId: params.order.id,
    patientRefId: params.order.patientRefId,
    visitId: params.order.visitId,
    clinicalEpisodeId: params.order.clinicalEpisodeId,
    sourceLabOrderId: params.order.id,
    sourceSpecimenId: params.specimenId,
    lisResultSetId: params.inboundId,
    matchMethod: matchMethodFromRequest(params.body),
    approvalUserId: params.approvalUserId,
  });
}

export async function ingestLisResultSet(
  organizationId: string,
  connectorId: string,
  body: LisResultSetRequest,
): Promise<LisResultSetResponse> {
  const existing = await prisma.lisInboundResultSet.findUnique({
    where: { idempotencyKey: body.idempotencyKey },
  });
  if (existing) {
    return {
      state: existing.state,
      specimenId: existing.specimenId,
      labOrderId: existing.labOrderId,
      orderStatus: null,
      hasCritical: false,
      duplicate: true,
      heldReason: existing.heldReason,
    };
  }
  const barcode = normalizeBarcodeCandidate(body.barcode, body.deviceSampleId);
  const baseRow = {
    organizationId,
    connectorId,
    deviceId: body.deviceId,
    idempotencyKey: body.idempotencyKey,
    kind: body.kind,
    barcode: barcode ?? body.barcode ?? null,
    deviceSampleId: body.deviceSampleId ?? null,
    payloadJson: JSON.stringify(body),
  };

  if (body.kind !== "patient") {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "REJECTED", heldReason: "NON_PATIENT" },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (!barcode) {
    if (body.match?.labOrderId) {
      return ingestByLabOrderMatch(organizationId, connectorId, body, baseRow);
    }
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "UNMATCHED", heldReason: "INVALID_BARCODE" },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  let specimen = await prisma.labSpecimen.findFirst({
    where: { organizationId, barcode },
    include: { labOrder: true },
  });

  if (!specimen && /^\d{6}$/.test(barcode)) {
    specimen = await prisma.labSpecimen.findFirst({
      where: {
        organizationId,
        labelCode: barcode,
        status: { not: "REJECTED" },
      },
      orderBy: { collectedAt: "desc" },
      include: { labOrder: true },
    });
  }

  if (!specimen) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "UNMATCHED", heldReason: "NO_SPECIMEN" },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (
    body.match?.specimenId &&
    body.match.specimenId !== specimen.id &&
    body.match.method === "BARCODE"
  ) {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "MATCH_MISMATCH",
        specimenId: specimen.id,
        labOrderId: specimen.labOrderId,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: specimen.labOrderId,
      orderStatus: specimen.labOrder.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (specimen.status === "REJECTED") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "SPECIMEN_REJECTED",
        specimenId: specimen.id,
        labOrderId: specimen.labOrderId,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: specimen.labOrderId,
      orderStatus: specimen.labOrder.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const order = await prisma.labOrder.findFirst({
    where: { id: specimen.labOrderId, organizationId },
    include: { items: true },
  });
  if (!order) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "UNMATCHED", heldReason: "NO_ORDER" },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (order.status === "CANCELLED") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "CANCELLED",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const unpaid = labAwaitingPaymentDenied(order);
  if (unpaid) {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "UNPAID",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const statusDenied = labResultsDenied(order.status);
  if (statusDenied && order.status === "ORDERED") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "NOT_COLLECTED",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }
  if (statusDenied) {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "STATUS",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const device = await prisma.lisDevice.findFirst({
    where: { id: body.deviceId, organizationId, connectorId, active: true },
  });
  if (!device) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "REJECTED", heldReason: "UNKNOWN_DEVICE" },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const { effectiveSendMode } = await import("@/domain/lis/lis-profile-merge");
  const sendMode = effectiveSendMode({
    sendMode: device.sendMode,
    profileStatus: device.profileStatus ?? "UNVERIFIED",
  });

  if (sendMode === "CAPTURE_ONLY") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "CAPTURE_ONLY",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (sendMode === "TECH_REVIEW" && body.sendMode === "AUTO_SEND") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "UNVERIFIED_PROFILE",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const inbound = await prisma.lisInboundResultSet.create({
    data: {
      ...baseRow,
      state: "APPLIED",
      specimenId: specimen.id,
      labOrderId: order.id,
    },
  });

  const approvalUserId = body.approval?.userId ?? null;
  const ingestBody = body as LisResultSetRequest & { deviceAlarms?: string[] };
  const result = await runWithSatelliteTenant({ organizationId }, async () =>
    applyDeviceIngest({
      organizationId,
      connectorId,
      body: ingestBody,
      order: {
        id: order.id,
        patientRefId: order.patientRefId,
        visitId: order.visitId,
        clinicalEpisodeId: order.clinicalEpisodeId,
      },
      inboundId: inbound.id,
      specimenId: specimen.id,
      approvalUserId,
    }),
  );

  await prisma.labSpecimen.update({
    where: { id: specimen.id },
    data: { status: "RECEIVED" },
  });

  await recordClinicAudit(
    { userId: null },
    "LisInboundResultSet",
    inbound.id,
    "applied",
    { labOrderId: order.id, barcode, storedCodes: result.storedCodes, appliedCodes: result.appliedCodes },
  );

  const refreshed = await prisma.labOrder.findUnique({ where: { id: order.id }, select: { status: true } });

  return {
    state: "APPLIED",
    specimenId: specimen.id,
    labOrderId: order.id,
    orderStatus: refreshed?.status ?? result.orderStatus,
    hasCritical: result.hasCritical ?? false,
    duplicate: false,
    heldReason: null,
  };
}

/** Match result-set to an existing lab order by id + optional patientRefCode (no specimen barcode). */
async function ingestByLabOrderMatch(
  organizationId: string,
  connectorId: string,
  body: LisResultSetRequest,
  baseRow: {
    organizationId: string;
    connectorId: string;
    deviceId: string;
    idempotencyKey: string;
    kind: string;
    barcode: string | null;
    deviceSampleId: string | null;
    payloadJson: string;
  },
): Promise<LisResultSetResponse> {
  const labOrderId = body.match?.labOrderId;
  if (!labOrderId) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "UNMATCHED", heldReason: "INVALID_BARCODE" },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const order = await prisma.labOrder.findFirst({
    where: { id: labOrderId, organizationId },
    include: { items: true, patientRef: { select: { refCode: true } } },
  });
  if (!order) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "UNMATCHED", heldReason: "NO_ORDER" },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (body.patientRefCode && order.patientRef?.refCode !== body.patientRefCode) {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "MATCH_MISMATCH",
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (order.status === "CANCELLED") {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "HELD", heldReason: "CANCELLED", labOrderId: order.id },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const unpaid = labAwaitingPaymentDenied(order);
  if (unpaid) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "HELD", heldReason: "UNPAID", labOrderId: order.id },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const statusDenied = labResultsDenied(order.status);
  if (statusDenied) {
    const held =
      order.status === "ORDERED" ? "NOT_COLLECTED" : "STATUS";
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "HELD", heldReason: held, labOrderId: order.id },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const device = await prisma.lisDevice.findFirst({
    where: { id: body.deviceId, organizationId, connectorId, active: true },
  });
  if (!device) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "REJECTED", heldReason: "UNKNOWN_DEVICE", labOrderId: order.id },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const { effectiveSendMode } = await import("@/domain/lis/lis-profile-merge");
  const sendMode = effectiveSendMode({
    sendMode: device.sendMode,
    profileStatus: device.profileStatus ?? "UNVERIFIED",
  });
  if (sendMode === "CAPTURE_ONLY") {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "HELD", heldReason: "CAPTURE_ONLY", labOrderId: order.id },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }
  if (sendMode === "TECH_REVIEW" && body.sendMode === "AUTO_SEND") {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "HELD", heldReason: "UNVERIFIED_PROFILE", labOrderId: order.id },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const inbound = await prisma.lisInboundResultSet.create({
    data: {
      ...baseRow,
      state: "APPLIED",
      specimenId: null,
      labOrderId: order.id,
    },
  });

  const approvalUserId = body.approval?.userId ?? null;
  const ingestBody = body as LisResultSetRequest & { deviceAlarms?: string[] };
  const result = await runWithSatelliteTenant({ organizationId }, async () =>
    applyDeviceIngest({
      organizationId,
      connectorId,
      body: ingestBody,
      order: {
        id: order.id,
        patientRefId: order.patientRefId,
        visitId: order.visitId,
        clinicalEpisodeId: order.clinicalEpisodeId,
      },
      inboundId: inbound.id,
      specimenId: null,
      approvalUserId,
    }),
  );

  await recordClinicAudit(
    { userId: approvalUserId },
    "LisInboundResultSet",
    inbound.id,
    "applied",
    { labOrderId: order.id, patientRefCode: body.patientRefCode ?? null, method: "PATIENT_REF" },
  );

  const refreshed = await prisma.labOrder.findUnique({ where: { id: order.id }, select: { status: true } });

  return {
    state: "APPLIED",
    specimenId: null,
    labOrderId: order.id,
    orderStatus: refreshed?.status ?? result.orderStatus,
    hasCritical: result.hasCritical ?? false,
    duplicate: false,
    heldReason: null,
  };
}