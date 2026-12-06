# ERA Ecosystem — Cursor rules audit and QA plan

Date: 2026-12-06 (Asia/Baku). Author: Grok Bot, for Chingiz. Mode: read-only audit of `D:\My Projects\era-ecosystem` (branch `feat/clinic-lis-v041-v044-matrix-cabin-rest`, remote `origin = https://github.com/china630/era-ecosystem.git`, read from `.git/config`). Nothing was run: no npm, tests, builds or services. `.env*` files were not opened.

How to read the numbers: tokens are estimated as bytes / 4 (the rules are mostly English, with some Russian, so the real figure is a bit higher). Cursor behaviour is described from its documented rule types; where I could not prove how nested-folder globs resolve, I say so and give a script that settles it (section 6).

---

## 0. TL;DR

1. **Rules exist and are rich (54 `.mdc` files, ~274 KB, ~69k tokens), but they are written as encyclopaedias, not as checklists.** About 59 KB of the heaviest ones (hotel module map 41 KB, F&B map 11 KB, bank-core map, bank UI) have **no frontmatter**, so Cursor never attaches them on its own. At the other extreme, the clinic map (58 KB, ~15k tokens) is glob-attached to *every* clinic file, which would bury the actual instruction if the glob does match.
2. **The always-on core is 10 root files (28.7 KB, ~7.2k tokens) plus 11 nested `local-dev` files (9.4 KB).** It holds laws and lookup tables. It does **not** contain your real standing constraints: no commits unless asked, max 2 test workers, create-only Prisma migrations, never read `.env`, no client-specific hard-coding, no raw i18n keys, a gates-before-"done" report format, and **UI self-verification**. Several of these live only in your prompts, so Cursor forgets them each new chat.
3. **Enforcement exists, but only for git/docs.** `.cursor/hooks.json` denies force-push/reset/destructive SQL, nudges acceptance docs at stop, and `ship:prepush` runs gates. Nothing checks the UI, i18n raw keys, empty dialogs or layout, and `jest` has no `maxWorkers` in any of the 7 configs I read.
4. **Testing is deep at the backend and nearly absent at the UI.** There are about 950 test files, but only **10 Playwright specs** (5 hotel e2e + 5 design-regression across hotel and clinic), all against a *real* running stack. There are no mocked-API UI tests, no contract tests between the orchestrator and satellites, and the lab connector's frontend guards aren't wired to any runner or CI.
5. **Recommendation:** shrink always-on to about 130 lines (core + DoD), move everything else into glob-scoped rules of at most 60 lines each, move module maps out of `.cursor/rules` into `docs/module-maps/` (kept, linked), and push everything checkable into scripts, hooks and tests. Then build a layered QA harness (fixtures, contracts, Playwright against mocked API with guards, nightly CI) so that Cursor can run its own *fix, verify, repeat* loop.

---

## 1. Inventory

| Place | Count | Size | Notes |
|-------|------:|-----:|-------|
| `.cursor/rules/*.mdc` (root) | 13 | 42.8 KB | 10 alwaysApply (28.7 KB), 1 agent-requested, 2 glob |
| `era-*/.cursor/rules/*.mdc` + `packages/.cursor/rules` (nested) | 41 | 231.6 KB | 11 alwaysApply `local-dev` (9.4 KB), 4 with no frontmatter (59.5 KB) |
| **All `.mdc`** | **54** | **274.4 KB (~68.6k tok)** | **alwaysApply total 21 files, 38.1 KB (~9.5k tok)** |
| `.cursorrules` (legacy) | 2 | ~2.8 KB | root: an index that repeats the rule list; `era-finance-core/.cursorrules`: refers to 4 rule files that **do not exist** (`erafinance-*.mdc`) |
| `AGENTS.md` / `CLAUDE.md` | 0 | - | none anywhere in the repo |
| `.cursor/skills/*/SKILL.md` | 6 | 46.9 KB | `era-git-ship` alone is 26.9 KB / 470 lines |
| `acceptance-kit/cursor/**` | 4 | 5.7 KB | shortened copies of `quality-tooling`, `task-acceptance` and two skills (template for other repos) |
| `.cursor/hooks.json` + `hooks/*.mjs` | 3 hooks | - | `beforeShellExecution` (fail-closed), `beforeSubmitPrompt` (baseline), `stop` (closeout nudge, loop_limit 1) |
| `.githooks/pre-push` | 1 | 0.5 KB | runs `scripts/era-ship-prepush.mjs` (skippable by env var) |
| User-level `C:\Users\ASUS G752VT\.cursor\rules` | 0 | - | the folder does not exist. Cursor's **User Rules live in Settings -> Rules**, not on disk. Please check them: they must stay at 10 lines or fewer (language, no commits) or they will fight the project rules |
| Per-package README / PRD / TZ | 14 / 14 / 13 of 15 | - | `era-bank-dbo` has none; `era-bank-core` has no README; `era-hotel-pms` has no TZ |

Rule-type counts across the 54 files: alwaysApply 21, glob-attached 28, agent-requested 1, **no frontmatter 4**.

---

## 2. Full audit table (every `.mdc`)

Mode meanings: *alwaysApply* = always in context (in nested folders, when a file of that folder is in context); *globs* = attached when a matching file is in context; *agent-requested* = Cursor loads it if the description looks relevant; *NO FRONTMATTER* = manual only.

