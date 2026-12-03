import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { LisProfileTemplateStatus, LisSendMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertSendModeAllowed,
  deepMergeProfile,
  effectiveSendMode,
  isPlainObject,
  parseProfileBody,
  type JsonObject,
} from "@/domain/lis/lis-profile-merge";
import { recordClinicAudit } from "@/lib/satellite-audit";

const CATALOG_REL = path.join(
  "prisma",
  "seed-data",
  "lis-profile-templates",
  "catalog.json",
);

type CatalogEntry = {
  key: string;
  version: string;
  driver: string;
  status: string;
  vendor: string;
  model: string;
  category: string;
  body: JsonObject;
  sources: unknown[];
  minConnectorVersion: string;
  signature?: string;
};

function normalizeStatus(raw: string): LisProfileTemplateStatus {
  const s = raw.toUpperCase();
  if (s === "VERIFIED" || s === "DRAFT" || s === "UNVERIFIED") return s;
  return "UNVERIFIED";
}

export async function syncLisProfileTemplatesFromCatalog(opts?: {
  catalogPath?: string;
}): Promise<{ upserted: number }> {
  const catalogPath =
    opts?.catalogPath ??
    path.join(process.cwd(), CATALOG_REL);
  const rows = JSON.parse(readFileSync(catalogPath, "utf8")) as CatalogEntry[];
  let upserted = 0;
  for (const row of rows) {
    const status = normalizeStatus(row.status);
    await prisma.lisProfileTemplate.upsert({
      where: { key_version: { key: row.key, version: row.version } },
      create: {
        key: row.key,
        version: row.version,
        driver: row.driver || "raw-capture",
        status,
        vendor: row.vendor || "Unknown",
        model: row.model || row.key,
        category: row.category || "CHEMISTRY",
        bodyJson: JSON.stringify(row.body ?? {}),
        sourcesJson: JSON.stringify(row.sources ?? []),
        minConnectorVersion: row.minConnectorVersion || "0.1.0",
        signature: row.signature || "",
      },
      update: {
        driver: row.driver || "raw-capture",
        status,
        vendor: row.vendor || "Unknown",
        model: row.model || row.key,
        category: row.category || "CHEMISTRY",
        bodyJson: JSON.stringify(row.body ?? {}),
        sourcesJson: JSON.stringify(row.sources ?? []),
        minConnectorVersion: row.minConnectorVersion || "0.1.0",
        signature: row.signature || "",
      },
    });
    upserted += 1;
  }
  return { upserted };
}

