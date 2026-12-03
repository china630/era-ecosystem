import type {
  SettlementPendingStatus,
  SettlementSourceSystem,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requestOrganizationId } from '@/lib/request-organization';
import { decimalToNumber, toDecimal } from '@/lib/decimal';
import { getCurrentBusinessDate } from '@/lib/services/business-date.service';
import type { PendingPayTenderInput } from '@/lib/settlement-pending-pay';
import {
  buildFiscalTendersForHubPay,
  fiscalStatusFromSaleOutcome,
  normalizePendingPayTenders,
  paymentLinesFromTenders,
  type PendingFiscalStatus,
  type SettlementPaymentLine,
} from '@/lib/settlement-pending-pay';

export type CreatePendingInput = {
  sourceSystem: SettlementSourceSystem;
  sourceOrgId: string;
  sourceRef: string;
  idempotencyKey: string;
  amount: number;
  sku?: string | null;
  qty?: number;
  revenueCode?: string | null;
  currency?: string;
  description: string;
  payerLabel?: string;
  globalPersonId?: string;
  reservationId?: string;
  basketRef?: string | null;
  businessDate?: Date;
};

export type PayPendingInput = {
  pendingId: string;
  paymentMethod?: 'CASH' | 'CARD';
  amount?: number;
  tenders?: PendingPayTenderInput[];
};

export type PayPendingBasketInput = {
  basketRef: string;
  paymentMethod?: 'CASH' | 'CARD';
  tenders?: PendingPayTenderInput[];
};

type PendingFiscalOutcome = {
  fiscalReceiptId: string | null;
  fiscalQrPayload: string | null;
  fiscalReceiptNo: string | null;
  fiscalStatus: PendingFiscalStatus;
};

async function fiscalizePendingSale(params: {
  documentRef: string;
  description: string;
  qty: number;
  unitPrice: number;
  lines?: Array<{ name: string; qty: number; unitPrice: number }>;
  tenders: PendingPayTenderInput[];
}): Promise<PendingFiscalOutcome> {
  const empty: PendingFiscalOutcome = {
    fiscalReceiptId: null,
    fiscalQrPayload: null,
    fiscalReceiptNo: null,
    fiscalStatus: 'NOT_CONFIGURED',
  };
  const total = params.tenders.reduce((s, t) => s + t.amount, 0);
  if (total <= 0) return empty;

  const hasCashLike = params.tenders.some((t) => t.method === 'CASH' || t.method === 'CARD');
  if (!hasCashLike) return empty;

  const { saleForSatelliteRouted, isFiscalSkipped, FiscalError } = await import('@era/satellite-kit');
  const { requestOrganizationId } = await import('@/lib/request-organization');
  const orgId = requestOrganizationId();
  const { ensureOpenCashShift } = await import('@/lib/services/cash-shift.service');
  const shift = await ensureOpenCashShift();

  try {
    const outcome = await saleForSatelliteRouted({
      documentRef: params.documentRef,
      organizationId: orgId,
      registerRef: shift.registerId,
      fiscalDeviceId: shift.fiscalDeviceId ?? undefined,
      shiftFiscalDeviceId: shift.fiscalDeviceId ?? undefined,
      lines: params.lines?.length
        ? params.lines
        : [
            {
              name: params.description || 'Settlement',
              qty: params.qty || 1,
              unitPrice: params.unitPrice,
            },
          ],
      tenders: buildFiscalTendersForHubPay(params.tenders),
    });

    if (isFiscalSkipped(outcome)) {
      return { ...empty, fiscalStatus: 'NOT_CONFIGURED' };
    }
    if ('receiptId' in outcome && outcome.receiptId) {
      return {
        fiscalReceiptId: outcome.receiptId,
        fiscalQrPayload: outcome.qrPayload ?? null,
        fiscalReceiptNo: outcome.receiptId,
        fiscalStatus: 'DONE',
      };
    }
    return { ...empty, fiscalStatus: fiscalStatusFromSaleOutcome(outcome) };
  } catch (e) {
    console.error('KKM sale failed for pending settlement', e);
    const code =
      e instanceof FiscalError
        ? e.code
        : e && typeof e === 'object' && 'code' in e
          ? String((e as { code?: string }).code)
          : undefined;
    const name = e instanceof Error ? e.name : undefined;
    if (code === 'LIVE_DEVICE_REQUIRED' || name === 'FiscalError') {
      return { ...empty, fiscalStatus: fiscalStatusFromSaleOutcome(undefined, { code, name }) };
    }
    return { ...empty, fiscalStatus: 'NOT_CONFIGURED' };
  }
}

