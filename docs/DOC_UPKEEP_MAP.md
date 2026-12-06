# Documentation upkeep map

Moved from documentation-upkeep / coverage-definition / task-acceptance / quality-tooling on 2026-12-06. Condensed agent rules: `71-acceptance-docs.mdc` and `01-era-dod.mdc`.

## Documentation upkeep


# Documentation is part of "done"

Any change that adds or alters a **feature**, **behavior**, **API/event contract**, or **architecture** is NOT complete until relevant docs are updated in the **same change**.

**Exempt:** typos, formatting, internal refactors with zero behavior change.

## What to update (pick what applies)

| Change type | Update |
|-------------|--------|
| Architectural / cross-cutting decision | New or updated ADR in `docs/adr/` |
| Product scope or module behavior | Owning app `PRD.md` and/or `TZ.md` |
| API, SSO, or event contract | `docs/INTEGRATION_SSO_EVENTS.md` + app docs |
| New satellite capability / readiness | `docs/SATELLITE_DOCUMENTATION.md`, `docs/READINESS_MATRIX.md`, `docs/COVERAGE_MATRIX.md` |
| Feature SHIPPED vs API-only / STUB | `docs/COVERAGE_MATRIX.md` + DELIVERY tag `[x]`/`[~]`/`[s]`/`[h]` — see `era-coverage-definition.mdc` |
| UI class (NONE / SCREEN / SHOW vs missing screen) | [`docs/acceptance/UI-COVERAGE-BOARD.md`](../docs/acceptance/UI-COVERAGE-BOARD.md) + Product-Readiness `## UI (short)` — not a sell SSOT |
| Product sell/show / pilot honesty | `docs/acceptance/*-Product-Readiness-Matrix.md` + Implementation-Matrix + `docs/editions/*.yaml` — see `docs/products/ERA-Acceptance-Standard.md` |
| Bank scope boundary (IN/OUT vs full ABS) | `docs/acceptance/Bank-Capability-Inventory.md` + Bank Acceptance-System / PRD §11 — AC ✅ ≠ full commercial bank |
| Control-plane / billing | `docs/CONTROL_PLANE_ARCHITECTURE.md` or matching `docs/*.md` |
| New API route or domain area | App `<app>-module-map.mdc` in `.cursor/rules/` |
| Dev ports / env vars | `docs/ECOSYSTEM_URLS.md` and app `*-local-dev.mdc` |
| Calendar day / “today” / wall-clock display | `@era/satellite-kit/time` + [asia-baku-clock.md](../../docs/adr/asia-baku-clock.md); gate `npm run lint:baku-clock` (strict in `run:quality-gates:strict`) |
| Schema / integration boundary (MDM, hub, workforce) | `npm run audit:integration:strict`; shrink baseline if wave complete — [INTEGRATION_AUDIT_CI.md](../docs/INTEGRATION_AUDIT_CI.md) |

## Workflow

1. Before finishing: "What did this change make true or false in the docs?"
2. Update docs together with code (same commit/PR).
3. After a delivery wave: refresh readiness via `.cursor/skills/era-readiness-matrix/SKILL.md` when applicable; update `docs/COVERAGE_MATRIX.md` actor columns for touched capabilities.
4. SHIPPED requires UAT-SMOKE **UI** path (not curl-only for ops/admin flows).
4. If unsure which doc fits — prefer an ADR over leaving it undocumented.

## Self-check

- [ ] Feature/behavior/contract/architecture changed? → A doc was updated.
- [ ] New decision with trade-offs? → ADR exists.
- [ ] New route/module? → Module map rule updated.
- [ ] No silent drift between code and docs.
- [ ] COVERAGE_MATRIX row updated with Ops / SatAdmin / OrgOwner / SuperAdmin where applicable.
- [ ] Product-Readiness / Implementation-Matrix updated when sell/show or AC status changed.
- [ ] DELIVERY `[x]` only for SHIPPED or documented HEADLESS.


## Coverage definition


# ERA — coverage definition (honest done)

## Source of truth

| Layer | Document |
|-------|----------|
| Actor matrix (Doc/API/UI × roles) | `docs/COVERAGE_MATRIX.md` |
| Engineering checklists | `era-*/doc/DELIVERY*.md` |
| Nafta pilot gaps | `docs/NAFTA_DOC_API_UI_AUDIT.md` |
| UAT usability | `docs/LOCAL_UAT_GAP_CHECKLIST.md` |
| Integration boundaries (MDM/hub/workforce) | `docs/INTEGRATION_AUDIT_CI.md` — `npm run audit:integration:strict` before SHIPPED on MDM/reference rows |
| UI pattern | `docs/UI_PLAYBOOK_SATELLITES.md` |

**DELIVERY checkbox % ≠ SHIPPED.** READINESS_MATRIX §6 applies.

## Status taxonomy

