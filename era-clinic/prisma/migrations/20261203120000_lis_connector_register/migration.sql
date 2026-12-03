-- ERA Lab Connector 0.3.1: self-registration with admin approval (create-only).
-- New enum value is only added here, never used in this migration (PG enum-in-transaction rule).
ALTER TYPE "LisConnectorStatus" ADD VALUE IF NOT EXISTS 'REJECTED';

ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "install_id" TEXT;
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "hostname" TEXT;
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "requested_by_user_id" TEXT;
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "approved_by_user_id" TEXT;
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "approved_at" TIMESTAMP(3);
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "rejected_by_user_id" TEXT;
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "rejected_at" TIMESTAMP(3);
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "status_reason" TEXT;

CREATE INDEX IF NOT EXISTS "lis_connector_organizationId_install_id_idx"
  ON "lis_connector" ("organizationId", "install_id");
