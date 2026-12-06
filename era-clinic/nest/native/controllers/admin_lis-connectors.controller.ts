import { Body, Controller, Get, HttpCode, HttpException, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { isPlatformSuperAdminUser } from "@/lib/auth/platform-super-admin";
import {
  createLisConnectorPending,
  listInboundHeld,
  listLisConnectors,
  revokeLisConnector,
} from "@/domain/lis/lis-connector-admin.service";
import { reissueLisConnectorPairingCode } from "@/domain/lis/lis-pairing.service";
import { approveLisConnector, rejectLisConnector } from "@/domain/lis/lis-connector-register.service";
import { toLisHttpException } from "@/domain/lis/lis-http-error";
import {
  lisConnectorApproveBodySchema,
  lisConnectorRejectBodySchema,
  lisConnectorRevokeBodySchema,
} from "@era/contracts";
import {
  importDevicesFromListeners,
  listDevicesForConnector,
  replaceLisDeviceCodeMaps,
  resolveDeviceApplyStatus,
  updateLisDeviceRuntime,
  type ApplyStatus,
} from "@/domain/lis/lis-device-admin.service";
import { buildConnectorConfig } from "@/domain/lis/lis-connector-config.service";
import {
  listReleases,
  patchConnectorUpdatePrefs,
  publishRelease,
  revokeRelease,
  setSystemConfig,
} from "@/domain/lis/lis-update.service";
import { prisma } from "@/lib/prisma";

const createSchema = z.object({ name: z.string().min(2).max(80) });
const sendModeSchema = z.enum(["AUTO_SEND", "TECH_REVIEW", "CAPTURE_ONLY", "AUTO_PUBLISH"]);
const codeMapRowSchema = z.object({
  deviceCode: z.string().min(1).max(64),
  analyteCode: z.string().min(1).max(64),
  serviceCode: z.string().max(64).nullable().optional(),
  unitFactor: z.number().finite().nullable().optional(),
  unitOffset: z.number().finite().nullable().optional(),
  orderable: z.boolean().optional(),
});
const devicePatchSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  sendMode: sendModeSchema.optional(),
  active: z.boolean().optional(),
  resultReleaseMode: z.enum(["confirm", "auto"]).optional(),
  config: z
    .object({
      transport: z.string().optional(),
      addr: z.string().optional(),
      allow: z.array(z.string()).optional(),
      ack: z.string().optional(),
      encoding: z.string().optional(),
      framer: z.string().optional(),
      sendMode: sendModeSchema.optional(),
    })
    .optional(),
  codeMaps: z.array(codeMapRowSchema).max(500).optional(),
});
const importSchema = z.object({
  listeners: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        device: z.string().optional(),
        transport: z.string().optional(),
        addr: z.string().optional(),
        allow: z.array(z.string()).optional(),
        ack: z.string().optional(),
        encoding: z.string().optional(),
        framer: z.string().optional(),
        sendMode: sendModeSchema.optional(),
      }),
    )
    .min(1)
    .max(40),
});

