import { randomInt } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { mintLisConnectorToken, sha256Hex } from "@/domain/lis/lis-crypto";
import { recordClinicAudit } from "@/lib/satellite-audit";

const PAIRING_TTL_MS = 15 * 60 * 1000;
const PAIRING_CODE_DIGITS = 8;

export type CreateConnectorInput = {
  organizationId: string;
  name: string;
  createdByUserId: string;
};

export type PairingIssue = {
  connectorId: string;
  pairingCode: string;
  expiresAt: Date;
};

function mintPairingCode(): string {
  return String(randomInt(0, 10 ** PAIRING_CODE_DIGITS)).padStart(PAIRING_CODE_DIGITS, "0");
}

export async function createLisConnectorPending(
  input: CreateConnectorInput,
): Promise<PairingIssue> {
  const pairingCode = mintPairingCode();
  const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);
  const connector = await prisma.lisConnector.create({
    data: {
      organizationId: input.organizationId,
      name: input.name,
      status: "PENDING",
      pairingCodeHash: sha256Hex(pairingCode),
      pairingExpiresAt: expiresAt,
      createdByUserId: input.createdByUserId,
    },
  });
  await recordClinicAudit(
    { userId: input.createdByUserId },
    "LisConnector",
    connector.id,
    "create_pending",
    { name: input.name },
  );
  return { connectorId: connector.id, pairingCode, expiresAt };
}

export type PairRequest = {
  organizationId: string;
  pairingCode: string;
  machineFingerprint: string;
  appVersion?: string;
};

export async function reissueLisConnectorPairingCode(
  organizationId: string,
  connectorId: string,
  actorUserId: string,
): Promise<PairingIssue> {
  const row = await prisma.lisConnector.findFirst({
    where: { id: connectorId, organizationId },
  });
  if (!row) throw new Error("Connector not found");
  if (row.status === "REVOKED") throw new Error("Connector revoked");
  if (row.status === "REJECTED") throw new Error("Connector rejected");
  const pairingCode = mintPairingCode();
  const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);
  await prisma.lisConnector.update({
    where: { id: connectorId },
    data: {
      pairingCodeHash: sha256Hex(pairingCode),
      pairingExpiresAt: expiresAt,
      // Keep ACTIVE devices; pair will rotate tokenHash.
    },
  });
  await recordClinicAudit(
    { userId: actorUserId },
    "LisConnector",
    connectorId,
    "pairing_reissued",
    { name: row.name },
  );
  return { connectorId, pairingCode, expiresAt };
}

export async function pairLisConnector(input: PairRequest): Promise<{
  connectorId: string;
  token: string;
  organizationId: string;
}> {
  const codeHash = sha256Hex(input.pairingCode.trim());
  const connector = await prisma.lisConnector.findFirst({
    where: {
      organizationId: input.organizationId,
      pairingCodeHash: codeHash,
      status: { in: ["PENDING", "ACTIVE"] },
    },
  });
  if (!connector) throw new Error("Invalid pairing code");
  if (!connector.pairingExpiresAt || connector.pairingExpiresAt.getTime() < Date.now()) {
    throw new Error("Pairing code expired");
  }
  const token = mintLisConnectorToken();
  const tokenHash = sha256Hex(token);
  await prisma.lisConnector.update({
    where: { id: connector.id },
    data: {
      status: "ACTIVE",
      tokenHash,
      pairingCodeHash: null,
      pairingExpiresAt: null,
      machineFingerprint: input.machineFingerprint,
      appVersion: input.appVersion ?? null,
      lastSeenAt: new Date(),
    },
  });
  await recordClinicAudit(
    { userId: connector.createdByUserId },
    "LisConnector",
    connector.id,
    "paired",
    { machineFingerprint: input.machineFingerprint },
  );
  return { connectorId: connector.id, token, organizationId: connector.organizationId };
}

export async function revokeLisConnector(
  organizationId: string,
  connectorId: string,
  actorUserId: string,
  reason?: string,
): Promise<void> {
  const row = await prisma.lisConnector.findFirst({
    where: { id: connectorId, organizationId },
  });
  if (!row) throw new Error("Connector not found");
  const cleanReason = reason?.trim().slice(0, 500) || null;
  await prisma.lisConnector.update({
    where: { id: connectorId },
    // tokenHash is kept on purpose: the status gate in authenticateLisConnector blocks the token,
    // and the hash lets lis/v1 answer `{ error: "REVOKED", statusReason }` instead of a generic 401.
    data: { status: "REVOKED", statusReason: cleanReason },
  });
  await recordClinicAudit(
    { userId: actorUserId },
    "LisConnector",
    connectorId,
    "revoked",
    cleanReason ? { reason: cleanReason } : undefined,
  );
}