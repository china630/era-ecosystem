/** Manager fiscal ticket queue (F8). */
import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { TicketFiscalStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const WATCH_STATUSES: TicketFiscalStatus[] = [
  TicketFiscalStatus.PENDING,
  TicketFiscalStatus.NOT_CONFIGURED,
  TicketFiscalStatus.FAILED,
  TicketFiscalStatus.SKIPPED_PARENT,
  TicketFiscalStatus.DELEGATED_HOTEL,
];

@Controller()
export class AdminFiscalStatusController {
  @Get("api/admin/fiscal-status")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.SCREEN_SALES);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const url = new URL(
          new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString(),
        );
        const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 200);
        const tickets = await prisma.ticket.findMany({
          where: {
            organizationId,
            fiscalStatus: { in: WATCH_STATUSES },
          },
          select: {
            id: true,
            fiscalStatus: true,
            fiscalRoute: true,
            fiscalReceiptId: true,
            fiscalReceiptNo: true,
            fiscalError: true,
            closedAt: true,
            totalAzn: true,
            table: { select: { code: true } },
            outlet: { select: { code: true, name: true } },
          },
          orderBy: { closedAt: "desc" },
          take: limit,
        });
        return sendJson(httpRes, {
          statuses: WATCH_STATUSES,
          tickets: tickets.map((t) => ({
            id: t.id,
            fiscalStatus: t.fiscalStatus,
            fiscalRoute: t.fiscalRoute,
            fiscalReceiptId: t.fiscalReceiptId,
            fiscalReceiptNo: t.fiscalReceiptNo,
            fiscalError: t.fiscalError,
            closedAt: t.closedAt?.toISOString() ?? null,
            totalAzn: Number(t.totalAzn),
            tableCode: t.table?.code ?? null,
            outletCode: t.outlet.code,
            outletName: t.outlet.name,
          })),
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}