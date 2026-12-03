import {
  buildFiscalTendersForHubPay,
  normalizePendingPayTenders,
} from '@/lib/settlement-pending-pay';

const saleForSatelliteRouted = jest.fn();

class MockFiscalError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'FiscalError';
    this.code = code;
  }
}

jest.mock('@/lib/prisma', () => ({
  prisma: {
    settlementPendingCharge: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

jest.mock('@/lib/request-organization', () => ({
  requestOrganizationId: jest.fn(() => 'org-hotel'),
}));

jest.mock('@/lib/services/business-date.service', () => ({
  getCurrentBusinessDate: jest.fn(async () => new Date('2026-12-03')),
}));

jest.mock('@/lib/services/year-boundary.service', () => ({
  assertYearBoundaryAllows: jest.fn(async () => undefined),
}));

jest.mock('@/lib/services/cash-shift.service', () => ({
  ensureOpenCashShift: jest.fn(async () => ({
    id: 'shift-1',
    registerId: 'FO-01',
    fiscalDeviceId: 'kkm-1',
    bankTerminalId: 'pos-shift',
  })),
}));

jest.mock('@era/satellite-kit', () => ({
  saleForSatelliteRouted: (...args: unknown[]) => saleForSatelliteRouted(...args),
  isFiscalSkipped: (outcome: { skipped?: boolean }) => Boolean(outcome?.skipped),
  FiscalError: MockFiscalError,
}));

import { prisma } from '@/lib/prisma';
import { payPendingCharge } from '@/lib/services/settlement-hub.service';

describe('settlement pending pay (F6.H)', () => {
  const pendingRow = {
    id: 'pending-1',
    status: 'PENDING',
    amount: { toNumber: () => 30 },
    description: 'F&B table 12',
    qty: 1,
    sourceSystem: 'FNB_POS',
    sourceOrgId: 'org-fnb',
    sourceRef: 'ticket-1',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.FNB_POS_URL;
    delete process.env.POS_BRIDGE_SECRET;
    saleForSatelliteRouted.mockReset();
    (prisma.settlementPendingCharge.findUnique as jest.Mock).mockResolvedValue(pendingRow);
    (prisma.settlementPendingCharge.update as jest.Mock).mockImplementation(async ({ data }) => ({
      ...pendingRow,
      ...data,
      status: 'PAID',
    }));
  });

  it('maps CARD without RRN to EXTERNAL fiscal tender (no integrated bank)', () => {
    const { tenders } = normalizePendingPayTenders({ paymentMethod: 'CARD' }, 30);
    const fiscal = buildFiscalTendersForHubPay(tenders);
    expect(fiscal).toEqual([
      {
        method: 'CARD',
        amount: 30,
        entryMode: 'EXTERNAL',
        external: {},
      },
    ]);
  });

  it('pays CARD without RRN and never passes shift bank terminal to sale', async () => {
    saleForSatelliteRouted.mockResolvedValueOnce({
      receiptId: 'KKM-ABC',
      qrPayload: 'qr://abc',
      driver: 'mock',
      fiscalDeviceId: 'kkm-1',
    });

    const paid = await payPendingCharge({
      pendingId: 'pending-1',
      paymentMethod: 'CARD',
    });

    expect(paid.status).toBe('PAID');
    expect(saleForSatelliteRouted).toHaveBeenCalledTimes(1);
    const call = saleForSatelliteRouted.mock.calls[0]?.[0] as {
      tenders: Array<{ entryMode?: string; external?: object }>;
      bankTerminalId?: string;
      shiftBankTerminalId?: string;
    };
    expect(call.bankTerminalId).toBeUndefined();
    expect(call.shiftBankTerminalId).toBeUndefined();
    expect(call.tenders[0]?.entryMode).toBe('EXTERNAL');
    expect(prisma.settlementPendingCharge.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fiscalStatus: 'DONE',
          fiscalReceiptId: 'KKM-ABC',
        }),
      }),
    );
  });

  it('accepts mixed CASH + CARD tenders', async () => {
    saleForSatelliteRouted.mockResolvedValueOnce({
      receiptId: 'KKM-MIX',
      qrPayload: null,
      driver: 'mock',
      fiscalDeviceId: 'kkm-1',
    });

    await payPendingCharge({
      pendingId: 'pending-1',
      tenders: [
        { method: 'CASH', amount: 10 },
        { method: 'CARD', amount: 20, bankTerminalId: 'pos-a' },
      ],
    });

    expect(saleForSatelliteRouted).toHaveBeenCalledWith(
      expect.objectContaining({
        tenders: [
          { method: 'CASH', amount: 10 },
          expect.objectContaining({ method: 'CARD', amount: 20, entryMode: 'EXTERNAL' }),
        ],
      }),
    );
    expect(prisma.settlementPendingCharge.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ paymentMethod: 'MIXED' }),
      }),
    );
  });

  it('marks PAID + NOT_CONFIGURED when fiscal catalog is empty', async () => {
    saleForSatelliteRouted.mockResolvedValueOnce({ skipped: true, reason: 'recorded_no_device' });

    await payPendingCharge({
      pendingId: 'pending-1',
      paymentMethod: 'CASH',
    });

    expect(prisma.settlementPendingCharge.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'PAID',
          fiscalStatus: 'NOT_CONFIGURED',
          fiscalReceiptId: null,
        }),
      }),
    );
  });

  it('marks PAID + NOT_CONFIGURED on LIVE_DEVICE_REQUIRED instead of throwing', async () => {
    saleForSatelliteRouted.mockRejectedValueOnce(
      new MockFiscalError('LIVE_DEVICE_REQUIRED', 'no KKM'),
    );

    await payPendingCharge({
      pendingId: 'pending-1',
      paymentMethod: 'CARD',
    });

    expect(prisma.settlementPendingCharge.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'PAID',
          fiscalStatus: 'NOT_CONFIGURED',
        }),
      }),
    );
  });
});