-- Lab connector v0.3.2: device result storage, release policy columns (create-only)
CREATE TYPE "LabDeviceResultRelease" AS ENUM ('UNRELEASED', 'RELEASED', 'ARCHIVED');
CREATE TYPE "LabDeviceResultRecognition" AS ENUM ('RECOGNIZED', 'UNRECOGNIZED');

CREATE TABLE "lab_device_result" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "patient_ref_id" TEXT NOT NULL,
    "visit_id" TEXT,
    "clinical_episode_id" TEXT,
    "source_lab_order_id" TEXT,
    "source_specimen_id" TEXT,
    "lis_result_set_id" TEXT,
    "lis_device_id" TEXT,
    "device_name" TEXT,
    "connector_id" TEXT,
    "device_code" TEXT NOT NULL,
    "analyte_code" TEXT,
    "recognition" "LabDeviceResultRecognition" NOT NULL,
    "release" "LabDeviceResultRelease" NOT NULL DEFAULT 'UNRELEASED',
    "value" TEXT NOT NULL,
    "unit" TEXT,
    "ref_min" TEXT,
    "ref_max" TEXT,
    "flag" "LabResultFlag" NOT NULL DEFAULT 'NORMAL',
    "device_flags_json" TEXT,
    "observed_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "released_lab_order_item_id" TEXT,
    "released_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "archive_reason" TEXT,
    "dedupe_key" TEXT NOT NULL,

    CONSTRAINT "lab_device_result_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lab_device_result_dedupe_key_key" ON "lab_device_result"("dedupe_key");
CREATE INDEX "lab_device_result_organization_id_patient_ref_id_release_idx" ON "lab_device_result"("organization_id", "patient_ref_id", "release");
CREATE INDEX "lab_device_result_organization_id_release_received_at_idx" ON "lab_device_result"("organization_id", "release", "received_at");
CREATE INDEX "lab_device_result_organization_id_analyte_code_idx" ON "lab_device_result"("organization_id", "analyte_code");

ALTER TABLE "LabOrderItem" ADD COLUMN IF NOT EXISTS "fulfilled_from_specimen_id" TEXT;
ALTER TABLE "LabOrderItem" ADD COLUMN IF NOT EXISTS "fulfilled_from_at" TIMESTAMP(3);
ALTER TABLE "LabOrderItem" ADD COLUMN IF NOT EXISTS "fulfilled_auto" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "DiagnosticService" ADD COLUMN IF NOT EXISTS "stability_hours" INTEGER;
ALTER TABLE "DiagnosticService" ADD COLUMN IF NOT EXISTS "auto_publish" BOOLEAN;
ALTER TABLE "DiagnosticService" ADD COLUMN IF NOT EXISTS "fulfill_required_codes_json" TEXT;

ALTER TABLE "DiagnosticAnalyte" ADD COLUMN IF NOT EXISTS "stability_hours" INTEGER;
ALTER TABLE "DiagnosticAnalyte" ADD COLUMN IF NOT EXISTS "auto_publish" BOOLEAN;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lab_stability_default_hours" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lab_auto_publish_default" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lab_unreleased_archive_days" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_auto_archive_days" INTEGER NOT NULL DEFAULT 7;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_retention_days" INTEGER NOT NULL DEFAULT 90;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_highlight_hours" INTEGER NOT NULL DEFAULT 24;