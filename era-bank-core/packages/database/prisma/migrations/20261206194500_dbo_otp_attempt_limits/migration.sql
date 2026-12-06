-- SEC-AUTH-01: per-challenge verify counter. Existing rows stay usable (defaults).
ALTER TABLE "dbo_otp_challenges" ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "dbo_otp_challenges" ADD COLUMN IF NOT EXISTS "max_attempts" INTEGER NOT NULL DEFAULT 5;
