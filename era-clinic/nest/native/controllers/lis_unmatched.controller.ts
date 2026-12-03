import { Body, Controller, Get, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { lisUnmatchedSyncRequestSchema } from "@era/contracts";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  listLisUnmatchedItems,
  summarizeLisUnmatched,
  syncLisUnmatchedItems,
} from "@/domain/lis/lis-unmatched.service";
import { getDefaultTenant } from "@/domain/settings/settings.service";
import { prisma } from "@/lib/prisma";
import type { LisUnmatchedItemStatus } from "@prisma/client";
import { toLisHttpException } from "@/domain/lis/lis-http-error";
import { z } from "zod";

const syncBodySchema = lisUnmatchedSyncRequestSchema.extend({
  connectorId: z.string().optional(),
});

@Controller()
export class LisUnmatchedController {
  @UseGuards(ClinicApiGuard)
  @Post("api/lis/unmatched/sync")
  @HttpCode(200)
  async sync(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_WRITE);
      if (denied) return clinicBody(denied);
      const parsed = syncBodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);

      let connectorId = parsed.data.connectorId;
      if (!connectorId && parsed.data.installId) {
        const row = await prisma.lisConnector.findFirst({
          where: { organizationId: session.organizationId, installId: parsed.data.installId },
          select: { id: true },
        });
        connectorId = row?.id;
      }
      if (!connectorId) throw new HttpException({ error: "connectorId required" }, 400);

      try {
        return await syncLisUnmatchedItems(session.organizationId, connectorId, parsed.data);
      } catch (e) {
        throw toLisHttpException(e, "unmatched sync failed");
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/lis/unmatched/items")
  @HttpCode(200)
  async items(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_UNMATCHED_OVERVIEW);
      if (denied) return clinicBody(denied);
      const statusRaw = String(httpReq.query.status ?? "OPEN").toUpperCase();
      const status: LisUnmatchedItemStatus =
        statusRaw === "CLOSED" || statusRaw === "ARCHIVED" ? statusRaw : "OPEN";
      const limit = Number(httpReq.query.limit ?? 50);
      const includeEventsRaw = httpReq.query.includeEvents;
      const includeEvents =
        includeEventsRaw === "0" || includeEventsRaw === "false"
          ? false
          : includeEventsRaw === undefined ||
              includeEventsRaw === "1" ||
              includeEventsRaw === "true";
      const items = await listLisUnmatchedItems(session.organizationId, {
        status,
        limit: Number.isFinite(limit) ? limit : 50,
        includeEvents,
      });
      return { items };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/lis/unmatched/summary")
  @HttpCode(200)
  async summary(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_UNMATCHED_OVERVIEW);
      if (denied) return clinicBody(denied);
      const tenant = await getDefaultTenant();
      return summarizeLisUnmatched(session.organizationId, tenant.lisUnmatchedHighlightHours);
    });
  }
}