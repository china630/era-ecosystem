import {
  TicketFiscalStatus,
  TicketPaymentEntryMode,
  TicketPaymentMethod,
  TicketPaymentStatus,
  type Prisma,
  type Ticket,
  type TicketLine,
  type TicketPayment,
} from "@prisma/client";
import {
  FISCAL_ERROR,
  FiscalError,
  isFiscalSkipped,
  resolveOperatingMode,
  resolveSettlementPolicy,
  saleForSatelliteRouted,
  shouldDeferWalkInToHub,
  isFiscalPaymentMethod,
  refundForSatelliteRouted,
  voidForSatelliteRouted,
} from "@era/satellite-kit";
import type { Tender } from "@era/fiscal";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  resolveFiscalRouteWithSettlement,
  type FiscalRoute,
} from "@/lib/fiscal-route";
import { findOpenPosShiftDevices, takeLimitHolderCredit } from "@/lib/ticket-pay.service";
import { findActiveFnbLimitHolder } from "@/lib/limit-holder.service";
import { releaseTableForTicket, daySeqMap, isUuid } from "@/lib/ticket-helpers";
import { requireOpenShift } from "@/lib/open-shift";
import { getFnbSetting } from "@/lib/fnb-settings";
import { pinMatches } from "@/lib/labor-pin";
import { assertFnbPaymentMethodAllowed } from "@/lib/org-payment-methods";
import { assertFbRevenueChannel, dispatchFbSaleCompleted } from "@/lib/fb-finance-events";
import { dispatchStockConsumptionIfEnabled } from "@/lib/stock-consumption";
import { SATELLITE_FB_SALE_COMPLETED } from "@era/contracts";
import { postClosedTicketToHotelFolio } from "@/lib/services/ticket-folio-charge.service";
import {
  ManagerPinError,
  TicketPaymentRouteError,
} from "@/lib/services/ticket-payment-route-error";

export { ManagerPinError, TicketPaymentRouteError } from "@/lib/services/ticket-payment-route-error";

const PAYABLE_STATUSES = new Set(["OPEN", "HELD"]);

type TicketWithLines = Ticket & {
  lines: TicketLine[];
  outlet: { id: string; code: string; name: string; hallMode: boolean };
  table: { id: string; name: string | null; code: string | null } | null;
  payments: TicketPayment[];
};

export type CreatePaymentInput = {
  method: string;
  amount?: number;
  cashTendered?: number;
  kitBankDeviceId?: string;
  terminalLabel?: string;
  rrn?: string;
  authCode?: string;
  tid?: string;
  mid?: string;
  limitHolderId?: string;
  roomReservationId?: string;
  tipAzn?: number;
  createdBy?: string | null;
  clientOpId?: string;
};

export type CloseTicketInput = {
  print?: boolean;
  closedByName?: string | null;
};

export type CloseTicketResult = {
  ticketId: string;
  status: "CLOSED";
  fiscalRoute: FiscalRoute;
  fiscalStatus: TicketFiscalStatus;
  fiscalReceiptId: string | null;
  fiscalReceiptNo: string | null;
  fiscalQr: string | null;
  duplicateFiscal?: boolean;
};

export async function loadTicketForPayments(ticketId: string): Promise<TicketWithLines | null> {
  return prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      lines: true,
      outlet: true,
      table: true,
      payments: { where: { status: TicketPaymentStatus.APPROVED } },
    },
  }) as Promise<TicketWithLines | null>;
}

function approvedTotalAzn(payments: TicketPayment[]): number {
  return Math.round(
    payments
      .filter((p) => p.status === TicketPaymentStatus.APPROVED)
      .reduce((sum, p) => sum + Number(p.amountAzn), 0) * 100,
  ) / 100;
}

function liveActiveLines(lines: TicketLine[]): TicketLine[] {
  return lines.filter((l) => l.kitchenStatus !== "VOID");
}

async function resolveRouteForTicket(ticket: TicketBillingMinimal) {
  const orgId = requestOrganizationId();
  const [mode, policy] = await Promise.all([
    resolveOperatingMode(orgId),
    resolveSettlementPolicy(orgId),
  ]);
  return resolveFiscalRouteWithSettlement(
    ticket,
    mode,
    policy
      ? {
          settlementHub: policy.settlementHub,
          deferWalkInToHub: shouldDeferWalkInToHub(policy),
        }
      : null,
  );
}

type TicketBillingMinimal = {
  roomChargeReservationId?: string | null;
  serviceChannel?: string | null;
};

function mapPaymentMethod(method: string): TicketPaymentMethod {
  const upper = method.trim().toUpperCase();
  const values = Object.values(TicketPaymentMethod) as string[];
  if (!values.includes(upper)) {
    throw new TicketPaymentRouteError(`Unknown payment method: ${method}`, 400, "INVALID_METHOD");
  }
  return upper as TicketPaymentMethod;
}

function stripForbiddenCardFields(body: CreatePaymentInput): CreatePaymentInput {
  const clone = { ...body };
  for (const key of ["last4", "cardLast4", "pan", "cvv"] as const) {
    if (key in (body as Record<string, unknown>)) {
      throw new TicketPaymentRouteError("Card numbers are not stored", 400, "CARD_PAN_FORBIDDEN");
    }
  }
  return clone;
}

