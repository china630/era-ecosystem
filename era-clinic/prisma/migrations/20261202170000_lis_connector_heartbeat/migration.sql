-- LIS connector heartbeat snapshot (§11.2) — create-only
ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "last_heartbeat_json" TEXT;
