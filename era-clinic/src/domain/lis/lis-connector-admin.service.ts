import { prisma } from "@/lib/prisma";
import { createLisConnectorPending, revokeLisConnector } from "@/domain/lis/lis-pairing.service";

export async function listLisConnectors(organizationId: string) {
  const rows = await prisma.lisConnector.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      statusReason: true,
      lastSeenAt: true,
      appVersion: true,
      hostname: true,
      installId: true,
      machineFingerprint: true,
      printerName: true,
      printerLanguage: true,
      pinnedVersion: true,
      updateChannel: true,
      updateStatus: true,
      requestedByUserId: true,
      approvedAt: true,
      rejectedAt: true,
      createdAt: true,
      createdByUserId: true,
      devices: { select: { id: true, name: true, active: true, sendMode: true } },
      _count: { select: { printJobs: true, inboundResultSets: true } },
    },
  });
  const requesterIds = [
    ...new Set(rows.map((r) => r.requestedByUserId).filter((id): id is string => Boolean(id))),
  ];
  const users =
    requesterIds.length > 0
      ? await prisma.user.findMany({
          where: { organizationId, id: { in: requesterIds } },
          select: { id: true, login: true, fullName: true },
        })
      : [];
  const userById = new Map(users.map((u) => [u.id, u]));
  return rows.map((row) => ({
    ...row,
    requestedBy: row.requestedByUserId
      ? (userById.get(row.requestedByUserId) ?? {
          id: row.requestedByUserId,
          login: row.requestedByUserId,
          fullName: row.requestedByUserId,
        })
      : null,
  }));
}

/** Platform instrument → ERA analyte glossary (InstrumentAnalyteAlias). */
export async function listInstrumentAnalyteAliases(opts?: {
  q?: string;
  status?: string;
  limit?: number;
}) {
  const limit = Math.min(Math.max(opts?.limit ?? 200, 1), 500);
  const q = (opts?.q ?? "").trim();
  const status = (opts?.status ?? "").trim();
  const rows = await prisma.instrumentAnalyteAlias.findMany({
    where: {
      ...(status ? { status } : { status: { in: ["ACTIVE", "PROPOSED"] } }),
      ...(q
        ? {
            OR: [
              { deviceCode: { contains: q, mode: "insensitive" } },
              { analyteCode: { contains: q, mode: "insensitive" } },
              { vendor: { contains: q, mode: "insensitive" } },
              { model: { contains: q, mode: "insensitive" } },
              { deviceNameNorm: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ vendor: "asc" }, { model: "asc" }, { analyteCode: "asc" }],
    take: limit,
    select: {
      id: true,
      vendor: true,
      model: true,
      protocol: true,
      keyKind: true,
      deviceCode: true,
      deviceNameNorm: true,
      deviceUnit: true,
      analyteCode: true,
      unitFactor: true,
      unitOffset: true,
      status: true,
      evidence: true,
      sourceRef: true,
    },
  });
  return rows.map((row) => ({
    ...row,
    unitFactor: row.unitFactor != null ? Number(row.unitFactor) : null,
    unitOffset: row.unitOffset != null ? Number(row.unitOffset) : null,
    source: "platform" as const,
  }));
}

/** Tenant LisCodeMap rows across all connectors/devices for an org. */
export async function listTenantLisCodeMaps(organizationId: string, opts?: { q?: string; limit?: number }) {
  const limit = Math.min(Math.max(opts?.limit ?? 500, 1), 1000);
  const q = (opts?.q ?? "").trim();
  const rows = await prisma.lisCodeMap.findMany({
    where: {
      organizationId,
      ...(q
        ? {
            OR: [
              { deviceCode: { contains: q, mode: "insensitive" } },
              { analyteCode: { contains: q, mode: "insensitive" } },
              { serviceCode: { contains: q, mode: "insensitive" } },
              { device: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: [{ deviceCode: "asc" }, { analyteCode: "asc" }],
    take: limit,
    select: {
      id: true,
      deviceId: true,
      deviceCode: true,
      analyteCode: true,
      serviceCode: true,
      unitFactor: true,
      unitOffset: true,
      decimals: true,
      state: true,
      aliasId: true,
      orderable: true,
      device: { select: { id: true, name: true, connectorId: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    deviceId: row.deviceId,
    deviceName: row.device.name,
    connectorId: row.device.connectorId,
    deviceCode: row.deviceCode,
    analyteCode: row.analyteCode,
    serviceCode: row.serviceCode,
    unitFactor: row.unitFactor != null ? Number(row.unitFactor) : null,
    unitOffset: row.unitOffset != null ? Number(row.unitOffset) : null,
    decimals: row.decimals,
    state: row.state,
    aliasId: row.aliasId,
    orderable: row.orderable,
    source: "tenant" as const,
  }));
}

export async function listInboundHeld(organizationId: string) {
  return prisma.lisInboundResultSet.findMany({
    where: {
      organizationId,
      state: { in: ["HELD", "UNMATCHED"] },
    },
    orderBy: { receivedAt: "desc" },
    take: 200,
  });
}

export async function listLabelTemplates(organizationId: string) {
  return prisma.lisLabelTemplate.findMany({
    where: { organizationId },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
}

export async function createLabelTemplate(
  organizationId: string,
  input: {
    name: string;
    language: string;
    widthMm: number;
    heightMm: number;
    gapMm?: number;
    body: string;
    isDefault?: boolean;
  },
) {
  if (input.isDefault) {
    await prisma.lisLabelTemplate.updateMany({
      where: { organizationId, isDefault: true },
      data: { isDefault: false },
    });
  }
  return prisma.lisLabelTemplate.create({
    data: {
      organizationId,
      name: input.name,
      language: input.language,
      widthMm: input.widthMm,
      heightMm: input.heightMm,
      gapMm: input.gapMm ?? 2,
      body: input.body,
      isDefault: input.isDefault ?? false,
    },
  });
}

export { createLisConnectorPending, revokeLisConnector };