| # | Path | Size | ~Tokens | Mode | Globs | Gist | Problems |
|---|------|-----:|-------:|------|-------|------|----------|
| 1 | `.cursor/rules/documentation-upkeep.mdc` | 3,178 | 794 | alwaysApply |  | Docs are part of "done"; table of which doc to update; self-check list | 2 broken relative link(s); list numbering error (two "4."); half of it is a lookup table, not a rule |
| 2 | `.cursor/rules/era-architecture-boundaries.mdc` | 3,388 | 847 | alwaysApply |  | Control plane vs satellites vs finance; tenancy layers; SSO; events | - |
| 3 | `.cursor/rules/era-bank-core-module-map.mdc` | 7,674 | 1,918 | globs | `era-bank-core/**, era-bank/**` | Bank core + bank satellite route/module map (duplicate of nested bank-core map) | duplicate of era-bank-core/.cursor/rules map (different content) |
| 4 | `.cursor/rules/era-common-laws.mdc` | 4,014 | 1,003 | alwaysApply |  | Language (chat RU, code EN), SoR table, tenancy, security, compliance, PII/MDM | mixes laws with client facts (Nafta) and a lookup table; no checklist |
| 5 | `.cursor/rules/era-coverage-definition.mdc` | 2,451 | 612 | alwaysApply |  | SHIPPED vs API/STUB; actor-aware COVERAGE_MATRIX; feature DoD (7 points) | only global i18n requirement lives in item 7 of a DoD list |
| 6 | `.cursor/rules/era-git-ship.mdc` | 4,480 | 1,120 | agent-requested |  | Trigger phrases ("шип + пуш", "полный коммит") -> git-ship skill; hard git rules | duplicates the 27 KB skill trigger table; agent-requested only |
| 7 | `.cursor/rules/era-legal-entities-backup.mdc` | 1,932 | 483 | globs | `data/legal-entities/**, tools/*` | Legal-entities master stays out of git; backup to D:\ERA-BACKUP | - |
| 8 | `.cursor/rules/era-managed-list-controls.mdc` | 3,036 | 759 | alwaysApply | `**/*.{tsx,ts}, **/messages/*.json (ignored: alwaysApply wins)` | Ban plain text for pick-lists; CatalogFieldKind -> Select/Multi/Chips/Autocomplete | globs ignored because alwaysApply:true; should be glob-scoped to *.tsx |
| 9 | `.cursor/rules/era-no-emergency-reset.mdc` | 1,456 | 364 | alwaysApply |  | Never reset a core to green a ship; fix or split PR | - |
| 10 | `.cursor/rules/era-utf8-encoding.mdc` | 2,579 | 644 | alwaysApply |  | UTF-8 no BOM + LF; avoid Windows UTF-16LE drift | - |
| 11 | `.cursor/rules/graphify.mdc` | 1,918 | 479 | alwaysApply |  | Use local graphify graph for navigation (graphify-out/graph.json) | needs graphify-out/ (local only; absent for cloud agents) |
| 12 | `.cursor/rules/quality-tooling.mdc` | 2,298 | 574 | alwaysApply |  | Acceptance/design-token gates, hooks, scanners, shell bans | overlaps task-acceptance + acceptance-kit copy |
| 13 | `.cursor/rules/task-acceptance.mdc` | 4,403 | 1,100 | alwaysApply |  | Product Acceptance SSOT routing; sell/show vs engineering readiness; bank scope | 7 broken relative link(s); links written without ../../ -> unresolved from this folder |
| 14 | `era-auto-service/.cursor/rules/era-auto-service-local-dev.mdc` | 348 | 87 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 15 | `era-auto-service/.cursor/rules/era-auto-service-module-map.mdc` | 2,963 | 740 | globs | `app/**, src/**, prisma/**` | Route/API/module map of the satellite (reference tables) | - |
| 16 | `era-auto-service/.cursor/rules/era-auto-service-ui.mdc` | 254 | 63 | globs | `app/**/*.tsx, src/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | 3-line pointer; no checkable steps |
| 17 | `era-bank/.cursor/rules/era-bank-module-map.mdc` | 2,774 | 693 | globs | `era-bank/**/*` | Route/API/module map of the satellite (reference tables) | root-relative glob inside a nested rules dir (style differs from sibling rules) |
| 18 | `era-bank/.cursor/rules/era-bank-ui.mdc` | 1,815 | 453 | NO FRONTMATTER |  | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md + hotel patterns | **no frontmatter -> never auto-attaches (manual @ only)**; 1 broken relative link(s) |
| 19 | `era-bank-core/.cursor/rules/era-bank-core-module-map.mdc` | 5,226 | 1,306 | NO FRONTMATTER |  | Bank core + bank satellite route/module map (duplicate of nested bank-core map) | **no frontmatter -> never auto-attaches (manual @ only)** |
| 20 | `era-bank-dbo/.cursor/rules/era-bank-dbo-module-map.mdc` | 3,300 | 825 | globs | `era-bank-dbo/**/*` | Route/API/module map of the satellite (reference tables) | root-relative glob inside a nested rules dir (style differs from sibling rules) |
| 21 | `era-clinic/.cursor/rules/era-clinic-local-dev.mdc` | 697 | 174 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 22 | `era-clinic/.cursor/rules/era-clinic-module-map.mdc` | 58,794 | 14,698 | globs | `era-clinic/**/*` | Route/API/module map of the satellite (reference tables) | **too long (~14k tok) and attached on every matching file**; 1 broken relative link(s); root-relative glob inside a nested rules dir (style differs from sibling rules) |
| 23 | `era-clinic/.cursor/rules/era-clinic-ui.mdc` | 357 | 89 | globs | `app/**/*.tsx, src/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | 3-line pointer; no checkable steps |
| 24 | `era-construction/.cursor/rules/era-construction-local-dev.mdc` | 473 | 118 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 25 | `era-construction/.cursor/rules/era-construction-module-map.mdc` | 5,516 | 1,379 | globs | `app/**, src/**, nest/**, prisma/**` | Route/API/module map of the satellite (reference tables) | - |
| 26 | `era-construction/.cursor/rules/era-construction-ui.mdc` | 256 | 64 | globs | `app/**/*.tsx, src/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | 3-line pointer; no checkable steps |
| 27 | `era-crm/.cursor/rules/era-crm-local-dev.mdc` | 330 | 82 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 28 | `era-crm/.cursor/rules/era-crm-module-map.mdc` | 5,729 | 1,432 | globs | `app/**, src/**, prisma/**` | Route/API/module map of the satellite (reference tables) | - |
| 29 | `era-crm/.cursor/rules/era-crm-ui.mdc` | 242 | 60 | globs | `app/**/*.tsx, src/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | 3-line pointer; no checkable steps |
| 30 | `era-data-hub/.cursor/rules/era-data-hub-local-dev.mdc` | 838 | 209 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 31 | `era-data-hub/.cursor/rules/era-data-hub-module-map.mdc` | 1,725 | 431 | globs | `apps/api/**, packages/database/**` | Route/API/module map of the satellite (reference tables) | - |
| 32 | `era-data-hub/.cursor/rules/era-data-hub-ui.mdc` | 295 | 73 | globs | `apps/api/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | glob points to apps/api for a "no UI" rule - noise |
| 33 | `era-finance-core/.cursor/rules/era-finance-core-module-map.mdc` | 14,424 | 3,606 | globs | `era-finance-core/**/*` | Route/API/module map of the satellite (reference tables) | long (~3k tok); root-relative glob inside a nested rules dir (style differs from sibling rules) |
| 34 | `era-fnb-pos/.cursor/rules/era-fnb-pos-local-dev.mdc` | 1,165 | 291 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 35 | `era-fnb-pos/.cursor/rules/era-fnb-pos-module-map.mdc` | 11,120 | 2,780 | NO FRONTMATTER |  | Route/API/module map of the satellite (reference tables) | **no frontmatter -> never auto-attaches (manual @ only)**; long (~2k tok) |
| 36 | `era-fnb-pos/.cursor/rules/era-fnb-pos-ui.mdc` | 395 | 98 | globs | `app/**/*.tsx, src/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | 3-line pointer; no checkable steps |
| 37 | `era-hotel-pms/.cursor/rules/era-hotel-pms-local-dev.mdc` | 1,881 | 470 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 38 | `era-hotel-pms/.cursor/rules/era-hotel-pms-module-map.mdc` | 41,379 | 10,344 | NO FRONTMATTER |  | Route/API/module map of the satellite (reference tables) | **no frontmatter -> never auto-attaches (manual @ only)**; **too long (~10k tok) and attached on every matching file**; 1 broken relative link(s) |
| 39 | `era-hotel-pms/.cursor/rules/era-hotel-pms-ui.mdc` | 10,192 | 2,548 | globs | `app/**/*.tsx, src/components/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md + hotel patterns | long (~2k tok) |
| 40 | `era-hotel-pms/.cursor/rules/hotel-elektraweb-bridge-module.mdc` | 2,282 | 570 | globs | `era-hotel-pms/extensions/elektraweb-bridge/**, ...` | Feature-module rules (elektraweb-bridge) | root-relative glob inside a nested rules dir (style differs from sibling rules) |
| 41 | `era-hotel-pms/.cursor/rules/hotel-import-module.mdc` | 4,589 | 1,147 | globs | `era-hotel-pms/src/lib/import/**, app/api/import/**, ...` | Feature-module rules (import) | root-relative glob inside a nested rules dir (style differs from sibling rules) |
| 42 | `era-logistics/.cursor/rules/era-logistics-local-dev.mdc` | 434 | 108 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 43 | `era-logistics/.cursor/rules/era-logistics-module-map.mdc` | 2,944 | 736 | globs | `app/**, src/**, prisma/**` | Route/API/module map of the satellite (reference tables) | - |
| 44 | `era-logistics/.cursor/rules/era-logistics-ui.mdc` | 237 | 59 | globs | `app/**/*.tsx, src/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | 3-line pointer; no checkable steps |
| 45 | `era-orchestrator/.cursor/rules/era-orchestrator-local-dev.mdc` | 2,339 | 584 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 46 | `era-orchestrator/.cursor/rules/era-orchestrator-module-map.mdc` | 32,885 | 8,221 | globs | `era-orchestrator/apps/web/**, .../platform-web/**, .../api/src/auth/**, ...` | Route/API/module map of the satellite (reference tables) | **too long (~8k tok) and attached on every matching file**; 1 broken relative link(s); root-relative glob inside a nested rules dir (style differs from sibling rules); long; first glob set is root-relative while sibling ui rule is package-relative |
| 47 | `era-orchestrator/.cursor/rules/era-orchestrator-ui.mdc` | 1,091 | 272 | globs | `apps/web/**/*.tsx, apps/platform-web/**/*.tsx` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | - |
| 48 | `era-retail-pos/.cursor/rules/era-retail-pos-local-dev.mdc` | 555 | 138 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 49 | `era-retail-pos/.cursor/rules/era-retail-pos-module-map.mdc` | 4,304 | 1,076 | globs | `app/**, src/**, prisma/**` | Route/API/module map of the satellite (reference tables) | - |
| 50 | `era-retail-pos/.cursor/rules/era-retail-pos-ui.mdc` | 255 | 63 | globs | `app/**/*.tsx, src/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | 3-line pointer; no checkable steps |
| 51 | `era-wholesale/.cursor/rules/era-wholesale-local-dev.mdc` | 342 | 85 | alwaysApply |  | Local dev port, Prisma path, env var names, i18n/auth one-liners | alwaysApply inside nested dir (attaches when a file in that dir is in context) |
| 52 | `era-wholesale/.cursor/rules/era-wholesale-module-map.mdc` | 2,736 | 684 | globs | `app/**, src/**, prisma/**` | Route/API/module map of the satellite (reference tables) | - |
| 53 | `era-wholesale/.cursor/rules/era-wholesale-ui.mdc` | 237 | 59 | globs | `app/**/*.tsx, src/**` | UI pointer to docs/UI_PLAYBOOK_SATELLITES.md | 3-line pointer; no checkable steps |
| 54 | `packages/.cursor/rules/shared-packages.mdc` | 3,893 | 973 | globs | `packages/satellite-kit/**, era-fiscal, era-contracts, i18n-common` | Placement rules for satellite-kit / fiscal / contracts / i18n-common | root-relative glob inside a nested rules dir (style differs from sibling rules) |

### Other rule-like assets

| Asset | Size | Observation |
|-------|-----:|-------------|
| `.cursorrules` (root) | ~2 KB | Legacy (deprecated) format; Cursor may still load it as an always-on file. Duplicates the table of rules; every line is already in the rule descriptions. Candidate for deletion after the restructure. |
| `era-finance-core/.cursorrules` | 778 B | Lists `erafinance-local-dev.mdc`, `erafinance-module-map.mdc`, `erafinance-agent-roles.mdc`, `erafinance-ui-design.mdc`. **None exist.** The real file is `era-finance-core-module-map.mdc`. Stale. |
| `skills/era-git-ship` | 26.9 KB | Excellent content, but 470 lines. Loaded in full each time you say "шип + пуш". Split into SKILL.md (about 80 lines) + `reference.md`. |
| `skills/era-hot-reload` | 6.8 KB | OK. |
| `skills/era-second-pass` | 5.5 KB | OK, a good "find the gaps" loop. It would be the natural home for the UI-verification step. |
| `skills/quality-gates`, `acceptance-closeout`, `era-readiness-matrix` | 2.2 / 2.4 / 3.1 KB | Good size. They are acceptance-doc oriented, not behaviour oriented. |
| `hooks/before-shell.mjs` | - | Denies force-push, `reset --hard`, `clean -f`, `rm -rf` on critical paths, destructive SQL; asks for stash. **Does not** cover: `git commit` outside ship, `docker compose`, `prisma migrate reset` / `db push`, jest without workers cap. |
| `hooks/stop-closeout.mjs` | - | Nudges once if product files changed (acceptance docs). Does not ask "did you verify the UI / run the gates?" |

---

## 3. Do the rules cover your standing constraints?

| Constraint | Covered by rules? | Where | Verdict |
|------------|-------------------|-------|---------|
| No commits unless asked | Partly | Only inside `era-git-ship` skill ("do not commit unless the user asked") | Not in the always-on core; a chat that never loads the skill has no such rule. **Add to core + hook (`ask` on `git commit` outside ship scripts).** |
| Max 2 test workers | **No** | CI finance job and `ship:prepush` integration step use `--maxWorkers=2`; no jest config has it; no rule | **Add `maxWorkers: 2` to all jest configs (shared base) + one line in core.** |
| Prisma migrations create-only | **No** | Nothing in rules or skills (only mentions of "migration" in the no-emergency-reset rule); the v0.4.3 prompt carried it | **Add `prisma.mdc` (glob `**/prisma/**`) + hook on `migrate reset/dev/db push`.** |
| Never read/print `.env` | **No** (only "never commit .env") | `era-git-ship.mdc` | **Add to core + `beforeReadFile` hook / ignore file.** |
| No client hard-coding (Nafta) | **No** (the opposite: Nafta is used as a fact) | `era-common-laws` line 23, `era-coverage-definition` | **Add: no client names/ids/tenant codes in `src/`; config, org settings or seeds only.** Keep the Nafta topology note but move it to `docs/`. |
| i18n via dictionaries az/ru/en, no raw keys | Weak | `era-coverage-definition` item 7; `era-clinic-local-dev` one line. Hotel build runs `verify:i18n`; clinic does not | **Add `i18n.mdc` + a guard test that fails on raw keys on screen.** |
| Gates before saying "done" + report format | Weak | `quality-tooling`, `quality-gates` skill: acceptance gates only, no report format | **Add `dod.mdc` with an exact report template and "NOT RUN is not PASS".** |
| DoD including UI self-verification | **No** | - | **Add to DoD + Playwright harness (phase 1).** |
| Satellite boundaries / orchestrator contract | Yes (strong) | `era-architecture-boundaries`, `shared-packages`, `check-satellite-kit-exports.mjs`, `check-satellite-raw-sql`, `check-mutation-audit-belt` | Keep; compress. This is the best-enforced area. |
| Baku clock | Yes + enforced | `documentation-upkeep` table, `lint:baku-clock` | Good example to copy: rule + script. |
| UTF-8/LF | Yes | `era-utf8-encoding`, `.editorconfig` | Keep as a 5-line rule; the editor config does the rest. |

---

## 4. Why Cursor "ignores" the rules

These are the mechanisms that explain what you see. They are ordered by how much I believe each contributes.

1. **The rules that matter are not in the rules.** The constraints you repeat in every prompt (no commits, 2 workers, create-only, no `.env`, no raw keys, UI check) are absent from the always-on set (section 3). Cursor cannot obey what it never reads.
2. **Always-on text is background prose, not a checklist.** 10 root files (~7.2k tokens) are laws and lookup tables ("what to update", "route map"). The model reads them, finds nothing it must *do* at the end of the task and moves on. Cursor's own guidance is: short, concrete, example-driven rules, under about 500 lines, each with a single concern. Your `era-common-laws` mixes language, tenancy, security, compliance and client facts in one file.
3. **Four large rules have no frontmatter** (hotel module map 41 KB, F&B map 11 KB, bank-core nested map 5 KB, bank UI 1.8 KB). A `.mdc` with no `alwaysApply`, no `globs` and no `description` is "apply manually". They only load if you `@`-mention them, so Cursor works on hotel code without the hotel map, 14.9k tokens of effort wasted.
4. **Glob style is inconsistent, so some rules either never attach or attach to everything.** Nested rules use two dialects:
   - package-relative: `app/**/*.tsx`, `src/**` (about 25 files);
   - root-relative: `era-clinic/**/*`, `era-bank/**/*`, `era-finance-core/**/*`, `era-orchestrator/apps/web/**` (9 files, one of them in the same folder as a package-relative sibling).

   Whichever way Cursor resolves nested globs, one of the two groups is dead. If root-relative wins, then the clinic map (58.8 KB, ~14.7k tokens) attaches to *any* clinic file, and the finance map (14 KB) to any finance file. I could not verify this from disk. The lint script in phase 1 resolves each glob against the real file tree in both modes and reports matches.
5. **Oversized module maps crowd out instructions.** Clinic 58.8 KB, hotel 41.4 KB, orchestrator 32.9 KB, finance 14.4 KB. Long reference tables belong in `docs/` where the agent (or graphify) reads the one row it needs. As rules, they push the short, important instructions into the middle of a long context, which is exactly where models attend least.
6. **No enforcement outside git and docs.** Hooks stop dangerous git commands and nudge acceptance docs. There is no test or lint that fails when a dialog is empty, Esc doesn't close it, a status bar scrolls away, a raw `menu.x.y` key is on screen, a unit renders as a range, or when more than 2 jest workers start. Rules without a failing check are suggestions. Your own best-working rules (Baku clock, raw SQL, kit exports, acceptance consistency) all have a script. That is the pattern to repeat.
7. **Rot.** 13 relative links are broken (`task-acceptance` has 7, `documentation-upkeep` 2, plus one each in bank-ui, clinic, hotel and orchestrator maps). The finance `.cursorrules` points at 4 missing files; `managed-list-controls` points at a missing plan file. When a rule links to nothing, the agent learns the rules are unreliable.
8. **Agent-requested rules need a precise description.** Only `era-git-ship.mdc` is agent-requested, and its description is good. Eight 3-line `*-ui.mdc` pointers have the description "UI per satellite playbook", which is too vague to trigger, so they rely on globs alone.
9. **Cursor can't run some of what the rules ask.** The ship flow needs PowerShell + `gh auth`; graphify needs a local `graphify-out/`; cloud/background agents have neither. `ship:prepush` is heavy for a 16 GB PC, so it gets skipped (`ERA_SHIP_SKIP_GATES` exists).
10. **Chat-level instructions beat rules at the margin, and they're lost on the next chat.** The prompts you paste carry the real process (no commits, 2 workers, report format). That's why each v0.4.x prompt works and the rules alone don't. The fix is to move that standing text *out of prompts* into one short always-on rule, so prompts shrink to the task itself.

---

## 5. Target rules structure

### 5.1 Layout

```
.cursor/rules/
  00-era-core.mdc            alwaysApply   <= 80 lines   hard stops + pointers
  01-era-dod.mdc             alwaysApply   <= 60 lines   Definition of Done + gates + report format
  10-prisma.mdc              globs **/prisma/**, **/schema.prisma           <= 50 lines
  20-i18n.mdc                globs **/messages/*.json, **/i18n/**, **/*.tsx  <= 50 lines
  30-ui-react.mdc            globs **/*.tsx, **/*.css                       <= 60 lines  (merges managed-list-controls + UI playbook pointer + layout laws)
  40-api-nest-express.mdc    globs **/nest/**, **/apps/api/**, **/app/api/**  <= 60 lines  (tenancy, audit belt, contracts)
  50-go-wails-connector.mdc  globs apps/era-lab-connector/**                <= 60 lines
  60-tests-fixtures.mdc      globs **/__tests__/**, **/testdata/**, **/__fixtures__/**, e2e/**  <= 60 lines
  70-architecture-boundaries.mdc  agent-requested (description: "cross-satellite imports, SSO, events, MDM, orchestrator contract")  <= 70 lines
  71-acceptance-docs.mdc     agent-requested + stop hook  (docs-upkeep + coverage-definition + task-acceptance condensed)  <= 80 lines
  80-git-ship.mdc            agent-requested (unchanged, trigger phrases)
  81-legal-entities-backup.mdc  globs (unchanged)
  satellites/<name>.mdc      globs <package>/**   <= 40 lines each: port, env names, 5-10 "never do" bullets, link to docs/module-maps/<name>.md
docs/module-maps/<satellite>.md    the former *-module-map.mdc bodies (moved verbatim, not deleted)
```

All globs are written **root-relative from `.cursor/rules/` at the repo root** (one dialect). Satellites keep a thin nested rule only if the lint proves nested globs resolve; otherwise they move to root `satellites/` as above.

### 5.2 Old -> new mapping (nothing you rely on is dropped silently)

| Old | New | Change |
|-----|-----|--------|
| `era-common-laws` | `00-era-core` (laws as hard stops) + `40-api-nest-express` (tenancy, PII) + `docs/ECOSYSTEM_LAWS.md` (the full text, moved) | split; client facts (Nafta topology) go to docs |
| `era-architecture-boundaries` | `70-architecture-boundaries` | condensed to the rules, tables to docs |
| `documentation-upkeep` + `era-coverage-definition` + `task-acceptance` + `quality-tooling` | `71-acceptance-docs` + `01-era-dod` (the doc step only) + skills unchanged | numbering fixed, links fixed, lookup table moved to `docs/DOC_UPKEEP_MAP.md` |
| `era-managed-list-controls` | `30-ui-react` | now glob-scoped instead of alwaysApply |
| `era-no-emergency-reset` | `00-era-core` (2 lines) + existing hook | the hook already denies `reset --hard` |
| `era-utf8-encoding` | `00-era-core` (1 line) + `.editorconfig` + guard | |
| `graphify` | `00-era-core` (1 line, "if `graphify-out/graph.json` exists, use it") | frees ~1.9 KB always-on |
| `era-git-ship` | `80-git-ship` unchanged | skill split into SKILL.md + reference.md |
| `era-legal-entities-backup` | `81-legal-entities-backup` unchanged | |
| `era-bank-core-module-map` (root and nested) | `docs/module-maps/bank-core.md` + `satellites/bank.mdc` | two diverging copies merged: **needs your review** |
| `era-*-module-map` x15 | `docs/module-maps/*.md` | moved verbatim; satellite rule keeps 10 "never do" bullets |
| `era-*-local-dev` x11 | `satellites/<name>.mdc` header (port, env names) | stops being alwaysApply |
| `era-*-ui` x11 | `30-ui-react` + per-satellite bullets | the 3-line pointers disappear |
| `hotel-import-module`, `hotel-elektraweb-bridge-module` | `satellites/hotel-*.mdc` | unchanged, globs normalised |
| `shared-packages` | `70-architecture-boundaries` section | |
| both `.cursorrules` | deleted after restructure | the finance one is stale; the root one is an index |

### 5.3 Draft: `00-era-core.mdc` (ready to paste)

```mdc
---
description: ERA core hard stops. Always read first.
alwaysApply: true
---

# ERA core (hard stops)

Chat with the user in Russian. Code, comments, commits, repo docs in English.

## Never, unless the user explicitly asked in this chat
- `git commit`, `git push`, `git stash`, `git reset`, `git checkout -- <path>`. The ship phrases ("шип + пуш", "полный коммит") count as explicit and go through the git-ship skill only.
- Start Docker, `docker compose`, a database or a dev server. Local work is code + scoped tests only.
- Run the whole monorepo test suite. Run only the package you touched.

## Always
1. Tests: scoped to the touched package, and **max 2 workers** (`--maxWorkers=2`; for Go `-p 2 -parallel 2`). Never raise it.
2. Secrets: never open, print, copy or edit `.env*`. Use `.env.example` for names. Never put a secret or a real customer value in code, tests, logs or docs.
3. Prisma: migrations are **create-only** (`prisma migrate dev --create-only`). Never `migrate reset`, `db push` or edit an applied migration. Details: rule 10-prisma.
4. No client hard-coding: no customer names, org ids, tenant codes, emails or phone numbers in `src/`. Use org settings, config or seed data. "Nafta" must not appear in production code paths.
5. i18n: every user-visible string goes through the dictionaries in az, ru and en. A new key exists in all three. A raw key (`menu.tools.techMode`) on screen is a bug. Details: rule 20-i18n.
6. Time is `Asia/Baku` through `@era/satellite-kit/time`. No `new Date()` for business days (`npm run lint:baku-clock`).
7. Tenancy: every tenant table has `organizationId`; PII lives only in MDM (`globalPersonId` in satellites).
8. Boundaries: satellites never import each other. They talk through the orchestrator contract in `packages/era-contracts` and events. Rule 70.
9. Do not reset or stash to get green. Fix it or split the PR (the hook enforces `reset --hard`).
10. Files are UTF-8 without BOM, LF.

## Done means done
Follow rule 01-era-dod. You may not write "done", "ready" or "fixed" without the report in that rule, with real command output.
If something could not be run on this machine, write `NOT RUN: <reason>`. Never write PASS for a command you did not run.

## Where things are
Ports and URLs: `docs/ECOSYSTEM_URLS.md`. Module maps: `docs/module-maps/<satellite>.md`. Full laws: `docs/ECOSYSTEM_LAWS.md`.
```

### 5.4 Draft: `01-era-dod.mdc` (ready to paste)

```mdc
---
description: Definition of Done, gates and the final report format for every code change.
alwaysApply: true
---

# Definition of Done

A change is done only when **all** items apply-or-are-marked-N/A in the report.

## 1. Build the evidence, in this order
1. **Scope**: list files changed and the packages they belong to.
2. **Static gates for the touched stack** (scoped, max 2 workers):
   - TS/Next/Nest: `npx tsc --noEmit` in the package; `npm run lint` in the package; `npx jest --ci --maxWorkers=2 <touched tests>`.
   - Prisma touched: `npx prisma validate`, `npx prisma generate`; migration is create-only; no drift.
   - Go (lab connector): `gofmt -l .` is empty, `go vet ./...`, `go test ./internal/... -p 2`.
   - Repo guards when relevant: `npm run lint:baku-clock`, `npm run check:acceptance`, `npm run check:satellite-raw-sql`, `npm run lint:cursor-rules`.
3. **Tests added or changed**: every bug fix has a test that fails without the fix. Device/bank/channel parsing bugs get a fixture from `testdata/` (see rule 60).
4. **UI self-verification (mandatory if any `.tsx`, `.css` or i18n file changed)**:
   - run the mocked-API Playwright suite for that app (`npm run qa:ui -- <app>`), or say `NOT RUN: <reason>`;
   - it must pass the guards: no raw i18n keys, no console errors, no unmocked API calls, sticky regions stay in view (status bar bottom == viewport bottom), no horizontal overflow, Esc closes dialogs;
   - attach the screenshot paths for the screens touched, in az and ru;
   - every new menu item/button either does something or is disabled with a tooltip. No empty dialogs.
5. **Docs**: update docs per rule 71 in the same change, or write `Docs: none needed` with the reason.

## 2. Final report (exact format, Russian prose is fine, headings in English)

    ## Summary
    <3-5 lines: what is true now that was not>
    ## Files
    <path - one-line reason>
    ## Gates
    | Gate | Command | Result (PASS / FAIL / NOT RUN + reason) |
    ## UI evidence
    <screens checked, locales, guard results, screenshot paths>
    ## Not verified / risks
    <honest list; empty only if truly empty>
    ## Docs updated
    <paths or "none needed: reason">
    ## Commits
    none (unless the user asked)

## 3. Stop conditions
- A gate fails: fix and re-run it. Do not report done with a red gate.
- A gate cannot run on this PC (needs Docker, too heavy): mark `NOT RUN`, name who/what must run it (CI workflow or the user).
- Anything you did not look at yourself goes under "Not verified".
```

### 5.5 Draft: short scoped rules (starting points)

`10-prisma.mdc` (globs: `**/prisma/**`, `**/schema.prisma`, `**/migrations/**`)

```mdc
---
description: Prisma schema and migrations
globs: ["**/prisma/**", "**/schema.prisma"]
---
- Create migrations with `npx prisma migrate dev --create-only --name <slug>`; review the SQL; never apply to shared DBs from this machine.
- Never run `migrate reset`, `db push --accept-data-loss`, or edit/rename an applied migration folder.
- Folder name: `YYYYMMDDHHMMSS_<slug>`; one concern per migration; backfills are separate, idempotent and batched.
- Every tenant table has `organizationId`; uniques include it. No raw SQL without an org filter (`npm run check:satellite-raw-sql`).
- After a schema change: `prisma validate`, `prisma generate`, then update the touched tests.
```

`20-i18n.mdc` (globs: `**/messages/*.json`, `**/i18n/**`, `**/*.tsx`)

```mdc
---
description: i18n dictionaries az/ru/en, glossary, raw-key ban
globs: ["**/messages/*.json", "**/i18n/**", "**/*.tsx"]
---
- No hard-coded user-visible text in components. Use the dictionary.
- A new key is added to az, ru and en in the same change; `node tools/sync-i18n-parity.mjs` must report parity.
- Terms come from the domain glossary (clinic/LIS: `apps/era-lab-connector/frontend/src/i18n/lis-glossary.guard.spec.ts` lists the banned/required terms). Do not invent synonyms.
- A raw key on screen (`menu.x.y`, `common.save`) is a bug. The Playwright raw-key guard fails the build.
- Dates and numbers are formatted by locale and `Asia/Baku`; units come from the data (`mm/h`, `10^9/L`), not from string concatenation.
```

`30-ui-react.mdc` (globs: `**/*.tsx`, `**/*.css`)

```mdc
---
description: React UI laws - layout, pick-lists, dialogs, tabs
globs: ["**/*.tsx", "**/*.css"]
---
- App shell: header/menu fixed at the top, **status bar fixed at the bottom of the viewport**, only the content area scrolls. The page body never scrolls.
- Pick-lists use Select/Multi/Chips/Autocomplete via `CatalogFieldKind`. No free text for catalog values.
- Fields match their type: time zone = select, numbers/ports = numeric input, on/off = checkbox, durations = number + unit select.
- Settings: group into a few windows (Application, Connectivity, Export/Import). Not one window per option.
- Every menu item and button does something or is `disabled` with a tooltip. No empty dialogs. Esc closes any dialog.
- Tabs use the classic bordered style (active tab merges with its panel).
- Follow `docs/UI_PLAYBOOK_SATELLITES.md` and `@era/satellite-kit/ui`. Do not add one-off CSS where a kit component exists.
- After any UI change, run the UI check from rule 01-era-dod.
```

`60-tests-fixtures.mdc` (globs: `**/__tests__/**`, `**/testdata/**`, `**/__fixtures__/**`, `e2e/**`)

```mdc
---
description: Test and fixture conventions (analyzer frames, bank files, channel payloads, Playwright)
globs: ["**/__tests__/**", "**/testdata/**", "**/__fixtures__/**", "e2e/**"]
---
- Real-world input (analyzer frames, bank statements, channel webhooks) is stored as an anonymised fixture next to a `*.expected.json`. A parser bug starts with a new fixture.
- Layout: `<package>/testdata/<source>/<case>.<ext>` + `<case>.expected.json` (Go) or `<package>/__fixtures__/<source>/...` (TS). Folder-driven tests pick up new files without code changes.
- Never commit real names, IDs, phones or card/IBAN numbers. Use `scripts/anonymize-fixture.mjs`.
- Jest: `maxWorkers: 2` from `jest.base.cjs`. Go: `-p 2 -parallel 2`.
- Playwright (mocked): API calls go through `e2e/mocked/fixtures/*.json`; any unmocked `/api/` call fails the test.
```

---

## 6. Move what is enforceable out of prose

| Rule | Enforce with | Status |
|------|--------------|--------|
| Rules are valid (frontmatter present, globs match at least one file, size <= limit, links resolve, no duplicates) | new `scripts/lint-cursor-rules.mjs` + `npm run lint:cursor-rules`, run in CI and in the `stop` hook | **new** |
| Max 2 jest workers | `jest.base.cjs` (`maxWorkers: 2`) imported by every jest config (about 13) | **new** |
| No commit outside ship | `before-shell.mjs`: `ask` on `git commit` unless the command is an `era-ship` script | extend |
| No Docker locally | `before-shell.mjs`: `ask` on `docker compose up/build`, `docker run` | extend |
| Prisma create-only | `before-shell.mjs`: deny `prisma migrate reset`, `db push`; deny `migrate dev` without `--create-only` | extend |
| Never read `.env` | `beforeReadFile` hook (deny `.env*` except `.example`) and `.cursorignore` | new |
| No client hard-coding | `scripts/lint-no-client-literals.mjs` (denylist file `config/client-literals.txt`: Nafta, org ids...) over `src/`, `app/`, `nest/` | new |
| Raw i18n keys | Playwright guard (UI) + `tools/sync-i18n-parity.mjs` in CI + `verify:i18n` for every Next satellite (today only hotel) | extend |
| Empty dialogs, Esc, menu contract (lab connector) | the existing guard specs, **registered in a runner** (`vitest`) and in CI | wire up |
| Status bar visible | Playwright layout guard | new |
| Report format | `stop` hook greps the last message for the 6 headings and for `NOT RUN`/`PASS` consistency; nudges once | new |
| Decision records | existing `check:acceptance` | exists |

---

## 7. Ecosystem map and current test posture

Counts are test files (`*.spec|test.*`, `*_test.go`) found by filename, excluding `node_modules`, `dist`, `.next`, `build`.

| Package | Stack | Test files | Runner | UI e2e today |
|---------|-------|-----------:|--------|--------------|
| `era-orchestrator` | Nest API + Next `apps/web`, `apps/platform-web` + Prisma (control plane, billing, SSO) | 106 | jest (api) | none |
| `era-clinic` | Next 15 + React 19 + Nest module (`nest/`) + Prisma; 91 pages, 71 client pages, API rewrites to Nest (no `app/api` routes) | 211 (192 in `__tests__`, 18 in `src/domain/lab|lis`) | jest | 2 design-regression specs (real stack) |
| `era-hotel-pms` | Next 15 + Prisma (+ Elektraweb bridge, import wizard) | 160 | jest | 5 Playwright e2e + 3 design-regression (real stack) |
| `era-finance-core` | Nest API + Next web + extension + docs + Prisma | 147 (79 in `apps/api/test`) | jest (unit + integration with Postgres/Redis in CI) | none |
| `era-bank-core` | Nest API (GL, payments, SWIFT adapter) | 50 | jest | n/a |
| `era-bank` / `era-bank-dbo` | Next BFF | 6 / 3 | jest | none |
| `era-fnb-pos` | Next + Prisma | 33 | jest | none |
| `era-construction` / `era-crm` / `era-auto-service` | Next + Prisma | 20 / 14 / 14 | jest | none |
| `era-retail-pos` / `era-wholesale` / `era-logistics` | Next + Prisma | 13 / 12 / 12 | jest | none |
| `era-data-hub` | Nest API | 6 | jest | n/a |
| `packages/*` (`satellite-kit`, `era-contracts`, `integrations-kit`, `i18n-common`, `era-fiscal`, `era-storage`, `clinic-domain`) | TS libraries | 58 | node:test + jest | n/a |
| `apps/era-lab-connector` | Go + Wails v3 + React/Vite | 60 Go + 6 frontend guard specs | `go test`; **frontend specs have no runner** (one imports `vitest`, which is not in `package.json`; others are scripts with `process.exit`) | none |
| `apps/clinic-nurse-app`, `apps/guest-app` | Expo / React Native | 1 / 0 | `node --test` | none |
| `scripts/`, `e2e/` | repo guards, design regression | 9 / 5 | `node --test`, Playwright | - |

Totals: about 950 test files, **10 Playwright specs** (5 hotel e2e + 5 design-regression), 0 mocked-API UI tests, 0 contract tests between orchestrator and satellites, no CI job for the Go connector.

### CI and automation that already exist (reuse it)

- `.github/workflows/ci.yml`: jobs `packages`, `orchestrator`, `data-hub`, `finance` (Postgres + Redis, `--maxWorkers=2`), `bank-core`, a `satellite` matrix (hotel, fnb, clinic, retail, logistics, construction, crm, auto-service, wholesale, bank, bank-dbo), plus repo guards (integration audit, design tokens, Baku clock, acceptance consistency, job scope).
- `build-images.yml` -> `deploy-staging.yml` (on `workflow_run`), `deploy-production.yml`, `security-sast.yml`.
- `nightly-smoke.yml` (02:00 UTC): compose up on the runner + `scripts/ecosystem-smoke-all.mjs` + integration audit; `design-regression.yml` (02:00 UTC): compose + `tools/bootstrap-local.mjs --demo` + Playwright smoke.
- `scripts/`: about a dozen `*-smoke*.mjs` and about 10 `check-*/lint-*` guards; `tools/sync-i18n-parity.mjs`.
- Playwright config exists at `e2e/design-regression/playwright.config.ts` (Desktop Chrome, 1440x900, `maxDiffPixelRatio 0.01`) and `era-hotel-pms/playwright.config.ts`.
- Hygiene note: `e2e/design-regression/auth/helpers.ts` has fallback demo credentials in source code (a personal email and a trivial password). Move them to CI secrets only and delete the fallbacks.

### Existing fixtures

- Lab connector: only 2 files under `testdata/` (`mindray_lymph_obx.hl7`, `mindray/bc6000_abs_counts_shifted.hl7`) plus inline frames in 32 Go test files. **No Finecare or Mythic frame folder.** This is why the LYMPH# bug survived 3 versions.
- Hotel: `doc/nafta/samples/` holds only a `.gitignore` (the samples are not in the repo). Channel adapters (`packages/integrations-kit/src/providers`, 40+ providers) have two spec files.
- Bank files: I found no statement importer by filename (only `swift.adapter.ts` and MHBS statement catalogs). Please confirm where bank/payment files enter the system before choosing fixtures.

---

## 8. QA strategy (no Docker, no local server on the 16 GB PC)

The principle: **Cursor must be able to run a cheap verify loop on the PC (seconds, under 1 GB), and everything expensive runs on GitHub Actions.**

### Layer a. Unit + fixture tests (PC and CI)
- Convention: `<package>/testdata/<source>/<case>.<ext>` plus `<case>.expected.json`; a folder-driven test (Go `filepath.Glob`, TS `readdirSync`) so adding a file adds a test.
- Analyzer frames: `apps/era-lab-connector/testdata/frames/{mindray,finecare,mythic}/` for HL7/ASTM/raw frames + expected parsed result (analyte code, value, unit, range, flags). Export 5-10 real frames per device from the server's raw store, anonymise names/IDs with `scripts/anonymize-fixture.mjs`. Add negative frames (truncated, bad checksum, range-in-value-field).
- Bank/payment files: `era-bank-core/apps/api/__fixtures__/payments/` once the entry points are identified (SWIFT/MT messages, local clearing files).
- Hotel channels: `packages/integrations-kit/__fixtures__/<provider>/<event>.json` recorded webhook payloads + a table-driven normalisation spec covering every provider that has an adapter (today 2 specs for 40+ adapters).
- Make `jest.base.cjs` (2 workers) the single source for all configs.

### Layer b. Contract tests orchestrator <-> satellites
- Source of truth: zod schemas in `packages/era-contracts` (already exists for clinic) extended to: SSO exchange, satellite sync/handshake, billing and entitlements, the outbox events in `docs/INTEGRATION_SSO_EVENTS.md`.
- Provider side: each satellite has `__tests__/contract/*.spec.ts` that calls the real service function/controller with fixtures and parses the response with the schema.
- Consumer side: the orchestrator parses recorded satellite responses (`__fixtures__/satellite-responses/*.json`) with the same schema.
- JSON-schema snapshot (`zod-to-json-schema`) committed under `packages/era-contracts/__snapshots__`; a PR that changes it must say so (breaking change check in CI).
- Existing `check-satellite-kit-exports.mjs` and `sso-hmac-v2.spec.mjs` stay.

### Layer c. UI e2e with Playwright against a mocked API (the big gap)
- One harness for all Next satellites + one for the Vite connector frontend, under `e2e/mocked/`.
- **Next satellites:** serve with `next start` of a production build **on CI**; on the PC only `playwright test --list` and typecheck run. Intercept `**/api/**` with `page.route` and fulfil from `e2e/mocked/fixtures/<app>/*.json`. Unmocked API calls fail the test (`route.fulfill(501)` plus an assertion). Auth is a fixed session cookie set by a helper; the 4 clinic pages that touch Prisma on the server need a seam (listed in the phase 1 prompt).
- **Lab connector:** Vite alias maps `../bindings/era/lab-connector/internal/app` to `src/mocks/bindings.ts` when `VITE_MOCK=1`; scenarios: 5 rows, 500 rows, ERA 500 error, offline, empty. It is cheap enough to run locally with 1 worker.
- Guards shared by every test (`e2e/mocked/guards.ts`):
  1. **Raw i18n keys**: collect keys from the app's dictionaries; fail if any visible text equals a key or matches `^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+){1,}$`; run in az, ru and en.
  2. **Console errors / page errors / failed requests**, with an allowlist file.
  3. **Layout**: at 1440x900 and 1024x600, with 5 rows and 500 rows: status bar bottom == viewport bottom, `document.scrollingElement.scrollHeight <= innerHeight`, content area scrolls, no horizontal overflow.
  4. **Dialogs**: every menu item opens a non-empty dialog or is disabled with a tooltip; Esc closes it.
  5. **Accessibility basics**: `@axe-core/playwright` limited to serious/critical rules (labels, button names, roles); contrast off at first.
  6. **Screenshots**: `toHaveScreenshot` per route x locale, baselines created **on the CI Linux runner only** (Windows font differences make local baselines useless), uploaded as artefacts; PRs get the diff images.
- These tests give Cursor the missing feedback loop: it runs `npm run qa:ui -- lab-connector`, reads the failures, fixes, repeats, and the report in the DoD includes the evidence.

### Layer d. Full-stack e2e on seeded staging (CI / cloud only)
- Keep a small set (about 10 per satellite family) of real-stack flows: login -> create -> pay -> see in list. Run after `Deploy staging` succeeds (`workflow_run`), against the staging URL with a **read-only/demo tenant**, credentials from GitHub secrets.
- Reuse `design-regression.yml` (compose on runner + `bootstrap-local --demo`) for the pre-release run, so Docker lives on the runner, never on your PC.
- Use cases to cover first: clinic visit -> lab order -> result -> board; hotel reservation -> folio -> payment; finance posting -> trial balance.

### Layer e. Nightly / pre-release on GitHub Actions (or cloud agents)
- New `.github/workflows/qa-nightly.yml` (02:30 Baku-friendly cron, plus `workflow_dispatch`): matrix by area (unit, contract, mocked UI, connector Go+frontend), `--maxWorkers=2`, uploads `playwright-report`, screenshots and a one-page `qa-summary.md` as artefacts and into the job summary.
- Add `qa-pr.yml` on pull requests with path filters (only the satellites changed) running layers a-c.
- Cloud/background agents can take whole phases (independent satellites) in parallel and attach the screenshots to the PR; they should read the same `00-era-core` and `01-era-dod` rules.
- A 5-line Telegram/email notification on failure is optional and needs your decision.

### Layer f. Priority
1. **Clinic + LIS + lab connector.** Highest churn (v0.4.1 -> v0.4.5 in a week), real patients, device data, most defects found by eye. Pilot for the harness.
2. **Hotel + sanatorium.** The production customer (Nafta): folio, payments, availability, channel payloads. Already has 5 e2e + 3 design specs, so move them from "real stack only" to mocked + staged.
3. **Finance + bank-core.** The backend is the strongest (147 + 50 test files, CI with Postgres). The risk is money correctness, so add golden-ledger fixtures and posting contract tests rather than UI first.
4. **Orchestrator.** Contract hub: auth/SSO/billing contracts (layer b) before UI.
5. **Smaller satellites** (fnb, crm, retail, wholesale, logistics, construction, auto, bank, bank-dbo): one generic smoke per app = login + home + 3 key screens + guards. A matrix job, about 20 lines per app of config.
6. Mobile (Expo) apps: last; node tests only.

---

## 9. Phases and effort

Effort is for you plus Cursor/agents, in working days, including your review time.

| Phase | Content | Effort | Exit criterion |
|------:|---------|-------:|----------------|
| 0 | Rules restructure + `lint-cursor-rules.mjs` + hooks + `jest.base.cjs` | 1.5-2 d | lint green; 2 always-on rules <= 150 lines total; nothing moved without the mapping table |
| 1 | Harness skeleton + pilots (clinic web, lab connector frontend) + guards + fixtures convention + `qa-pr.yml` (**the Cursor prompt in `era-qa-phase1-cursor-prompt.md`**) | 3-4 d | lab connector suite green locally; clinic suite green on CI; the status-bar/raw-key/Esc regressions are caught by tests |
| 2 | Fixtures: 5-10 anonymised real frames per analyzer (needs about 1 h from you to export), hotel channel payloads, bank/payment files | 2-3 d | folder-driven tests, all parsers have negative frames |
| 3 | Contract tests (SSO, sync, events, billing) | 4-5 d | JSON-schema snapshot guard in CI |
| 4 | Roll out the mocked UI suite to the other satellites (generic smoke), deepen clinic and hotel | 5-7 d | all Next apps in the matrix |
| 5 | Staging e2e + nightly workflow + reports | 2-3 d | nightly green or a clear issue list each morning |
| 6 | Finance golden-ledger + bank fixtures | 3-4 d | postings reproducible from fixtures |

About 3 weeks calendar for phases 0-5 if you review in parallel. Phase 0 and 1 give most of the value.

---

## 10. Files and scripts to add (concrete)

```
.cursor/rules/00-era-core.mdc, 01-era-dod.mdc, 10-prisma.mdc, 20-i18n.mdc, 30-ui-react.mdc,
              40-api-nest-express.mdc, 50-go-wails-connector.mdc, 60-tests-fixtures.mdc,
              70-architecture-boundaries.mdc, 71-acceptance-docs.mdc, satellites/*.mdc
docs/module-maps/*.md                      moved bodies of the 15 *-module-map.mdc
docs/ECOSYSTEM_LAWS.md, docs/DOC_UPKEEP_MAP.md
scripts/lint-cursor-rules.mjs              + scripts/__tests__/lint-cursor-rules.spec.mjs
scripts/lint-no-client-literals.mjs        + config/client-literals.txt
scripts/anonymize-fixture.mjs
jest.base.cjs                              imported by every jest config (maxWorkers 2)
.cursor/hooks/before-shell.mjs             extended (commit/docker/prisma asks)
.cursor/hooks/before-read.mjs              deny .env*
.cursor/hooks/stop-closeout.mjs            report-format nudge
e2e/mocked/package.json (or root devDeps), playwright.config.ts, guards.ts, helpers/auth.ts,
e2e/mocked/fixtures/<app>/*.json, e2e/mocked/specs/clinic/*.spec.ts, specs/lab-connector/*.spec.ts
apps/era-lab-connector/frontend/src/mocks/bindings.ts, vite.config.ts alias on VITE_MOCK,
apps/era-lab-connector/frontend: add vitest + "test" script (wires the 6 existing guard specs)
apps/era-lab-connector/testdata/frames/{mindray,finecare,mythic}/README.md
packages/era-contracts/src/{sso,sync,events,billing}.ts + __snapshots__
.github/workflows/qa-pr.yml, qa-nightly.yml, qa-staging-e2e.yml
```

---

## 11. Caveats and open questions

- Token counts are estimates. I did not measure what Cursor actually sends.
- I could not verify from disk how Cursor resolves globs of nested `.cursor/rules`. The phase 1 lint reports matches in both modes; please also open any clinic file in a chat and check which rules show up under "Rules" in the chat panel.
- User Rules (Settings -> Rules) are not readable from disk. Please check they are short.
- I did not read the full text of the 58 KB clinic map, 41 KB hotel map or the 33 KB orchestrator map. I assessed them by size, frontmatter, links and structure only. Their content moves to `docs/` unchanged.
- I did not see CI run history, so I cannot say which workflows are green today.
- Confirm where bank statements/payment files enter the system (no importer found by filename).
- Decision for you: whether failures of the nightly run should be sent anywhere (email/Telegram). I did not set up anything external.
