import type { LisConnector, LisConnectorStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTimestampWindow,
  parseBearerToken,
  sha256Hex,
  verifyHmacSignature,
} from "@/domain/lis/lis-crypto";

export type LisConnectorAuth = {
  id: string;
  organizationId: string;
  status: LisConnectorStatus;
  hmacRequired: boolean;
  rawToken: string;
};

export class LisConnectorAuthError extends Error {
  constructor(
    message: string,
    readonly code: "UNAUTHORIZED" | "REVOKED" | "TIMESTAMP" = "UNAUTHORIZED",
    /** Connector status when known (REVOKED/REJECTED/PENDING) for v1 error bodies. */
    readonly status?: LisConnectorStatus,
    readonly statusReason?: string | null,
  ) {
    super(message);
  }
}

export async function authenticateLisConnector(
  authorization: string | undefined,
  rawBody: string,
  signatureHeader: string | undefined,
  timestampHeader: string | undefined,
  opts?: { requireTimestamp?: boolean },
): Promise<LisConnectorAuth> {
  const token = parseBearerToken(authorization);
  if (!token) throw new LisConnectorAuthError("Missing or invalid Bearer token");
  const tokenHash = sha256Hex(token);
  const connector = await prisma.lisConnector.findFirst({
    where: { tokenHash },
  });
  if (!connector?.tokenHash) throw new LisConnectorAuthError("Invalid connector token");
  if (connector.status === "REVOKED" || connector.status === "REJECTED") {
    throw new LisConnectorAuthError(
      connector.status === "REJECTED" ? "Connector rejected" : "Connector revoked",
      "REVOKED",
      connector.status,
      connector.statusReason ?? null,
    );
  }
  if (connector.status !== "ACTIVE") {
    throw new LisConnectorAuthError(
      "Connector not active",
      "UNAUTHORIZED",
      connector.status,
      connector.statusReason ?? null,
    );
  }
  if (opts?.requireTimestamp !== false) {
    try {
      assertTimestampWindow(timestampHeader);
    } catch (err) {
      throw new LisConnectorAuthError(
        err instanceof Error ? err.message : "Invalid timestamp",
        "TIMESTAMP",
      );
    }
  }
  if (connector.hmacRequired) {
    if (!verifyHmacSignature(token, rawBody, signatureHeader)) {
      throw new LisConnectorAuthError("Invalid HMAC signature");
    }
  }
  return {
    id: connector.id,
    organizationId: connector.organizationId,
    status: connector.status,
    hmacRequired: connector.hmacRequired,
    rawToken: token,
  };
}

export type HeartbeatDeviceSnap = {
  id: string;
  state?: string;
  lastMessageAt?: string;
  lastError?: string;
};

export type HeartbeatSnap = {
  appVersion: string;
  configVersion?: string;
  queueDepth?: number;
  devices: HeartbeatDeviceSnap[];
  printer?: { name?: string; language?: string; state?: string };
  updateStatus?: string;
  receivedAt: string;
};

export async function touchConnectorHeartbeat(
  connectorId: string,
  patch: Partial<
    Pick<LisConnector, "appVersion" | "machineFingerprint" | "printerName" | "printerLanguage">
  > & { heartbeat?: HeartbeatSnap },
): Promise<void> {
  const data: Record<string, unknown> = {
    lastSeenAt: new Date(),
  };
  if (patch.appVersion != null) data.appVersion = patch.appVersion;
  if (patch.machineFingerprint != null) data.machineFingerprint = patch.machineFingerprint;
  if (patch.printerName != null) data.printerName = patch.printerName;
  if (patch.printerLanguage != null) data.printerLanguage = patch.printerLanguage;
  if (patch.heartbeat) {
    data.lastHeartbeatJson = JSON.stringify(patch.heartbeat);
  }
  await prisma.lisConnector.update({
    where: { id: connectorId },
    data: data as Parameters<typeof prisma.lisConnector.update>[0]["data"],
  });
}