| Status | DELIVERY tag | When to use |
|--------|--------------|-------------|
| **SHIPPED** | `[x]` | Doc + API + UI for declared actor + UAT-SMOKE UI step (no curl-only) |
| **API** | `[~]` | Backend/route exists; admin or ops UI deferred |
| **STUB** | `[s]` | Mock vendor / NBC / notify / e-qaimé |
| **HEADLESS** | `[h]` | Workers, webhooks, event consumers — ADR link required |
| **BLOCKED** | `[ ]` | External file/creds/cert |

## Actor columns (pick per capability)

| Actor | Scope |
|-------|--------|
| **OpsUI** | Local login staff (`/login`, reception, floor) |
| **SatAdmin** | Satellite `/admin/*`, `CLINIC_ADMIN`, `Hotel_Admin` |
| **OrgOwner** | SSO `BUSINESS_OWNER`, `/workspace`, `/executive` |
| **SuperAdmin** | Orch `/super-admin/*`, platform-only routes |

## Anti-patterns (do not merge)

- `[x]` on «справочник / master data» without SatAdmin list + modal CRUD
- MODULES_CATALOG **DONE** without COVERAGE_MATRIX row
- NAFTA audit **OK** when only API exists
- UAT-SMOKE steps that require curl for ops flows marked SHIPPED

## Definition of done (feature)

1. COVERAGE_MATRIX row updated (ID + actor columns)
2. DELIVERY tag matches status (`[x]` only for SHIPPED/HEADLESS)
3. UAT-SMOKE UI path for SHIPPED ops/admin flows (or `reports/*-signoff.md` artifact) — **no evidence → no SHIPPED**
4. Product line Acceptance docs when capability affects sell/show: Implementation-Matrix + Product-Readiness-Matrix (see `71-acceptance-docs.mdc`)
5. Edition `ga` / commercial “ready” only from `docs/editions/*.yaml` with `pilot_ready: true` + Pilot field proof
6. Module-map `.mdc` route listed
7. i18n en + az + ru for new screens
8. `npm run check:acceptance` PASS


## Task acceptance


# Task acceptance via documentation

Implemented work is accepted only after its status is updated in docs.
Code without an updated status is NOT done.

**Canon:** [`docs/products/ERA-Acceptance-Standard.md`](docs/products/ERA-Acceptance-Standard.md)  
**Index:** [`docs/acceptance/README.md`](docs/acceptance/README.md)

## Which product to update

| Product | Acceptance-System | **Product Readiness** | **AC Matrix (BE)** | Evidence |
|---------|-------------------|-----------------------|--------------------|----------|
| Platform | `docs/acceptance/Platform-Acceptance-System.md` | `docs/acceptance/Platform-Product-Readiness-Matrix.md` | `docs/acceptance/Platform-Implementation-Matrix.md` | `docs/acceptance/Platform-Evidence-Rules.md` |
| Clinic | `docs/acceptance/Clinic-Acceptance-System.md` | `docs/acceptance/Clinic-Product-Readiness-Matrix.md` | `docs/acceptance/Clinic-Implementation-Matrix.md` | `docs/acceptance/Clinic-Evidence-Rules.md` |
| Hotel | `docs/acceptance/Hotel-Acceptance-System.md` | `docs/acceptance/Hotel-Product-Readiness-Matrix.md` | `docs/acceptance/Hotel-Implementation-Matrix.md` | `docs/acceptance/Hotel-Evidence-Rules.md` |
| Finance | `docs/acceptance/Finance-Acceptance-System.md` | `docs/acceptance/Finance-Product-Readiness-Matrix.md` | `docs/acceptance/Finance-Implementation-Matrix.md` | `docs/acceptance/Finance-Evidence-Rules.md` |
| Bank | `docs/acceptance/Bank-Acceptance-System.md` | `docs/acceptance/Bank-Product-Readiness-Matrix.md` | `docs/acceptance/Bank-Implementation-Matrix.md` (+ [Capability Inventory](docs/acceptance/Bank-Capability-Inventory.md)) | `docs/acceptance/Bank-Evidence-Rules.md` |
| Bank DBO | `docs/acceptance/Bank-DBO-Acceptance-System.md` | `docs/acceptance/Bank-DBO-Product-Readiness-Matrix.md` | `docs/acceptance/Bank-DBO-Implementation-Matrix.md` | `docs/acceptance/Bank-DBO-Evidence-Rules.md` |
| F&B / Retail / CRM | `docs/acceptance/*-Acceptance-System.md` | matching Product-Readiness | matching Implementation | matching Evidence |
| Logistics / Wholesale / Construction / Auto / Data Hub | `docs/acceptance/*-Acceptance-System.md` | matching Product-Readiness | matching Implementation | matching Evidence |

Also update [`docs/COVERAGE_MATRIX.md`](docs/COVERAGE_MATRIX.md) capability rows (Doc/API/actors).