async function validateRrn(rrn: string | undefined, outletId: string): Promise<void> {
  if (!rrn?.trim()) return;
  const pattern = await getFnbSetting("card.rrnPattern", {
    org: requestOrganizationId(),
    outlet: outletId,
  });
  try {
    const re = new RegExp(pattern);
    if (!re.test(rrn.trim())) {
      throw new TicketPaymentRouteError("RRN format invalid", 400, "RRN_INVALID");
    }
  } catch (err) {
    if (err instanceof TicketPaymentRouteError) throw err;
    throw new TicketPaymentRouteError("RRN pattern misconfigured", 500, "RRN_PATTERN");
  }
}

export async function verifyManagerPin(
  organizationId: string,
  managerPin: string | undefined,
): Promise<{ staffCode: string; fullName: string }> {
  const pin = managerPin?.trim();
  if (!pin) throw new ManagerPinError("MANAGER_PIN_REQUIRED");
  const managers = await prisma.staffRoster.findMany({
    where: { organizationId, active: true, pinRole: "MANAGER" },
  });
  for (const row of managers) {
    if (pinMatches(row.pinHash, pin)) {
      return { staffCode: row.staffCode, fullName: row.fullName };
    }
  }
  throw new ManagerPinError("INVALID_MANAGER_PIN");
}

export async function createPayment(
  ticketId: string,
  raw: CreatePaymentInput,
): Promise<TicketPayment> {
  const body = stripForbiddenCardFields(raw);
  const ticket = await loadTicketForPayments(ticketId);
  if (!ticket) {
    throw new TicketPaymentRouteError("Ticket not found", 404, "NOT_FOUND");
  }
  if (!PAYABLE_STATUSES.has(ticket.status)) {
    throw new TicketPaymentRouteError("Ticket is not open for payment", 400, "TICKET_CLOSED");
  }

  const { route } = await resolveRouteForTicket(ticket);
  if (route === "VIA_HOTEL_HUB") {
    throw new TicketPaymentRouteError(
      "Walk-in: send to reception for payment",
      400,
      "HUB_NO_POS_PAY",
    );
  }

  await requireOpenShift(ticket.outletId);

  const method = mapPaymentMethod(body.method);
  const hallTender = method === TicketPaymentMethod.LIMIT || method === TicketPaymentMethod.IKRAM;
  if (hallTender && !ticket.outlet.hallMode) {
    throw new TicketPaymentRouteError("Hall tenders require hall mode", 409, "HALL_MODE");
  }
  if (!hallTender) {
    assertFnbPaymentMethodAllowed(method);
  }

  const due = Number(ticket.totalAzn);
  const existingApproved = approvedTotalAzn(ticket.payments);
  const remainder = Math.round((due - existingApproved) * 100) / 100;
  const amount =
    method === TicketPaymentMethod.IKRAM
      ? 0
      : Math.round((body.amount ?? (remainder > 0 ? remainder : due)) * 100) / 100;

  const liveLines = liveActiveLines(ticket.lines);
  if (liveLines.length === 0 || (method !== TicketPaymentMethod.IKRAM && amount <= 0)) {
    throw new TicketPaymentRouteError("Nothing to pay", 400, "NOTHING_TO_PAY");
  }

  if (method === TicketPaymentMethod.CASH && body.cashTendered !== undefined) {
    if (body.cashTendered + 0.001 < amount) {
      throw new TicketPaymentRouteError("Cash tendered is less than payment", 400, "CASH_SHORT");
    }
  }

  if (method === TicketPaymentMethod.LIMIT) {
    if (!body.limitHolderId) {
      throw new TicketPaymentRouteError("Limit holder is required", 400, "LIMIT_HOLDER");
    }
    const organizationId = requestOrganizationId();
    const holder = await findActiveFnbLimitHolder(organizationId, body.limitHolderId);
    if (!holder) {
      throw new TicketPaymentRouteError("Limit holder not found", 404, "LIMIT_NOT_FOUND");
    }
    const ceiling = Number(holder.ceilingAzn);
    const used = Number(holder.usedAzn);
    if (used + amount > ceiling + 0.001) {
      throw new TicketPaymentRouteError("Limit ceiling exceeded", 409, "LIMIT_EXCEEDED");
    }
  }

  const organizationId = requestOrganizationId();
  const bankRefEnabled = await getFnbSetting("payments.bankRefFieldsEnabled", {
    org: organizationId,
    outlet: ticket.outletId,
  });

  let entryMode: TicketPaymentEntryMode = TicketPaymentEntryMode.NONE;
  let rrn: string | null = null;
  let authCode: string | null = null;
  let tid: string | null = body.tid?.trim() || null;
  let mid: string | null = body.mid?.trim() || null;
  let kitBankDeviceId: string | null = body.kitBankDeviceId?.trim() || null;
  let terminalLabel: string | null = body.terminalLabel?.trim() || null;

  if (method === TicketPaymentMethod.CARD) {
    entryMode = TicketPaymentEntryMode.EXTERNAL;
    if (bankRefEnabled) {
      rrn = body.rrn?.trim() || null;
      authCode = body.authCode?.trim() || null;
      await validateRrn(rrn ?? undefined, ticket.outletId);
    }
  }

  if (method === TicketPaymentMethod.LIMIT && body.limitHolderId) {
    const taken = await takeLimitHolderCredit({
      limitHolderId: body.limitHolderId,
      organizationId,
      due: amount,
    });
    if (taken.count !== 1) {
      throw new TicketPaymentRouteError("Limit ceiling exceeded", 409, "LIMIT_EXCEEDED");
    }
  }

  const payment = await prisma.ticketPayment.create({
    data: {
      organizationId,
      ticketId: ticket.id,
      method,
      amount,
      amountAzn: amount,
      tipAzn: body.tipAzn ?? 0,
      status: TicketPaymentStatus.APPROVED,
      entryMode,
      kitBankDeviceId,
      terminalLabel,
      tid,
      mid,
      rrn,
      authCode,
      limitHolderId: body.limitHolderId ?? null,
      roomReservationId: body.roomReservationId ?? null,
      createdBy: body.createdBy ?? null,
      clientOpId: body.clientOpId?.trim() || null,
    },
  });

  if (method === TicketPaymentMethod.CASH && body.cashTendered !== undefined) {
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        cashTenderedAzn: body.cashTendered,
        changeAzn: Math.round((body.cashTendered - amount) * 100) / 100,
      },
    });
  }

  return payment;
}

