# ERA QA — Phase 1 (Cursor prompt)

Read this whole file first. Then execute it **in the order given**, end to end, without asking questions. The companion analysis is `docs/era-cursor-rules-audit-and-qa-plan.md` (read sections 3-8 before you start; it lists the evidence for every claim below).

## 0. Hard constraints (apply to everything you do)

- **No commits, no pushes, no stash, no reset.** Leave all changes in the working tree.
- **Max 2 workers** for every test runner (`--maxWorkers=2`, Go `-p 2 -parallel 2`). Playwright `--workers=1`.
- **No Docker, no `docker compose`, no database, no dev servers for Next apps.** This is a 16 GB Windows PC. Do not run `next dev`, `next build` or `next start` for `era-clinic` locally. The clinic suite is verified locally by typecheck and `playwright test --list` only; it runs for real in CI.
- Do not run any whole-monorepo test or build. Run only what a task below names.
- **Never open, print, copy or edit `.env*` files** (use `.env.example` for variable names).
- Do not change product behaviour or data. This phase adds tests, scripts, rules and docs only. The only product-source edits allowed are small test seams, and each one must be listed in the report under "Seams".
- Do not touch `acceptance-kit/`, `docker-data/`, `.cursor/plans/`, any `prisma/migrations`.
- Files are UTF-8 without BOM, LF. Code, comments and docs in English.
- If a task cannot be completed, do not fake it. Mark it `NOT DONE` or `NOT RUN` with the reason in the report.

## 1. Task A — Restructure Cursor rules (preserve intent, remove nothing silently)

Context (measured): 54 `.mdc` files (~274 KB). 10 root always-on files (28.7 KB) contain laws and lookup tables but not the standing constraints. 4 files have no frontmatter (`era-hotel-pms-module-map.mdc`, `era-fnb-pos-module-map.mdc`, `era-bank-core/.cursor/rules/era-bank-core-module-map.mdc`, `era-bank-ui.mdc`) so they never attach. The clinic map (58.8 KB) is glob-attached to every clinic file. Nested globs use two dialects (package-relative like `app/**/*.tsx`, root-relative like `era-clinic/**/*`). 13 relative links are broken. `era-finance-core/.cursorrules` refers to 4 non-existent files.

