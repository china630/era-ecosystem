# UI shell contract

Measured gate: `npm run qa:shell` (`e2e/shell-parity`). One app: `npm run qa:shell -- --project=clinic`. Workers are always 1. The gate is blocking in CI.

The numbers below are the contract. A page that misses one is a failure unless `e2e/shell-parity/allowlist/<app>.json` lists that assertion, viewport, route and locale. An allowlist entry whose measurement now matches the contract fails as stale and must be deleted.

## Decided (owner, 2026-12-06 23:45)

| Constant | Value |
|---|---|
| Header, left to right | status, plan, language, bell, organization, profile |
| Page title | 20px / 600 / `#34495E` / line-height 28px, top at y=80, including Finance |
| Satellite home | every industry satellite, hotel and bank included, serves a summary home at `/` inside this shell |
| Finance super-admin | `/admin/data` uses this shell; extra navigation is visible only to a super-admin |

"Plan" is the code's tier slot. "Language" is the AZ / RU / EN slot. Status is the operational slot to the left of plan (clock, offline, fiscal).

## Geometry

| Check | Value |
|---|---|
| Header | height 64, x = sidebar width, right edge = viewport |
| Sidebar | 280 expanded at 1440 and 1024. Rail 72 only after the user collapses it |
| Main padding at ≥1024 | 16 / 32 / 32 / 32 (top / right / bottom / left) |
| Main padding at 390 | bottom 96 |
| Body | 13px, font-family starts with `"Segoe UI"`, background `#EBEDF0`, text `#34495E` |
| Sidebar link | height 35.5, 13px, weight 600 active / 500 inactive, active colour `#2980B9` |
| Scroll | the document does not scroll; `main` does |
| Overlays | no `position: fixed; inset: 0` with `role="dialog"` outside `[data-era-modal]`. Full-screen boards keep the header visible |
| Bell | `aria-label` is the Azerbaijani string `Bildirişlər` |
| Copy | no raw i18n keys (`common.pageOf` and the same shape) |

Screenshots are artefacts. Pixel goldens are optional (`UPDATE_BASELINE=1`) and are not the pass/fail criterion.

## Still open

Body size 13px on orch-web, and keeping the header above full-screen boards, are the recommended values hardcoded above. They were not part of the 23:45 decision.

## Refreshing the allowlist

`UPDATE_ALLOWLIST=1 npm run qa:shell` rewrites each app file from the current misses and drops entries that now pass. Do that in the PR that removes a deviation. A new miss without a new entry fails the gate.