export async function deletePayment(ticketId: string, paymentId: string): Promise<void> {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new TicketPaymentRouteError("Ticket not found", 404, "NOT_FOUND");
  }
  if (!PAYABLE_STATUSES.has(ticket.status)) {
    throw new TicketPaymentRouteError("Cannot remove payment after close", 400, "TICKET_CLOSED");
  }
  const payment = await prisma.ticketPayment.findFirst({
    where: { id: paymentId, ticketId, status: TicketPaymentStatus.APPROVED },
  });
  if (!payment) {
    throw new TicketPaymentRouteError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  }
  await prisma.ticketPayment.update({
    where: { id: paymentId },
    data: { status: TicketPaymentStatus.CANCELLED },
  });
}

function paymentToTender(payment: TicketPayment): Tender | null {
  const amount = Number(payment.amountAzn);
  if (amount <= 0) return null;
  const method = payment.method;
  if (method === TicketPaymentMethod.CARD) {
    const external: Tender["external"] = {};
    if (payment.rrn?.trim()) external.rrn = payment.rrn.trim();
    if (payment.authCode?.trim()) external.authCode = payment.authCode.trim();
    if (payment.terminalLabel?.trim()) external.terminalLabel = payment.terminalLabel.trim();
    if (payment.tid?.trim()) external.tid = payment.tid.trim();
    if (payment.mid?.trim()) external.mid = payment.mid.trim();
    return {
      method: "CARD",
      amount,
      entryMode: "EXTERNAL",
      external: Object.keys(external).length > 0 ? external : {},
    };
  }
  if (method === TicketPaymentMethod.CASH) {
    return { method: "CASH", amount };
  }
  return null;
}

function fiscalTendersFromPayments(payments: TicketPayment[]): Tender[] {
  return payments
    .map(paymentToTender)
    .filter((t): t is Tender => t !== null);
}

export type FiscalClosePlan =
  | { kind: "none"; fiscalStatus: TicketFiscalStatus }
  | { kind: "fiscal"; fiscalStatus: TicketFiscalStatus; tenders: Tender[] }
  | { kind: "skipped_parent"; fiscalStatus: "SKIPPED_PARENT" };

export function planFiscalClose(
  route: FiscalRoute,
  payments: TicketPayment[],
  settlementIsFolio: boolean,
): FiscalClosePlan {
  if (route === "HOTEL_FOLIO" || settlementIsFolio) {
    return { kind: "none", fiscalStatus: TicketFiscalStatus.NOT_REQUIRED };
  }
  if (route === "SKIPPED_PARENT") {
    return { kind: "skipped_parent", fiscalStatus: TicketFiscalStatus.SKIPPED_PARENT };
  }
  if (route === "VIA_HOTEL_HUB") {
    return { kind: "none", fiscalStatus: TicketFiscalStatus.DELEGATED_HOTEL };
  }
  const tenders = fiscalTendersFromPayments(payments);
  if (tenders.length === 0) {
    return { kind: "none", fiscalStatus: TicketFiscalStatus.NOT_REQUIRED };
  }
  return { kind: "fiscal", fiscalStatus: TicketFiscalStatus.PENDING, tenders };
}

export async function executeDirectFiscalSale(params: {
  ticket: TicketWithLines;
  tenders: Tender[];
  organizationId: string;
}): Promise<{
  fiscalStatus: TicketFiscalStatus;
  fiscalReceiptId: string | null;
  fiscalReceiptNo: string | null;
  fiscalQr: string | null;
  fiscalError: string | null;
}> {
  const activeLines = liveActiveLines(params.ticket.lines);
  const openShift = await findOpenPosShiftDevices(params.ticket.outletId);

  try {
    const outcome = await saleForSatelliteRouted({
      documentRef: params.ticket.id,
      organizationId: params.organizationId,
      outletCode: params.ticket.outlet.code,
      shiftFiscalDeviceId: openShift?.fiscalDeviceId ?? undefined,
      shiftBankTerminalId: openShift?.bankTerminalId ?? undefined,
      fiscalDeviceId: openShift?.fiscalDeviceId ?? undefined,
      lines: activeLines.map((l) => ({
        sku: l.menuItemId ?? undefined,
        name: l.description || l.menuItemId || "Item",
        qty: Number(l.qty),
        unitPrice: Number(l.unitPriceAzn),
      })),
      tenders: params.tenders,
    });

    if (isFiscalSkipped(outcome)) {
      return {
        fiscalStatus: TicketFiscalStatus.NOT_CONFIGURED,
        fiscalReceiptId: null,
        fiscalReceiptNo: null,
        fiscalQr: null,
        fiscalError: outcome.reason,
      };
    }

    return {
      fiscalStatus: TicketFiscalStatus.DONE,
      fiscalReceiptId: outcome.receiptId ?? null,
      fiscalReceiptNo: outcome.receiptId ?? null,
      fiscalQr: outcome.qrPayload ?? null,
      fiscalError: null,
    };
  } catch (err) {
    if (err instanceof FiscalError) {
      if (
        err.code === FISCAL_ERROR.LIVE_DEVICE_REQUIRED ||
        err.code === FISCAL_ERROR.DEVICE_SELECTION_REQUIRED ||
        err.code === FISCAL_ERROR.DEVICE_NOT_FOUND
      ) {
        return {
          fiscalStatus: TicketFiscalStatus.NOT_CONFIGURED,
          fiscalReceiptId: null,
          fiscalReceiptNo: null,
          fiscalQr: null,
          fiscalError: err.code,
        };
      }
      return {
        fiscalStatus: TicketFiscalStatus.FAILED,
        fiscalReceiptId: null,
        fiscalReceiptNo: null,
        fiscalQr: null,
        fiscalError: err.message,
      };
    }
    return {
      fiscalStatus: TicketFiscalStatus.PENDING,
      fiscalReceiptId: null,
      fiscalReceiptNo: null,
      fiscalQr: null,
      fiscalError: err instanceof Error ? err.message : "fiscal_error",
    };
  }
}

