import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@/lib/prisma";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { compareSemver } from "@/domain/lis/lis-semver";

export { compareSemver } from "@/domain/lis/lis-semver";

const CFG_STORAGE = "lis_update.storage_dir";
const CFG_PRIV = "lis_update.ed25519_private_key_pem";

export type UpdateNotes = { az: string; ru: string; en: string };

export type UpdateCheckResult =
  | { available: false }
  | {
      available: true;
      id: string;
      version: string;
      sha256: string;
      size: number;
      signature: string;
      notes: UpdateNotes;
      mandatory: boolean;
      url: string;
    };

function parseNotes(raw: string): UpdateNotes {
  try {
    const j = JSON.parse(raw) as Partial<UpdateNotes>;
    return { az: j.az ?? "", ru: j.ru ?? "", en: j.en ?? "" };
  } catch {
    return { az: "", ru: "", en: "" };
  }
}

export async function getSystemConfig(key: string): Promise<string | null> {
  const row = await prisma.systemConfig.findUnique({ where: { key } });
  return row?.value ?? null;
}

export async function setSystemConfig(key: string, value: string, actorUserId: string): Promise<void> {
  await prisma.systemConfig.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
  await recordClinicAudit({ userId: actorUserId }, "SystemConfig", key, "upsert", {});
}

export async function resolveUpdateStorageDir(): Promise<string> {
  const configured = await getSystemConfig(CFG_STORAGE);
  if (configured?.trim()) return configured.trim();
  const fallback = join(process.cwd(), "data", "lis-connector-releases");
  if (!existsSync(fallback)) mkdirSync(fallback, { recursive: true });
  return fallback;
}

function signPayload(privatePem: string, message: string): string {
  const key = createPrivateKey(privatePem);
  return sign(null, Buffer.from(message, "utf8"), key).toString("base64");
}

export function verifyUpdateSignature(publicPem: string, message: string, signatureB64: string): boolean {
  try {
    const pub = createPublicKey(publicPem);
    return verify(null, Buffer.from(message, "utf8"), pub, Buffer.from(signatureB64, "base64"));
  } catch {
    return false;
  }
}

export async function checkConnectorUpdate(
  connectorId: string,
  organizationId: string,
  currentVersion: string,
  channelHint?: string,
): Promise<UpdateCheckResult> {
  const connector = await prisma.lisConnector.findFirst({
    where: { id: connectorId, organizationId },
  });
  if (!connector) return { available: false };

  const channel =
    (channelHint?.trim() ||
      (connector as { updateChannel?: string }).updateChannel ||
      "stable").toLowerCase() === "beta"
      ? "beta"
      : "stable";

  const pinned = (connector as { pinnedVersion?: string | null }).pinnedVersion?.trim() || null;
  if (pinned) {
    if (compareSemver(currentVersion, pinned) >= 0) return { available: false };
    const rel = await prisma.lisConnectorRelease.findFirst({
      where: {
        version: pinned,
        channel,
        publishedAt: { not: null },
        revokedAt: null,
      },
    });
    if (!rel) return { available: false };
    return toAvailable(rel);
  }

  const candidates = await prisma.lisConnectorRelease.findMany({
    where: {
      channel,
      publishedAt: { not: null },
      revokedAt: null,
    },
    orderBy: { publishedAt: "desc" },
    take: 40,
  });

  let best: (typeof candidates)[number] | null = null;
  for (const c of candidates) {
    if (compareSemver(c.version, currentVersion) <= 0) continue;
    if (c.minVersion && compareSemver(currentVersion, c.minVersion) < 0) continue;
    if (!best || compareSemver(c.version, best.version) > 0) best = c;
  }
  if (!best) return { available: false };
  return toAvailable(best);
}

function toAvailable(rel: {
  id: string;
  version: string;
  sha256: string;
  sizeBytes: number;
  signature: string;
  releaseNotes: string;
  mandatory: boolean;
}): UpdateCheckResult {
  return {
    available: true,
    id: rel.id,
    version: rel.version,
    sha256: rel.sha256,
    size: rel.sizeBytes,
    signature: rel.signature,
    notes: parseNotes(rel.releaseNotes),
    mandatory: rel.mandatory,
    url: `/api/lis/v1/update/download/${rel.id}`,
  };
}

export async function openReleaseFileStream(releaseId: string, organizationId: string) {
  // Auth already scoped to a connector; releases are global (not org-owned).
  void organizationId;
  const rel = await prisma.lisConnectorRelease.findFirst({
    where: { id: releaseId, publishedAt: { not: null }, revokedAt: null },
  });
  if (!rel) return null;
  const root = await resolveUpdateStorageDir();
  const full = join(root, rel.downloadKey);
  if (!existsSync(full)) return null;
  return {
    release: rel,
    stream: createReadStream(full),
    size: rel.sizeBytes,
    path: full,
  };
}

