/** Stage1 F5 — ticket payment lines (before close). */
import { Controller, Delete, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { sessionActorName } from "@/lib/session";
import { recordFbAudit } from "@/lib/satellite-audit";
import { requestOrganizationId } from "@/lib/request-organization";
import { ensureClientOp } from "@/lib/client-op";
import {
  changeClosedCheckTender,
  createPayment,
  deletePayment,
  ManagerPinError,
  TicketPaymentRouteError,
  refundTicketPayment,
  transferPaidTicketToRoom,
} from "@/lib/services/ticket-payments.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const paymentSchema = z
  .object({
    method: z.string().min(1).max(64),
    amount: z.number().positive().optional(),
    cashTendered: z.number().nonnegative().optional(),
    kitBankDeviceId: z.string().min(1).max(64).optional(),
    terminalLabel: z.string().max(128).optional(),
    bankTerminalId: z.string().min(1).max(64).optional(),
    rrn: z.string().max(64).optional(),
    authCode: z.string().max(64).optional(),
    tid: z.string().max(64).optional(),
    mid: z.string().max(64).optional(),
    limitHolderId: z.string().min(1).max(64).optional(),
    roomReservationId: z.string().min(1).max(64).optional(),
    tipAzn: z.number().nonnegative().optional(),
    clientOpId: z.string().min(1).max(64).optional(),
  })
  .strict();

const changeTenderSchema = z.object({
  managerPin: z.string().min(4).max(8),
  clientOpId: z.string().min(1).max(64).optional(),
  payments: z.array(paymentSchema).min(1),
});

const transferRoomSchema = z.object({
  managerPin: z.string().min(4).max(8),
  roomReservationId: z.string().min(1).optional(),
  roomNumberLabel: z.string().max(64).optional(),
  signatureUrl: z.string().url().max(2048).optional(),
  clientOpId: z.string().min(1).max(64).optional(),
});

const refundSchema = z.object({
  managerPin: z.string().min(4).max(8),
  amount: z.number().positive().optional(),
  refundMethod: z.string().min(1).max(64).optional(),
  linkedPaymentId: z.string().min(1).max(64).optional(),
  clientOpId: z.string().min(1).max(64).optional(),
});

function routeError(httpRes: Response, err: unknown) {
  if (err instanceof TicketPaymentRouteError) {
    return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
  }
  if (err instanceof ManagerPinError) {
    return sendJson(httpRes, { error: err.message, code: err.code }, 401);
  }
  if (err && typeof err === "object" && "status" in err && "message" in err) {
    const e = err as { status?: number; message: string; code?: string };
    return sendJson(
      httpRes,
      { error: e.message, code: e.code },
      typeof e.status === "number" ? e.status : 400,
    );
  }
  throw err;
}

@Controller()
export class TicketsIdPaymentsController {
  @Post("api/tickets/:id/payments")
  @HttpCode(200)
  async postPayment(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.TICKETS_PAY);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const { id } = httpReq.params;
        const body = paymentSchema.parse(httpReq.body);
        const organizationId = requestOrganizationId();

        const { duplicate, body: payload } = await ensureClientOp(
          organizationId,
          body.clientOpId,
          `POST /api/tickets/${id}/payments`,
          async () => {
            const payment = await createPayment(id, {
              method: body.method,
              amount: body.amount,
              cashTendered: body.cashTendered,
              kitBankDeviceId: body.kitBankDeviceId ?? body.bankTerminalId,
              terminalLabel: body.terminalLabel,
              rrn: body.rrn,
              authCode: body.authCode,
              tid: body.tid,
              mid: body.mid,
              limitHolderId: body.limitHolderId,
              roomReservationId: body.roomReservationId,
              tipAzn: body.tipAzn,
              createdBy: sessionActorName(session),
              clientOpId: body.clientOpId,
            });
            await recordFbAudit(
              {
                userId: session?.sub,
                request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
              },
              "TicketPayment",
              payment.id,
              "CREATE",
              { ticketId: id, method: payment.method, amountAzn: Number(payment.amountAzn) },
            );
            return { payment, duplicate: false as const };
          },
        );

        return sendJson(httpRes, { ...payload, duplicate }, duplicate ? 200 : 201);
      });
    } catch (err) {
      try {
        return routeError(httpRes, err);
      } catch {
        await sendRouteError(httpRes, err);
      }
    }
  }

  @Delete("api/tickets/:id/payments/:pid")
  @HttpCode(200)
  async deletePaymentLine(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.TICKETS_PAY);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const { id, pid } = httpReq.params;
        await deletePayment(id, pid);
        await recordFbAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          "TicketPayment",
          pid,
          "DELETE",
          { ticketId: id },
        );
        return sendJson(httpRes, { ok: true, ticketId: id, paymentId: pid });
      });
    } catch (err) {
      try {
        return routeError(httpRes, err);
      } catch {
        await sendRouteError(httpRes, err);
      }
    }
  }

  @Post("api/tickets/:id/payments/change-tender")
  @HttpCode(200)
  async changeTender(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.CLOSED_CHECK_TENDER_CHANGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const { id } = httpReq.params;
        const body = changeTenderSchema.parse(httpReq.body);
        const result = await changeClosedCheckTender(id, body);
        await recordFbAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          "Ticket",
          id,
          "CHANGE_TENDER",
          { payments: body.payments.length },
        );
        return sendJson(httpRes, result);
      });
    } catch (err) {
      try {
        return routeError(httpRes, err);
      } catch {
        await sendRouteError(httpRes, err);
      }
    }
  }

  @Post("api/tickets/:id/payments/:pid/refund")
  @HttpCode(200)
  async refundPayment(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const { id, pid } = httpReq.params;
        const body = refundSchema.parse(httpReq.body);
        const original = await prisma.ticketPayment.findFirst({ where: { id: pid, ticketId: id } });
        const method = (body.refundMethod ?? original?.method ?? "CASH").toUpperCase();
        const needsCard = method === "CARD";
        const allowed =
          session &&
          (needsCard
            ? sessionHasFnbPermission(session, PERMISSIONS.CARD_REFUND)
            : sessionHasFnbPermission(session, PERMISSIONS.PAYMENT_OVERRIDE));
        if (!allowed) {
          return sendJson(httpRes, { error: "Forbidden: insufficient permissions", code: "FNB_NO_REFUND" }, 403);
        }
        const row = await refundTicketPayment(id, pid, body);
        await recordFbAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          "TicketPayment",
          row.id,
          "REFUND",
          { ticketId: id, linkedPaymentId: pid, amountAzn: Number(row.amountAzn) },
        );
        return sendJson(httpRes, { payment: row });
      });
    } catch (err) {
      try {
        return routeError(httpRes, err);
      } catch {
        await sendRouteError(httpRes, err);
      }
    }
  }

  @Post("api/tickets/:id/transfer-to-room")
  @HttpCode(200)
  async transferToRoom(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.TRANSFER_PAID_TO_ROOM);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const { id } = httpReq.params;
        const body = transferRoomSchema.parse(httpReq.body);
        const result = await transferPaidTicketToRoom(id, {
          managerPin: body.managerPin,
          roomReservationId: body.roomReservationId,
          roomNumberLabel: body.roomNumberLabel,
          signatureUrl: body.signatureUrl,
        });
        await recordFbAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          "Ticket",
          id,
          "TRANSFER_PAID_TO_ROOM",
          { roomReservationId: body.roomReservationId, roomNumberLabel: body.roomNumberLabel },
        );
        return sendJson(httpRes, result);
      });
    } catch (err) {
      try {
        return routeError(httpRes, err);
      } catch {
        await sendRouteError(httpRes, err);
      }
    }
  }
}