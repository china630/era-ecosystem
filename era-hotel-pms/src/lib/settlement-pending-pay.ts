import type { Tender } from '@era/fiscal';

export type PendingPayTenderInput = {
  method: 'CASH' | 'CARD';
  amount: number;
  bankTerminalId?: string;
  rrn?: string;
  authCode?: string;
  terminalLabel?: string;
};

export type SettlementPaymentLine = {
  method: string;
  amount: number;
  bankTerminalId?: string;
  rrn?: string;
  authCode?: string;
  terminalLabel?: string;
};

export type PendingFiscalStatus = 'DONE' | 'NOT_CONFIGURED' | 'PENDING';

export function normalizePendingPayTenders(
  input: { paymentMethod?: 'CASH' | 'CARD'; amount?: number; tenders?: PendingPayTenderInput[] },
  expectedTotal: number,
): { tenders: PendingPayTenderInput[]; paymentMethodLabel: string } {
  let tenders: PendingPayTenderInput[];
  if (input.tenders && input.tenders.length > 0) {
    tenders = input.tenders.map((row) => ({
      method: row.method,
      amount: row.amount,
      bankTerminalId: row.bankTerminalId?.trim() || undefined,
      rrn: row.rrn?.trim() || undefined,
      authCode: row.authCode?.trim() || undefined,
      terminalLabel: row.terminalLabel?.trim() || undefined,
    }));
  } else if (input.paymentMethod) {
    const amount = input.amount ?? expectedTotal;
    tenders = [{ method: input.paymentMethod, amount }];
  } else {
    throw new Error('paymentMethod or tenders required');
  }

  const total = tenders.reduce((sum, t) => sum + t.amount, 0);
  if (Math.abs(total - expectedTotal) > 0.01) {
    throw new Error('Payment tenders must sum to the pending amount');
  }

  for (const row of tenders) {
    if (row.amount <= 0) throw new Error('Each tender amount must be positive');
    if (row.method !== 'CASH' && row.method !== 'CARD') {
      throw new Error('Unsupported tender method');
    }
  }

  const methods = new Set(tenders.map((t) => t.method));
  let paymentMethodLabel: string;
  if (methods.size > 1) paymentMethodLabel = 'MIXED';
  else if (tenders.length > 1 && tenders[0]?.method === 'CARD') paymentMethodLabel = 'CARD';
  else paymentMethodLabel = tenders[0]?.method ?? 'CASH';

  return { tenders, paymentMethodLabel };
}

/** Hub reception pay: card is always external-terminal flow (no kit bankAuthorize). */
export function buildFiscalTendersForHubPay(tenders: PendingPayTenderInput[]): Tender[] {
  return tenders.map((row) => {
    if (row.method === 'CASH') {
      return { method: 'CASH', amount: row.amount };
    }
    const external: Tender['external'] = {};
    if (row.rrn) external.rrn = row.rrn;
    if (row.authCode) external.authCode = row.authCode;
    if (row.terminalLabel) external.terminalLabel = row.terminalLabel;
    return {
      method: 'CARD',
      amount: row.amount,
      entryMode: 'EXTERNAL',
      external: Object.keys(external).length > 0 ? external : {},
    };
  });
}

export function paymentLinesFromTenders(tenders: PendingPayTenderInput[]): SettlementPaymentLine[] {
  return tenders.map((row) => ({
    method: row.method,
    amount: row.amount,
    ...(row.bankTerminalId ? { bankTerminalId: row.bankTerminalId } : {}),
    ...(row.rrn ? { rrn: row.rrn } : {}),
    ...(row.authCode ? { authCode: row.authCode } : {}),
    ...(row.terminalLabel ? { terminalLabel: row.terminalLabel } : {}),
  }));
}

export function fiscalStatusFromSaleOutcome(
  outcome:
    | { skipped?: boolean; skipReason?: string; reason?: string }
    | { receiptId?: string }
    | undefined,
  error?: { code?: string; name?: string } | null,
): PendingFiscalStatus {
  if (error?.code === 'LIVE_DEVICE_REQUIRED' || error?.name === 'FiscalError') {
    if (error.code === 'LIVE_DEVICE_REQUIRED') return 'NOT_CONFIGURED';
  }
  if (!outcome) return 'NOT_CONFIGURED';
  if ('skipped' in outcome && outcome.skipped) return 'NOT_CONFIGURED';
  if ('reason' in outcome && outcome.reason === 'recorded_no_device') return 'NOT_CONFIGURED';
  if ('receiptId' in outcome && outcome.receiptId) return 'DONE';
  return 'NOT_CONFIGURED';
}