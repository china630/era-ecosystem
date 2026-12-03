import { z } from 'zod';

export const pendingPayTenderSchema = z.object({
  method: z.enum(['CASH', 'CARD']),
  amount: z.number().finite().positive(),
  bankTerminalId: z.string().max(64).optional(),
  rrn: z.string().max(64).optional(),
  authCode: z.string().max(32).optional(),
  terminalLabel: z.string().max(128).optional(),
});

export const pendingPayBodySchema = z
  .object({
    paymentMethod: z.enum(['CASH', 'CARD']).optional(),
    amount: z.number().finite().positive().optional(),
    tenders: z.array(pendingPayTenderSchema).min(1).max(12).optional(),
  })
  .refine((body) => (body.tenders?.length ?? 0) > 0 || body.paymentMethod != null, {
    message: 'paymentMethod or tenders required',
  });

export const pendingBasketPayBodySchema = z
  .object({
    basketRef: z.string().min(1).max(64),
    paymentMethod: z.enum(['CASH', 'CARD']).optional(),
    tenders: z.array(pendingPayTenderSchema).min(1).max(12).optional(),
  })
  .refine((body) => (body.tenders?.length ?? 0) > 0 || body.paymentMethod != null, {
    message: 'paymentMethod or tenders required',
  });