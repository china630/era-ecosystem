const voidForSatelliteRouted = jest.fn();
const refundForSatelliteRouted = jest.fn();
const saleForSatelliteRouted = jest.fn();

jest.mock("@prisma/client", () => ({
  TicketPaymentStatus: {
    APPROVED: "APPROVED",
    CANCELLED: "CANCELLED",
    REVERSED: "REVERSED",
    REFUNDED: "REFUNDED",
  },
  TicketPaymentMethod: {
    CASH: "CASH",
    CARD: "CARD",
    TRANSFER: "TRANSFER",
    ROOM: "ROOM",
    LIMIT: "LIMIT",
    IKRAM: "IKRAM",
    CARI: "CARI",
  },
  TicketPaymentEntryMode: {
    NONE: "NONE",
    EXTERNAL: "EXTERNAL",
    INTEGRATED: "INTEGRATED",
  },
  TicketFiscalStatus: {
    NONE: "NONE",
    PENDING: "PENDING",
    DONE: "DONE",
    FAILED: "FAILED",
    NOT_REQUIRED: "NOT_REQUIRED",
    NOT_CONFIGURED: "NOT_CONFIGURED",
    SKIPPED_PARENT: "SKIPPED_PARENT",
    DELEGATED_HOTEL: "DELEGATED_HOTEL",
  },
  Prisma: { PrismaClientKnownRequestError: class {} },
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    ticketPayment: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    ticket: { findUnique: jest.fn(), update: jest.fn() },
    posShift: { findUnique: jest.fn() },
    staffRoster: { findMany: jest.fn() },
  },
}));

jest.mock("@/lib/labor-pin", () => ({
  pinMatches: (_hash: string, pin: string) => pin === "1234",
}));

jest.mock("@/lib/fnb-settings", () => ({
  getFnbSetting: jest.fn().mockResolvedValue(false),
}));

jest.mock("@/lib/org-payment-methods", () => ({
  assertFnbPaymentMethodAllowed: jest.fn(),
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));

jest.mock("@/lib/ticket-pay.service", () => ({
  findOpenPosShiftDevices: jest.fn().mockResolvedValue({ fiscalDeviceId: "kkm-1" }),
}));

jest.mock("@/lib/services/ticket-folio-charge.service", () => ({
  postClosedTicketToHotelFolio: jest.fn().mockResolvedValue({ ok: true }),
}));

jest.mock("@era/satellite-kit", () => ({
  voidForSatelliteRouted: (...args: unknown[]) => voidForSatelliteRouted(...args),
  refundForSatelliteRouted: (...args: unknown[]) => refundForSatelliteRouted(...args),
  saleForSatelliteRouted: (...args: unknown[]) => saleForSatelliteRouted(...args),
  isFiscalSkipped: (o: unknown) =>
    Boolean(o && typeof o === "object" && "skipped" in o && (o as { skipped: boolean }).skipped),
  isFiscalPaymentMethod: (m: string) => m === "CASH" || m === "CARD",
  FISCAL_ERROR: {
    LIVE_DEVICE_REQUIRED: "LIVE_DEVICE_REQUIRED",
    DEVICE_SELECTION_REQUIRED: "DEVICE_SELECTION_REQUIRED",
    DEVICE_NOT_FOUND: "DEVICE_NOT_FOUND",
  },
  FiscalError: class FiscalError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  },
  resolveOperatingMode: jest.fn(),
  resolveSettlementPolicy: jest.fn(),
  shouldDeferWalkInToHub: jest.fn(),
}));

import { TicketFiscalStatus, TicketPaymentStatus } from "@prisma/client";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { prisma } from "@/lib/prisma";
import {
  refundTicketPayment,
  transferPaidTicketToRoom,
} from "@/lib/services/ticket-payments.service";

const ticketPayment = prisma.ticketPayment as jest.Mocked<typeof prisma.ticketPayment>;
const ticket = prisma.ticket as jest.Mocked<typeof prisma.ticket>;
const posShift = prisma.posShift as jest.Mocked<typeof prisma.posShift>;
const staffRoster = prisma.staffRoster as jest.Mocked<typeof prisma.staffRoster>;

