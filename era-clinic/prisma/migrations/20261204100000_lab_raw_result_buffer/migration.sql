-- ERA LIS v0.4: raw result buffer + distribution jobs (create-only, idempotent)

CREATE TABLE IF NOT EXISTS "lab_raw_result" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "entered_by_user_id" TEXT,
    "connector_id" TEXT,
    "lis_device_id" TEXT,
    "device_name" TEXT,
    "vendor" TEXT,
    "model" TEXT,
    "firmware" TEXT,
    "protocol" TEXT,
    "patient_id_raw" TEXT,
    "patient_ref_id" TEXT,
    "sample_key" TEXT,
    "lab_order_id_hint" TEXT,
    "device_code" TEXT NOT NULL,
    "device_name_obx" TEXT,
    "value_raw" TEXT NOT NULL,
    "unit_raw" TEXT,
    "ref_raw" TEXT,
    "device_flags_json" TEXT,
    "observed_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "analyte_code" TEXT,
    "value_norm" TEXT,
    "unit_norm" TEXT,
    "unit_converted" BOOLEAN NOT NULL DEFAULT false,
    "dist_state" TEXT NOT NULL DEFAULT 'PENDING',
    "dist_reason" TEXT,
    "dist_attempts" INTEGER NOT NULL DEFAULT 0,
    "distributed_at" TIMESTAMP(3),
    "lab_result_id" TEXT,
    "lab_device_result_id" TEXT,
    "conflict_lab_result_id" TEXT,
    "superseded_by_id" TEXT,
    "close_reason" TEXT,
    "closed_by_user_id" TEXT,
    "dedupe_key" TEXT NOT NULL,

    CONSTRAINT "lab_raw_result_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "lab_raw_result_dedupe_key_key" ON "lab_raw_result"("dedupe_key");
CREATE INDEX IF NOT EXISTS "lab_raw_result_org_dist_received_idx" ON "lab_raw_result"("organization_id", "dist_state", "received_at");
CREATE INDEX IF NOT EXISTS "lab_raw_result_org_patient_dist_idx" ON "lab_raw_result"("organization_id", "patient_ref_id", "dist_state");
CREATE INDEX IF NOT EXISTS "lab_raw_result_org_patient_raw_idx" ON "lab_raw_result"("organization_id", "patient_id_raw");
CREATE INDEX IF NOT EXISTS "lab_raw_result_org_connector_received_idx" ON "lab_raw_result"("organization_id", "connector_id", "received_at");

CREATE TABLE IF NOT EXISTS "lab_distribution_job" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "patient_ref_id" TEXT,
    "raw_result_id" TEXT,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "run_after" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lab_distribution_job_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "lab_distribution_job_org_status_run_after_idx" ON "lab_distribution_job"("organization_id", "status", "run_after");
CREATE UNIQUE INDEX IF NOT EXISTS "lab_distribution_job_org_patient_pending_key"
    ON "lab_distribution_job"("organization_id", "patient_ref_id")
    WHERE "status" = 'PENDING' AND "patient_ref_id" IS NOT NULL;

ALTER TABLE "lab_device_result" ADD COLUMN IF NOT EXISTS "raw_result_id" TEXT;
ALTER TABLE "LabResult" ADD COLUMN IF NOT EXISTS "raw_result_id" TEXT;
ALTER TABLE "LabResult" ADD COLUMN IF NOT EXISTS "value_raw" TEXT;