function hubCallbackBaseUrl(sourceSystem: SettlementSourceSystem): string | null {
  if (sourceSystem === 'FNB_POS') {
    return (
      process.env.FNB_POS_URL?.trim() ||
      process.env.NEXT_PUBLIC_FNB_POS_URL?.trim() ||
      process.env.NEXT_PUBLIC_SATELLITE_FNB_POS_URL?.trim() ||
      null
    );
  }
  if (sourceSystem === 'CLINIC') {
    return (
      process.env.CLINIC_URL?.trim() ||
      process.env.NEXT_PUBLIC_CLINIC_WEB_URL?.trim() ||
      process.env.NEXT_PUBLIC_SATELLITE_CLINIC_URL?.trim() ||
      null
    );
  }
  if (sourceSystem === 'RETAIL') {
    return (
      process.env.RETAIL_POS_URL?.trim() ||
      process.env.NEXT_PUBLIC_RETAIL_POS_URL?.trim() ||
      process.env.NEXT_PUBLIC_SATELLITE_RETAIL_POS_URL?.trim() ||
      null
    );
  }
  return null;
}

function bridgeSecret(): string | null {
  return (
    process.env.POS_BRIDGE_SECRET?.trim() ||
    process.env.CLINIC_BRIDGE_SECRET?.trim() ||
    null
  );
}

export async function findPendingByIdempotencyKey(idempotencyKey: string) {
  return prisma.settlementPendingCharge.findFirst({ where: { idempotencyKey } });
}

export async function createPendingCharge(input: CreatePendingInput) {
  const revenueCode = input.revenueCode?.trim() || '';
  if (input.amount !== 0 && !revenueCode) {
    throw new Error('revenueCode is required for a pending charge with amount');
  }

  const existing = await findPendingByIdempotencyKey(input.idempotencyKey);
  if (existing) {
    const existingCode = existing.revenueCode?.trim() || '';
    if (decimalToNumber(existing.amount) !== 0 && !existingCode) {
      if (!revenueCode) {
        throw new Error('revenueCode is required for a pending charge with amount');
      }
      const healed = await prisma.settlementPendingCharge.update({
        where: { id: existing.id },
        data: { revenueCode },
      });
      return { charge: healed, idempotent: true as const };
    }
    return { charge: existing, idempotent: true as const };
  }

  const businessDate = input.businessDate ?? (await getCurrentBusinessDate());
  const charge = await prisma.settlementPendingCharge.create({
    data: {
      organizationId: requestOrganizationId(),
      sourceSystem: input.sourceSystem,
      sourceOrgId: input.sourceOrgId,
      sourceRef: input.sourceRef,
      idempotencyKey: input.idempotencyKey,
      amount: toDecimal(input.amount),
      sku: input.sku?.trim() || null,
      qty:
        input.qty != null && Number.isFinite(input.qty) && input.qty !== 0
          ? Math.trunc(input.qty)
          : 1,
      revenueCode: revenueCode || null,
      currency: input.currency ?? 'AZN',
      description: input.description,
      payerLabel: input.payerLabel,
      globalPersonId: input.globalPersonId,
      reservationId: input.reservationId,
      basketRef: input.basketRef?.trim() || null,
      businessDate,
    },
  });
  return { charge, idempotent: false as const };
}

export async function listPendingCharges(status: SettlementPendingStatus = 'PENDING') {
  return prisma.settlementPendingCharge.findMany({
    where: { status },
    orderBy: { createdAt: 'asc' },
    take: 200,
  });
}

export async function getPendingSummary(businessDate?: Date) {
  const date = businessDate ?? (await getCurrentBusinessDate());
  const pendingCount = await prisma.settlementPendingCharge.count({
    where: { status: 'PENDING', businessDate: date },
  });
  return { pendingCount, businessDate: date };
}

