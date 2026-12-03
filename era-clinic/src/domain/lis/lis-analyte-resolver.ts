import { prisma } from "@/lib/prisma";

export type AnalyteResolveInput = {
  organizationId: string;
  orgDeviceId: string;
  vendor?: string | null;
  model?: string | null;
  firmware?: string | null;
  protocol?: string | null;
  deviceCode: string;
  deviceName?: string | null;
  unit?: string | null;
};

export type AnalyteResolveOk = {
  kind: "resolved";
  analyteCode: string;
  unitFactor: number | null;
  unitOffset: number | null;
  decimals: number | null;
  source: "tenant" | "platform";
  aliasId: string | null;
};

export type AnalyteResolveIgnored = { kind: "ignored" };
export type AnalyteResolveUnrecognized = { kind: "unrecognized" };

export type AnalyteResolveResult = AnalyteResolveOk | AnalyteResolveIgnored | AnalyteResolveUnrecognized;

const IDENTITY_COLLISION_CODES = new Set(["PCT"]);

export function normalizeDeviceObxName(name: string | null | undefined): string | null {
  if (!name) return null;
  let s = name.trim().replace(/\s+/g, " ");
  s = s.replace(/\(.*?\)\s*$/u, "").trim();
  s = s.replace(/µ/g, "μ");
  return s.toLowerCase();
}

function inFirmwareRange(
  firmware: string | null | undefined,
  from: string | null,
  to: string | null,
): boolean {
  if (!from && !to) return true;
  const fw = (firmware ?? "").trim();
  if (!fw) return true;
  if (from && fw < from) return false;
  if (to && fw > to) return false;
  return true;
}

export async function resolveAnalyteCode(input: AnalyteResolveInput): Promise<AnalyteResolveResult> {
  const code = input.deviceCode.trim();
  const nameNorm = normalizeDeviceObxName(input.deviceName);

  const tenantMap = await prisma.lisCodeMap.findFirst({
    where: {
      organizationId: input.organizationId,
      deviceId: input.orgDeviceId,
      deviceCode: code,
      state: { not: "REJECTED" },
    },
    select: {
      analyteCode: true,
      unitFactor: true,
      unitOffset: true,
      decimals: true,
      aliasId: true,
    },
  });
  if (tenantMap) {
    return {
      kind: "resolved",
      analyteCode: tenantMap.analyteCode,
      unitFactor: tenantMap.unitFactor != null ? Number(tenantMap.unitFactor) : null,
      unitOffset: tenantMap.unitOffset != null ? Number(tenantMap.unitOffset) : null,
      decimals: tenantMap.decimals,
      source: "tenant",
      aliasId: tenantMap.aliasId,
    };
  }

  const vendor = (input.vendor ?? "").trim();
  const model = (input.model ?? "").trim();
  const protocol = (input.protocol ?? "").trim();
  if (vendor && model && protocol) {
    const aliases = await prisma.instrumentAnalyteAlias.findMany({
      where: {
        vendor,
        model,
        protocol,
        OR: [
          { deviceCode: code, keyKind: "code" },
          ...(nameNorm ? [{ deviceNameNorm: nameNorm, keyKind: "name" }] : []),
          ...(nameNorm
            ? [{ deviceCode: code, deviceNameNorm: nameNorm, keyKind: "code+name" }]
            : []),
        ],
        status: { in: ["ACTIVE", "PROPOSED"] },
      },
    });
    const match = aliases.find((a) => inFirmwareRange(input.firmware, a.firmwareFrom, a.firmwareTo));
    if (match) {
      if (match.analyteCode === "__IGNORE__") return { kind: "ignored" };
      return {
        kind: "resolved",
        analyteCode: match.analyteCode,
        unitFactor: match.unitFactor != null ? Number(match.unitFactor) : null,
        unitOffset: match.unitOffset != null ? Number(match.unitOffset) : null,
        decimals: null,
        source: "platform",
        aliasId: match.id,
      };
    }
  }

  const dict = await prisma.analyteDictionary.findUnique({
    where: { code },
    select: { code: true, decimals: true, status: true },
  });
  if (dict && dict.status !== "DEPRECATED" && !IDENTITY_COLLISION_CODES.has(code)) {
    return {
      kind: "resolved",
      analyteCode: code,
      unitFactor: null,
      unitOffset: null,
      decimals: dict.decimals,
      source: "platform",
      aliasId: null,
    };
  }

  return { kind: "unrecognized" };
}

/** Test helper: synchronous resolution using in-memory alias rows (unit tests). */
export function resolveAnalyteCodeWithAliases(
  input: AnalyteResolveInput,
  aliases: Array<{
    vendor: string;
    model: string;
    protocol: string;
    keyKind: string;
    deviceCode?: string | null;
    deviceNameNorm?: string | null;
    analyteCode: string;
    unitFactor?: number | null;
    unitOffset?: number | null;
    status?: string;
  }>,
  tenant?: { analyteCode: string; unitFactor?: number | null; unitOffset?: number | null; decimals?: number | null } | null,
): AnalyteResolveResult {
  if (tenant) {
    return {
      kind: "resolved",
      analyteCode: tenant.analyteCode,
      unitFactor: tenant.unitFactor ?? null,
      unitOffset: tenant.unitOffset ?? null,
      decimals: tenant.decimals ?? null,
      source: "tenant",
      aliasId: null,
    };
  }
  const code = input.deviceCode.trim();
  const nameNorm = normalizeDeviceObxName(input.deviceName);
  const vendor = (input.vendor ?? "").trim();
  const model = (input.model ?? "").trim();
  const protocol = (input.protocol ?? "").trim();
  for (const a of aliases) {
    if (a.vendor !== vendor || a.model !== model || a.protocol !== protocol) continue;
    if (a.status === "REJECTED") continue;
    const kind = a.keyKind;
    const codeMatch = kind === "code" || kind === "code+name" ? a.deviceCode === code : true;
    const nameMatch =
      kind === "name" || kind === "code+name" ? a.deviceNameNorm === nameNorm : true;
    if (kind === "code" && !codeMatch) continue;
    if (kind === "name" && !nameMatch) continue;
    if (kind === "code+name" && !(codeMatch && nameMatch)) continue;
    if (a.analyteCode === "__IGNORE__") return { kind: "ignored" };
    return {
      kind: "resolved",
      analyteCode: a.analyteCode,
      unitFactor: a.unitFactor ?? null,
      unitOffset: a.unitOffset ?? null,
      decimals: null,
      source: "platform",
      aliasId: null,
    };
  }
  if (code === "PCT") {
    const pct = aliases.find((a) => a.deviceCode === "PCT");
    if (pct) {
      return {
        kind: "resolved",
        analyteCode: pct.analyteCode,
        unitFactor: pct.unitFactor ?? null,
        unitOffset: pct.unitOffset ?? null,
        decimals: null,
        source: "platform",
        aliasId: null,
      };
    }
  }
  return { kind: "unrecognized" };
}