@Controller()
export class AdminLisConnectorsController {
  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-connectors")
  @HttpCode(200)
  async list(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const connectors = await listLisConnectors(session.organizationId);
      const held = await listInboundHeld(session.organizationId);
      return { connectors, heldQueue: held };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connectors")
  @HttpCode(200)
  async create(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const parsed = createSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      return createLisConnectorPending({
        organizationId: session.organizationId,
        name: parsed.data.name,
        createdByUserId: session.sub,
      });
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connectors/:id/revoke")
  @HttpCode(200)
  async revoke(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const { id } = httpReq.params;
      const parsed = lisConnectorRevokeBodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        await revokeLisConnector(session.organizationId, id, session.sub, parsed.data.reason);
      } catch (e) {
        throw toLisHttpException(e, "revoke failed");
      }
      return { ok: true };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connectors/:id/approve")
  @HttpCode(200)
  async approve(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const deniedApprove = await requireClinicPermission(
        session,
        CLINIC_PERMISSION.LIS_CONNECTOR_APPROVE,
      );
      const deniedAdmin = deniedApprove
        ? await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN)
        : null;
      if (deniedAdmin) return deniedAdmin;
      const parsed = lisConnectorApproveBodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        // Never returns a token: the registering desktop claims it once via GET /api/lis/connectors/me.
        const out = await approveLisConnector(
          session.organizationId,
          httpReq.params.id,
          session.sub,
          parsed.data,
        );
        return { ok: true, ...out };
      } catch (e) {
        throw toLisHttpException(e, "approve failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connectors/:id/reject")
  @HttpCode(200)
  async reject(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const deniedApprove = await requireClinicPermission(
        session,
        CLINIC_PERMISSION.LIS_CONNECTOR_APPROVE,
      );
      const deniedAdmin = deniedApprove
        ? await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN)
        : null;
      if (deniedAdmin) return deniedAdmin;
      const parsed = lisConnectorRejectBodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        const out = await rejectLisConnector(
          session.organizationId,
          httpReq.params.id,
          session.sub,
          parsed.data.reason,
        );
        return { ok: true, ...out };
      } catch (e) {
        throw toLisHttpException(e, "reject failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connectors/:id/pairing-code")
  @HttpCode(200)
  async reissuePairing(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const { id } = httpReq.params;
      try {
        return await reissueLisConnectorPairingCode(session.organizationId, id, session.sub);
      } catch (e) {
        throw toLisHttpException(e, "reissue failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-connectors/:id/devices")
  @HttpCode(200)
  async listDevices(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const { id } = httpReq.params;
      const devices = await listDevicesForConnector(session.organizationId, id);
      const connector = await prisma.lisConnector.findFirst({
        where: { id, organizationId: session.organizationId },
      });
      const heartbeat = parseHeartbeat(
        (connector as { lastHeartbeatJson?: string | null } | null)?.lastHeartbeatJson ?? null,
      );
      let etag = "";
      try {
        etag = (await buildConnectorConfig(session.organizationId, id)).etag;
      } catch {
        etag = "";
      }
      return {
        devices: devices.map((d) => {
          const codeMaps = Array.isArray(d.codeMaps)
            ? (d.codeMaps as Array<{
                id: string;
                deviceCode: string;
                analyteCode: string;
                serviceCode: string | null;
                unitFactor: unknown;
                unitOffset: unknown;
                orderable: boolean;
              }>).map((m) => ({
                id: m.id,
                deviceCode: m.deviceCode,
                analyteCode: m.analyteCode,
                serviceCode: m.serviceCode,
                unitFactor: m.unitFactor != null ? Number(m.unitFactor) : null,
                unitOffset: m.unitOffset != null ? Number(m.unitOffset) : null,
                orderable: m.orderable,
              }))
            : [];
          const applyStatus: ApplyStatus = resolveDeviceApplyStatus(d.id, etag, heartbeat);
          const runtime = (heartbeat?.devices || []).find((x) => x.id === d.id);
          return {
            id: d.id,
            name: d.name,
            active: d.active,
            sendMode: d.sendMode,
            resultReleaseMode: (d as { resultReleaseMode?: string }).resultReleaseMode ?? "confirm",
            profileStatus: d.profileStatus,
            config: d.config ? safeJson(d.config) : null,
            updatedAt: d.updatedAt,
            codeMaps,
            applyStatus,
            runtimeState: runtime?.state ?? null,
            appliedConfigVersion: heartbeat?.configVersion ?? null,
            currentConfigVersion: etag || null,
          };
        }),
      };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Patch("api/admin/lis-connectors/devices/:deviceId")
  @HttpCode(200)
  async patchDevice(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const { deviceId } = httpReq.params;
      const parsed = devicePatchSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        const { codeMaps, ...runtime } = parsed.data;
        const hasRuntime =
          runtime.name != null ||
          runtime.sendMode != null ||
          runtime.active != null ||
          runtime.resultReleaseMode != null ||
          runtime.config != null;
        let updated: { id: string; config: string | null } | null = null;
        if (hasRuntime) {
          updated = await updateLisDeviceRuntime(
            session.organizationId,
            deviceId,
            session.sub,
            runtime,
          );
        }
        let maps = undefined;
        if (codeMaps) {
          maps = await replaceLisDeviceCodeMaps(
            session.organizationId,
            deviceId,
            session.sub,
            codeMaps,
          );
        }
        if (!hasRuntime && !codeMaps) {
          throw new HttpException({ error: "empty_patch" }, 400);
        }
        return {
          ok: true,
          id: updated?.id ?? deviceId,
          config: updated?.config ? safeJson(updated.config) : null,
          codeMaps: maps,
        };
      } catch (e) {
        throw toLisHttpException(e, "update failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connectors/:id/import-devices")
  @HttpCode(200)
  async importDevices(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const { id } = httpReq.params;
      const parsed = importSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        return await importDevicesFromListeners(
          session.organizationId,
          id,
          session.sub,
          parsed.data.listeners,
        );
      } catch (e) {
        throw toLisHttpException(e, "import failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Patch("api/admin/lis-connectors/:id/update-prefs")
  @HttpCode(200)
  async updatePrefs(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const parsed = z
        .object({
          pinnedVersion: z.string().max(64).nullable().optional(),
          updateChannel: z.enum(["stable", "beta"]).optional(),
        })
        .safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        const row = await patchConnectorUpdatePrefs(
          session.organizationId,
          httpReq.params.id,
          session.sub,
          parsed.data,
        );
        return {
          ok: true,
          id: row.id,
          pinnedVersion: (row as { pinnedVersion?: string | null }).pinnedVersion ?? null,
          updateChannel: (row as { updateChannel?: string }).updateChannel ?? "stable",
        };
      } catch (e) {
        throw toLisHttpException(e, "update failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-connector-releases")
  @HttpCode(200)
  async listUpdateReleases(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!isPlatformSuperAdminUser({ email: session.email, login: session.login })) {
        throw new HttpException({ error: "Forbidden" }, 403);
      }
      const releases = await listReleases();
      return {
        releases: releases.map((r) => ({
          id: r.id,
          version: r.version,
          channel: r.channel,
          sha256: r.sha256,
          sizeBytes: r.sizeBytes,
          mandatory: r.mandatory,
          publishedAt: r.publishedAt,
          revokedAt: r.revokedAt,
          notes: safeJson(r.releaseNotes) ?? {},
        })),
      };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connector-releases")
  @HttpCode(200)
  async publishUpdateRelease(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!isPlatformSuperAdminUser({ email: session.email, login: session.login })) {
        throw new HttpException({ error: "Forbidden" }, 403);
      }
      const parsed = z
        .object({
          version: z.string().min(1).max(64),
          channel: z.enum(["stable", "beta"]).default("stable"),
          sha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
          size: z.number().int().positive().optional(),
          signature: z.string().min(1).optional(),
          downloadKey: z.string().min(1).max(256).optional(),
          notes: z
            .object({ az: z.string().default(""), ru: z.string().default(""), en: z.string().default("") })
            .default({ az: "", ru: "", en: "" }),
          minVersion: z.string().optional(),
          mandatory: z.boolean().default(false),
          publish: z.boolean().default(true),
          /** Base64 of the Windows exe (SA publish). */
          fileBase64: z.string().min(1).optional(),
          storageDir: z.string().min(1).optional(),
          privateKeyPem: z.string().min(1).optional(),
        })
        .safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        if (parsed.data.storageDir) {
          await setSystemConfig("lis_update.storage_dir", parsed.data.storageDir, session.sub);
        }
        if (parsed.data.privateKeyPem) {
          await setSystemConfig(
            "lis_update.ed25519_private_key_pem",
            parsed.data.privateKeyPem,
            session.sub,
          );
        }
        const buf = parsed.data.fileBase64
          ? Buffer.from(parsed.data.fileBase64, "base64")
          : undefined;
        const sha =
          parsed.data.sha256 ||
          (buf ? createHash("sha256").update(buf).digest("hex") : "");
        if (!sha) throw new Error("sha256_required");
        const size = parsed.data.size || buf?.length || 0;
        if (!size) throw new Error("size_required");
        const downloadKey =
          parsed.data.downloadKey ||
          `era-lab-connector-${parsed.data.version}-${parsed.data.channel}.exe`;
        const row = await publishRelease(session.sub, {
          version: parsed.data.version,
          channel: parsed.data.channel,
          sha256: sha,
          size,
          signature: parsed.data.signature,
          downloadKey,
          notes: parsed.data.notes,
          minVersion: parsed.data.minVersion,
          mandatory: parsed.data.mandatory,
          publish: parsed.data.publish,
          fileBuffer: buf,
        });
        return { ok: true, id: row.id, version: row.version, channel: row.channel };
      } catch (e) {
        throw toLisHttpException(e, "publish failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connector-releases/:id/revoke")
  @HttpCode(200)
  async revokeUpdateRelease(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!isPlatformSuperAdminUser({ email: session.email, login: session.login })) {
        throw new HttpException({ error: "Forbidden" }, 403);
      }
      await revokeRelease(session.sub, httpReq.params.id);
      return { ok: true };
    });
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function parseHeartbeat(raw: string | null): {
  configVersion?: string;
  devices?: Array<{ id: string; state?: string }>;
} | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as {
      configVersion?: string;
      devices?: Array<{ id: string; state?: string }>;
    };
  } catch {
    return null;
  }
}