export async function closeTicket(
  ticketId: string,
  input: CloseTicketInput = {},
): Promise<CloseTicketResult> {
  const ticket = await loadTicketForPayments(ticketId);
  if (!ticket) {
    throw new TicketPaymentRouteError("Ticket not found", 404, "NOT_FOUND");
  }
  if (!PAYABLE_STATUSES.has(ticket.status)) {
    throw new TicketPaymentRouteError("Ticket already closed", 400, "ALREADY_CLOSED");
  }

  const { route, settlement } = await resolveRouteForTicket(ticket);
  if (route === "VIA_HOTEL_HUB") {
    throw new TicketPaymentRouteError(
      "Walk-in: send to reception for payment",
      400,
      "HUB_NO_POS_CLOSE",
    );
  }

  const organizationId = requestOrganizationId();
  const openShift = await requireOpenShift(ticket.outletId);
  const approved = await prisma.ticketPayment.findMany({
    where: { ticketId, status: TicketPaymentStatus.APPROVED },
  });
  const paid = approvedTotalAzn(approved);
  const due = Number(ticket.totalAzn);

  if (paid + 0.001 < due) {
    throw new TicketPaymentRouteError(
      `Approved payments (${paid}) are less than total (${due})`,
      400,
      "UNDERPAID",
    );
  }

  const plan = planFiscalClose(route, approved, settlement === "HOTEL_FOLIO");
  let fiscalStatus = plan.fiscalStatus;
  let fiscalReceiptId: string | null = null;
  let fiscalReceiptNo: string | null = null;
  let fiscalQr: string | null = null;
  let fiscalError: string | null = null;

  if (plan.kind === "fiscal" && route === "DIRECT") {
    if (settlement === "LOCAL_CASHIER") {
      await assertFbRevenueChannel(SATELLITE_FB_SALE_COMPLETED);
    }
    const fiscalResult = await executeDirectFiscalSale({
      ticket,
      tenders: plan.tenders,
      organizationId,
    });
    fiscalStatus = fiscalResult.fiscalStatus;
    fiscalReceiptId = fiscalResult.fiscalReceiptId;
    fiscalReceiptNo = fiscalResult.fiscalReceiptNo;
    fiscalQr = fiscalResult.fiscalQr;
    fiscalError = fiscalResult.fiscalError;

    if (fiscalStatus === TicketFiscalStatus.DONE && fiscalReceiptId) {
      const cardPayments = approved.filter((p) => p.method === TicketPaymentMethod.CARD);
      if (cardPayments.length > 0) {
        await prisma.ticketPayment.updateMany({
          where: { id: { in: cardPayments.map((p) => p.id) } },
          data: { fiscalReceiptId },
        });
      }
    }
  }

  const closedAt = new Date();
  const primaryMethod =
    approved.length === 1
      ? approved[0]!.method
      : approved.length > 1
        ? "MIXED"
        : ticket.paymentMethod;

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      status: "CLOSED",
      closedAt,
      shiftId: openShift.id,
      closedByName: input.closedByName ?? null,
      fiscalRoute: route,
      fiscalStatus,
      fiscalReceiptId,
      fiscalReceiptNo,
      fiscalQr,
      fiscalError,
      paymentMethod: String(primaryMethod),
      tenderRoute: String(primaryMethod),
      cardTerminalLabel:
        approved.find((p) => p.method === TicketPaymentMethod.CARD)?.kitBankDeviceId ??
        ticket.cardTerminalLabel,
    },
  });

  await releaseTableForTicket(ticketId, ticket.tableId);

  if (route === "DIRECT" && settlement === "LOCAL_CASHIER") {
    const fiscalMethods = approved.filter((p) => isFiscalPaymentMethod(p.method));
    for (const p of fiscalMethods) {
      void dispatchStockConsumptionIfEnabled(ticketId, p.method, Number(p.amountAzn)).catch(
        () => undefined,
      );
    }
    if (fiscalMethods.length > 0) {
      const receiptId = fiscalReceiptId?.trim() || `fb-ticket-${ticketId}`;
      const lineCount = liveActiveLines(ticket.lines).length;
      const totalFiscal = fiscalMethods.reduce((s, p) => s + Number(p.amountAzn), 0);
      void dispatchFbSaleCompleted({
        ticketId,
        outletId: ticket.outletId,
        outletCode: ticket.outlet.code,
        amountAzn: totalFiscal,
        paymentMethod: fiscalMethods.length === 1 ? fiscalMethods[0]!.method : "MIXED",
        receiptId,
        lineCount,
      }).catch(() => undefined);
    }
  }

  void input.print;
  void daySeqMap;

  return {
    ticketId,
    status: "CLOSED",
    fiscalRoute: route,
    fiscalStatus,
    fiscalReceiptId,
    fiscalReceiptNo,
    fiscalQr,
  };
}

