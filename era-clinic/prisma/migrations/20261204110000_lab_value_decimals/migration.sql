-- ERA LIS v0.4 stage 2: analyte display decimals (create-only)

ALTER TABLE "analyte_dictionary" ADD COLUMN IF NOT EXISTS "decimals" INTEGER;
ALTER TABLE "DiagnosticAnalyte" ADD COLUMN IF NOT EXISTS "decimals" INTEGER;
ALTER TABLE "lis_code_map" ADD COLUMN IF NOT EXISTS "decimals" INTEGER;