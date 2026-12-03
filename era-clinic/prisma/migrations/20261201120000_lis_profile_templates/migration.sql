-- LIS profile template catalog (S8) — create-only
CREATE TYPE "LisProfileTemplateStatus" AS ENUM ('DRAFT', 'UNVERIFIED', 'VERIFIED');
CREATE TYPE "LisProfileSuggestionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');
ALTER TYPE "LisSendMode" ADD VALUE IF NOT EXISTS 'AUTO_PUBLISH';

ALTER TABLE "lis_device" ADD COLUMN IF NOT EXISTS "template_key" TEXT;
ALTER TABLE "lis_device" ADD COLUMN IF NOT EXISTS "template_version" TEXT;
ALTER TABLE "lis_device" ADD COLUMN IF NOT EXISTS "profile_status" "LisProfileTemplateStatus" NOT NULL DEFAULT 'UNVERIFIED';
CREATE INDEX IF NOT EXISTS "lis_device_template_key_template_version_idx" ON "lis_device"("template_key", "template_version");

CREATE TABLE IF NOT EXISTS "lis_profile_template" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "driver" TEXT NOT NULL,
    "status" "LisProfileTemplateStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "vendor" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "body_json" TEXT NOT NULL,
    "sources_json" TEXT NOT NULL DEFAULT '[]',
    "min_connector_version" TEXT NOT NULL DEFAULT '0.1.0',
    "signature" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lis_profile_template_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "lis_profile_template_key_version_key" ON "lis_profile_template"("key", "version");
CREATE INDEX IF NOT EXISTS "lis_profile_template_category_status_idx" ON "lis_profile_template"("category", "status");

CREATE TABLE IF NOT EXISTS "lis_profile_suggestion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "connector_id" TEXT NOT NULL,
    "device_id" TEXT,
    "status" "LisProfileSuggestionStatus" NOT NULL DEFAULT 'PENDING',
    "draft_json" TEXT NOT NULL,
    "note" TEXT,
    "reviewed_by_user_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lis_profile_suggestion_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "lis_profile_suggestion_organizationId_status_idx" ON "lis_profile_suggestion"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "lis_profile_suggestion_connector_id_idx" ON "lis_profile_suggestion"("connector_id");
