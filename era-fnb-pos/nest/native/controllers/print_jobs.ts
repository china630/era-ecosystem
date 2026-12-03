/** PrintJob queue list / retry / mark (Stage1 F9 — browser print, not ESC/POS). */
import { Controller, Get, Post, Patch, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class PrintJobsController {
  @Get("api/print-jobs")
  @HttpCode(200)
  async list(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
          PERMISSIONS.TICKETS_LINES,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const status = typeof httpReq.query?.status === "string" ? httpReq.query.status : undefined;
        const type = typeof httpReq.query?.type === "string" ? httpReq.query.type : undefined;
        const jobs = await prisma.printJob.findMany({
          where: {
            organizationId,
            ...(status ? { status: status as "QUEUED" | "PRINTED" | "FAILED" } : {}),
            ...(type ? { type } : {}),
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        });
        return sendJson(httpRes, { jobs });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/print-jobs/:id")
  @HttpCode(200)
  async patch(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = z
          .object({ status: z.enum(["QUEUED", "PRINTED", "FAILED"]) })
          .parse(httpReq.body ?? {});
        const organizationId = requestOrganizationId();
        const existing = await prisma.printJob.findFirst({
          where: { id: httpReq.params.id, organizationId },
        });
        if (!existing) return sendJson(httpRes, { error: "Not found" }, 404);
        const job = await prisma.printJob.update({
          where: { id: existing.id },
          data: { status: body.status },
        });
        return sendJson(httpRes, { job });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/print-jobs/:id/retry")
  @HttpCode(200)
  async retry(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const existing = await prisma.printJob.findFirst({
          where: { id: httpReq.params.id, organizationId },
        });
        if (!existing) return sendJson(httpRes, { error: "Not found" }, 404);
        const job = await prisma.printJob.update({
          where: { id: existing.id },
          data: { status: "QUEUED", lastError: null, attempts: existing.attempts + 1 },
        });
        return sendJson(httpRes, { job });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
