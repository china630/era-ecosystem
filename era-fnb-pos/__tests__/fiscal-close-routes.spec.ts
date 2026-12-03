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
    posShift: { findFirst: jest.fn().mockResolvedValue({ fiscalDeviceId: "kkm-1", bankTerminalId: null }) },
    ticketPayment: { updateMany: jest.fn() },
    ticket: { update: jest.fn() },
  },
}));

jest.mock("@/lib/ticket-pay.service", () => ({
  findOpenPosShiftDevices: jest.fn().mockResolvedValue({ fiscalDeviceId: "kkm-1", bankTerminalId: null }),
}));

jest.mock("@era/satellite-kit", () => ({
  saleForSatelliteRouted: (...args: unknown[]) => saleForSatelliteRouted(...args),
  isFiscalSkipped: (o: unknown) =>
    Boolean(o && typeof o === "object" && "skipped" in o && (o as { skipped: boolean }).skipped),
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
  isFiscalPaymentMethod: jest.fn(),
  refundForSatelliteRouted: jest.fn(),
}));

import { TicketFiscalStatus, TicketPaymentStatus } from "@prisma/client";
import {
  executeDirectFiscalSale,
  planFiscalClose,
} from "../src/lib/services/ticket-payments.service";

const basePayment = {
  id: "pay-1",
  organizationId: "org-1",
  ticketId: "t-1",
  method: "CASH",
  amount: 10 as never,
  currency: "AZN",
  fxRate: 1 as never,
  amountAzn: 10 as never,
  tipAzn: 0 as never,
  status: TicketPaymentStatus.APPROVED,
  entryMode: "NONE" as never,
  kitBankDeviceId: null,
  terminalLabel: null,
  tid: null,
  mid: null,
  rrn: null,
  authCode: null,
  roomReservationId: null,
  limitHolderId: null,
  signatureUrl: null,
  fiscalReceiptId: null,
  linkedPaymentId: null,
  receiptScanUrl: null,
  createdBy: null,
  clientOpId: null,
  createdAt: new Date(),
};

const ticketShape = {
  id: "t-1",
  organizationId: "org-1",
  outletId: "out-1",
  outlet: { id: "out-1", code: "MAIN", name: "Main", hallMode: false },
  table: null,
  lines: [
    {
      id: "l1",
      menuItemId: "m1",
      description: "Tea",
      qty: 1,
      unitPriceAzn: 10 as never,
      kitchenStatus: "NEW",
    },
  ],
  payments: [basePayment],
} as never;

describe("fiscal-close-routes", () => {
  beforeEach(() => {
    saleForSatelliteRouted.mockReset();
    process.env.ERA_FISCAL_LIVE = "false";
  });

  it("SKIPPED_PARENT plan does not require fiscal sale", () => {
    const plan = planFiscalClose("SKIPPED_PARENT", [basePayment], false);
    expect(plan.kind).toBe("skipped_parent");
    expect(plan.fiscalStatus).toBe(TicketFiscalStatus.SKIPPED_PARENT);
  });

  it("DIRECT success → DONE fiscal fields", async () => {
    saleForSatelliteRouted.mockResolvedValue({
      receiptId: "R-100",
      qrPayload: "QR1",
      driver: "mock",
      fiscalDeviceId: "kkm-1",
    });

    const result = await executeDirectFiscalSale({
      ticket: ticketShape,
      tenders: [{ method: "CASH", amount: 10 }],
      organizationId: "org-1",
    });

    expect(result.fiscalStatus).toBe(TicketFiscalStatus.DONE);
    expect(result.fiscalReceiptId).toBe("R-100");
    expect(saleForSatelliteRouted).toHaveBeenCalled();
  });

  it("DIRECT recorded_no_device → NOT_CONFIGURED without throw", async () => {
    saleForSatelliteRouted.mockResolvedValue({ skipped: true, reason: "recorded_no_device" });

    const result = await executeDirectFiscalSale({
      ticket: ticketShape,
      tenders: [{ method: "CASH", amount: 10 }],
      organizationId: "org-1",
    });

    expect(result.fiscalStatus).toBe(TicketFiscalStatus.NOT_CONFIGURED);
  });

  it("LIVE_DEVICE_REQUIRED soft-handled as NOT_CONFIGURED", async () => {
    const kit = await import("@era/satellite-kit");
    saleForSatelliteRouted.mockRejectedValue(
      new kit.FiscalError(kit.FISCAL_ERROR.LIVE_DEVICE_REQUIRED, "no kkm"),
    );

    const result = await executeDirectFiscalSale({
      ticket: ticketShape,
      tenders: [{ method: "CASH", amount: 10 }],
      organizationId: "org-1",
    });

    expect(result.fiscalStatus).toBe(TicketFiscalStatus.NOT_CONFIGURED);
  });
});