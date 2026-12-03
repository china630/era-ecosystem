-- LIS connector operator-driven update (v0.4-update) — create-only
CREATE TABLE IF NOT EXISTS "system_config" (
    "key" VARCHAR(128) NOT NULL,
    "value" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "system_config_pkey" PRIMARY KEY ("key")
);

CREATE TABLE IF NOT EXISTS "lis_connector_releases" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'stable',
    "sha256" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "signature" TEXT NOT NULL,
    "download_key" TEXT NOT NULL,
    "release_notes" TEXT NOT NULL DEFAULT '{}',
    "min_version" TEXT,
    "mandatory" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lis_connector_releases_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "lis_connector_releases_version_channel_key"
  ON "lis_connector_releases"("version", "channel");
CREATE INDEX IF NOT EXISTS "lis_connector_releases_channel_published_idx"
  ON "lis_connector_releases"("channel", "published_at");

ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "pinned_version" TEXT;
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "update_channel" TEXT NOT NULL DEFAULT 'stable';
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "update_status" TEXT;
