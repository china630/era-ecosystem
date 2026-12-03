-- Workforce provision fields on CRM User (hotel/clinic parity).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "cp_employment_id" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "global_person_id" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "position_title" TEXT;
CREATE INDEX IF NOT EXISTS "User_organization_id_cp_employment_id_idx" ON "User"("organization_id", "cp_employment_id");
