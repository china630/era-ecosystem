-- Site industry business-type presets + module public profile group keys.

ALTER TABLE "pricing_module_public_profiles"
  ADD COLUMN IF NOT EXISTS "group_key" TEXT,
  ADD COLUMN IF NOT EXISTS "group_names" JSONB NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS "site_industry_presets" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "slug" TEXT NOT NULL,
  "industry_slug" TEXT NOT NULL,
  "visibility" "SiteCatalogVisibility" NOT NULL DEFAULT 'VISIBLE',
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "names" JSONB NOT NULL DEFAULT '{}',
  "descriptions" JSONB NOT NULL DEFAULT '{}',
  "calc_prefill" JSONB NOT NULL DEFAULT '{}',
  "scale_presets" JSONB NOT NULL DEFAULT '[]',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "site_industry_presets_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "site_industry_presets_slug_key"
  ON "site_industry_presets"("slug");

CREATE INDEX IF NOT EXISTS "site_industry_presets_industry_slug_visibility_sort_order_idx"
  ON "site_industry_presets"("industry_slug", "visibility", "sort_order");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'site_industry_presets_industry_slug_fkey'
  ) THEN
    ALTER TABLE "site_industry_presets"
      ADD CONSTRAINT "site_industry_presets_industry_slug_fkey"
      FOREIGN KEY ("industry_slug") REFERENCES "site_industries"("slug")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