export async function retryTicketFiscal(
  ticketId: string,
  _managerPin?: string,
): Promise<CloseTicketResult> {
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { lines: true, outlet: true, table: true, payments: true },
  });
  if (!ticket) {
    throw new TicketPaymentRouteError("Ticket not found", 404, "NOT_FOUND");
  }
  if (ticket.status !== "CLOSED") {
    throw new TicketPaymentRouteError("Ticket must be closed", 400, "NOT_CLOSED");
  }
  if (ticket.fiscalRoute !== "DIRECT") {
    throw new TicketPaymentRouteError("Fiscal retry only for DIRECT route", 400, "WRONG_ROUTE");
  }
  if (ticket.fiscalStatus === TicketFiscalStatus.DONE) {
    return {
      ticketId,
      status: "CLOSED",
      fiscalRoute: "DIRECT",
      fiscalStatus: ticket.fiscalStatus,
      fiscalReceiptId: ticket.fiscalReceiptId,
      fiscalReceiptNo: ticket.fiscalReceiptNo,
      fiscalQr: ticket.fiscalQr,
      duplicateFiscal: true,
    };
  }

  const approved = ticket.payments.filter((p) => p.status === TicketPaymentStatus.APPROVED);
  const tenders = fiscalTendersFromPayments(approved);
  if (tenders.length === 0) {
    throw new TicketPaymentRouteError("No fiscal tenders on ticket", 400, "NO_FISCAL_TENDERS");
  }

  const fiscalResult = await executeDirectFiscalSale({
    ticket: ticket as TicketWithLines,
    tenders,
    organizationId: requestOrganizationId(),
  });

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      fiscalStatus: fiscalResult.fiscalStatus,
      fiscalReceiptId: fiscalResult.fiscalReceiptId,
      fiscalReceiptNo: fiscalResult.fiscalReceiptNo,
      fiscalQr: fiscalResult.fiscalQr,
      fiscalError: fiscalResult.fiscalError,
    },
  });

  return {
    ticketId,
    status: "CLOSED",
    fiscalRoute: "DIRECT",
    fiscalStatus: fiscalResult.fiscalStatus,
    fiscalReceiptId: fiscalResult.fiscalReceiptId,
    fiscalReceiptNo: fiscalResult.fiscalReceiptNo,
    fiscalQr: fiscalResult.fiscalQr,
  };
}

export type FiscalManualMarkInput = {
  managerPin: string;
  fiscalReceiptId: string;
  fiscalReceiptNo?: string | null;
  fiscalQr?: string | null;
};

export async function markFiscalManual(
  ticketId: string,
  input: FiscalManualMarkInput,
): Promise<CloseTicketResult> {
  const receiptId = input.fiscalReceiptId.trim();
  if (!receiptId) {
    throw new TicketPaymentRouteError("fiscalReceiptId required", 400, "RECEIPT_ID_REQUIRED");
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { outlet: true, table: true, lines: true, payments: true },
  });
  if (!ticket) {
    throw new TicketPaymentRouteError("Ticket not found", 404, "NOT_FOUND");
  }
  if (ticket.status !== "CLOSED") {
    throw new TicketPaymentRouteError("Ticket must be closed", 400, "NOT_CLOSED");
  }
  if (ticket.fiscalRoute !== "DIRECT") {
    throw new TicketPaymentRouteError("Manual mark only for DIRECT route", 400, "WRONG_ROUTE");
  }
  if (ticket.fiscalStatus === TicketFiscalStatus.DONE) {
    return {
      ticketId,
      status: "CLOSED",
      fiscalRoute: "DIRECT",
      fiscalStatus: ticket.fiscalStatus,
      fiscalReceiptId: ticket.fiscalReceiptId,
      fiscalReceiptNo: ticket.fiscalReceiptNo,
      fiscalQr: ticket.fiscalQr,
      duplicateFiscal: true,
    };
  }

  const fiscalReceiptNo = input.fiscalReceiptNo?.trim() || null;
  const fiscalQr = input.fiscalQr?.trim() || null;

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      fiscalStatus: TicketFiscalStatus.DONE,
      fiscalReceiptId: receiptId,
      fiscalReceiptNo,
      fiscalQr,
      fiscalError: null,
    },
  });

  return {
    ticketId,
    status: "CLOSED",
    fiscalRoute: "DIRECT",
    fiscalStatus: TicketFiscalStatus.DONE,
    fiscalReceiptId: receiptId,
    fiscalReceiptNo,
    fiscalQr,
  };
}

type ClosedTicketWithPayments = Ticket & {
  lines: TicketLine[];
  outlet: { id: string; code: string; name: string; hallMode: boolean };
  payments: TicketPayment[];
};

async function loadClosedTicket(ticketId: string): Promise<ClosedTicketWithPayments | null> {
  return prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      lines: true,
      outlet: true,
      payments: { where: { status: TicketPaymentStatus.APPROVED } },
    },
  }) as Promise<ClosedTicketWithPayments | null>;
}

async function shiftFiscalDeviceForTicket(ticket: Ticket): Promise<string | undefined> {
  if (!ticket.shiftId) return undefined;
  const shift = await prisma.posShift.findUnique({ where: { id: ticket.shiftId } });
  return shift?.fiscalDeviceId ?? undefined;
}

