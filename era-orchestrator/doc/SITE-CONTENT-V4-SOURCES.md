# Site content v4.1 — sources report (§4A)

Generated: 2026-12-02. Data file: `packages/database/prisma/data/site-content-v4.json`.  
Park draft: `data/_park_site_docs/era-site-v4-content-seed-draft.json`.  
Taxonomy SSOT (park): `data/_park_site_docs/era-site-industry-taxonomy.md`.

All rows use `contentStatus: draft` until manually set to `approved`.  
Seed: `prisma/lib/core/site-content-v4-seed.ts` (fill-if-empty).

## Volume

| Entity | Count | `review: unsourced` / missing doc path |
|--------|------:|----------------------------------------|
| Industry groups | 7 | 0 |
| Products (satellites) | 13 | 0 |
| Pricing modules | 115 | 13 |
| Industries | 20 | 4 |
| Industry presets | 37 | 0 |
| Static `SitePageMeta` rows | 36 (12 pages × 3 locales) | 0 (titles from `apps/web/messages/*.json` or build fallbacks) |

**Total unsourced elements (by `review` flag): 17**

## Sourcing rules applied

| Draft `source` / signal | `contentSources` |
|-------------------------|------------------|
| `adr` | `docs/MODULES_CATALOG.md` (+ draft note) |
| `site` / `site+adr` | `apps/web/lib/i18n/satellite-page-copy.ts` |
| Industry `sources[]` in taxonomy | Paths copied verbatim from draft taxonomy |
| `draft` module/product | `{ note: "seed-draft, источник не найден" }`, `review: unsourced` |
| Groups | `era-site-industry-taxonomy.md` §3 |
| Page meta | `apps/web/messages/{az,ru,en}.json` or script fallbacks (no «control plane») |

## Industries with unsourced blocks

| Slug | Issue |
|------|--------|
| `laboratories` | No legacy pains/solutions in draft; taxonomy text only |
| `real-estate` | `in_development`; pains/solutions absent in draft |
| `public-sector` | Same |
| `beauty-fitness` | Same |

Other industries inherit pains/solutions from the 12-legacy block in the park draft where slug matches.

## Modules marked `unsourced` (13)

All have `source: draft` in the park JSON (no ADR/catalog tag). Keys:

`accounting_book_extra`, `contract_management_pro`, `trade_credit_factor_lead`, `procurement_tenders_pro`, `hotel_setup_advanced`, `hotel_migration_pro`, `hotel_passport_scan`, `retail_presets_pack`, `crm_selections`, `crm_warranty`, `platform_workforce_base`, `platform_workforce_pro`, `platform_workforce_premium`.

## Catalog ops (seed side effects)

- `leasing-nbco` → `visibility: HIDDEN`
- `nbco-mfi` → `slugAliases: ["leasing-nbco"]`
- `leasing` and `nbco-mfi` ensured visible with taxonomy copy
- Eight new industry slugs created on seed if missing (v4 taxonomy)

## Price notes

Module `priceModel` / `priceNote` in seed:

1. Values from `site-content-v4.json` when present (fill-if-empty).
2. Else `pricing-catalog-canon.ts` (`CAPACITY_DRIVERS`, `CLINIC_MODULE_CAPACITY`) for inclusion text only — numeric literals match canon, not invented.

No `price_per_month` values are written to public profiles (pricing API remains SSOT).

## Regenerate JSON

From `era-orchestrator/`:

```bash
node scripts/build-site-content-v4.mjs
```

## Next steps (human)

1. Review unsourced rows in this file and in JSON `review: unsourced`.
2. Replace draft text with ADR-backed copy + real `contentSources.path`.
3. Set `contentStatus: approved` per entity in admin or SQL when ready for public API.