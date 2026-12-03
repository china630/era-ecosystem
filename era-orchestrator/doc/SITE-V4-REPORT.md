# ERA 365 Site v4.1 — implementation report

Date: 2026-12-02 (Asia/Baku). **No commit** (per prompt §1).

## Done by §11

| Step | Status | Notes |
|------|--------|-------|
| §3 Calculator crash | Done | Deleted 9 stale emit files beside `.ts` (`quote-selection`, `quote-calculator`, `public-pricing-types` × js/map/d.ts). `.gitignore` blocks `apps/web/lib/**/*.{js,js.map,d.ts}`. |
| §4 Migration + API + admin | Done | `20261202230000_site_content_v4` create-only SQL; schema fields; public catalog industryGroups + contentStatus gate; admin draft\|approved toggles; page-meta endpoint. |
| §4A Content | Done | `prisma/data/site-content-v4.json` (7/13/115/20/37); `site-content-v4-seed.ts` fill-if-empty; `doc/SITE-CONTENT-V4-SOURCES.md` (**17 unsourced**). Sources from park draft + ADR/messages where available. |
| §4B Brand | Done | Copied from `data/_park_site_docs/brand/` → `apps/web/public/brand/` (docs/brand missing in tree). Header/footer `logo.svg`; favicon/`app/icon.svg` = `logo-mark-small`; OG draft. **Nothing generated.** |
| §5 Product | Done | Product page: no ArchitectureMap / no landing FAQ; module priceModel cards; edge dedup. (Home still has map+FAQ by design.) |
| §6 / §6A / §9A | Done | Industry template + index groups + mega-menu 7 groups; leasing-nbco → nbco-mfi. |
| §7 Calculator | Done | Unified `/{loc}/calculator`; `/calc` redirects; K3/K10 unit tests PASS. |
| §8 SEO/AI | Done | Meta/canonical/sitemap/robots AI/OG/JSON-LD/llms/ISR/not-found. |
| §9 Rest | Done | Calculator links, help H1, muted `#5A6A75`, stubNote removed. |
| §10 UAT | Done | `doc/UAT-SITE-V4.md` + this report; acceptance docs updated (statuses stay 🟡/API/SCREEN). |

## Migrations / seeds

- Migration: `packages/database/prisma/migrations/20261202230000_site_content_v4/migration.sql`
- Seeds: `site-content-v4-seed.ts` (via `seedSiteCatalog` / `ensureSeeded`); SitePageMeta + groups + taxonomy; SEO system_config defaults

## Deleted stale JS (report list)

1. `apps/web/lib/pricing/quote-selection.js` (+ `.js.map`, `.d.ts`)
2. `apps/web/lib/pricing/quote-calculator.js` (+ `.js.map`, `.d.ts`)
3. `apps/web/lib/public-pricing-types.js` (+ `.js.map`, `.d.ts`)

## Chingiz follow-ups

1. Migrate + seed on staging/prod DB.
2. Review `SITE-CONTENT-V4-SOURCES.md` (especially **unsourced** 17) → set **approved** in Site catalog.
3. Confirm OG draft (`og-default.png`).
4. Run full `UAT-SITE-V4.md` on live apex.
5. Optional: restore `docs/brand` + v4 prompt from `data/_park_site_docs/` if park was temporary.

## Honest gaps

- Public marketing text empty until `contentStatus=approved`.
- Full K4–K19 UI smoke / CLS lab / droplet seed not run here.
- apple-icon 180 resize skipped (no sharp pass).
- Localized `/az/llms.txt` not separate (root en llms routes).
- AC-CP-SITE remains 🟡 — no negative suite → not Scaffold ✅ / not SHIPPED / not sell.
- Second-pass (2026-12-02): leftover `/calc` marketing links → `/{locale}/calculator`; industry SEO/gate-0; admin contentStatus i18n; public XOR jargon softened on pricing/landing.
