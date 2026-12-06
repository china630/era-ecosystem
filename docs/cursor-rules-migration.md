# Cursor rules migration (2026-12-06)

Dialect finding (measured by `node scripts/lint-cursor-rules.mjs --globs`): new **root-relative** globs under `.cursor/rules/satellites/*.mdc` match in both dialects. Nested package rules deleted.

## Old → new (every former `.mdc` + both `.cursorrules`)

Path prefixes: rules live under `.cursor/rules/` unless noted. Line numbers are 1-based anchors in the destination file (heading / first unique bullet).

| # | Old | New location | Notes |
|--:|-----|--------------|-------|
| 1 | `.cursor/rules/documentation-upkeep.mdc` | `docs/DOC_UPKEEP_MAP.md` L1–52 + condensed `71-acceptance-docs.mdc` L6–21 | lookup table moved; always-on condensed |
| 2 | `.cursor/rules/era-architecture-boundaries.mdc` | `docs/ECOSYSTEM_LAWS.md` L57–119 + `70-architecture-boundaries.mdc` L1–23 | full text in docs; short agent-requested rule |
| 3 | `.cursor/rules/era-bank-core-module-map.mdc` | `docs/module-maps/bank-core.md` § “From root …” | dual map kept unmerged; TODO(owner) |
| 4 | `.cursor/rules/era-common-laws.mdc` | `docs/ECOSYSTEM_LAWS.md` L8–55 + hard stops in `00-era-core.mdc` L1–33 | Nafta client facts stay in docs only |
| 5 | `.cursor/rules/era-coverage-definition.mdc` | `docs/DOC_UPKEEP_MAP.md` L54–105 + `71-acceptance-docs.mdc` L14–18 | |
| 6 | `.cursor/rules/era-git-ship.mdc` | `80-git-ship.mdc` L1–41 | rename/move only |
| 7 | `.cursor/rules/era-legal-entities-backup.mdc` | `81-legal-entities-backup.mdc` L1–43 | rename/move only |
| 8 | `.cursor/rules/era-managed-list-controls.mdc` | `30-ui-react.mdc` L9–10 (CatalogFieldKind) | now glob-scoped `**/*.tsx` |
| 9 | `.cursor/rules/era-no-emergency-reset.mdc` | `00-era-core.mdc` L24 | + existing shell hook |
| 10 | `.cursor/rules/era-utf8-encoding.mdc` | `00-era-core.mdc` L25 | + `.editorconfig` |
| 11 | `.cursor/rules/graphify.mdc` | `00-era-core.mdc` L25 | one-liner if graph exists |
| 12 | `.cursor/rules/quality-tooling.mdc` | `docs/DOC_UPKEEP_MAP.md` L164–210 + `01-era-dod.mdc` L1–46 | gates live in DoD |
| 13 | `.cursor/rules/task-acceptance.mdc` | `docs/DOC_UPKEEP_MAP.md` L107–162 + `71-acceptance-docs.mdc` L1–21 | SSOT path also updated in check script / ERA-Acceptance-Standard |
| 14 | `era-auto-service/.../era-auto-service-local-dev.mdc` | `satellites/auto-service.mdc` L7–12 (port/env) | |
| 15 | `era-auto-service/.../era-auto-service-module-map.mdc` | `docs/module-maps/auto-service.md` (body) + link in `satellites/auto-service.mdc` L10 | |
| 16 | `era-auto-service/.../era-auto-service-ui.mdc` | `30-ui-react.mdc` L1–16 | 3-line pointer folded |
| 17 | `era-bank/.../era-bank-module-map.mdc` | `docs/module-maps/bank.md` + `satellites/bank.mdc` L10 | |
| 18 | `era-bank/.../era-bank-ui.mdc` | `30-ui-react.mdc` + `satellites/bank.mdc` never-do | had no frontmatter |
| 19 | `era-bank-core/.../era-bank-core-module-map.mdc` | `docs/module-maps/bank-core.md` § “From era-bank-core/…” | had no frontmatter; dual body |
| 20 | `era-bank-dbo/.../era-bank-dbo-module-map.mdc` | `docs/module-maps/bank-dbo.md` + `satellites/bank-dbo.mdc` L10 | |
| 21 | `era-clinic/.../era-clinic-local-dev.mdc` | `satellites/clinic.mdc` L7–12 | |
| 22 | `era-clinic/.../era-clinic-module-map.mdc` | `docs/module-maps/clinic.md` + `satellites/clinic.mdc` L10 | |
| 23 | `era-clinic/.../era-clinic-ui.mdc` | `30-ui-react.mdc` | |
| 24 | `era-construction/.../era-construction-local-dev.mdc` | `satellites/construction.mdc` L7–12 | |
| 25 | `era-construction/.../era-construction-module-map.mdc` | `docs/module-maps/construction.md` + `satellites/construction.mdc` L10 | |
| 26 | `era-construction/.../era-construction-ui.mdc` | `30-ui-react.mdc` | |
| 27 | `era-crm/.../era-crm-local-dev.mdc` | `satellites/crm.mdc` L7–12 | |
| 28 | `era-crm/.../era-crm-module-map.mdc` | `docs/module-maps/crm.md` + `satellites/crm.mdc` L10 | |
| 29 | `era-crm/.../era-crm-ui.mdc` | `30-ui-react.mdc` | |
| 30 | `era-data-hub/.../era-data-hub-local-dev.mdc` | `satellites/data-hub.mdc` L7–12 | |
| 31 | `era-data-hub/.../era-data-hub-module-map.mdc` | `docs/module-maps/data-hub.md` + `satellites/data-hub.mdc` L10 | |
| 32 | `era-data-hub/.../era-data-hub-ui.mdc` | `30-ui-react.mdc` + `satellites/data-hub.mdc` (“No UI rules”) | |
| 33 | `era-finance-core/.../era-finance-core-module-map.mdc` | `docs/module-maps/finance-core.md` + `satellites/finance.mdc` L10 | |
| 34 | `era-fnb-pos/.../era-fnb-pos-local-dev.mdc` | `satellites/fnb.mdc` L7–12 | |
| 35 | `era-fnb-pos/.../era-fnb-pos-module-map.mdc` | `docs/module-maps/fnb-pos.md` + `satellites/fnb.mdc` L10 | had no frontmatter |
| 36 | `era-fnb-pos/.../era-fnb-pos-ui.mdc` | `30-ui-react.mdc` | |
| 37 | `era-hotel-pms/.../era-hotel-pms-local-dev.mdc` | `satellites/hotel.mdc` L7–12 | |
| 38 | `era-hotel-pms/.../era-hotel-pms-module-map.mdc` | `docs/module-maps/hotel-pms.md` + `satellites/hotel.mdc` L10 | had no frontmatter |
| 39 | `era-hotel-pms/.../era-hotel-pms-ui.mdc` | `docs/module-maps/hotel-ui.md` (full) + `satellites/hotel.mdc` digest L14+ | |
| 40 | `era-hotel-pms/.../hotel-elektraweb-bridge-module.mdc` | `satellites/hotel-elektraweb-bridge.mdc` L1–12 | globs normalised |
| 41 | `era-hotel-pms/.../hotel-import-module.mdc` | `satellites/hotel-import.mdc` L1–12 | globs normalised (import lib only) |
| 42 | `era-logistics/.../era-logistics-local-dev.mdc` | `satellites/logistics.mdc` L7–12 | |
| 43 | `era-logistics/.../era-logistics-module-map.mdc` | `docs/module-maps/logistics.md` + `satellites/logistics.mdc` L10 | |
| 44 | `era-logistics/.../era-logistics-ui.mdc` | `30-ui-react.mdc` | |
| 45 | `era-orchestrator/.../era-orchestrator-local-dev.mdc` | `satellites/orchestrator.mdc` L7–12 | |
| 46 | `era-orchestrator/.../era-orchestrator-module-map.mdc` | `docs/module-maps/orchestrator.md` + `satellites/orchestrator.mdc` L10 | |
| 47 | `era-orchestrator/.../era-orchestrator-ui.mdc` | `30-ui-react.mdc` | |
| 48 | `era-retail-pos/.../era-retail-pos-local-dev.mdc` | `satellites/retail.mdc` L7–12 | |
| 49 | `era-retail-pos/.../era-retail-pos-module-map.mdc` | `docs/module-maps/retail-pos.md` + `satellites/retail.mdc` L10 | |
| 50 | `era-retail-pos/.../era-retail-pos-ui.mdc` | `30-ui-react.mdc` | |
| 51 | `era-wholesale/.../era-wholesale-local-dev.mdc` | `satellites/wholesale.mdc` L7–12 | |
| 52 | `era-wholesale/.../era-wholesale-module-map.mdc` | `docs/module-maps/wholesale.md` + `satellites/wholesale.mdc` L10 | |
| 53 | `era-wholesale/.../era-wholesale-ui.mdc` | `30-ui-react.mdc` | |
| 54 | `packages/.cursor/rules/shared-packages.mdc` | `satellites/shared-packages.mdc` L1–40 + `70-architecture-boundaries.mdc` L20–22 | |
| — | `.cursorrules` (root) | deleted | index-only duplicate of rule table; content already in new rules |
| — | `era-finance-core/.cursorrules` | deleted | stale index pointing at 4 **never-existing** `erafinance-*.mdc` files — references dropped, not content |

## Dropped
**dropped: nothing** of real rule body content. The only removals are (a) the root `.cursorrules` index and (b) finance `.cursorrules` pointers to files that never existed. A leftover reappearance of `.cursor/rules/task-acceptance.mdc` (already migrated to row 13) was deleted again so `lint:cursor-rules` stays green — SSOT remains `71-acceptance-docs.mdc` + `docs/DOC_UPKEEP_MAP.md`.

## Fixed links
Relative links in moved maps rewritten toward `docs/` (`../../docs/` → `../`). Known broken set from audit (task-acceptance 7, documentation-upkeep 2, bank-ui, clinic, hotel, orchestrator) addressed by relocating bodies into `docs/module-maps/` and `DOC_UPKEEP_MAP.md`.

## Counts
- Before: **54** `.mdc` + **2** `.cursorrules`
- After: **29** `.mdc` under `.cursor/rules/` (see `npm run lint:cursor-rules`); always-on `00`+`01` = **79** lines
