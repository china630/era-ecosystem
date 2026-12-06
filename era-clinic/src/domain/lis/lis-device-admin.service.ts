import { prisma } from "@/lib/prisma";
import { recordClinicAudit } from "@/lib/satellite-audit";
import type { LisSendMode } from "@prisma/client";

const IPV4_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const PORT_RE = /^(.+):(\d{1,5})$/;

export type DeviceRuntimeConfig = {
  transport?: string;
  addr?: string;
  allow?: string[];
  ack?: string;
  encoding?: string;
  framer?: string;
  sendMode?: LisSendMode;
};

function validateRuntimeConfig(cfg: DeviceRuntimeConfig): string | null {
  if (cfg.addr) {
    const m = PORT_RE.exec(cfg.addr.trim());
    if (!m) return "invalid_addr";
    const port = Number(m[2]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return "invalid_port";
  }
  if (cfg.allow) {
    for (const a of cfg.allow) {
      if (a.includes("/")) continue; // CIDR ok loosely
      if (!IPV4_RE.test(a) && a !== "localhost") return "invalid_allow";
    }
  }
  if (cfg.transport && !["tcp-server", "udp-server", "tcp-client", "udp-client"].includes(cfg.transport)) {
    return "invalid_transport";
  }
  return null;
}

type DeviceWithConfig = {
  id: string;
  name: string;
  active: boolean;
  sendMode: LisSendMode;
  profileStatus: string;
  config: string | null;
  updatedAt: Date;
  codeMaps?: unknown;
};

export async function listDevicesForConnector(
  organizationId: string,
  connectorId: string,
): Promise<DeviceWithConfig[]> {
  // `config` column is create-only (migration 20261202160000); cast until prisma generate on deploy image.
  const rows = await prisma.lisDevice.findMany({
    where: { organizationId, connectorId },
    orderBy: { name: "asc" },
    include: { codeMaps: true },
  });
  return rows.map((d) => ({
    ...d,
    config: (d as { config?: string | null }).config ?? null,
  }));
}

export async function updateLisDeviceRuntime(
  organizationId: string,
  deviceId: string,
  actorUserId: string,
  input: {
    name?: string;
    sendMode?: LisSendMode;
    active?: boolean;
    resultReleaseMode?: string;
    config?: DeviceRuntimeConfig;
  },
) {
  const device = await prisma.lisDevice.findFirst({
    where: { id: deviceId, organizationId },
  });
  if (!device) throw new Error("Device not found");
  const deviceConfig = (device as { config?: string | null }).config ?? null;

  if (input.config) {
    const err = validateRuntimeConfig(input.config);
    if (err) throw new Error(err);
  }

  // Unique port+transport per connector when addr/transport present.
  if (input.config?.addr || input.config?.transport) {
    const nextCfg: DeviceRuntimeConfig = {
      ...(deviceConfig ? (JSON.parse(deviceConfig) as DeviceRuntimeConfig) : {}),
      ...input.config,
    };
    if (nextCfg.addr && nextCfg.transport) {
      const siblings = await prisma.lisDevice.findMany({
        where: { organizationId, connectorId: device.connectorId, id: { not: deviceId }, active: true },
        select: { id: true, name: true, config: true },
      });
      for (const s of siblings) {
        if (!s.config) continue;
        try {
          const c = JSON.parse(s.config) as DeviceRuntimeConfig;
          if (c.addr === nextCfg.addr && c.transport === nextCfg.transport) {
            throw new Error(`port_conflict:${s.name}`);
          }
        } catch (e) {
          if (e instanceof Error && e.message.startsWith("port_conflict")) throw e;
        }
      }
    }
  }

  const data: {
    name?: string;
    sendMode?: LisSendMode;
    active?: boolean;
    resultReleaseMode?: string;
    config?: string;
    profileVersion?: number;
  } = {};
  if (input.name != null) data.name = input.name.trim().slice(0, 80);
  if (input.sendMode != null) data.sendMode = input.sendMode;
  if (input.active != null) data.active = input.active;
  if (input.resultReleaseMode != null) {
    const mode = input.resultReleaseMode.trim().toLowerCase();
    if (mode !== "confirm" && mode !== "auto") throw new Error("invalid_result_release_mode");
    data.resultReleaseMode = mode;
  }
  if (input.config != null) {
    const merged = {
      ...(deviceConfig ? (JSON.parse(deviceConfig) as DeviceRuntimeConfig) : {}),
      ...input.config,
    };
    data.config = JSON.stringify(merged);
    data.profileVersion = device.profileVersion + 1;
  }

  const updated = await prisma.lisDevice.update({
    where: { id: deviceId },
    data: data as Parameters<typeof prisma.lisDevice.update>[0]["data"],
  });
  await recordClinicAudit({ userId: actorUserId }, "LisDevice", deviceId, "update_runtime", {
    fields: Object.keys(input),
  });
  return {
    ...updated,
    config: (updated as { config?: string | null }).config ?? data.config ?? null,
  };
}

export type CodeMapInput = {
  deviceCode: string;
  analyteCode: string;
  serviceCode?: string | null;
  unitFactor?: number | null;
  unitOffset?: number | null;
  orderable?: boolean;
};

/** Replace all code maps for a device (admin SoR). */
export async function replaceLisDeviceCodeMaps(
  organizationId: string,
  deviceId: string,
  actorUserId: string,
  rows: CodeMapInput[],
) {
  const device = await prisma.lisDevice.findFirst({
    where: { id: deviceId, organizationId },
    select: { id: true, profileVersion: true },
  });
  if (!device) throw new Error("Device not found");

  const cleaned = rows
    .map((r) => ({
      deviceCode: String(r.deviceCode || "").trim(),
      analyteCode: String(r.analyteCode || "").trim(),
      serviceCode: r.serviceCode?.trim() || null,
      unitFactor: r.unitFactor ?? null,
      unitOffset: r.unitOffset ?? null,
      orderable: r.orderable !== false,
    }))
    .filter((r) => r.deviceCode && r.analyteCode);

  const seen = new Set<string>();
  for (const r of cleaned) {
    const key = r.deviceCode.toLowerCase();
    if (seen.has(key)) throw new Error(`duplicate_device_code:${r.deviceCode}`);
    seen.add(key);
  }

  await prisma.$transaction(async (tx) => {
    await tx.lisCodeMap.deleteMany({ where: { deviceId, organizationId } });
    if (cleaned.length) {
      await tx.lisCodeMap.createMany({
        data: cleaned.map((r) => ({
          organizationId,
          deviceId,
          deviceCode: r.deviceCode,
          analyteCode: r.analyteCode,
          serviceCode: r.serviceCode,
          unitFactor: r.unitFactor,
          unitOffset: r.unitOffset,
          orderable: r.orderable,
        })),
      });
    }
    await tx.lisDevice.update({
      where: { id: deviceId },
      data: { profileVersion: device.profileVersion + 1 },
    });
  });

  await recordClinicAudit({ userId: actorUserId }, "LisDevice", deviceId, "replace_code_maps", {
    count: cleaned.length,
  });

  const { rematchUnrecognizedAfterCodeMaps } = await import(
    "@/domain/lab/lab-device-results.service"
  );
  await rematchUnrecognizedAfterCodeMaps(organizationId, deviceId, cleaned);

  return prisma.lisCodeMap.findMany({
    where: { deviceId, organizationId },
    orderBy: { deviceCode: "asc" },
  });
}

export type ApplyStatus = "applied" | "pending" | "error";

export function resolveDeviceApplyStatus(
  deviceId: string,
  currentEtag: string,
  heartbeat: { configVersion?: string; devices?: Array<{ id: string; state?: string }> } | null,
): ApplyStatus {
  if (!heartbeat) return "pending";
  const snap = (heartbeat.devices || []).find((d) => d.id === deviceId);
  const state = (snap?.state || "").toLowerCase();
  if (state === "error" || state === "stopped") return "error";
  if (!heartbeat.configVersion || heartbeat.configVersion !== currentEtag) return "pending";
  if (!snap) return "pending";
  return "applied";
}

/** Import local connector listeners as LisDevice rows (when connector has none). */
export async function importDevicesFromListeners(
  organizationId: string,
  connectorId: string,
  actorUserId: string,
  listeners: Array<{
    name: string;
    device?: string;
    transport?: string;
    addr?: string;
    allow?: string[];
    ack?: string;
    encoding?: string;
    framer?: string;
    sendMode?: LisSendMode;
  }>,
) {
  const connector = await prisma.lisConnector.findFirst({
    where: { id: connectorId, organizationId },
    include: { _count: { select: { devices: true } } },
  });
  if (!connector) throw new Error("Connector not found");
  if (connector._count.devices > 0) throw new Error("devices_already_exist");

  const created = [];
  for (const l of listeners) {
    const cfg: DeviceRuntimeConfig = {
      transport: l.transport,
      addr: l.addr,
      allow: l.allow,
      ack: l.ack,
      encoding: l.encoding,
      framer: l.framer,
      sendMode: l.sendMode,
    };
    const err = validateRuntimeConfig(cfg);
    if (err) throw new Error(`${l.name}:${err}`);
    const device = await prisma.lisDevice.create({
      data: {
        organizationId,
        connectorId,
        name: l.name.slice(0, 80) || "Device",
        profileJson: JSON.stringify({
          driver: l.device || "other",
          importedFrom: "capture.yaml",
        }),
        profileVersion: 1,
        sendMode: l.sendMode ?? "TECH_REVIEW",
        profileStatus: "UNVERIFIED",
        config: JSON.stringify(cfg),
        active: true,
      } as Parameters<typeof prisma.lisDevice.create>[0]["data"],
    });
    created.push(device);
    await recordClinicAudit({ userId: actorUserId }, "LisDevice", device.id, "import_listener", {
      name: l.name,
    });
  }
  return { created: created.length, devices: created.map((d) => ({ id: d.id, name: d.name })) };
}
