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