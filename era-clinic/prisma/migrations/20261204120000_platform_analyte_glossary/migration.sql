-- ERA LIS v0.4 stage 3: platform analyte glossary (create-only)

ALTER TABLE "analyte_dictionary" ADD COLUMN IF NOT EXISTS "loinc_code" TEXT;
ALTER TABLE "analyte_dictionary" ADD COLUMN IF NOT EXISTS "ucum_unit" TEXT;
ALTER TABLE "analyte_dictionary" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'ACTIVE';

CREATE TABLE IF NOT EXISTS "instrument_analyte_alias" (
    "id" TEXT NOT NULL,
    "vendor" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "firmware_from" TEXT,
    "firmware_to" TEXT,
    "protocol" TEXT NOT NULL,
    "key_kind" TEXT NOT NULL,
    "device_code" TEXT,
    "device_name_norm" TEXT,
    "device_unit" TEXT,
    "analyte_code" TEXT NOT NULL,
    "unit_factor" DECIMAL(18,8),
    "unit_offset" DECIMAL(18,8),
    "evidence" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "source_ref" TEXT,
    "note" TEXT,
    "superseded_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instrument_analyte_alias_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "instrument_analyte_alias_lookup_idx"
    ON "instrument_analyte_alias"("vendor", "model", "protocol", "key_kind", "device_code", "device_name_norm", "firmware_from");

CREATE UNIQUE INDEX IF NOT EXISTS "instrument_analyte_alias_unique_key"
    ON "instrument_analyte_alias"("vendor", "model", "protocol", "key_kind", "device_code", "device_name_norm", "firmware_from");

ALTER TABLE "lis_code_map" ADD COLUMN IF NOT EXISTS "state" TEXT NOT NULL DEFAULT 'CONFIRMED';
ALTER TABLE "lis_code_map" ADD COLUMN IF NOT EXISTS "alias_id" TEXT;

ALTER TABLE "lis_device" ADD COLUMN IF NOT EXISTS "vendor" TEXT;
ALTER TABLE "lis_device" ADD COLUMN IF NOT EXISTS "model" TEXT;
ALTER TABLE "lis_device" ADD COLUMN IF NOT EXISTS "protocol" TEXT;