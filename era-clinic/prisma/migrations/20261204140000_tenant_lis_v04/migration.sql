-- LIS v0.4 stage 6 prep: Finecare UDP opt-in per tenant.
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_finecare_udp_enabled" BOOLEAN NOT NULL DEFAULT false;