-- CreateEnum
CREATE TYPE "LabResultEntrySource" AS ENUM ('MANUAL', 'LIS');

-- CreateEnum
CREATE TYPE "LisConnectorStatus" AS ENUM ('PENDING', 'ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "LisSendMode" AS ENUM ('AUTO_SEND', 'TECH_REVIEW', 'CAPTURE_ONLY');

-- CreateEnum
CREATE TYPE "LabSpecimenStatus" AS ENUM ('LABELED', 'COLLECTED', 'RECEIVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "LisPrintJobStatus" AS ENUM ('QUEUED', 'SENT', 'PRINTED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "LisInboundResultSetState" AS ENUM ('APPLIED', 'HELD', 'UNMATCHED', 'DUPLICATE', 'REJECTED');

-- AlterTable
ALTER TABLE "DiagnosticService" ADD COLUMN "container_type" TEXT;

-- AlterTable
ALTER TABLE "LabOrderItem" ADD COLUMN "specimen_id" TEXT;

-- AlterTable
ALTER TABLE "LabResult" ADD COLUMN "entry_source" "LabResultEntrySource" NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "LabResult" ADD COLUMN "lis_device_id" TEXT;
ALTER TABLE "LabResult" ADD COLUMN "lis_result_set_id" TEXT;

-- CreateTable
CREATE TABLE "lis_connector" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "token_hash" TEXT,
    "hmac_required" BOOLEAN NOT NULL DEFAULT true,
    "status" "LisConnectorStatus" NOT NULL DEFAULT 'PENDING',
    "pairing_code_hash" TEXT,
    "pairing_expires_at" TIMESTAMP(3),
    "last_seen_at" TIMESTAMP(3),
    "app_version" TEXT,
    "machine_fingerprint" TEXT,
    "printer_name" TEXT,
    "printer_language" TEXT,
    "created_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lis_connector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lis_device" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "connector_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "profile_json" TEXT NOT NULL,
    "profile_version" INTEGER NOT NULL DEFAULT 1,
    "send_mode" "LisSendMode" NOT NULL DEFAULT 'AUTO_SEND',
    "host_query_enabled" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lis_device_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lis_code_map" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "device_code" TEXT NOT NULL,
    "analyte_code" TEXT NOT NULL,
    "service_code" TEXT,
    "unit_factor" DECIMAL(18,8),
    "unit_offset" DECIMAL(18,8),
    "orderable" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lis_code_map_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_specimen" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "lab_order_id" TEXT NOT NULL,
    "barcode" TEXT NOT NULL,
    "container_type" TEXT NOT NULL,
    "status" "LabSpecimenStatus" NOT NULL DEFAULT 'LABELED',
    "reject_reason" TEXT,
    "collected_at" TIMESTAMP(3),
    "collected_by_user_id" TEXT,
    "print_count" INTEGER NOT NULL DEFAULT 0,
    "last_printed_at" TIMESTAMP(3),
    "reserved_by_connector_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_specimen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_barcode_sequence" (
    "organization_id" TEXT NOT NULL,
    "next" BIGINT NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_barcode_sequence_pkey" PRIMARY KEY ("organization_id")
);

-- CreateTable
CREATE TABLE "lis_label_template" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "width_mm" INTEGER NOT NULL,
    "height_mm" INTEGER NOT NULL,
    "gap_mm" INTEGER NOT NULL DEFAULT 2,
    "body" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lis_label_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lis_print_job" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "connector_id" TEXT NOT NULL,
    "specimen_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "payload_cipher" TEXT NOT NULL,
    "copies" INTEGER NOT NULL DEFAULT 1,
    "status" "LisPrintJobStatus" NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "requested_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "acked_at" TIMESTAMP(3),

    CONSTRAINT "lis_print_job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lis_inbound_result_set" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "connector_id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "barcode" TEXT,
    "device_sample_id" TEXT,
    "payload_json" TEXT NOT NULL,
    "state" "LisInboundResultSetState" NOT NULL,
    "held_reason" TEXT,
    "specimen_id" TEXT,
    "lab_order_id" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lis_inbound_result_set_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lis_connector_token_hash_key" ON "lis_connector"("token_hash");

-- CreateIndex
CREATE INDEX "lis_connector_organizationId_idx" ON "lis_connector"("organizationId");

-- CreateIndex
CREATE INDEX "lis_connector_organizationId_status_idx" ON "lis_connector"("organizationId", "status");

-- CreateIndex
CREATE INDEX "lis_device_organizationId_idx" ON "lis_device"("organizationId");

-- CreateIndex
CREATE INDEX "lis_device_connector_id_idx" ON "lis_device"("connector_id");

-- CreateIndex
CREATE UNIQUE INDEX "lis_code_map_device_id_device_code_key" ON "lis_code_map"("device_id", "device_code");

-- CreateIndex
CREATE INDEX "lis_code_map_organizationId_idx" ON "lis_code_map"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "lab_specimen_organizationId_barcode_key" ON "lab_specimen"("organizationId", "barcode");

-- CreateIndex
CREATE INDEX "lab_specimen_lab_order_id_idx" ON "lab_specimen"("lab_order_id");

-- CreateIndex
CREATE INDEX "lab_specimen_organizationId_status_idx" ON "lab_specimen"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "lis_label_template_organizationId_name_key" ON "lis_label_template"("organizationId", "name");

-- CreateIndex
CREATE INDEX "lis_label_template_organizationId_idx" ON "lis_label_template"("organizationId");

-- CreateIndex
CREATE INDEX "lis_print_job_connector_id_status_idx" ON "lis_print_job"("connector_id", "status");

-- CreateIndex
CREATE INDEX "lis_print_job_organizationId_idx" ON "lis_print_job"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "lis_inbound_result_set_idempotency_key_key" ON "lis_inbound_result_set"("idempotency_key");

-- CreateIndex
CREATE INDEX "lis_inbound_result_set_organizationId_state_idx" ON "lis_inbound_result_set"("organizationId", "state");

-- CreateIndex
CREATE INDEX "lis_inbound_result_set_connector_id_idx" ON "lis_inbound_result_set"("connector_id");

-- CreateIndex
CREATE INDEX "LabOrderItem_specimen_id_idx" ON "LabOrderItem"("specimen_id");

-- CreateIndex
CREATE INDEX "LabResult_lis_result_set_id_idx" ON "LabResult"("lis_result_set_id");

-- AddForeignKey
ALTER TABLE "LabOrderItem" ADD CONSTRAINT "LabOrderItem_specimen_id_fkey" FOREIGN KEY ("specimen_id") REFERENCES "lab_specimen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lis_device" ADD CONSTRAINT "lis_device_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "lis_connector"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lis_code_map" ADD CONSTRAINT "lis_code_map_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "lis_device"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_specimen" ADD CONSTRAINT "lab_specimen_lab_order_id_fkey" FOREIGN KEY ("lab_order_id") REFERENCES "LabOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lis_print_job" ADD CONSTRAINT "lis_print_job_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "lis_connector"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lis_print_job" ADD CONSTRAINT "lis_print_job_specimen_id_fkey" FOREIGN KEY ("specimen_id") REFERENCES "lab_specimen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lis_print_job" ADD CONSTRAINT "lis_print_job_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "lis_label_template"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lis_inbound_result_set" ADD CONSTRAINT "lis_inbound_result_set_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "lis_connector"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lis_inbound_result_set" ADD CONSTRAINT "lis_inbound_result_set_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "lis_device"("id") ON DELETE CASCADE ON UPDATE CASCADE;