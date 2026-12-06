import type { LisConnectorStatus, LisSendMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { mintLisConnectorToken, sha256Hex } from "@/domain/lis/lis-crypto";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { importDevicesFromListeners } from "@/domain/lis/lis-device-admin.service";
import { LisConnectorServiceError } from "@/domain/lis/lis-connector-service.error";

export { LisConnectorServiceError };

export type RegisterLisConnectorInput = {
  organizationId: string;
  userId: string;
  installId: string;
  machineFingerprint: string;
  hostname: string;
  appVersion: string;
};

export type RegisterLisConnectorResult = {
  connectorId: string;
  status: LisConnectorStatus;
  statusReason?: string;
};

/** Latest connector row for one desktop install (re-registration after reject/revoke creates a new row). */
async function findLatestByInstall(organizationId: string, installId: string) {
  return prisma.lisConnector.findFirst({
    where: { organizationId, installId },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Desktop self-registration (session auth). Idempotent per (organizationId, installId):
 * - no row, or latest is REJECTED/REVOKED -> new PENDING row;
 * - PENDING -> refresh metadata;
 * - ACTIVE -> return status only (never mints a token here).
 */
export async function registerLisConnector(
  input: RegisterLisConnectorInput,
): Promise<RegisterLisConnectorResult> {
  const { organizationId, installId } = input;
  const userId = input.userId?.trim();
  if (!userId) {
    throw new LisConnectorServiceError("unauthorized", 401, "Missing staff user id");
  }
  const existing = await findLatestByInstall(organizationId, installId);

  if (existing && (existing.status === "PENDING" || existing.status === "ACTIVE")) {
    await prisma.lisConnector.update({
      where: { id: existing.id },
      data: {
        hostname: input.hostname,
        appVersion: input.appVersion,
        machineFingerprint: input.machineFingerprint,
        lastSeenAt: new Date(),
      },
    });
    return {
      connectorId: existing.id,
      status: existing.status,
      ...(existing.statusReason ? { statusReason: existing.statusReason } : {}),
    };
  }

  const created = await prisma.lisConnector.create({
    data: {
      organizationId,
      name: input.hostname.slice(0, 80),
      status: "PENDING",
      installId,
      hostname: input.hostname,
      appVersion: input.appVersion,
      machineFingerprint: input.machineFingerprint,
      requestedByUserId: userId,
      createdByUserId: userId,
      lastSeenAt: new Date(),
    },
  });
  await recordClinicAudit(
    { userId },
    "LisConnector",
    created.id,
    "connector_register_requested",
    {
      installId,
      hostname: input.hostname,
      appVersion: input.appVersion,
      previousStatus: existing?.status ?? null,
    },
  );
  return { connectorId: created.id, status: "PENDING" };
}

export type LisConnectorMe = {
  connectorId: string;
  status: LisConnectorStatus;
  statusReason: string | null;
  hostname: string | null;
  approvedAt: string | null;
  /** Present exactly once: first read after approval. */
  token?: string;
};

/**
 * Status poll for the registering desktop. When the row is ACTIVE and no token hash exists yet,
 * mints `lisc_…`, stores only the hash and returns the plaintext once.
 */
export async function getLisConnectorMe(input: {
  organizationId: string;
  installId: string;
}): Promise<LisConnectorMe> {
  const row = await findLatestByInstall(input.organizationId, input.installId);
  if (!row) throw new LisConnectorServiceError("not_registered", 404, "Install not registered");

  let token: string | undefined;
  if (row.status === "ACTIVE" && !row.tokenHash) {
    const candidate = mintLisConnectorToken();
    // Compare-and-set so concurrent polls cannot both receive a token.
    const claimed = await prisma.lisConnector.updateMany({
      where: { id: row.id, organizationId: row.organizationId, tokenHash: null, status: "ACTIVE" },
      data: { tokenHash: sha256Hex(candidate), lastSeenAt: new Date() },
    });
    if (claimed.count === 1) token = candidate;
  }

  return {
    connectorId: row.id,
    status: row.status,
    statusReason: row.statusReason ?? null,
    hostname: row.hostname ?? null,
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
    ...(token ? { token } : {}),
  };
}

export type ApproveLisConnectorInput = {
  name?: string;
  sendMode?: LisSendMode;
  listeners?: Array<{
    name: string;
    device?: string;
    transport?: string;
    addr?: string;
    allow?: string[];
    ack?: string;
    encoding?: string;
    framer?: string;
    sendMode?: LisSendMode;
  }>;
};

/** PENDING -> ACTIVE. Does NOT return a token; the agent claims it through `getLisConnectorMe`. */
export async function approveLisConnector(
  organizationId: string,
  connectorId: string,
  actorUserId: string,
  input: ApproveLisConnectorInput = {},
): Promise<{ id: string; status: LisConnectorStatus; devicesCreated: number }> {
  const row = await prisma.lisConnector.findFirst({ where: { id: connectorId, organizationId } });
  if (!row) throw new LisConnectorServiceError("not_found", 404, "Connector not found");
  if (row.status !== "PENDING") {
    throw new LisConnectorServiceError("not_pending", 409, `Connector is ${row.status}`);
  }

  let devicesCreated = 0;
  if (input.listeners?.length) {
    const listeners = input.listeners.map((l) => ({
      ...l,
      sendMode: l.sendMode ?? input.sendMode,
    }));
    const imported = await importDevicesFromListeners(
      organizationId,
      connectorId,
      actorUserId,
      listeners,
    );
    devicesCreated = imported.created;
  } else if (input.sendMode) {
    await prisma.lisDevice.updateMany({
      where: { organizationId, connectorId },
      data: { sendMode: input.sendMode },
    });
  }

  const claimed = await prisma.lisConnector.updateMany({
    where: { id: connectorId, organizationId, status: "PENDING" },
    data: {
      status: "ACTIVE",
      approvedByUserId: actorUserId,
      approvedAt: new Date(),
      rejectedByUserId: null,
      rejectedAt: null,
      statusReason: null,
      pairingCodeHash: null,
      pairingExpiresAt: null,
      ...(input.name ? { name: input.name.trim().slice(0, 80) } : {}),
    },
  });
  if (claimed.count !== 1) {
    throw new LisConnectorServiceError("not_pending", 409, "Connector is no longer PENDING");
  }
  await recordClinicAudit({ userId: actorUserId }, "LisConnector", connectorId, "connector_approved", {
    name: input.name ?? row.name,
    devicesCreated,
  });
  return { id: connectorId, status: "ACTIVE", devicesCreated };
}

/** PENDING -> REJECTED with reason; clears any token hash. */
export async function rejectLisConnector(
  organizationId: string,
  connectorId: string,
  actorUserId: string,
  reason: string,
): Promise<{ id: string; status: LisConnectorStatus }> {
  const row = await prisma.lisConnector.findFirst({ where: { id: connectorId, organizationId } });
  if (!row) throw new LisConnectorServiceError("not_found", 404, "Connector not found");
  if (row.status !== "PENDING") {
    throw new LisConnectorServiceError("not_pending", 409, `Connector is ${row.status}`);
  }
  const cleanReason = reason.trim().slice(0, 500);
  const claimed = await prisma.lisConnector.updateMany({
    where: { id: connectorId, organizationId, status: "PENDING" },
    data: {
      status: "REJECTED",
      tokenHash: null,
      pairingCodeHash: null,
      pairingExpiresAt: null,
      rejectedByUserId: actorUserId,
      rejectedAt: new Date(),
      statusReason: cleanReason,
    },
  });
  if (claimed.count !== 1) {
    throw new LisConnectorServiceError("not_pending", 409, "Connector is no longer PENDING");
  }
  await recordClinicAudit({ userId: actorUserId }, "LisConnector", connectorId, "connector_rejected", {
    reason: cleanReason,
  });
  return { id: connectorId, status: "REJECTED" };
}

/** Read-only list of the org's connectors for non-admin lab staff. No tokens, hashes or fingerprints. */
export async function listLisLabs(organizationId: string) {
  const rows = await prisma.lisConnector.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      hostname: true,
      lastSeenAt: true,
      _count: { select: { devices: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    hostname: r.hostname ?? null,
    lastSeenAt: r.lastSeenAt ? r.lastSeenAt.toISOString() : null,
    deviceCount: r._count.devices,
  }));
}

export type UpsertLisCodeMapInput = {
  organizationId: string;
  actorUserId: string;
  deviceId?: string;
  listenerName?: string;
  /** Optional disambiguator when `listenerName` exists on several connectors. */
  installId?: string;
  deviceCode: string;
  analyteCode: string;
  serviceCode?: string | null;
  unitFactor?: number | null;
  unitOffset?: number | null;
  orderable?: boolean;
};

/** Upsert one `LisCodeMap` row for an ACTIVE connector's device. 409 + code when it cannot apply yet. */
export async function upsertLisCodeMap(input: UpsertLisCodeMapInput) {
  const { organizationId } = input;
  let device: { id: string; profileVersion: number; connector: { status: LisConnectorStatus } } | null =
    null;

  if (input.deviceId) {
    device = await prisma.lisDevice.findFirst({
      where: { id: input.deviceId, organizationId },
      select: { id: true, profileVersion: true, connector: { select: { status: true } } },
    });
    if (!device) throw new LisConnectorServiceError("device_not_found", 409, "Device not found");
  } else if (input.listenerName) {
    const name = input.listenerName.trim();
    if (input.installId) {
      const connector = await findLatestByInstall(organizationId, input.installId);
      if (!connector) throw new LisConnectorServiceError("not_registered", 409, "Install not registered");
      if (connector.status !== "ACTIVE") {
        throw new LisConnectorServiceError("connector_not_active", 409, `Connector is ${connector.status}`);
      }
    }
    const candidates = await prisma.lisDevice.findMany({
      where: {
        organizationId,
        name: { equals: name, mode: "insensitive" },
        ...(input.installId ? { connector: { installId: input.installId } } : {}),
      },
      select: { id: true, profileVersion: true, connector: { select: { status: true } } },
      take: 10,
    });
    const active = candidates.filter((c) => c.connector.status === "ACTIVE");
    if (active.length > 1) {
      throw new LisConnectorServiceError("device_ambiguous", 409, "Several devices share this name");
    }
    device = active[0] ?? candidates[0] ?? null;
    if (!device) throw new LisConnectorServiceError("device_not_found", 409, "Device not found");
  } else {
    throw new LisConnectorServiceError("device_required", 400, "deviceId or listenerName required");
  }

  if (device.connector.status !== "ACTIVE") {
    throw new LisConnectorServiceError(
      "connector_not_active",
      409,
      `Connector is ${device.connector.status}`,
    );
  }

  const deviceId = device.id;
  const deviceCode = input.deviceCode.trim();
  const data = {
    analyteCode: input.analyteCode.trim(),
    serviceCode: input.serviceCode?.trim() || null,
    unitFactor: input.unitFactor ?? null,
    unitOffset: input.unitOffset ?? null,
    ...(input.orderable != null ? { orderable: input.orderable } : {}),
  };

  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.lisCodeMap.upsert({
      where: { deviceId_deviceCode: { deviceId, deviceCode } },
      create: { organizationId, deviceId, deviceCode, ...data },
      update: data,
    });
    // Bump the profile version so the connector config etag changes and agents re-sync.
    await tx.lisDevice.update({
      where: { id: deviceId },
      data: { profileVersion: device.profileVersion + 1 },
    });
    return saved;
  });

  await recordClinicAudit({ userId: input.actorUserId }, "LisCodeMap", row.id, "code_map_upserted", {
    deviceId,
    deviceCode,
    analyteCode: row.analyteCode,
    serviceCode: row.serviceCode,
  });

  const { rematchUnrecognizedAfterCodeMaps } = await import(
    "@/domain/lab/lab-device-results.service"
  );
  const rematchedCount = await rematchUnrecognizedAfterCodeMaps(organizationId, deviceId, [
    { deviceCode, analyteCode: row.analyteCode },
  ]);

  return {
    id: row.id,
    deviceId: row.deviceId,
    deviceCode: row.deviceCode,
    analyteCode: row.analyteCode,
    serviceCode: row.serviceCode,
    unitFactor: row.unitFactor != null ? Number(row.unitFactor) : null,
    unitOffset: row.unitOffset != null ? Number(row.unitOffset) : null,
    orderable: row.orderable,
    rematchedCount,
  };
}
