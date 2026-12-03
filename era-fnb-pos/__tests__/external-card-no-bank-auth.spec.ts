import { tendersNeedIntegratedBankAuth } from "@era/fiscal";

const saleSpy = jest.fn();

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
    ticket: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    ticketPayment: {
      create: jest.fn(),
    },
    fnbLimitHolder: { findFirst: jest.fn() },
    posShift: { findFirst: jest.fn().mockResolvedValue({ id: "shift-1" }) },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));

jest.mock("@/lib/fnb-settings", () => ({
  getFnbSetting: jest.fn().mockResolvedValue(false),
}));

jest.mock("@/lib/org-payment-methods", () => ({
  assertFnbPaymentMethodAllowed: jest.fn(),
}));

jest.mock("@/lib/open-shift", () => ({
  requireOpenShift: jest.fn().mockResolvedValue({ id: "shift-1" }),
}));

const resolveOperatingMode = jest.fn();
const resolveSettlementPolicy = jest.fn();

jest.mock("@era/satellite-kit", () => ({
  resolveOperatingMode: (...args: unknown[]) => resolveOperatingMode(...args),
  resolveSettlementPolicy: (...args: unknown[]) => resolveSettlementPolicy(...args),
  shouldDeferWalkInToHub: () => false,
  saleForSatelliteRouted: (...args: unknown[]) => saleSpy(...args),
  isFiscalSkipped: jest.fn(),
  FISCAL_ERROR: {},
  FiscalError: Error,
  isFiscalPaymentMethod: jest.fn(),
  refundForSatelliteRouted: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import { createPayment } from "@/lib/services/ticket-payments.service";

describe("external-card-no-bank-auth", () => {
  beforeEach(() => {
    resolveOperatingMode.mockResolvedValue({
      mode: "STANDALONE",
      parentOrgId: null,
      fiscalRouting: "OWN",
      revenueRouting: "OWN",
    });
    resolveSettlementPolicy.mockResolvedValue({
      settlementHub: "SATELLITE_OWN",
      deferWalkInToHub: false,
    });
  });

  it("EXTERNAL card tender does not require integrated bank auth", () => {
    const tenders = [
      {
        method: "CARD",
        amount: 12,
        entryMode: "EXTERNAL" as const,
        external: {},
      },
    ];
    expect(tendersNeedIntegratedBankAuth(tenders)).toBe(false);
  });

  it("createPayment sets entryMode EXTERNAL for CARD", async () => {
    (prisma.ticket.findUnique as jest.Mock).mockResolvedValue({
      id: "t1",
      status: "OPEN",
      totalAzn: 12,
      outletId: "o1",
      outlet: { hallMode: false },
      lines: [{ kitchenStatus: "NEW", qty: 1 }],
      payments: [],
      serviceChannel: "WALK_IN",
      roomChargeReservationId: null,
    });
    (prisma.ticketPayment.create as jest.Mock).mockResolvedValue({
      id: "p1",
      method: "CARD",
      entryMode: "EXTERNAL",
      amountAzn: 12,
    });

    await createPayment("t1", { method: "CARD", amount: 12, kitBankDeviceId: "bank-1" });

    expect(prisma.ticketPayment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          method: "CARD",
          entryMode: "EXTERNAL",
          status: "APPROVED",
        }),
      }),
    );
    expect(saleSpy).not.toHaveBeenCalled();
  });
});