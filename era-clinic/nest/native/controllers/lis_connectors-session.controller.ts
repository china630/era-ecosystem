import { Body, Controller, Get, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import {
  lisCodeMapUpsertBodySchema,
  lisConnectorRegisterRequestSchema,
} from "@era/contracts";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { clinicBody, withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION, type ClinicPermission } from "@/lib/auth/clinic-permissions";
import { sessionHasAnyClinicPermission } from "@/lib/auth/clinic-permission-check";
import {
  getLisConnectorMe,
  listLisLabs,
  registerLisConnector,
  upsertLisCodeMap,
} from "@/domain/lis/lis-connector-register.service";
import { toLisHttpException } from "@/domain/lis/lis-http-error";

const meQuerySchema = z.object({ installId: z.string().trim().min(8).max(128) });

/**
 * Staff-session endpoints used by the ERA Lab Connector desktop app (v0.3.1).
 * Deliberately NOT `lis.connector.admin`: a lab tech can register their own PC and read the
 * lab list; approval/rejection stays in `/api/admin/lis-connectors/*`.
 */
@Controller()
export class LisConnectorsSessionController {
  @UseGuards(ClinicApiGuard)
  @Post("api/lis/connectors/register")
  @HttpCode(200)
  async register(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS);
      if (denied) return clinicBody(denied);
      const parsed = lisConnectorRegisterRequestSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        return await registerLisConnector({
          organizationId: session.organizationId,
          userId: session.sub,
          installId: parsed.data.installId,
          machineFingerprint: parsed.data.machineFingerprint,
          hostname: parsed.data.hostname,
          appVersion: parsed.data.appVersion,
        });
      } catch (e) {
        throw toLisHttpException(e, "register failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/lis/connectors/me")
  @HttpCode(200)
  async me(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS);
      if (denied) return clinicBody(denied);
      const parsed = meQuerySchema.safeParse({
        installId: typeof httpReq.query?.installId === "string" ? httpReq.query.installId : undefined,
      });
      if (!parsed.success) throw new HttpException({ error: "installId required" }, 400);
      try {
        return await getLisConnectorMe({
          organizationId: session.organizationId,
          installId: parsed.data.installId,
        });
      } catch (e) {
        throw toLisHttpException(e, "lookup failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/lis/labs")
  @HttpCode(200)
  async labs(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const allowed: ClinicPermission[] = [
        CLINIC_PERMISSION.LIS_RESULTS_REVIEW,
        CLINIC_PERMISSION.API_LAB_ORDERS,
      ];
      if (!sessionHasAnyClinicPermission(session, allowed)) {
        throw new HttpException({ error: "Forbidden" }, 403);
      }
      return { labs: await listLisLabs(session.organizationId) };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/lis/code-maps")
  @HttpCode(200)
  async upsertCodeMap(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const allowed: ClinicPermission[] = [
        CLINIC_PERMISSION.API_LAB_ORDERS_WRITE,
        CLINIC_PERMISSION.LIS_RESULTS_REVIEW,
      ];
      if (!sessionHasAnyClinicPermission(session, allowed)) {
        throw new HttpException({ error: "Forbidden" }, 403);
      }
      const parsed = lisCodeMapUpsertBodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        return await upsertLisCodeMap({
          organizationId: session.organizationId,
          actorUserId: session.sub,
          ...parsed.data,
        });
      } catch (e) {
        throw toLisHttpException(e, "code map upsert failed");
      }
    });
  }
}
