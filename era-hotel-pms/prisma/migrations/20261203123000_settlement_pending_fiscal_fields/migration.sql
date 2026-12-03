ALTER TABLE "SettlementPendingCharge" ADD COLUMN IF NOT EXISTS "paymentTendersJson" TEXT;
ALTER TABLE "SettlementPendingCharge" ADD COLUMN IF NOT EXISTS "fiscalReceiptNo" TEXT;
ALTER TABLE "SettlementPendingCharge" ADD COLUMN IF NOT EXISTS "fiscalStatus" TEXT;