function fiscalSkipToStatus(reason: string | undefined): TicketFiscalStatus {
  if (reason === "recorded_no_device" || reason === "parent_fiscal") {
    return TicketFiscalStatus.NOT_CONFIGURED;
  }
  return TicketFiscalStatus.PENDING;
}

async function softReverseOriginalFiscal(params: {
  ticketId: string;
  fiscalReceiptId: string | null;
  amountAzn: number;
  organizationId: string;
  outletCode?: string;
  shiftFiscalDeviceId?: string;
}): Promise<{ status: TicketFiscalStatus; error: string | null }> {
  if (!params.fiscalReceiptId?.trim()) {
    return { status: TicketFiscalStatus.NOT_REQUIRED, error: null };
  }
  const device = {
    organizationId: params.organizationId,
    outletCode: params.outletCode,
    fiscalDeviceId: params.shiftFiscalDeviceId,
  };
  const docSuffix = `${params.ticketId}-${Date.now()}`;
  try {
    const voided = await voidForSatelliteRouted({
      documentRef: `${docSuffix}-void`,
      receiptId: params.fiscalReceiptId,
      reason: "closed_check_adjustment",
      ...device,
    });
    if (isFiscalSkipped(voided)) {
      return {
        status: fiscalSkipToStatus(voided.reason),
        error: voided.reason ?? null,
      };
    }
    return { status: TicketFiscalStatus.DONE, error: null };
  } catch {
    try {
      const refunded = await refundForSatelliteRouted({
        documentRef: `${docSuffix}-refund`,
        originalReceiptId: params.fiscalReceiptId,
        amount: params.amountAzn,
        ...device,
      });
      if (isFiscalSkipped(refunded)) {
        return {
          status: fiscalSkipToStatus(refunded.reason),
          error: refunded.reason ?? null,
        };
      }
      return { status: TicketFiscalStatus.DONE, error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : "fiscal_reverse_failed";
      if (err instanceof FiscalError) {
        if (
          err.code === FISCAL_ERROR.LIVE_DEVICE_REQUIRED ||
          err.code === FISCAL_ERROR.DEVICE_SELECTION_REQUIRED ||
          err.code === FISCAL_ERROR.DEVICE_NOT_FOUND
        ) {
          return { status: TicketFiscalStatus.NOT_CONFIGURED, error: err.code };
        }
      }
      return { status: TicketFiscalStatus.PENDING, error: message };
    }
  }
}

async function reverseApprovedPayments(
  ticketId: string,
  organizationId: string,
  replacementIdByOld: Map<string, string>,
): Promise<void> {
  const approved = await prisma.ticketPayment.findMany({
    where: { ticketId, status: TicketPaymentStatus.APPROVED },
  });
  for (const row of approved) {
    await prisma.ticketPayment.update({
      where: { id: row.id },
      data: {
        status: TicketPaymentStatus.REVERSED,
        linkedPaymentId: replacementIdByOld.get(row.id) ?? row.linkedPaymentId,
      },
    });
  }
}

async function insertClosedTicketPayment(
  ticketId: string,
  organizationId: string,
  raw: CreatePaymentInput,
  linkFromPaymentId?: string,
): Promise<TicketPayment> {
  const body = stripForbiddenCardFields(raw);
  const method = mapPaymentMethod(body.method);
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, include: { outlet: true } });
  if (!ticket) {
    throw new TicketPaymentRouteError("Ticket not found", 404, "NOT_FOUND");
  }

  const amount =
    method === TicketPaymentMethod.IKRAM
      ? 0
      : Math.round((body.amount ?? Number(ticket.totalAzn)) * 100) / 100;

  let entryMode: TicketPaymentEntryMode = TicketPaymentEntryMode.NONE;
  let rrn: string | null = null;
  let authCode: string | null = null;
  if (method === TicketPaymentMethod.CARD) {
    entryMode = TicketPaymentEntryMode.EXTERNAL;
    const bankRefEnabled = await getFnbSetting("payments.bankRefFieldsEnabled", {
      org: organizationId,
      outlet: ticket.outletId,
    });
    if (bankRefEnabled) {
      rrn = body.rrn?.trim() || null;
      authCode = body.authCode?.trim() || null;
      await validateRrn(rrn ?? undefined, ticket.outletId);
    }
  }

  if (method !== TicketPaymentMethod.IKRAM) {
    assertFnbPaymentMethodAllowed(method);
  }

  return prisma.ticketPayment.create({
    data: {
      organizationId,
      ticketId,
      method,
      amount,
      amountAzn: amount,
      tipAzn: body.tipAzn ?? 0,
      status: TicketPaymentStatus.APPROVED,
      entryMode,
      kitBankDeviceId: body.kitBankDeviceId?.trim() || null,
      terminalLabel: body.terminalLabel?.trim() || null,
      tid: body.tid?.trim() || null,
      mid: body.mid?.trim() || null,
      rrn,
      authCode,
      limitHolderId: body.limitHolderId ?? null,
      roomReservationId: body.roomReservationId ?? null,
      createdBy: body.createdBy ?? null,
      clientOpId: body.clientOpId?.trim() || null,
      linkedPaymentId: linkFromPaymentId ?? null,
    },
  });
}

function newPaymentsTargetRoom(payments: CreatePaymentInput[]): boolean {
  if (payments.length === 0) return false;
  return payments.every((p) => mapPaymentMethod(p.method) === TicketPaymentMethod.ROOM);
}

export type RefundPaymentInput = {
  amount?: number;
  refundMethod?: string;
  managerPin?: string;
  linkedPaymentId?: string;
};

