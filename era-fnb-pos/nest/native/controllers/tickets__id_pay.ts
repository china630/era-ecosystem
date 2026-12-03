/** Lifted from nest/generated/tickets__id_pay.ts. Domain body unchanged. */
import { Controller, Get, Post, Put, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { runPlatformCommerceHooks } from "@era/satellite-kit";
import { requestOrganizationId } from "@/lib/request-organization";
import { findTicketForPay } from "@/lib/ticket-pay.service";
import { findActiveFnbLimitHolder } from "@/lib/limit-holder.service";
import { daySeqMap } from "@/lib/ticket-helpers";
import { trySendPlatformNotification } from "@/lib/platform-notify";
import { payBlockedReason, resolveTicketSettlement } from "@/lib/billing-router";
import { sessionActorName } from "@/lib/session";
import { denyUnlessPermission } from "@/lib/auth/require";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requireOpenShift } from "@/lib/open-shift";
import { outletToPrintOverlay, resolveFnbPrintContacts } from "@/lib/org-print-contacts";
import { recordFbAudit } from "@/lib/satellite-audit";
import { enterFnbStaff, fnbNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithFnbTenant, runWithStaffTenantIfPresent, sendBytes, sendJson, sendRouteError } from "../../bridge";

type PayTicket = NonNullable<Awaited<ReturnType<typeof findTicketForPay>>>;
type PayTicketLine = PayTicket["lines"][number];

const paySchema = z.object({
  method: z.string().min(1).max(64),
  amount: z.number().positive().optional(),
  cashTendered: z.number().nonnegative().optional(),
  delivery: z.boolean().optional(),
  customHostname: z.string().max(253).optional(),
  fiscalDeviceId: z.string().min(1).max(64).optional(),
  bankTerminalId: z.string().min(1).max(64).optional(),
  limitHolderId: z.string().min(1).max(64).optional(),
});