export async function listLisProfileTemplates(opts?: {
  category?: string;
  summary?: boolean;
  since?: string;
}) {
  const where: {
    category?: string;
    updatedAt?: { gt: Date };
  } = {};
  if (opts?.category) where.category = opts.category;
  if (opts?.since) {
    const d = new Date(opts.since);
    if (!Number.isNaN(d.getTime())) where.updatedAt = { gt: d };
  }
  const rows = await prisma.lisProfileTemplate.findMany({
    where,
    orderBy: [{ category: "asc" }, { vendor: "asc" }, { model: "asc" }, { version: "desc" }],
  });
  if (opts?.summary) {
    return rows.map((r) => ({
      key: r.key,
      version: r.version,
      driver: r.driver,
      status: r.status,
      vendor: r.vendor,
      model: r.model,
      category: r.category,
      minConnectorVersion: r.minConnectorVersion,
      signature: r.signature,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }
  return rows.map((r) => ({
    key: r.key,
    version: r.version,
    driver: r.driver,
    status: r.status,
    vendor: r.vendor,
    model: r.model,
    category: r.category,
    body: parseProfileBody(r.bodyJson),
    sources: JSON.parse(r.sourcesJson) as unknown[],
    minConnectorVersion: r.minConnectorVersion,
    signature: r.signature,
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function resolveMergedProfile(body: JsonObject): Promise<JsonObject> {
  const extendsKey = typeof body.extends === "string" ? body.extends : null;
  if (!extendsKey) return body;
  const [key, version] = extendsKey.includes("@")
    ? extendsKey.split("@")
    : [extendsKey, null];
  const tpl = version
    ? await prisma.lisProfileTemplate.findUnique({
        where: { key_version: { key: key!, version } },
      })
    : await prisma.lisProfileTemplate.findFirst({
        where: { key: key! },
        orderBy: { version: "desc" },
      });
  if (!tpl) return body;
  const base = await resolveMergedProfile(parseProfileBody(tpl.bodyJson));
  const { extends: _omit, ...rest } = body;
  return deepMergeProfile(base, rest);
}

export async function createDeviceFromTemplate(params: {
  organizationId: string;
  connectorId: string;
  templateKey: string;
  templateVersion?: string;
  name?: string;
  sendMode?: LisSendMode;
  hostQueryEnabled?: boolean;
  profileOverrides?: JsonObject;
  userId: string;
}) {
  const tpl = params.templateVersion
    ? await prisma.lisProfileTemplate.findUnique({
        where: {
          key_version: { key: params.templateKey, version: params.templateVersion },
        },
      })
    : await prisma.lisProfileTemplate.findFirst({
        where: { key: params.templateKey },
        orderBy: { version: "desc" },
      });
  if (!tpl) throw new Error("Template not found");
  const connector = await prisma.lisConnector.findFirst({
    where: { id: params.connectorId, organizationId: params.organizationId },
  });
  if (!connector) throw new Error("Connector not found");

  const base = parseProfileBody(tpl.bodyJson);
  const merged = await resolveMergedProfile(
    deepMergeProfile(base, params.profileOverrides ?? {}),
  );
  const profileStatus = tpl.status;
  const requestedMode = params.sendMode ?? "AUTO_SEND";
  // Unverified/draft templates are coerced to TECH_REVIEW (never AUTO_SEND).
  const sendMode = effectiveSendMode({ sendMode: requestedMode, profileStatus });

  const device = await prisma.lisDevice.create({
    data: {
      organizationId: params.organizationId,
      connectorId: params.connectorId,
      name: params.name || `${tpl.vendor} ${tpl.model}`,
      profileJson: JSON.stringify(merged),
      profileVersion: 1,
      sendMode,
      hostQueryEnabled: params.hostQueryEnabled ?? false,
      templateKey: tpl.key,
      templateVersion: tpl.version,
      profileStatus,
      active: true,
    },
  });
  await recordClinicAudit(
    { userId: params.userId },
    "LisDevice",
    device.id,
    "create_from_template",
    { templateKey: tpl.key, templateVersion: tpl.version },
  );
  return device;
}

export async function createProfileSuggestion(params: {
  organizationId: string;
  connectorId: string;
  deviceId?: string;
  draft: unknown;
  note?: string;
}) {
  if (!isPlainObject(params.draft)) throw new Error("draft must be an object");
  return prisma.lisProfileSuggestion.create({
    data: {
      organizationId: params.organizationId,
      connectorId: params.connectorId,
      deviceId: params.deviceId,
      draftJson: JSON.stringify(params.draft),
      note: params.note,
      status: "PENDING",
    },
  });
}

export async function acceptProfileSuggestion(params: {
  organizationId: string;
  suggestionId: string;
  userId: string;
  asUnverified?: boolean;
}) {
  const row = await prisma.lisProfileSuggestion.findFirst({
    where: { id: params.suggestionId, organizationId: params.organizationId },
  });
  if (!row || row.status !== "PENDING") throw new Error("Suggestion not found");
  const draft = parseProfileBody(row.draftJson);
  const key =
    typeof draft.templateKey === "string"
      ? draft.templateKey
      : `org.${params.organizationId}.draft.${randomBytes(3).toString("hex")}`;
  const version = typeof draft.version === "string" ? draft.version : "0.1.0";
  const driver = typeof draft.driver === "string" ? draft.driver : "raw-capture";
  const vendor =
    isPlainObject(draft.device) && typeof draft.device.vendor === "string"
      ? draft.device.vendor
      : "Unknown";
  const model =
    isPlainObject(draft.device) && typeof draft.device.model === "string"
      ? draft.device.model
      : key;
  const category =
    isPlainObject(draft.device) && typeof draft.device.category === "string"
      ? draft.device.category
      : "CHEMISTRY";

  const tpl = await prisma.lisProfileTemplate.upsert({
    where: { key_version: { key, version } },
    create: {
      key,
      version,
      driver,
      status: "UNVERIFIED",
      vendor,
      model,
      category,
      bodyJson: JSON.stringify(draft),
      sourcesJson: "[]",
      minConnectorVersion: "0.1.0",
      signature: createHash("sha256").update(JSON.stringify(draft)).digest("hex"),
    },
    update: {
      bodyJson: JSON.stringify(draft),
      status: "UNVERIFIED",
      driver,
      vendor,
      model,
      category,
    },
  });

  await prisma.lisProfileSuggestion.update({
    where: { id: row.id },
    data: {
      status: "ACCEPTED",
      reviewedByUserId: params.userId,
      reviewedAt: new Date(),
    },
  });
  await recordClinicAudit(
    { userId: params.userId },
    "LisProfileSuggestion",
    row.id,
    "accept",
    { templateKey: tpl.key, templateVersion: tpl.version },
  );
  return tpl;
}

export { effectiveSendMode, assertSendModeAllowed };