export async function refundTicketPayment(
  ticketId: string,
  paymentId: string,
  input: RefundPaymentInput,
): Promise<TicketPayment> {
  const organizationId = requestOrganizationId();
  await verifyManagerPin(organizationId, input.managerPin);

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket || ticket.status !== "CLOSED") {
    throw new TicketPaymentRouteError("Closed ticket required", 400, "NOT_CLOSED");
  }

  const original = await prisma.ticketPayment.findFirst({
    where: { id: paymentId, ticketId, status: TicketPaymentStatus.APPROVED },
  });
  if (!original) {
    throw new TicketPaymentRouteError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  }

  const refundMethod = mapPaymentMethod(input.refundMethod ?? original.method);
  const amount = Math.round((input.amount ?? Number(original.amountAzn)) * 100) / 100;
  const linkedId = input.linkedPaymentId ?? paymentId;

  let fiscalStatus = ticket.fiscalStatus;
  let fiscalError = ticket.fiscalError;

  if (ticket.fiscalReceiptId && isFiscalPaymentMethod(original.method)) {
    const shiftDevice = await shiftFiscalDeviceForTicket(ticket);
    const reversed = await softReverseOriginalFiscal({
      ticketId,
      fiscalReceiptId: ticket.fiscalReceiptId,
      amountAzn: amount,
      organizationId,
      shiftFiscalDeviceId: shiftDevice,
    });
    fiscalStatus = reversed.status;
    fiscalError = reversed.error;
  }

  const refundRow = await prisma.ticketPayment.create({
    data: {
      organizationId,
      ticketId,
      method: refundMethod,
      amount: -amount,
      amountAzn: -amount,
      status: TicketPaymentStatus.REFUNDED,
      entryMode:
        original.method === TicketPaymentMethod.CARD
          ? TicketPaymentEntryMode.EXTERNAL
          : TicketPaymentEntryMode.NONE,
      linkedPaymentId: linkedId,
      fiscalReceiptId: ticket.fiscalReceiptId,
    },
  });

  await prisma.ticketPayment.update({
    where: { id: paymentId },
    data: {
      status:
        amount + 0.001 >= Number(original.amountAzn)
          ? TicketPaymentStatus.REVERSED
          : TicketPaymentStatus.APPROVED,
      linkedPaymentId: refundRow.id,
    },
  });

  if (fiscalStatus !== ticket.fiscalStatus || fiscalError !== ticket.fiscalError) {
    await prisma.ticket.update({
      where: { id: ticketId },
      data: { fiscalStatus, fiscalError },
    });
  }

  return refundRow;
}

export async function changeClosedCheckTender(
  ticketId: string,
  body: {
    managerPin?: string;
    payments: CreatePaymentInput[];
  },
): Promise<{ ticketId: string; status: string; fiscalStatus: TicketFiscalStatus }> {
  const organizationId = requestOrganizationId();
  await verifyManagerPin(organizationId, body.managerPin);
  const ticket = await loadClosedTicket(ticketId);
  if (!ticket || ticket.status !== "CLOSED") {
    throw new TicketPaymentRouteError("Closed ticket required", 400, "NOT_CLOSED");
  }
  if (body.payments.length === 0) {
    throw new TicketPaymentRouteError("At least one payment required", 400, "NO_PAYMENTS");
  }

  const due = Number(ticket.totalAzn);
  let planned = 0;
  for (const row of body.payments) {
    const method = mapPaymentMethod(row.method);
    const amt =
      method === TicketPaymentMethod.IKRAM
        ? 0
        : Math.round((row.amount ?? due) * 100) / 100;
    planned += amt;
  }
  planned = Math.round(planned * 100) / 100;
  if (Math.abs(planned - due) > 0.02) {
    throw new TicketPaymentRouteError(
      `Replacement payments (${planned}) must equal check total (${due})`,
      400,
      "AMOUNT_MISMATCH",
    );
  }

  if (newPaymentsTargetRoom(body.payments)) {
    const roomPayment = body.payments[0]!;
    return transferPaidTicketToRoom(ticketId, {
      managerPin: body.managerPin,
      roomReservationId: roomPayment.roomReservationId,
      roomNumberLabel: undefined,
    });
  }

  const shiftDevice = await shiftFiscalDeviceForTicket(ticket);
  const fiscalReverse = await softReverseOriginalFiscal({
    ticketId,
    fiscalReceiptId: ticket.fiscalReceiptId,
    amountAzn: due,
    organizationId,
    outletCode: ticket.outlet.code,
    shiftFiscalDeviceId: shiftDevice,
  });

  const oldApproved = [...ticket.payments];
  const newRows: TicketPayment[] = [];
  for (const row of body.payments) {
    newRows.push(await insertClosedTicketPayment(ticketId, organizationId, row));
  }
  const replacementMap = new Map<string, string>();
  oldApproved.forEach((old, idx) => {
    const repl = newRows[idx] ?? newRows[newRows.length - 1];
    if (repl) replacementMap.set(old.id, repl.id);
  });
  await reverseApprovedPayments(ticketId, organizationId, replacementMap);

  let fiscalStatus = fiscalReverse.status;
  let fiscalReceiptId: string | null = null;
  let fiscalReceiptNo: string | null = null;
  let fiscalQr: string | null = null;
  let fiscalError: string | null = fiscalReverse.error;

  if (ticket.fiscalRoute === "DIRECT") {
    const tenders = fiscalTendersFromPayments(newRows);
    if (tenders.length > 0) {
      const sale = await executeDirectFiscalSale({
        ticket: ticket as TicketWithLines,
        tenders,
        organizationId,
      });
      fiscalStatus = sale.fiscalStatus;
      fiscalReceiptId = sale.fiscalReceiptId;
      fiscalReceiptNo = sale.fiscalReceiptNo;
      fiscalQr = sale.fiscalQr;
      fiscalError = sale.fiscalError;
    } else {
      fiscalStatus = TicketFiscalStatus.NOT_REQUIRED;
    }
  } else if (fiscalReverse.status === TicketFiscalStatus.DONE) {
    fiscalStatus = TicketFiscalStatus.NOT_REQUIRED;
  }

  const primaryMethod =
    newRows.length === 1 ? newRows[0]!.method : newRows.length > 1 ? "MIXED" : ticket.paymentMethod;

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      paymentMethod: String(primaryMethod),
      tenderRoute: String(primaryMethod),
      fiscalStatus,
      fiscalReceiptId,
      fiscalReceiptNo,
      fiscalQr,
      fiscalError,
    },
  });

  return { ticketId, status: "CLOSED", fiscalStatus };
}