## Request routing (mandatory)

| User asks | Answer from |
|-----------|-------------|
| «можно показывать / пилот / продавать / Product Readiness» | **Product-Readiness-Matrix** (Gate, BE, UI, Demo/TE, Pilot, Edition, Sell) |
| Scaffold / AC / backend matrix | Implementation-Matrix |
| «полный банк / чего нет / trade / custody / OUT» | [`Bank-Capability-Inventory.md`](docs/acceptance/Bank-Capability-Inventory.md) + Readiness «Not in this edition» |
| «матрица готовности API / §4 / consumer / обнови READINESS» | [`docs/READINESS_MATRIX.md`](docs/READINESS_MATRIX.md) + skill `era-readiness-matrix` |
| «есть ли экран / UI покрывает API / класс NONE·SCREEN·SHOW» | [`docs/acceptance/UI-COVERAGE-BOARD.md`](docs/acceptance/UI-COVERAGE-BOARD.md) (derived; sell still Product-Readiness) |

**Forbidden:** answering sell/show with Implementation-Matrix or COVERAGE SHIPPED alone.  
**Forbidden:** treating MODULES_CATALOG DONE as edition `ga`.  
**Forbidden:** narrating Bank AC all ✅ as full commercial ABS while Capability Inventory has OUT rows.

## Closeout steps

1. **COVERAGE_MATRIX** actor row(s) for touched capabilities.
2. **Implementation-Matrix:** Scaffold ✅ only per canon §3.2; else 🟡; Pilot-ready separate.
3. **Product-Readiness-Matrix:** update BE/UI/Demo/Pilot; rollup = worst layers.
4. **Bank Capability Inventory** if scope boundary changed (IN/PARTIAL/DECLARED/OUT).
5. Sprint-Index / editions yaml if gate or sell claim changed.
6. `npm run check:acceptance` (PR: `npm run check:acceptance:strict`).
7. Skills `acceptance-closeout` / `quality-gates` when AuthZ/security or PR-ready.
8. ADR — if a decision changed.

## Status markers

- Gate: `gate[x]` · AC Scaffold: ✅/🟡 · Readiness UI/Demo: ✅/🟡/❌ · Pilot: `[x]`/`[ ]`/⏸
- **Scaffold-Green ≠ product acceptance.** **mvp ≠ UI ready ≠ ga.** **SHIPPED ≠ Pilot-ready.**


## Quality tooling


# Quality tooling (agent)

Canon: `docs/products/ERA-Acceptance-Standard.md` § Tooling.

## Before «done» / PR

1. `npm run check:acceptance` (strict: `npm run check:acceptance:strict`)
2. On MDM / hub / workforce / reference contracts: `npm run audit:integration:strict`
3. Design tokens (if UI): `npm run lint:design-tokens` + `npm run lint:token-layers`
4. Calendar / “today” / wall-clock: use `@era/satellite-kit/time`; gate `npm run lint:baku-clock` (strict in `run:quality-gates:strict`)
5. Bundle: `npm run run:quality-gates` (includes `check:satellite-raw-sql`, `check:bridge-tenant-bind`, `lint:baku-clock`)
6. Matrix: no Scaffold ✅ without negative path; no false `all ✅`; no edition `ga` without Pilot-ready
7. Pick-list UI: no new `shortText`/`code` for catalog-shaped fields — use `CatalogField` + `CatalogFieldKind` (`era-managed-list-controls.mdc`)

## Before `git push` (ship)

**Not on every commit.** Immediately before push / `era-ship.ps1 -PublishDev`:

```powershell
npm run ship:prepush
```

Runs `run:quality-gates` plus scoped `npm test` / `npm run build` for touched `era-*` (finance: NAS literals + integration tests). Skill: `era-git-ship`. Prisma / `docker compose` healthy does **not** replace this. On FAIL: fix, new commit, re-run; do not push. GitHub CI still required before merge to `dev`/`master`. After merge, that skill waits **Deploy staging** by default (merge ≠ ship done).

## Shell bans (also in hooks)

- `git push --force`, `git reset --hard`, `git clean -f` without explicit user request
- `git stash` without explicit user request (legal-entities / unrelated WIP)
- Emergency reset of a core to `origin/dev` for CI green — forbidden (`era-no-emergency-reset`)
- DROP/TRUNCATE DB; wipe volumes on `*prod*` compose

## Artifacts

| What | Where |
|------|-------|
| Hooks | `.cursor/hooks.json` |
| Skills | `.cursor/skills/acceptance-closeout`, `quality-gates`, `era-git-ship` |
| Ship pre-push | `scripts/era-ship-prepush.mjs` (`npm run ship:prepush`) |
| Consistency | `scripts/check-acceptance-consistency.mjs` |
| Config | `kit-config.yaml` |

Do not add phone-home telemetry to product runtime. Scanners stay offline/local/CI.

