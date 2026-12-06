-- Configurable Asia/Baku hour for night no-show sweep (HH:30). Default 0 → 00:30.
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "no_show_night_sweep_hour" INTEGER NOT NULL DEFAULT 0;