export async function transferPaidTicketToRoom(
  ticketId: string,
  body: {
    managerPin?: string;
    roomReservationId?: string;
    roomNumberLabel?: string;
    signatureUrl?: string;
  },
): Promise<{ ticketId: string; status: string; fiscalStatus: TicketFiscalStatus }> {
  const organizationId = requestOrganizationId();
  await verifyManagerPin(organizationId, body.managerPin);
  const ticket = await loadClosedTicket(ticketId);
  if (!ticket || ticket.status !== "CLOSED") {
    throw new TicketPaymentRouteError("Closed ticket required", 400, "NOT_CLOSED");
  }

  const due = Number(ticket.totalAzn);
  const shiftDevice = await shiftFiscalDeviceForTicket(ticket);
  const fiscalReverse = await softReverseOriginalFiscal({
    ticketId,
    fiscalReceiptId: ticket.fiscalReceiptId,
    amountAzn: due,
    organizationId,
    outletCode: ticket.outlet.code,
    shiftFiscalDeviceId: shiftDevice,
  });

  const roomReservationId = body.roomReservationId ?? ticket.roomChargeReservationId ?? undefined;
  const roomNumberLabel = body.roomNumberLabel ?? ticket.roomNumberLabel ?? undefined;

  const folio = await postClosedTicketToHotelFolio(ticketId, {
    reservationId: roomReservationId && isUuid(roomReservationId) ? roomReservationId : undefined,
    roomNumber:
      roomNumberLabel ?? (roomReservationId && !isUuid(roomReservationId) ? roomReservationId : undefined),
  });
  if (!folio.ok) {
    const failed = folio.body as { error?: string } | undefined;
    throw new TicketPaymentRouteError(
      failed?.error ?? "Hotel folio charge failed",
      folio.status >= 400 && folio.status < 600 ? folio.status : 502,
      "FOLIO_FAILED",
    );
  }

  const oldApproved = [...ticket.payments];
  const roomPayment = await insertClosedTicketPayment(ticketId, organizationId, {
    method: "ROOM",
    amount: due,
    roomReservationId: roomReservationId ?? undefined,
  });
  if (body.signatureUrl?.trim()) {
    await prisma.ticketPayment.update({
      where: { id: roomPayment.id },
      data: { signatureUrl: body.signatureUrl.trim() },
    });
  }

  const replacementMap = new Map<string, string>();
  for (const old of oldApproved) {
    replacementMap.set(old.id, roomPayment.id);
  }
  await reverseApprovedPayments(ticketId, organizationId, replacementMap);

  const fiscalStatus = TicketFiscalStatus.NOT_REQUIRED;

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      roomChargeReservationId: roomReservationId ?? ticket.roomChargeReservationId,
      roomNumberLabel: roomNumberLabel ?? ticket.roomNumberLabel,
      paymentMethod: "ROOM",
      tenderRoute: "ROOM",
      fiscalStatus,
      fiscalError: fiscalReverse.error,
      fiscalReceiptId: null,
      fiscalReceiptNo: null,
      fiscalQr: null,
    },
  });

  return { ticketId, status: "CLOSED", fiscalStatus };
}

export async function mirrorHubSettlementPayments(params: {
  ticketId: string;
  organizationId: string;
  payments: Array<{
    method: string;
    amount: number;
    kitBankDeviceId?: string | null;
    terminalLabel?: string | null;
    rrn?: string | null;
    authCode?: string | null;
  }>;
  fiscalStatus?: string;
  fiscalReceiptId?: string | null;
  fiscalReceiptNo?: string | null;
  fiscalQr?: string | null;
}): Promise<void> {
  await prisma.ticketPayment.deleteMany({
    where: {
      ticketId: params.ticketId,
      status: TicketPaymentStatus.APPROVED,
    },
  });

  for (const row of params.payments) {
    const method = mapPaymentMethod(row.method);
    const amount = Math.round(row.amount * 100) / 100;
    await prisma.ticketPayment.create({
      data: {
        organizationId: params.organizationId,
        ticketId: params.ticketId,
        method,
        amount,
        amountAzn: amount,
        status: TicketPaymentStatus.APPROVED,
        entryMode:
          method === TicketPaymentMethod.CARD
            ? TicketPaymentEntryMode.EXTERNAL
            : TicketPaymentEntryMode.NONE,
        kitBankDeviceId: row.kitBankDeviceId ?? null,
        terminalLabel: row.terminalLabel ?? null,
        rrn: row.rrn?.trim() || null,
        authCode: row.authCode?.trim() || null,
        fiscalReceiptId: params.fiscalReceiptId ?? null,
      },
    });
  }

}