### A1. Settle how nested globs resolve (before moving anything)
Write `scripts/lint-cursor-rules.mjs` first (see Task B1). Its `--globs` mode resolves every `globs` entry of every rule against the real tree in **two modes** (relative to the repo root, relative to the rule's package folder) and prints match counts. Use the result to choose the dialect. If the result is ambiguous, use root-relative globs in **root** `.cursor/rules/satellites/*.mdc` (no nested rules) and say so in the report.

### A2. Create the new rule set under `.cursor/rules/`
Create exactly these files, with the frontmatter and limits shown, using the drafts in `docs/era-cursor-rules-audit-and-qa-plan.md` section 5 as the starting text (adapt paths to what exists in the repo; verify every path and npm script you mention with a file check; a rule may not mention a command that does not exist):

| File | Mode | Limit |
|------|------|------:|
| `00-era-core.mdc` | alwaysApply | <= 80 lines |
| `01-era-dod.mdc` | alwaysApply | <= 60 lines |
| `10-prisma.mdc` | globs `**/prisma/**` | <= 50 |
| `20-i18n.mdc` | globs messages/i18n/tsx | <= 50 |
| `30-ui-react.mdc` | globs `**/*.tsx`, `**/*.css` | <= 60 |
| `40-api-nest-express.mdc` | globs `**/nest/**`, `**/apps/api/**` | <= 60 |
| `50-go-wails-connector.mdc` | globs `apps/era-lab-connector/**` | <= 60 |
| `60-tests-fixtures.mdc` | globs tests/testdata/fixtures/e2e | <= 60 |
| `70-architecture-boundaries.mdc` | agent-requested, precise description | <= 70 |
| `71-acceptance-docs.mdc` | agent-requested | <= 80 |
| `80-git-ship.mdc`, `81-legal-entities-backup.mdc` | unchanged content (rename/move only) | - |
| `satellites/<name>.mdc` (one per satellite and `shared-packages`) | globs for that package | <= 40 each |

The two always-on files together must be **<= 150 lines**. Standing constraints that must appear in `00-era-core`: no commits unless asked; max 2 workers; scoped tests only; no Docker; never read `.env`; Prisma create-only; no client hard-coding (Nafta etc.); i18n az/ru/en and no raw keys; Baku clock; tenancy and MDM; satellite boundaries; no reset to green; UTF-8; "NOT RUN is not PASS". `01-era-dod` must contain the exact report format from the draft and the UI self-verification step.

### A3. Move reference material, do not delete it
- Move the body of each `*-module-map.mdc` **verbatim** to `docs/module-maps/<satellite>.md` (add a one-line header with the date and "moved from .cursor/rules"). Fix their relative links while moving (13 are broken; list them in the migration file).
- Move the long lookup tables from `era-common-laws`, `documentation-upkeep` to `docs/ECOSYSTEM_LAWS.md` and `docs/DOC_UPKEEP_MAP.md`.
- The two root `bank-core` maps differ (root 7.7 KB vs nested 5.2 KB). Keep both bodies in `docs/module-maps/bank-core.md` under two headings and add `TODO(owner): reconcile`. Do not merge by guesswork.
- Each `satellites/<name>.mdc` keeps: port, env var **names**, i18n/auth one-liners from the old `*-local-dev.mdc`, up to 10 "never do" bullets taken from the old map/ui rule (copy, don't invent), and a link to its `docs/module-maps/` file.
- Satellite UI rules (3-line pointers) fold into `30-ui-react.mdc`; keep any satellite-specific UI sentence (hotel UI rule is 10 KB: move it to `docs/module-maps/hotel-ui.md` and keep a 10-bullet digest in `satellites/hotel.mdc`).

### A4. Migration record
Create `docs/cursor-rules-migration.md`: a table with one row per old file (54 `.mdc`, both `.cursorrules`) -> new location, plus "dropped: nothing" or the exact sentence dropped and why. Include the fixed-links list. After the lint passes, delete the old `.mdc` files that were fully migrated and both `.cursorrules` files **only if every row of the table says migrated**; otherwise leave them and list them.

## 2. Task B — Enforcement scripts and hooks

### B1. `scripts/lint-cursor-rules.mjs` (+ `npm run lint:cursor-rules`, + `scripts/__tests__/lint-cursor-rules.spec.mjs` using `node --test`)
Checks, each with a clear error line `path: message`:
1. frontmatter present and parseable; exactly one mode (alwaysApply, globs, or description for agent-requested);
2. `alwaysApply` files: combined size <= 150 lines for files matching `00-*`/`01-*`; every rule <= 120 lines (allow-list file `config/cursor-rules-allowlist.json` for exceptions, empty by default);
3. each glob matches at least one file in the repo (reports root-relative and package-relative counts; with `--globs` prints the table);
4. relative markdown links resolve; backticked `docs/...`, `scripts/...`, `tools/...` paths exist; mentioned `npm run <script>` exists in the root `package.json`;
5. duplicate titles/descriptions;
6. the always-on set contains the required keywords (`maxWorkers`, `create-only`, `.env`, `raw key`, `NOT RUN`, `commit`).
Add it to `scripts/run-quality-gates.mjs` and to the CI `packages` job guards list in `.github/workflows/ci.yml` (edit the file; do not dispatch anything).

### B2. `jest.base.cjs`
Create `jest.base.cjs` at the repo root exporting `{ maxWorkers: 2 }`. Import and spread it in **every** jest config (`era-*/jest.config.cjs`, `era-orchestrator/apps/api/jest.config.js`, `era-finance-core/apps/api/jest.config.cjs`, `era-bank-core/apps/api`, `era-data-hub/apps/api`; discover them with a file search). Do not change `testMatch`/`roots`. Do not run the suites. Add a test in `scripts/__tests__/` that fails if a `jest.config.*` does not reference `jest.base.cjs`.

### B3. Hooks (`.cursor/hooks/`)
- Extend `before-shell.mjs` (keep all existing rules): `ask` on `git commit` unless the command contains `era-ship`; `ask` on `docker compose (up|build|run)` and `docker run`; `deny` on `prisma migrate reset` and `prisma db push`; `deny` on `prisma migrate dev` without `--create-only`; `ask` on `jest`/`npm test` commands that contain `--maxWorkers` > 2 or `--runInBand=false`.
- Add `before-read.mjs` (register under `beforeReadFile` in `hooks.json` if Cursor supports it in this version; otherwise add the patterns to `.cursorignore` and say so): deny paths matching `(^|/)\.env(\.|$)` except `.env.example`, `.env.ci.example`, `.env.production.example`, `.env.droplet-pull.example`.
- Extend `stop-closeout.mjs`: if product files changed in the turn and the last assistant message lacks the headings `Summary`, `Files`, `Gates`, `UI evidence`, `Not verified`, nudge once (respect `loop_limit`). Keep the existing acceptance nudge.
- Unit-test the pure matching functions with `node --test` (export them from the hook modules without changing hook I/O).

## 3. Task C — Playwright + mocked-API harness (pilots: lab connector frontend, clinic web)

Location: `e2e/mocked/`. Reuse the existing `@playwright/test` from the repo (see `e2e/design-regression/playwright.config.ts`); add `@axe-core/playwright` as a devDependency at the root (`npm install --save-dev @axe-core/playwright`, nothing else). `npx playwright install chromium` is allowed.

### C1. Shared pieces
```
e2e/mocked/playwright.config.ts      projects: lab-connector, clinic; fullyParallel false; workers 1; retries CI 1; trace on-first-retry;
                                     viewports 1440x900 and 1024x600 as separate projects or via test.use; locale via helper
e2e/mocked/guards.ts                 see C2
e2e/mocked/helpers/mockApi.ts        installMockApi(page, {app, scenario}) -> page.route('**/api/**'); fixtures from e2e/mocked/fixtures/<app>/<scenario>/*.json;
                                     any request that has no fixture is recorded and FAILS the test (respond 501 + push to an `unmocked` list asserted in afterEach)
e2e/mocked/helpers/auth.ts           session cookie/localStorage seed per app (no real credentials anywhere)
e2e/mocked/README.md                 how to run, how to add a fixture/scenario, how to update screenshot baselines (CI only)
```
Add root scripts: `qa:ui` -> `playwright test -c e2e/mocked/playwright.config.ts --workers=1` (accepts `--project`), `qa:ui:list` -> same with `--list`.

### C2. Guards (`e2e/mocked/guards.ts`), exported as helpers and as an auto-fixture so every test runs them in `afterEach`
1. **`noRawI18nKeys(page, dictionaries)`**: collect visible text nodes plus `placeholder`, `title`, `aria-label`, `alt`; fail if any text equals a dictionary key or matches `^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$` **and** its first segment is a known top-level namespace of the dictionaries (this avoids false positives such as `v0.4.4`, `file.txt`). Dictionaries: clinic `era-clinic/messages/{az,ru,en}.json`; connector `apps/era-lab-connector/frontend/src/i18n/{az,ru,en}.ts` (import the TS directly). Also fail on a key missing in one of the three languages for keys that appear on screen.
2. **`noConsoleErrors(page, allowlistFile)`**: `console.error`, `pageerror`, failed requests (>= 400 except allowlisted). Allowlist: `e2e/mocked/allowlist.json` (empty by default; every entry needs a `reason`).
3. **`layoutSticky(page, {statusBar, header, content})`**: at the current viewport: status bar `boundingBox().y + height` equals `innerHeight` (+/-1px); `scrollingElement.scrollHeight <= innerHeight`; with the 500-row scenario, the content element has `scrollHeight > clientHeight` and the status bar's position does not change after scrolling content to the bottom; no horizontal overflow (`scrollWidth <= clientWidth`) on body and content.
4. **`dialogsHealthy(page, items)`**: for each menu item from the app's menu config: click; expect either a dialog with non-empty visible content (>= 1 interactive element or >= 20 characters of text) or the item to be `aria-disabled`/disabled with a non-empty tooltip; press Escape; expect the dialog closed.
5. **`a11yBasics(page)`**: `@axe-core/playwright` with only `critical` and `serious` impact, rules limited to `button-name`, `label`, `aria-*`, `image-alt`, `role`, `duplicate-id`; color-contrast disabled.
6. **`screenshot(page, name)`**: `toHaveScreenshot` with `maxDiffPixelRatio: 0.01`; baselines are stored only under `e2e/mocked/snapshots/` and are **generated by CI on Linux**; locally the screenshot step is skipped unless `UPDATE_BASELINE=1`, and it always saves the current image to `e2e/mocked/artifacts/<app>/<locale>/<name>.png` for the report.

### C3. Pilot 1 — lab connector frontend (runs locally, cheap)
- In `apps/era-lab-connector/frontend/vite.config.ts` add an alias, active when `VITE_MOCK=1`, mapping the Wails bindings import used by `src/api.ts` (`../bindings/era/lab-connector/internal/app`) to `src/mocks/bindings.ts`. Enumerate every `ConnectorService.*` method actually called in `src/**` and implement each in the mock with data driven by `?scenario=<name>` in the page URL: `rows5`, `rows500`, `era500` (server error), `offline`, `empty`, `loggedOut`. Also stub `@wailsio/runtime` calls the frontend makes (events, dialogs, window controls) as no-ops.
- Add `"test": "vitest run"` and `vitest` as a devDependency in `apps/era-lab-connector/frontend/package.json` and make the six existing guard specs run under it. Three of them are plain scripts using `process.exit` (`emptyDialog.guard.spec.ts`, `menuContract.spec.ts`, `primary-btn.guard.spec.ts`/`lis-glossary.guard.spec.ts`): convert each to `describe/it` with the **same assertions** (do not weaken any). Keep behaviour identical; if a spec cannot be converted without changing the assertion, leave it and list it.
- Specs in `e2e/mocked/specs/lab-connector/`:
  - `shell.layout.spec.ts`: scenarios `rows5` and `rows500`, both viewports, **status bar sticks to the bottom**, body does not scroll.
  - `menus.dialogs.spec.ts`: all six menus, every item (guard 4); menus open on hover; Alt+letter behaviour is recorded as a **known-failing** expectation using `test.fail()` with a reason, because it is a known open defect. Same for the language switch persisting after reload, and the LYMPH#/MXD#/NEUT# value-not-range display (`test.fail()` + reason + link to the fixture `testdata/mindray_lymph_obx.hl7`). A `test.fail()` that starts passing must turn the suite red (that is the point; Playwright does this by default).
  - `i18n.rawkeys.spec.ts`: every screen and dialog in az, ru, en (guard 1).
  - `board.values.spec.ts`: units/rounding: value shown with its unit, no `mm/san` for ESR, no raw `LIGHT_YELLOW`/`NEGATIVE` (record as `test.fail()` if they currently appear).
- Run locally: `npm --prefix apps/era-lab-connector/frontend test` and `npm run qa:ui -- --project=lab-connector` (starts `vite` with `VITE_MOCK=1` via `webServer`; reuse existing server off-CI; one worker). Fix test code until stable (no flake across 2 consecutive runs). **Do not fix the product defects found here**; the `test.fail()` entries are the backlog for v0.4.5.

### C4. Pilot 2 — clinic web (typecheck + list locally, real run in CI)
- Discover and document in `e2e/mocked/README.md`: how `era-clinic` gates routes (look at `middleware.ts`), which env vars are needed to boot `next start` without a database (names only, dummy values go in the workflow), how pages call the API (client `fetch` to relative `/api/...` that `next.config` rewrites to Nest), and which of the pages import Prisma on the server (4 of 91 pages). Choose pilot pages from the **client-only** set: reception (check-in), lab-orders, LIS board (`/lis`), cashier. If a pilot page needs a server seam, add the smallest test seam (an env flag read at one place), list it under "Seams", and keep behaviour unchanged when the flag is absent.
- Specs in `e2e/mocked/specs/clinic/`: `reception.spec.ts`, `lab-orders.spec.ts`, `lis.spec.ts`, each: login-free session seed, mocked API scenarios (`list5`, `list500`, `empty`, `error500`), guards 1-3 and 5 in az, ru, en, plus a screenshot per locale.
- Create `.github/workflows/qa-pr.yml` (triggers: `pull_request` with path filters and `workflow_dispatch`): job `lab-connector-ui` (setup-node, `npm ci`, `playwright install --with-deps chromium`, vitest, `qa:ui --project=lab-connector`), job `clinic-ui` (`npm ci`, `prisma generate`, `next build` with dummy env, `next start` in background, wait-on port 3203, `qa:ui --project=clinic`), job `go-connector` (setup-go from `apps/era-lab-connector/go.mod`, `gofmt -l`, `go vet`, `go test ./internal/... -p 2 -parallel 2`). Upload `playwright-report` and `e2e/mocked/artifacts` as artefacts on every run; `UPDATE_BASELINE` only via `workflow_dispatch` input. Do not dispatch it. No secrets are needed; do not reference any.
- Locally you may only run: `npx tsc --noEmit -p e2e/mocked` (add a `tsconfig.json`), `npm run qa:ui:list`.

## 4. Task D — Fixture folder convention (analyzer frames, bank files, channel payloads)

- Create `apps/era-lab-connector/testdata/frames/{mindray,finecare,mythic}/` each with `README.md` stating: file naming `<device>_<model>_<case>.<hl7|astm|bin|txt>` + `<same>.expected.json` (`{ "results": [{ "code", "name", "value", "unit", "refRange", "flag" }], "patientId"?, "errors"?: [] }`), anonymisation checklist (names, IDs, DOB, phone replaced; do not alter numeric values, units, flags or framing bytes), and how to export a frame from the server's raw store (describe the steps generically; do not run any query).
- Move the two existing frames (`testdata/mindray_lymph_obx.hl7`, `testdata/mindray/bc6000_abs_counts_shifted.hl7`) into `frames/mindray/` with `.expected.json` files that capture **the correct behaviour** (value not range, unit not duplicated `#`). Update the Go tests that reference the old paths (`fixtures_test.go`, `hl7_obx_*`). Then add `internal/core/capture/frames_dir_test.go`: a folder-driven test that globs `testdata/frames/*/*` (skips files without `.expected.json`; fails if an `.expected.json` has no frame), parses with the same entry point production uses, and diffs against expected. Where a currently failing frame is correct input (the LYMPH# range case), keep the expected file correct and mark the case in a `known-failing.txt` list read by the test (`t.Skip` with a reason) so it is visible, not silent. List them in the report.
- Create `scripts/anonymize-fixture.mjs` (stdin/file -> stdout; replaces a configurable list of tokens given as a JSON map; refuses to run if the map is empty; prints a diff summary) with a `node --test` spec.
- Create `packages/integrations-kit/__fixtures__/README.md` and `era-bank-core/apps/api/__fixtures__/README.md` with the same convention for recorded webhook payloads and payment files (docs only, no code).

## 5. Gates (run all that apply; scoped; max 2 workers)

```
node scripts/lint-cursor-rules.mjs
node --test scripts/__tests__/lint-cursor-rules.spec.mjs scripts/__tests__/anonymize-fixture.spec.mjs (and the hook/jest-base specs)
npm run check:acceptance
npx tsc --noEmit -p e2e/mocked
npm --prefix apps/era-lab-connector/frontend test
npm --prefix apps/era-lab-connector/frontend run build
npm run qa:ui -- --project=lab-connector       # 1 worker, local
npm run qa:ui:list                              # clinic project: list only
cd apps/era-lab-connector && gofmt -l . && go vet ./... && go test ./internal/... -p 2 -parallel 2
```
Do not run `jest` suites; the jest-base change is verified by the new spec and a config load check (`node -e "require('./era-clinic/jest.config.cjs')"` style, one per config).

## 6. Final report (exact format; Russian prose is fine, headings in English)

```
## Summary
## Files (created / changed / moved / deleted, grouped by task A-D)
## Rules result (counts before -> after, always-on lines, lint output summary, glob-resolution finding)
## Gates (table: gate, command, PASS / FAIL / NOT RUN + reason)
## UI evidence (lab connector: scenarios x viewports x locales run, guard results, list of test.fail() backlog items with one line each; clinic: spec list only)
## Seams (every product-source edit, file and line, why)
## Not verified / NOT DONE
## Docs updated
## Commits: none
```
Stop after the report. Do not start phase 2.
