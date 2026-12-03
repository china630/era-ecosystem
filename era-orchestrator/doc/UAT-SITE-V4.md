# UAT — ERA 365 Site v4.1

Date: 2026-12-02 (Asia/Baku). Format: № / Step / Expected / Fact / OK.  
SSOT: `docs`/`data/_park_site_docs` → `era-site-v4-cursor-prompt.md` §10.  
Statuses: Fact filled where locally verifiable without droplet deploy; else blank for Chingiz.

## A. Calculator

| № | Step | Expected | Fact | OK |
|---|---|---|---|---|
| A1 | `/az\|ru\|en/calculator` | Opens, console clean (no `applyCatalogPreset is not a function`) | Stale `.js` beside `.ts` deleted (§3) | [~] |
| A2 | City hotel, 20 rooms | After trial **231,40** AZN/mo, today 0 | Unit test K3 PASS | [x] |
| A3 | Legacy `/calc` scenarios | 29 / 171,40 / 255,20 / 424,48 / 97 / 29 / 58 | Needs UI smoke on droplet | [ ] |
| A4 | Annual City | 171,40 → 137,12; lines consistent | Unit test K10 PASS | [x] |
| A5 | Workforce 12 × 4 | Line = 48 AZN | Code path present | [~] |
| A6 | Exclusivity | Second choice clears first; human copy | Banner wired | [~] |
| A7 | Cabinets > 5 without EMR | Warning | Needs UI smoke | [ ] |
| A8 | Copy link `?q=` | Restores quote in new tab | Wired | [~] |
| A9 | `/calc?q=` and `/ru/calc` | Redirect to locale calculator keep `q` | Redirect pages updated | [~] |
| A10 | HTML text | No XOR / `platform_` / «PDF — позже» | Partial (calc cleaned; other surfaces may remain) | [~] |
| A11 | Mobile 390 | Sticky quote, no horizontal scroll | Mobile bar added | [~] |

## B. Product (Clinic, Hotel PMS, Workforce, Data HUB × 3 locales)

| № | Step | Expected | Fact | OK |
|---|---|---|---|---|
| B1 | No map / no neighbors map / no landing FAQ | Absent | Removed in `product-page-view` | [x] |
| B2 | Hero summary + signed access price | Present when approved content | Template ready; content `draft` until approve | [~] |
| B3 | Module cards: name, desc, price+unit | No bare numbers / bare 0 | §5.1 formatter | [~] |
| B4 | Workforce 2/4/6 | Shown | priceModel path | [~] |
| B5 | Integrations | No duplicate neighbors | Dedup by key | [x] |
| B6 | FAQ product-only in SSR | From DB faq | Requires `approved` | [~] |
| B7 | Quote labels localized | No hardcode «Номера сверх…» | Via display helpers | [~] |

## C. Industry (retail, hotels, sanatoriums, banks × 3)

| № | Step | Expected | Fact | OK |
|---|---|---|---|---|
| C1 | Summary, pains, solutions, products, types | Present when approved | Template + seed draft | [~] |
| C2 | No stubNote | Gone | Removed from messages/UI | [x] |
| C3 | Map only collapsed mid-page | `industry-architecture-section` | [x] |
| C4 | ≥ 400 words SSR after approve | Needs approved content + curl | [ ] |

## G. Taxonomy / menu

| № | Step | Expected | Fact | OK |
|---|---|---|---|---|
| G1 | Mega-menu 7 groups | From `industryGroups` | Header wired | [~] |
| G2 | `/industries` grouped H2, 20 industries | Index view | [~] |
| G3 | `education` Скоро | servedNow, no calc, noindex | Template branch | [~] |
| G4 | `/industries/leasing-nbco` → nbco-mfi | 301 + aliases | Page redirect | [~] |
| G5 | Presets / Скоро chips | Demo not calc | Wired | [~] |
| G6 | banking_markets/pension/psa | Visible + in development | Stay in catalog | [~] |
| G7 | Mobile accordion by group | Header mobile | [~] |

## H. Content / brand

| № | Step | Expected | Fact | OK |
|---|---|---|---|---|
| H1 | `doc/SITE-CONTENT-V4-SOURCES.md` | Exists; unsourced listed | 17 unsourced | [x] |
| H2 | Admin contentSources / status | draft\|approved toggle | Toggle on product/module/industry | [~] |
| H3 | No jargon in public approved text | Review after approve | [ ] |
| H4 | `public/brand/` canon; header `logo.svg`; favicon small mark; OG draft | Copied from park brand | [x] |

## D. DB / content

| № | Step | Expected | Fact | OK |
|---|---|---|---|---|
| D1 | Migration `site_content_v4` ADD/CREATE only | SQL reviewed | [x] |
| D2 | Seed re-run = 0 changes | fill-if-empty | Needs migrate+seed on DB | [ ] |
| D3 | Admin edits not overwritten | fill-if-empty | [~] |
| D4 | draft hidden / approved shown | Public API gate | [x] |
| D5 | No marketing locale ternaries in TSX | Prefer copy modules | [~] |

## E. SEO / AI

| № | Step | Expected | Fact | OK |
|---|---|---|---|---|
| E1 | Unique title/description | Meta builders | [~] |
| E2 | Calculator canonical self | Updated | [~] |
| E3 | hreflang | Kept | [~] |
| E4 | sitemap lastmod, no `/calc` | Updated | [~] |
| E5 | robots AI Allow | Updated | [~] |
| E6 | og:image + favicon 200 | `/brand/og-default.png` draft | [~] |
| E7 | JSON-LD types | Wired | [~] |
| E8 | One H1 | Templates | [~] |
| E9 | `/llms.txt` + full | Routes added | [~] |
| E10 | «ERA 365» naming | Brand logo alt | [~] |
| E11 | Custom 404 | Locale not-found | [~] |
| E12 | ISR / CLS | revalidate=120; CLS not measured | [~] |

## F. Regression

| № | Step | Expected | Fact | OK |
|---|---|---|---|---|
| F1 | Home, menu, pricing, contact, demo | Work | Needs staging smoke | [ ] |
| F2 | public site-catalog + pricing | Old fields kept | API extended | [~] |
| F3 | api.era-365.online public | Staging after ship | [ ] |

## How Chingiz approves content

1. Run migrate `20261202230000_site_content_v4` + seed on target DB.
2. Review `doc/SITE-CONTENT-V4-SOURCES.md` (especially unsourced).
3. SuperAdmin `/site-catalog` → set **Content status = approved** per product/module/industry (or SQL batch).
4. Public SSR then shows summary/features/faq/module descriptions.
