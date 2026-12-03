-- Audit-chain HARD_BLOCK incident snapshots + classification enum
CREATE TYPE "AuditChainBreakClassification" AS ENUM (
  'NULL_HASH',
  'SECRET_MISMATCH',
  'CONCURRENT_APPEND_RACE',
  'PAYLOAD_TAMPER',
  'UNKNOWN'
);

CREATE TABLE "organization_security_incidents" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "organization_id" UUID NOT NULL,
  "trigger" VARCHAR(64) NOT NULL DEFAULT 'AUDIT_CHAIN_CRON',
  "blocked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "total_logs" INTEGER NOT NULL,
  "compromised_count" INTEGER NOT NULL,
  "null_hash_count" INTEGER NOT NULL DEFAULT 0,
  "by_entity_type" JSONB NOT NULL DEFAULT '{}',
  "burst_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "classification" "AuditChainBreakClassification" NOT NULL,
  "compromised_id_sample" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "report" JSONB NOT NULL DEFAULT '{}',
  "lifted_at" TIMESTAMPTZ(6),
  "resealed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_security_incidents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "organization_security_incidents_organization_id_blocked_at_idx" ON "organization_security_incidents"("organization_id", "blocked_at");
CREATE INDEX "organization_security_incidents_classification_blocked_at_idx" ON "organization_security_incidents"("classification", "blocked_at");

ALTER TABLE "organization_security_incidents" ADD CONSTRAINT "organization_security_incidents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