@Controller()
export class TicketsIdPayController {
  @Post("api/tickets/:id/pay")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      const web = await runWithFnbTenant(session, async () => {
              

  
  const denied = denyUnlessPermission(session, PERMISSIONS.TICKETS_PAY);
  if (denied) {
    if (denied.status === 401) return sendJson(httpRes, denied.body, denied.status);
    return new Response(
      JSON.stringify({
        error: "Forbidden: insufficient permissions",
        code: "FNB_WAITER_NO_PAY",
      }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    );
  }

  const { id } = httpReq.params;
  const body = paySchema.parse(httpReq.body);
  const { assertFnbPaymentMethodAllowed } = await import('@/lib/org-payment-methods');
  const hallTender = body.method === "LIMIT" || body.method === "IKRAM";
  if (!hallTender) assertFnbPaymentMethodAllowed(body.method);

  const ticket = await findTicketForPay(id);
  if (!ticket) {
    return sendJson(httpRes, { error: "Ticket not found" }, 404);
  }
  if (!["OPEN", "HELD"].includes(ticket.status)) {
    return sendJson(httpRes, 
      { error: "Ticket is not open for payment" }, 400);
  }

  const organizationId = requestOrganizationId();
  if (body.method === "LIMIT" && (!session || !sessionHasFnbPermission(session, PERMISSIONS.TICKETS_LIMIT))) {
    return sendJson(httpRes, { error: "Limit tender is not granted", code: "FNB_NO_LIMIT" }, 403);
  }
  if (body.method === "IKRAM" && (!session || !sessionHasFnbPermission(session, PERMISSIONS.TICKETS_IKRAM))) {
    return sendJson(httpRes, { error: "Compliment tender is not granted", code: "FNB_NO_IKRAM" }, 403);
  }
  if (hallTender && !ticket.outlet.hallMode) {
    return sendJson(httpRes, { error: "Hall tenders require hall mode on the outlet" }, 409);
  }
  const liveLines = ticket.lines.filter((l: PayTicketLine) => l.kitchenStatus !== "VOID");
  const due = Number(ticket.totalAzn);
  const amount = body.method === "IKRAM" ? 0 : (body.amount ?? due);
  let cashTendered: number | null = null;
  let changeAzn: number | null = null;
  if (body.method === "CASH") {
    cashTendered = body.cashTendered ?? due;
    if (cashTendered + 0.001 < due) {
      return sendJson(httpRes, { error: "Cash tendered is less than the check" }, 400);
    }
    changeAzn = Math.round((cashTendered - due) * 100) / 100;
  }
  if (liveLines.length === 0 || (body.method !== "IKRAM" && amount <= 0)) {
    return sendJson(httpRes, { error: "Nothing to pay" }, 400);
  }
  let limitBalanceAfter: number | null = null;
  let limitHolderName: string | null = null;
  if (body.method === "LIMIT") {
    if (!body.limitHolderId) {
      return sendJson(httpRes, { error: "Limit holder is required" }, 400);
    }
    const holder = await findActiveFnbLimitHolder(organizationId, body.limitHolderId);
    if (!holder) return sendJson(httpRes, { error: "Limit holder not found" }, 404);
    limitHolderName = holder.displayName;
    const ceiling = Number(holder.ceilingAzn);
    const used = Number(holder.usedAzn);
    if (used + due > ceiling + 0.001) {
      return sendJson(httpRes, 
        { error: "Limit ceiling exceeded", availableAzn: Math.round((ceiling - used) * 100) / 100 }, 409);
    }
    limitBalanceAfter = Math.round((ceiling - used - due) * 100) / 100;
  }
  const openShift = await requireOpenShift(ticket.outletId);

  const settlement = await resolveTicketSettlement(ticket);
  const payBlock = payBlockedReason(settlement);
  if (payBlock) {
    return sendJson(httpRes, { error: payBlock }, 400);
  }

  const { createPayment, closeTicket } = await import("@/lib/services/ticket-payments.service");

  await createPayment(id, {
    method: body.method,
    amount,
    cashTendered,
    kitBankDeviceId: body.bankTerminalId,
    limitHolderId: body.limitHolderId,
    createdBy: sessionActorName(session),
  });

  const closed = await closeTicket(id, {
    closedByName: sessionActorName(session),
  });

  const fiscal = {
    receiptId: closed.fiscalReceiptId,
    qrPayload: closed.fiscalQr,
    driver: closed.fiscalStatus === "DONE" ? "kit" : null,
    skipped: closed.fiscalStatus !== "DONE",
    skipReason: closed.fiscalStatus,
  };

  let payUrl: string | undefined;
  if (organizationId) {
    const hooks = await runPlatformCommerceHooks({
      organizationId,
      portal: { entityType: "fb_ticket", entityId: ticket.id },
      payment: {
        amountAzn: amount,
        sourceEntityType: "fb_ticket",
        sourceEntityId: ticket.id,
        description: `Ticket ${ticket.id}`,
      },
      ...(body.delivery
        ? {
            delivery: {
              sourceEntityType: "fb_ticket",
              sourceEntityId: ticket.id,
              externalRef: ticket.id,
            },
          }
        : {}),
      loyalty: {
        code: `FB-TICKET-${ticket.id.slice(0, 8)}`,
        name: "FB ticket promotion",
        discountValue: 5,
        metadata: { ticketId: ticket.id },
      },
      ...(body.customHostname?.trim()
        ? {
            domain: {
              hostname: body.customHostname.trim(),
              metadata: { ticketId: ticket.id },
            },
          }
        : {}),
      ...(ticket.tableId
        ? {
            bookingSlot: {
              resourceKey: `fb-table-${ticket.tableId}`,
              resourceName: ticket.table?.name ?? `Table ${ticket.tableId}`,
              startsAt: new Date().toISOString(),
              endsAt: new Date(Date.now() + 7200_000).toISOString(),
              capacity: 1,
              metadata: { ticketId: ticket.id },
            },
          }
        : {}),
    });
    payUrl = hooks.payUrl;
  }

  const { getFnbSetting } = await import("@/lib/fnb-settings");
  const notifyRecipient = (
    await getFnbSetting("notify.recipient", {
      org: organizationId,
      outlet: ticket.outletId,
    })
  ).trim();
  await trySendPlatformNotification({
    templateKey: "fb.ticket.paid",
    channel: "EMAIL",
    messageClass: "TRANSACTIONAL",
    recipient: notifyRecipient || ticket.id,
    sourceEntityType: "fb_ticket",
    sourceEntityId: ticket.id,
    body: `Ticket paid ${amount.toFixed(2)} AZN (${body.method})${payUrl ? ` — ${payUrl}` : ""}`,
    payload: { method: body.method, amount, payUrl, receiptId: fiscal.receiptId },
  });

  const printChrome = resolveFnbPrintContacts(
    outletToPrintOverlay(ticket.outlet),
  );

  await recordFbAudit(
    { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    "Ticket",
    id,
    "PAY",
    {
      method: body.method,
      amount,
      cashTendered,
      changeAzn,
      settlement,
      shiftId: openShift.id,
      fiscalReceiptId: fiscal.receiptId ?? null,
      skippedFiscal: Boolean(fiscal.skipped),
    },
  );

  return sendJson(httpRes, 
    {
      ticketId: id,
      method: body.method,
      amount,
      cashTendered,
      changeAzn,
      status: "PAID",
      fiscal: {
        receiptId: fiscal.receiptId,
        qrPayload: fiscal.qrPayload,
        driver: fiscal.driver,
      },
      /** Org profile + outlet overlay for guest check / KKM stub header. */
      printChrome,
      slip: {
        copies: 2,
        kind: body.method,
        ticketId: id,
        dayNo: (await daySeqMap(ticket.organizationId)).get(id) ?? null,
        outletName: ticket.outlet.name,
        table: ticket.table?.name ?? ticket.table?.code ?? null,
        guestName: ticket.guestName,
        room: ticket.roomNumberLabel,
        waiter: ticket.waiterLabel,
        at: new Date().toISOString(),
        total: body.method === "IKRAM" ? 0 : Number(ticket.totalAzn),
        discountAzn:
          body.method === "IKRAM"
            ? 0
            : Math.max(
                0,
                Math.round(
                  (liveLines.reduce((sum, line) => sum + line.qty * Number(line.unitPriceAzn), 0) -
                    Number(ticket.totalAzn)) *
                    100,
                ) / 100,
              ),
        limitBalanceAfter,
        holderName: limitHolderName,
        lines: liveLines.map((line) => ({
          name: line.description,
          qty: line.qty,
          amount: Math.round(line.qty * Number(line.unitPriceAzn) * 100) / 100,
        })),
      },
    },
    201,
  );
  
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
