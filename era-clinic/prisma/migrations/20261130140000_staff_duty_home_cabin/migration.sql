-- Optional home LOCATION on monthly duty line (person × procedure → cabin).
ALTER TABLE "staff_duty_line" ADD COLUMN IF NOT EXISTS "home_resource_id" TEXT;
CREATE INDEX IF NOT EXISTS "staff_duty_line_home_resource_id_idx" ON "staff_duty_line"("home_resource_id");
DO $$ BEGIN
  ALTER TABLE "staff_duty_line"
    ADD CONSTRAINT "staff_duty_line_home_resource_id_fkey"
    FOREIGN KEY ("home_resource_id") REFERENCES "Resource"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