async function notifySourceSettlementConfirmed(
  charge: {
    id: string;
    sourceSystem: SettlementSourceSystem;
    sourceRef: string;
    sourceOrgId: string;
  },
  payload: {
    paymentMethod: string;
    paymentLines: SettlementPaymentLine[];
    fiscalStatus: PendingFiscalStatus;
    fiscalReceiptId: string | null;
    fiscalReceiptNo: string | null;
    fiscalQr: string | null;
  },
) {
  const base = hubCallbackBaseUrl(charge.sourceSystem);
  const secret = bridgeSecret();
  if (!base || !secret) {
    console.warn('Settlement callback skipped: missing URL or bridge secret', {
      sourceSystem: charge.sourceSystem,
    });
    return { dispatched: false as const, reason: 'not_configured' };
  }

  const res = await fetch(`${base.replace(/\/$/, '')}/api/integration/settlement-confirmed`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-pos-bridge-secret': secret,
      Authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify({
      pendingId: charge.id,
      sourceRef: charge.sourceRef,
      paymentMethod: payload.paymentMethod,
      paymentLines: payload.paymentLines,
      fiscalStatus: payload.fiscalStatus,
      fiscalReceiptId: payload.fiscalReceiptId,
      fiscalReceiptNo: payload.fiscalReceiptNo,
      fiscalQr: payload.fiscalQr,
      organizationId: charge.sourceOrgId,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Settlement callback failed: ${res.status} ${text}`);
  }
  return { dispatched: true as const };
}

export async function payPendingBasket(input: PayPendingBasketInput) {
  const basketRef = input.basketRef.trim();
  if (!basketRef) throw new Error('basketRef required');
  const { requestOrganizationId } = await import('@/lib/request-organization');
  const orgId = requestOrganizationId();
  const rows = await prisma.settlementPendingCharge.findMany({
    where: { organizationId: orgId, basketRef, status: 'PENDING' },
    orderBy: { createdAt: 'asc' },
  });
  if (rows.length === 0) throw new Error('Basket is empty');

  const { getCurrentBusinessDate } = await import('@/lib/services/business-date.service');
  const { assertYearBoundaryAllows } = await import('@/lib/services/year-boundary.service');
  const businessDate = await getCurrentBusinessDate();
  await assertYearBoundaryAllows(businessDate);
  const { ensureOpenCashShift } = await import('@/lib/services/cash-shift.service');
  const shift = await ensureOpenCashShift();

  const total = rows.reduce((sum, row) => sum + decimalToNumber(row.amount), 0);
  const { tenders, paymentMethodLabel } = normalizePendingPayTenders(input, total);
  const paymentLines = paymentLinesFromTenders(tenders);
  const paymentTendersJson = JSON.stringify(paymentLines);
  const fiscal = await fiscalizePendingSale({
    documentRef: basketRef,
    description: rows[0]?.description || 'Settlement basket',
    qty: 1,
    unitPrice: total,
    lines: rows.map((row) => ({
      name: row.description || 'Settlement',
      qty: row.qty || 1,
      unitPrice: decimalToNumber(row.amount),
    })),
    tenders,
  });

  const paidAt = new Date();
  await prisma.settlementPendingCharge.updateMany({
    where: { id: { in: rows.map((row) => row.id) }, status: 'PENDING' },
    data: {
      status: 'PAID',
      cashShiftId: shift.id,
      paymentMethod: paymentMethodLabel,
      paymentTendersJson,
      fiscalReceiptId: fiscal.fiscalReceiptId,
      fiscalReceiptNo: fiscal.fiscalReceiptNo,
      fiscalQrPayload: fiscal.fiscalQrPayload,
      fiscalStatus: fiscal.fiscalStatus,
      paidAt,
      businessDate,
    },
  });

  const callbackPayload = {
    paymentMethod: paymentMethodLabel,
    paymentLines,
    fiscalStatus: fiscal.fiscalStatus,
    fiscalReceiptId: fiscal.fiscalReceiptId,
    fiscalReceiptNo: fiscal.fiscalReceiptNo,
    fiscalQr: fiscal.fiscalQrPayload,
  };

  const failed: string[] = [];
  for (const row of rows) {
    try {
      await notifySourceSettlementConfirmed(row, callbackPayload);
    } catch (err) {
      console.error('settlement callback failed', row.id, err);
      failed.push(row.sourceRef);
    }
  }
  // Hotel money is already PAID — do not 500 the cashier. UI reloads the pending list.
  return {
    basketRef,
    count: rows.length,
    total,
    fiscalReceiptId: fiscal.fiscalReceiptId,
    fiscalStatus: fiscal.fiscalStatus,
    ...(failed.length > 0
      ? {
          warning: `Paid, but clinic did not confirm: ${failed.join(', ')}`,
          callbackFailed: failed,
        }
      : {}),
  };
}

export async function payPendingCharge(input: PayPendingInput) {
  const pending = await prisma.settlementPendingCharge.findUnique({
    where: { id: input.pendingId },
  });
  if (!pending) throw new Error('Pending charge not found');
  if (pending.status !== 'PENDING') {
    throw new Error(`Pending charge is ${pending.status}`);
  }

  const expected = decimalToNumber(pending.amount);
  if (input.amount != null && !input.tenders?.length && Math.abs(input.amount - expected) > 0.01) {
    throw new Error('Payment amount must match pending charge');
  }

  const { tenders, paymentMethodLabel } = normalizePendingPayTenders(input, expected);
  const paymentLines = paymentLinesFromTenders(tenders);
  const paymentTendersJson = JSON.stringify(paymentLines);

  const { getCurrentBusinessDate } = await import('@/lib/services/business-date.service');
  const { assertYearBoundaryAllows } = await import('@/lib/services/year-boundary.service');
  const businessDate = await getCurrentBusinessDate();
  await assertYearBoundaryAllows(businessDate);

  const { ensureOpenCashShift } = await import('@/lib/services/cash-shift.service');
  const shift = await ensureOpenCashShift();

  const fiscal = await fiscalizePendingSale({
    documentRef: pending.id,
    description: pending.description || 'Settlement',
    qty: pending.qty || 1,
    unitPrice: expected,
    tenders,
  });

  const paid = await prisma.settlementPendingCharge.update({
    where: { id: pending.id },
    data: {
      status: 'PAID',
      cashShiftId: shift.id,
      paymentMethod: paymentMethodLabel,
      paymentTendersJson,
      fiscalReceiptId: fiscal.fiscalReceiptId,
      fiscalReceiptNo: fiscal.fiscalReceiptNo,
      fiscalQrPayload: fiscal.fiscalQrPayload,
      fiscalStatus: fiscal.fiscalStatus,
      paidAt: new Date(),
      businessDate,
    },
  });

  const callbackPayload = {
    paymentMethod: paymentMethodLabel,
    paymentLines,
    fiscalStatus: fiscal.fiscalStatus,
    fiscalReceiptId: fiscal.fiscalReceiptId,
    fiscalReceiptNo: fiscal.fiscalReceiptNo,
    fiscalQr: fiscal.fiscalQrPayload,
  };

  try {
    await notifySourceSettlementConfirmed(paid, callbackPayload);
    return paid;
  } catch (err) {
    console.error('settlement callback failed', paid.id, err);
    return {
      ...paid,
      warning: `Paid, but clinic did not confirm: ${paid.sourceRef}`,
      callbackFailed: [paid.sourceRef],
    };
  }
}

async function notifyClinicPaidVoid(pending: {
  sourceSystem: string;
  sourceOrgId: string;
  sourceRef: string;
}) {
  if (pending.sourceSystem !== 'CLINIC') return;
  const clinicBase = (process.env.CLINIC_URL ?? process.env.ERA_CLINIC_URL ?? '').replace(/\/$/, '');
  const token = process.env.SATELLITE_EVENT_SERVICE_TOKEN?.trim() ?? '';
  if (!clinicBase || !token) return;
  const res = await fetch(`${clinicBase}/api/internal/v1/extras/hotel-void`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      organizationId: pending.sourceOrgId,
      orderId: pending.sourceRef,
      externalTicketId: (
        await import('@era/satellite-kit/integration/folio-charge-ref')
      ).clinicProcedureTicketRef(pending.sourceRef),
    }),
  }).catch(() => null);
  if (!res?.ok) return;
  const body = (await res.json()) as { reason?: string; data?: { reason?: string } };
  if ((body.reason ?? body.data?.reason) === 'received') {
    throw new Error('Clinic refused the void — procedure already received');
  }
}

export async function voidPendingCharge(pendingId: string, reason: string) {
  const pending = await prisma.settlementPendingCharge.findUnique({
    where: { id: pendingId },
  });
  if (!pending) throw new Error('Pending charge not found');
  if (pending.status !== 'PENDING' && pending.status !== 'PAID') {
    throw new Error(`Cannot void charge in status ${pending.status}`);
  }
  if (!reason.trim()) throw new Error('Void reason required');
  if (pending.status === 'PAID') {
    if (pending.sourceSystem !== 'CLINIC') {
      throw new Error(`Cannot void charge in status ${pending.status}`);
    }
    await notifyClinicPaidVoid(pending);
  }

  return prisma.settlementPendingCharge.update({
    where: { id: pendingId },
    data: {
      status: 'VOID',
      voidReason: reason.trim(),
      voidedAt: new Date(),
    },
  });
}

export async function assertNoOpenPendingForNightAudit(
  policy: 'BLOCK' | 'WARN',
  businessDate?: Date,
) {
  const { pendingCount, businessDate: date } = await getPendingSummary(businessDate);
  if (pendingCount === 0) {
    return { pendingCount: 0, blocked: false, note: null as string | null };
  }
  const note = `${pendingCount} pending settlement charge(s) for ${date.toISOString().slice(0, 10)}`;
  if (policy === 'BLOCK') {
    throw new Error(`Close pending settlements before night audit: ${note}`);
  }
  return { pendingCount, blocked: false, note };
}
