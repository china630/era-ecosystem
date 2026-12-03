-- Lab connector v0.3.2: ERA mirror for connector unmatched rows (create-only)
CREATE TYPE "LisUnmatchedItemStatus" AS ENUM ('OPEN', 'CLOSED', 'ARCHIVED');

CREATE TABLE "lis_unmatched_item" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "connector_id" TEXT NOT NULL,
    "install_id" TEXT,
    "device_name" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "pid_raw" TEXT,
    "pid_current" TEXT,
    "reason" TEXT NOT NULL,
    "status" "LisUnmatchedItemStatus" NOT NULL DEFAULT 'OPEN',
    "close_reason" TEXT,
    "close_comment" TEXT,
    "closed_by_user_id" TEXT,
    "auto_archived" BOOLEAN NOT NULL DEFAULT false,
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_event_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lis_unmatched_item_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lis_unmatched_item_organization_id_connector_id_external_id_key" ON "lis_unmatched_item"("organization_id", "connector_id", "external_id");
CREATE INDEX "lis_unmatched_item_organization_id_status_idx" ON "lis_unmatched_item"("organization_id", "status");
CREATE INDEX "lis_unmatched_item_connector_id_idx" ON "lis_unmatched_item"("connector_id");

CREATE TABLE "lis_unmatched_event" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "old" TEXT,
    "new" TEXT,
    "by_user_id" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "comment" TEXT,

    CONSTRAINT "lis_unmatched_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "lis_unmatched_event_item_id_at_idx" ON "lis_unmatched_event"("item_id", "at");
CREATE INDEX "lis_unmatched_event_organization_id_idx" ON "lis_unmatched_event"("organization_id");

ALTER TABLE "lis_unmatched_event" ADD CONSTRAINT "lis_unmatched_event_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "lis_unmatched_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;