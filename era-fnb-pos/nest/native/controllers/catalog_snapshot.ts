/** Catalog snapshot for IndexedDB offline cache (Stage1 F10). */
import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { prisma } from "@/lib/prisma";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { getFnbSettingsBundle } from "@/lib/fnb-settings";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class CatalogSnapshotController {
  @Get("api/catalog/snapshot")
  @HttpCode(200)
  async get(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_FLOOR,
          PERMISSIONS.SCREEN_ORDERS,
          PERMISSIONS.TICKETS_LINES,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const [categories, tables, reasons, settings] = await Promise.all([
          prisma.menuCategory.findMany({
            where: { organizationId },
            include: {
              items: {
                where: { active: true },
                include: {
                  portions: { where: { active: true }, orderBy: { sortOrder: "asc" } },
                  modifierGroups: {
                    include: {
                      group: {
                        include: {
                          modifiers: {
                            where: { active: true },
                            orderBy: { sortOrder: "asc" },
                          },
                        },
                      },
                    },
                    orderBy: { sortOrder: "asc" },
                  },
                },
                orderBy: { name: "asc" },
              },
            },
            orderBy: { sortOrder: "asc" },
          }),
          prisma.posTable.findMany({
            where: { organizationId },
            orderBy: { code: "asc" },
          }),
          prisma.lineOpReason.findMany({
            where: { organizationId, active: true },
            orderBy: { sortOrder: "asc" },
          }),
          getFnbSettingsBundle({ org: organizationId }),
        ]);
        const version = `c${categories.length}-t${tables.length}-r${reasons.length}`;
        return sendJson(httpRes, {
          version,
          fetchedAt: new Date().toISOString(),
          categories,
          tables,
          reasons,
          settings,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
