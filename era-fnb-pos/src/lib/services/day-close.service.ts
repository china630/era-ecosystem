import type { Prisma, TicketPaymentMethod } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { currentBusinessDayKey } from "@/lib/business-day";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";

async function businessDateKey(): Promise<string> {
  const profile = await getFnbOrgProfile();
  return currentBusinessDayKey(new Date(), profile.businessDayStart);
}

export type DayCloseTotals = {
  cashAzn: number;
  cardAzn: number;
  roomAzn: number;
  ikramAzn: number;
  cariAzn: number;
  refundAzn: number;
};

function dec(n: number): Decimal {
  return new Decimal(n.toFixed(2));
}

function sumMethod(
  rows: { method: TicketPaymentMethod; amountAzn: Decimal }[],
  method: TicketPaymentMethod,
): number {
  let sum = 0;
  for (const row of rows) {
    if (row.method === method) sum += Number(row.amountAzn);
  }
  return Math.round(sum * 100) / 100;
}

export async function aggregateShiftPaymentTotals(
  organizationId: string,
  shiftId: string,
): Promise<DayCloseTotals> {
  const payments = await prisma.ticketPayment.findMany({
    where: {
      organizationId,
      status: "APPROVED",
      ticket: { shiftId, status: "CLOSED" },
    },
    select: { method: true, amountAzn: true },
  });
  return {
    cashAzn: sumMethod(payments, "CASH"),
    cardAzn: sumMethod(payments, "CARD"),
    roomAzn: sumMethod(payments, "ROOM"),
    ikramAzn: sumMethod(payments, "IKRAM"),
    cariAzn: sumMethod(payments, "CARI"),
    refundAzn: 0,
  };
}

export type DayClosePrintSheet = DayCloseTotals & {
  shiftId: string;
  businessDate: string;
  cashierName: string;
  shiftOpenWitness: string | null;
  countWitness: string | null;
  chiefCashierName: string | null;
  accountantName: string | null;
  status: string;
};

export async function getOrDraftDayClose(
  organizationId: string,
  shiftId: string,
  cashierName: string,
): Promise<DayClosePrintSheet> {
  const businessDate = await businessDateKey();
  const existing = await prisma.shiftDayClose.findFirst({
    where: { organizationId, shiftId, businessDate: new Date(businessDate) },
  });
  if (existing) {
    return {
      shiftId,
      businessDate,
      cashierName: existing.cashierName,
      cashAzn: Number(existing.cashAzn),
      cardAzn: Number(existing.cardAzn),
      roomAzn: Number(existing.roomAzn),
      ikramAzn: Number(existing.ikramAzn),
      cariAzn: Number(existing.cariAzn),
      refundAzn: Number(existing.refundAzn),
      shiftOpenWitness: existing.shiftOpenWitness,
      countWitness: existing.countWitness,
      chiefCashierName: existing.chiefCashierName,
      accountantName: existing.accountantName,
      status: existing.status,
    };
  }
  const totals = await aggregateShiftPaymentTotals(organizationId, shiftId);
  return {
    shiftId,
    businessDate,
    cashierName,
    ...totals,
    shiftOpenWitness: null,
    countWitness: null,
    chiefCashierName: null,
    accountantName: null,
    status: "DRAFT",
  };
}

export type CreateDayCloseInput = {
  organizationId: string;
  shiftId: string;
  cashierName: string;
  shiftOpenWitness?: string | null;
  countWitness?: string | null;
  chiefCashierName?: string | null;
  accountantName?: string | null;
};

export async function upsertDayCloseDraft(input: CreateDayCloseInput) {
  const businessDate = await businessDateKey();
  const totals = await aggregateShiftPaymentTotals(input.organizationId, input.shiftId);
  const data: Prisma.ShiftDayCloseCreateInput = {
    organizationId: input.organizationId,
    businessDate: new Date(businessDate),
    cashierName: input.cashierName,
    cashAzn: dec(totals.cashAzn),
    cardAzn: dec(totals.cardAzn),
    roomAzn: dec(totals.roomAzn),
    ikramAzn: dec(totals.ikramAzn),
    cariAzn: dec(totals.cariAzn),
    refundAzn: dec(totals.refundAzn),
    shiftOpenWitness: input.shiftOpenWitness ?? null,
    countWitness: input.countWitness ?? null,
    chiefCashierName: input.chiefCashierName ?? null,
    accountantName: input.accountantName ?? null,
    status: "DRAFT",
    shift: { connect: { id: input.shiftId } },
  };
  return prisma.shiftDayClose.upsert({
    where: {
      shiftId_businessDate: { shiftId: input.shiftId, businessDate: new Date(businessDate) },
    },
    create: data,
    update: {
      cashierName: input.cashierName,
      cashAzn: dec(totals.cashAzn),
      cardAzn: dec(totals.cardAzn),
      roomAzn: dec(totals.roomAzn),
      ikramAzn: dec(totals.ikramAzn),
      cariAzn: dec(totals.cariAzn),
      refundAzn: dec(totals.refundAzn),
      shiftOpenWitness: input.shiftOpenWitness ?? null,
      countWitness: input.countWitness ?? null,
      chiefCashierName: input.chiefCashierName ?? null,
      accountantName: input.accountantName ?? null,
    },
  });
}

export type CardSettlementInput = {
  organizationId: string;
  shiftId: string;
  kitBankDeviceId?: string | null;
  terminalLabel?: string | null;
  ourTotalAzn: number;
  terminalTotalAzn: number;
  count: number;
  slipPhotoUrl?: string | null;
  enteredBy?: string | null;
};

export async function createCardSettlement(input: CardSettlementInput) {
  const variance = input.ourTotalAzn - input.terminalTotalAzn;
  return prisma.shiftCardSettlement.create({
    data: {
      organizationId: input.organizationId,
      shiftId: input.shiftId,
      kitBankDeviceId: input.kitBankDeviceId ?? null,
      terminalLabel: input.terminalLabel ?? null,
      ourTotalAzn: dec(input.ourTotalAzn),
      terminalTotalAzn: dec(input.terminalTotalAzn),
      count: input.count,
      varianceAzn: dec(variance),
      slipPhotoUrl: input.slipPhotoUrl ?? null,
      enteredBy: input.enteredBy ?? null,
    },
  });
}