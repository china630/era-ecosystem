-- LIS device runtime config (Wave E / §11.2) — create-only
ALTER TABLE "lis_device" ADD COLUMN IF NOT EXISTS "config" TEXT;
