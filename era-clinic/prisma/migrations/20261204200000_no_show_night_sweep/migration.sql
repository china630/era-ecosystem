-- Night no-show sweep opt-in (default off).
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "no_show_night_sweep_enabled" BOOLEAN NOT NULL DEFAULT false;
