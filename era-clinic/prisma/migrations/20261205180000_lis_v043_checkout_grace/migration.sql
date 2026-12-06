-- LIS v0.4.3: checkout grace + departure queue (create-only)

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_checkout_grace_hours" INTEGER NOT NULL DEFAULT 24;

CREATE TABLE IF NOT EXISTS "lis_patient_departed" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "patient_ref_id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "departed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "process_after" TIMESTAMP(3) NOT NULL,
    "processed_at" TIMESTAMP(3),
    "archived_count" INTEGER,
    CONSTRAINT "lis_patient_departed_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "lis_patient_departed_due_idx"
  ON "lis_patient_departed"("organization_id", "process_after", "processed_at");

CREATE INDEX IF NOT EXISTS "lis_patient_departed_patient_idx"
  ON "lis_patient_departed"("organization_id", "patient_ref_id");
