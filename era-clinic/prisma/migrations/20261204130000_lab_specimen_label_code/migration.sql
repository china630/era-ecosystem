-- LIS v0.4 stage 4: printable patient ID on specimen labels (internal barcode unchanged).
ALTER TABLE "lab_specimen" ADD COLUMN IF NOT EXISTS "label_code" TEXT;