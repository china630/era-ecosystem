-- Site content v4: product/module/industry marketing fields, industry groups, page meta.
-- Create-only / ADD COLUMN IF NOT EXISTS (no DROP / RENAME).

-- Satellite public profiles
ALTER TABLE "satellite_public_profiles"
  ADD COLUMN IF NOT EXISTS "summary" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "features" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "audience" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "faq" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "seo" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "content_status" TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS "content_sources" JSONB NOT NULL DEFAULT '[]';

-- Pricing module public profiles
ALTER TABLE "pricing_module_public_profiles"
  ADD COLUMN IF NOT EXISTS "price_model" TEXT NOT NULL DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS "price_unit" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "price_note" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "features" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "content_status" TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS "content_sources" JSONB NOT NULL DEFAULT '[]';

-- Industry groups
CREATE TABLE IF NOT EXISTS "site_industry_groups" (
  "slug" TEXT NOT NULL,
  "names" JSONB NOT NULL DEFAULT '{}',
  "descriptions" JSONB NOT NULL DEFAULT '{}',
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "visibility" "SiteCatalogVisibility" NOT NULL DEFAULT 'VISIBLE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "site_industry_groups_pkey" PRIMARY KEY ("slug")
);

CREATE INDEX IF NOT EXISTS "site_industry_groups_visibility_sort_order_idx"
  ON "site_industry_groups"("visibility", "sort_order");

-- Site industries — content + taxonomy fields
ALTER TABLE "site_industries"
  ADD COLUMN IF NOT EXISTS "summary" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "pains" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "solutions" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "faq" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "seo" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "content_status" TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS "content_sources" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "group_slug" TEXT,
  ADD COLUMN IF NOT EXISTS "also_group_slugs" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "served_now" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "slug_aliases" JSONB NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS "site_industries_group_slug_sort_order_idx"
  ON "site_industries"("group_slug", "sort_order");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'site_industries_group_slug_fkey'
  ) THEN
    ALTER TABLE "site_industries"
      ADD CONSTRAINT "site_industries_group_slug_fkey"
      FOREIGN KEY ("group_slug") REFERENCES "site_industry_groups"("slug")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Industry presets maturity + sources
ALTER TABLE "site_industry_presets"
  ADD COLUMN IF NOT EXISTS "maturity" "SiteCatalogMaturity",
  ADD COLUMN IF NOT EXISTS "content_sources" JSONB NOT NULL DEFAULT '[]';

-- Static page SEO meta
CREATE TABLE IF NOT EXISTS "site_page_meta" (
  "page_key" TEXT NOT NULL,
  "locale" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "og_image_url" TEXT,
  "noindex" BOOLEAN NOT NULL DEFAULT false,
  "faq" JSONB NOT NULL DEFAULT '[]',
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "site_page_meta_pkey" PRIMARY KEY ("page_key", "locale")
);