const closedTicket = {
  id: "t-1",
  organizationId: "org-1",
  status: "CLOSED",
  totalAzn: 20,
  fiscalReceiptId: "rcpt-1",
  fiscalStatus: TicketFiscalStatus.DONE,
  fiscalError: null,
  fiscalRoute: "DIRECT",
  shiftId: "shift-1",
  outletId: "out-1",
  roomChargeReservationId: "550e8400-e29b-41d4-a716-446655440000",
  roomNumberLabel: "201",
  paymentMethod: "CARD",
  tenderRoute: "CARD",
  lines: [
    {
      id: "l-1",
      kitchenStatus: "DONE",
      menuItemId: "sku-1",
      description: "Tea",
      qty: 1,
      unitPriceAzn: 20,
    },
  ],
  outlet: { id: "out-1", code: "FB", name: "FB", hallMode: false },
  payments: [
    {
      id: "pay-card",
      organizationId: "org-1",
      ticketId: "t-1",
      method: "CARD",
      amount: 20,
      amountAzn: 20,
      status: TicketPaymentStatus.APPROVED,
    },
  ],
};

describe("closed-check payment actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    staffRoster.findMany.mockResolvedValue([
      { staffCode: "M1", fullName: "Manager", pinHash: "hash", active: true, pinRole: "MANAGER" },
    ]);
    posShift.findUnique.mockResolvedValue({ fiscalDeviceId: "kkm-1" });
    voidForSatelliteRouted.mockResolvedValue({ receiptId: "void-1" });
    refundForSatelliteRouted.mockResolvedValue({ receiptId: "ref-1" });
  });

  it("change tender without permission fails", () => {
    const allowed = sessionHasFnbPermission(
      { permissions: [], role: "FB_WAITER", login: "w" },
      PERMISSIONS.CLOSED_CHECK_TENDER_CHANGE,
    );
    expect(allowed).toBe(false);
  });

  it("refund card as cash sets linkedPaymentId", async () => {
    jest.spyOn(prisma.ticket, "findUnique").mockResolvedValue({
      id: "t-1",
      status: "CLOSED",
      fiscalReceiptId: "rcpt-1",
      fiscalStatus: TicketFiscalStatus.DONE,
      fiscalError: null,
      shiftId: "shift-1",
    } as never);
    ticketPayment.findFirst.mockResolvedValue({
      id: "pay-card",
      ticketId: "t-1",
      method: "CARD",
      amountAzn: 15,
      status: TicketPaymentStatus.APPROVED,
    });
    ticketPayment.create.mockResolvedValue({
      id: "refund-1",
      linkedPaymentId: "pay-card",
      method: "CASH",
      amountAzn: -15,
      status: TicketPaymentStatus.REFUNDED,
    });
    ticketPayment.update.mockResolvedValue({});
    ticket.update.mockResolvedValue({});

    const row = await refundTicketPayment("t-1", "pay-card", {
      managerPin: "1234",
      refundMethod: "CASH",
    });

    expect(row.linkedPaymentId).toBe("pay-card");
    expect(ticketPayment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          method: "CASH",
          linkedPaymentId: "pay-card",
          status: TicketPaymentStatus.REFUNDED,
        }),
      }),
    );
  });

  it("transfer-to-room sets NOT_REQUIRED", async () => {
    jest.spyOn(prisma.ticket, "findUnique").mockResolvedValue(closedTicket as never);
    ticketPayment.findMany.mockResolvedValue(closedTicket.payments);
    ticketPayment.create.mockResolvedValue({
      id: "pay-room",
      method: "ROOM",
      amountAzn: 20,
      status: TicketPaymentStatus.APPROVED,
    });
    ticketPayment.update.mockResolvedValue({});
    ticket.update.mockResolvedValue({});

    const result = await transferPaidTicketToRoom("t-1", { managerPin: "1234" });

    expect(result.fiscalStatus).toBe(TicketFiscalStatus.NOT_REQUIRED);
    expect(ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fiscalStatus: TicketFiscalStatus.NOT_REQUIRED,
          paymentMethod: "ROOM",
        }),
      }),
    );
  });
});