export async function reportConnectorUpdate(
  connectorId: string,
  organizationId: string,
  input: { fromVersion: string; toVersion: string; status: string; error?: string },
) {
  const connector = await prisma.lisConnector.findFirst({
    where: { id: connectorId, organizationId },
  });
  if (!connector) throw new Error("Connector not found");
  await prisma.lisConnector.update({
    where: { id: connectorId },
    data: {
      updateStatus: input.status,
      appVersion: input.status === "success" ? input.toVersion : connector.appVersion,
    } as Parameters<typeof prisma.lisConnector.update>[0]["data"],
  });
  await recordClinicAudit({ userId: "lis-connector" }, "LisConnector", connectorId, "update_report", {
    ...input,
  });
  return { ok: true };
}

export async function listReleases() {
  return prisma.lisConnectorRelease.findMany({
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: 100,
  });
}

export async function publishRelease(
  actorUserId: string,
  input: {
    version: string;
    channel: "stable" | "beta";
    sha256: string;
    size: number;
    signature?: string;
    downloadKey: string;
    notes: UpdateNotes;
    minVersion?: string;
    mandatory?: boolean;
    publish?: boolean;
    fileBuffer?: Buffer;
  },
) {
  const root = await resolveUpdateStorageDir();
  if (!existsSync(root)) mkdirSync(root, { recursive: true });
  const key = input.downloadKey.replace(/[^A-Za-z0-9._-]/g, "_");
  if (input.fileBuffer) {
    const digest = createHash("sha256").update(input.fileBuffer).digest("hex");
    if (digest.toLowerCase() !== input.sha256.toLowerCase()) {
      throw new Error("sha256_mismatch");
    }
    writeFileSync(join(root, key), input.fileBuffer);
  } else if (!existsSync(join(root, key))) {
    throw new Error("file_missing");
  }

  let signature = input.signature?.trim() || "";
  if (!signature) {
    const priv = await getSystemConfig(CFG_PRIV);
    if (!priv) throw new Error("signature_required");
    signature = signPayload(priv, `${input.sha256.toLowerCase()}|${input.version}`);
  }

  const publishedAt = input.publish === false ? null : new Date();
  const row = await prisma.lisConnectorRelease.upsert({
    where: { version_channel: { version: input.version, channel: input.channel } },
    create: {
      version: input.version,
      channel: input.channel,
      sha256: input.sha256.toLowerCase(),
      sizeBytes: input.size,
      signature,
      downloadKey: key,
      releaseNotes: JSON.stringify(input.notes),
      minVersion: input.minVersion ?? null,
      mandatory: !!input.mandatory,
      publishedAt,
    },
    update: {
      sha256: input.sha256.toLowerCase(),
      sizeBytes: input.size,
      signature,
      downloadKey: key,
      releaseNotes: JSON.stringify(input.notes),
      minVersion: input.minVersion ?? null,
      mandatory: !!input.mandatory,
      publishedAt,
      revokedAt: null,
    },
  });
  await recordClinicAudit({ userId: actorUserId }, "LisConnectorRelease", row.id, "publish", {
    version: row.version,
    channel: row.channel,
  });
  return row;
}

export async function revokeRelease(actorUserId: string, id: string) {
  const row = await prisma.lisConnectorRelease.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
  await recordClinicAudit({ userId: actorUserId }, "LisConnectorRelease", id, "revoke", {
    version: row.version,
  });
  return row;
}

export async function patchConnectorUpdatePrefs(
  organizationId: string,
  connectorId: string,
  actorUserId: string,
  input: { pinnedVersion?: string | null; updateChannel?: "stable" | "beta" },
) {
  const connector = await prisma.lisConnector.findFirst({
    where: { id: connectorId, organizationId },
  });
  if (!connector) throw new Error("Connector not found");
  const updated = await prisma.lisConnector.update({
    where: { id: connectorId },
    data: {
      ...(input.pinnedVersion !== undefined ? { pinnedVersion: input.pinnedVersion || null } : {}),
      ...(input.updateChannel ? { updateChannel: input.updateChannel } : {}),
    } as Parameters<typeof prisma.lisConnector.update>[0]["data"],
  });
  await recordClinicAudit({ userId: actorUserId }, "LisConnector", connectorId, "update_prefs", input);
  return updated;
}
