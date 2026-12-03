-- CLI-27: tenant-configurable capacity thresholds (guest-eq mode default off = Nafta-safe)
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "capacity_warn_pct" INTEGER NOT NULL DEFAULT 15;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "capacity_critical_pct" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "capacity_procs_per_guest_week" INTEGER NOT NULL DEFAULT 8;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "capacity_guest_warn_eq" INTEGER;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "capacity_guest_critical_eq" INTEGER;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "capacity_guest_eq_mode" TEXT NOT NULL DEFAULT 'off';
