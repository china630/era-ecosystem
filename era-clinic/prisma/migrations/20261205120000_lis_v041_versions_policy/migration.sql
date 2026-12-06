-- LIS v0.4.1: tenant retention policy, raw result versioning, device release mode (create-only)

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_auto_archive_hours" INTEGER NOT NULL DEFAULT 72;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_local_retention_days" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_archive_on_checkout" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "lab_raw_result" ADD COLUMN IF NOT EXISTS "supersedes_id" TEXT;
ALTER TABLE "lab_raw_result" ADD COLUMN IF NOT EXISTS "origin_raw_result_id" TEXT;
ALTER TABLE "lab_raw_result" ADD COLUMN IF NOT EXISTS "edited_by_user_id" TEXT;
ALTER TABLE "lab_raw_result" ADD COLUMN IF NOT EXISTS "edited_at" TIMESTAMP(3);
ALTER TABLE "lab_raw_result" ADD COLUMN IF NOT EXISTS "edit_reason" TEXT;
ALTER TABLE "lab_raw_result" ADD COLUMN IF NOT EXISTS "superseded_at" TIMESTAMP(3);
ALTER TABLE "lab_raw_result" ADD COLUMN IF NOT EXISTS "raw_frame" TEXT;

CREATE INDEX IF NOT EXISTS "lab_raw_result_origin_raw_result_id_idx" ON "lab_raw_result"("origin_raw_result_id");
CREATE INDEX IF NOT EXISTS "lab_raw_result_org_superseded_at_idx" ON "lab_raw_result"("organization_id", "superseded_at");
CREATE INDEX IF NOT EXISTS "lab_raw_result_org_current_version_idx"
  ON "lab_raw_result"("organization_id", "patient_ref_id", "device_code")
  WHERE "superseded_at" IS NULL;

ALTER TABLE "lis_device" ADD COLUMN IF NOT EXISTS "result_release_mode" TEXT NOT NULL DEFAULT 'confirm';