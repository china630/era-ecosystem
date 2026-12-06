# Clinic — Product Readiness Matrix (one screen)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.4  
**Purpose:** answer «readiness / can we show / sell?».  
**Not the same as** [`Clinic-Implementation-Matrix.md`](./Clinic-Implementation-Matrix.md) (= Scaffold BE / AC only).  
**Not** [`READINESS_MATRIX.md`](../READINESS_MATRIX.md) (engineering API/DELIVERY %).

**Closeout (2026-12-06 CLI-23 resolve throttle enforced):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Throttle is an API guard, not a new show screen. Rollup stays 🟡. `clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-06 CLI-23 LIS v0.4.7 UAT):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Ordered panels, send-all, scroll, PIN tech mode, and Uyğunsuz operator flow are SCREEN deepen only — **do not** lift Demo/Pilot/sell. CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.7.md` field open). Rollup stays 🟡 (worst of UI/Demo). `clinic.yaml` untouched. Windows exe not built here. `era-readiness-matrix` N/A.

**Closeout (2026-12-06 CLI-23 LIS v0.4.5 second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Path picker/dirty + About/Audit/Port/event-log + toolbar — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.5.md` field open; live Mindray value proof open). Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image + agent rebuild together. `era-readiness-matrix` N/A.

**Closeout (2026-12-06 CLI-23 LIS v0.4.5 UI polish):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Agent `0.4.5` shell/settings/tabs/quit + clinic board M5/M8 — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.5.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-23 agent send-mode SoR):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Göndərmə rejimi server SoR + tighten-only local + CAPTURE in Texnik — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.4.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Needs agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-26 matrix cabin-rest + name sort + CLI-23 LIS list-shell + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Matrix cabin-rest + name sort (CLI-26 SHIPPED deepen) + LIS list-shell + second-pass polish (CLI-23 SCREEN) — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §4. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-23 LIS v0.4.2…0.4.4):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Agent `0.4.4` shell/dialogs/CSV + 0.4.3 quit/URL/checkout-grace — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.4.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261205120000_*` + `20261205180000_*` + clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-23 LIS v0.4.1 UX + versions):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Agent `0.4.1` + buffer versions/policy/web LIS polish — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.1.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261205120000_*` + clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 ship PR #517 staging `add8efee71`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/58 leftover park + CLI-23 register `session.sub` — **no** Demo/Pilot/sell lift. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image + public smoke landed. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-57/58 day-series leftover PROPOSED park):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Day-series create/park so leftover PROPOSED cannot `same_day`-bite pins — **do not** lift Demo/Pilot/sell; CLI-57/58 stay SCREEN. Rollup stays 🟡. `clinic.yaml` untouched. Staging `add8efee71` (PR #517). `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-23 connector self-register `session.sub`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Register/admin LIS `createdByUserId` from JWT `sub` (+ agent stale-PENDING clear) — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Staging `add8efee71` (PR #517). `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-23 agent 0.4.0 rebuild):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Local connector rebuild (Parametrlər `listenersInService` + SaveSettings null-safe) — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Local `bin/era-lab-connector.exe` refreshed. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 ship PR #516 staging `c3632ce0d8`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Lab-orders workflow open restore — SHIPPED/SCREEN deepen only; **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image + public smoke landed. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-12/23 lab-orders workflow restore):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Lab/diagnostic lanes open `LabOrderWorkflowModal` (direct BL/`LabResult`); patient-board remains LIS buffer nav — **do not** lift Demo/Pilot/sell. CLI-12 SHIPPED core deepen; CLI-23 stays API/SCREEN not SHOW. Rollup stays 🟡. `clinic.yaml` untouched. Staging `c3632ce0d8` (PR #516). `era-readiness-matrix` N/A.

**Closeout (2026-12-05 ship PR #515 staging `b4c41c3786`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. SA matrix past-attend / A NO_SHOW / A Restore + LIS `patientRefCode` + `/lis/panel-templates` nav — SHIPPED/SCREEN deepen only; **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image + public smoke landed. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-23 patientRefCode deep-link + LIS nav reorder):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Deep-link repair (`patientRefCode` instead of `ref`) plus LIS nav reorder (Lab patient board under Diaqnostika; **Panel şablonları** restored at canonical `/lis/panel-templates` right after it) are UX/deepen only; **do not** lift Demo/Pilot/sell. CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.md` field open). **Open path later restored** to workflow modal (see restore closeout). Rollup stays 🟡. `clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-26/62 SA past attend + Ozon OPEN):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. SuperAdmin past-attend WAS/WAS_NOT + nurse SA autocomplete + Nafta ozone OPEN — **do not** lift Demo/Pilot/sell; CLI-26 SHIPPED deepen; CLI-62 stays SCREEN (UAT §11b open). Rollup stays 🟡. `clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). `era-readiness-matrix` N/A.

**Closeout (2026-12-05 CLI-26 SA matrix A NO_SHOW / A Restore + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. SuperAdmin matrix second-row SHIPPED deepen (`admin-no-show` / `admin-restore`; A-Pay stub; OPEN hide; empty ROOM_CHANGED no wipe) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). `era-readiness-matrix` N/A.

**Closeout (2026-12-04 ship PR #514 staging `bf55ec99`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Night-sweep opt-in + hour SHIPPED deepen only — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image + migrate landed. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-26 night-sweep hour second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Docs/UX honesty (HTTP vs timer hour; day-close copy) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging `bf55ec99` (PR #514). `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-26 night-sweep hour):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Configurable HH:30 Cron hour — **do not** lift Demo/Pilot/sell; CLI-26 SHIPPED deepen. Rollup stays 🟡. `clinic.yaml` untouched. Staging `bf55ec99` (PR #514). UAT-SMOKE §12. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-26 night-sweep opt-in second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. SatAdmin UI-short + copy sync — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging `bf55ec99` (PR #514). `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-26 night-sweep opt-in):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Cron Settings opt-in (default off) — **do not** lift Demo/Pilot/sell; CLI-26 SHIPPED deepen. Rollup stays 🟡. `clinic.yaml` untouched. Staging `bf55ec99` (PR #514). UAT-SMOKE §12. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 ship PR #513 staging `9bc3dcd`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Soft stepper SCREEN deepen only — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image landed. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-57 card + soft goal second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. UI-short synced to `maxEditableStayGoalQty` — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging `9bc3dcd` (PR #513). `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-57 card + soft goal):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Card `+` soft-aligned (`maxEditableStayGoalQty`; no hard checkout day inflation) — **do not** lift Demo/Pilot/sell; CLI-57 stays SCREEN. Rollup stays 🟡. `clinic.yaml` untouched. Staging `9bc3dcd` (PR #513). UAT-SMOKE §6d. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 ship PR #512 staging `54bae419`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Docs sync for MAIN patient board + day-close + assign/bonus deepen — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image landed. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-26 second-pass 00:30/day-close/locale):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Second-pass deepen only — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging `54bae419` (PR #512). `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-26 no-show 00:30 + SA day-close + matrix locale):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. 00:30 yesterday close + SA day-close + az catalog names — **do not** lift Demo/Pilot/sell; CLI-26 SHIPPED deepen. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image (+ orch pool for SHARED cron). UAT-SMOKE §4/§12. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-26 matrix bar after stay close):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Matrix keeps NO_SHOW/COMPLETED bars after episode CLOSED + room kept — **do not** lift Demo/Pilot/sell; CLI-26 SHIPPED deepen. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §12. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-53/57 second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `stayFull` soft-success + by-doctor lab/diag + en/ru Yekun — **do not** lift Demo/Pilot/sell; CLI-53/57 stay SCREEN. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b + by-doctor lab/diag. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-53/57 paid-extras bonus + checkout same_day ask):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Bonus paid-extras-only + category AZN footers + procedures lab/diag sections; Saxla checkout ask on `same_day`/`day_full` — **do not** lift Demo/Pilot/sell; CLI-53/57 stay SCREEN. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b + bonus Yekun. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-17/29/68/53 Owner KPI + bonus money honesty + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Owner KPI hero=cash paidAt + completed/pending + aggregate perf/skeleton; bonus COMPLETED×rates honesty + reconcile; second-pass module-map + lab RESULT_READY + UI short — **do not** lift Demo/Pilot/sell; CLI-68/53 stay SCREEN. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE home 3 AZN + bonus. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-23 LIS MAIN patient board + ops UX + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `/lis/patient-board` + board APIs + ordered-service panels + MANUAL edit + connectors/code-map/agent Parametrlər — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image (+ migrate/alias/agent when pending). `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-23/CLI-12 MAIN board acceptance honesty):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Ordered-service panel board (lab-orders open later restored to workflow modal) — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 CLI-23 LIS v0.4 second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Staff raw-results mapper + PatientBoard ref normalize + docs sync — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-23 LIS v0.4 buffer/distributor + connector 0.4.0):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Buffer+distributor+`/lis/*`+agent 0.4.0 — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.4.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261204*` + clinic image + agent rebuild + cron hooks. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-30/38 SOFT staff least-load + bath reseat + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. SOFT seating/reseat least procedure-type load (bath/massage; 4-chamber full pool); droplet SCHEDULED baths 2026-12-04…31 rebalanced; second-pass slot-scan `procedureTypeId` type-load — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image for new seating. UAT-SMOKE §16. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-23 connector `0.3.2` thin tails / field-prep):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Reassign + unmatched cron/events + Assign-code UX — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.3.2.md` field open). Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate + clinic image + agent rebuild + cron hooks. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-29/17/68 Owner KPI home layout + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Home layout deepen (status×paket in 3 Owner cards; visits→İndi; 4 quick links; module-map/UI-board sync) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE home belts. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-23 connector `0.3.2` second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Permissions matrix + hotel fulfill + unmatched items/byDevice/badge + rematch/Digər/`unitConverted` — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-26 stay-close NO_SHOW + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-26 SHIPPED deepen (FIXED past/today → `NO_SHOW`; OPEN + future/drafts → `CANCELLED`; snapshot today≠future; no `NO_SHOW` overwrite) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡 (worst of Gate ✅, BE ✅, UI 🟡, Demo 🟡, Pilot open → `mvp`). `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §12. Droplet cron/pool residual noted in COVERAGE — not a sell flip. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-23 connector `0.3.2` lab workflow):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Agent `0.3.2` + clinic storage/unmatched/unreleased thin UI — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.3.2.md` + analyzer UAT open). Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261203140000`+`150000` + clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 reports R0 sort chrome):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sortable headers on diagnoses / procedures / paid-punches (rest of `/reports/*` already) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE reports pack. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-53 bonus turnover columns + Ayarlar + nurse-sheets i18n + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `/reports/bonus` category turnover columns + wide settings modal; nurse-sheets status via `receptionSheets.orderStatus` — CLI-53 stays **SCREEN** — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-23 connector `0.3.1` second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CRC hold + Uyğunsuz/attention siblings + docs sync — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-23 connector `0.3.1` fixes):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Agent `0.3.1` + clinic B9/B10/B2/B7 deepen (register/approve, codeMap, partial results, CRC discipline) — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.3.1.md` + analyzer UAT open). Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261203120000` + clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-29/17/68 home Owner KPI + status split + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Home layout deepen (Owner KPI merge; status 3-col package/extra; TOP-20; no 1455; second-pass module-map + capacity anti-dupe + signal links) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE home belts. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-57 stay-grid block order + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 SCREEN deepen (StayDayGrid by package `procedureOrder` + dashed separators; extras after; `packageQuotaCode` on marks) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6c. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 ops UI polish + home exclusivity + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12/38/reports SCREEN deepen (month→today defaults; nurse-sheets procedures/filter/icon/status + day `lang=`; roster cabin names; preferred+home exclusivity) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 CLI-57/58 pause + Sunday checkout honesty + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/58 SCREEN deepen (no second skip of today after pause; Sunday/closed never soft ask/Place + auto-release hold; outcome/toast collapse) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b/§12. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 evening CLI-57/58 checkout hold + pause rhythm + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/58 SCREEN deepen (checkout Place hold + held-extras `pinStrict` + pause/gap rhythm + lane/grid order + ask/UAT copy) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡 (worst of Gate ✅, BE ✅, UI 🟡, Demo 🟡, Pilot open → `mvp`). `clinic.yaml` `mvp` / `pilot_ready: false` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 home `/` layout honesty + CLI-68 strip + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-29 SHIPPED deepen (live OPEN-episode labs/diagnostics/visits; LabOrder `episode` scope; period totals ex-CANCELLED; PENDING_PAY; overdue 100+; money≠live legend); CLI-17 money copy honesty; CLI-68 SCREEN deepen (6-KPI owner strip; LTV/XLSX still deferred) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE home belts. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 reception nurse-sheets board + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `/reception/nurse-sheets` day board (home cabin on board + print header, sort, checkboxes, print selected only with sessions + session modal); print stays `/print/reception-day` AuthZ. CLI-12 SCREEN deepen — **do not** lift Demo/Pilot/sell. Rollup stays 🟡 (worst of Gate ✅, BE ✅, UI 🟡, Demo 🟡, Pilot open → `mvp`). `clinic.yaml` `mvp` / `pilot_ready: false` untouched. Needs clinic image. UAT-SMOKE «Reception nurse day sheets». `era-readiness-matrix` N/A.

**Closeout (2026-12-02 reports harden CLI-56/53/63 + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Hotel ISO→Baku YMD (was 500); care-doctor fallback on fulfillment/doctor pivots/paid-punches + shared Saxla/diagnostics stamp — CLI-53/56/63 stay **SCREEN** — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 clinic reports R0–R6 + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Report chrome deepen; doctor pivots (DOCTOR self-scope on diagnoses-by-doctor); hotel-truth country nights; revenue BE `name`/`label` + footer total (no admin-only catalog fetch); assignment status/inPackage; bonus UX; insurance OUTPATIENT honesty. CLI-53/56/63/64/INS stay **SCREEN** — not SHOW / not SHIPPED; CLI-42 base stays SHIPPED, by-doctor pivot UAT open. Rollup stays 🟡 (worst of Gate ✅, BE ✅, UI 🟡, Demo 🟡, Pilot open → `mvp`). `clinic.yaml` untouched. UAT-SMOKE reports pack. `era-readiness-matrix` N/A (no consumer API level flip).

**Closeout (2026-12-02 CLI-23 connector `0.4.0` operator update):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Operator-driven update (releases API + agent banner/modal/swap/rollback) — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-UPDATE.md` + analyzer UAT open). Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261202180000` + clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-23 connector `0.3.0` §11.2/§11.4 polish):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Analizlər≈web filters/cols; admin Applied/Pending/Error + codeMap CRUD; TODO(verify) in UAT — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.3.md` field UAT open). Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261202170000` + clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-27 capacity second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-27 SHIPPED deepen (`riskDriver` messages; Field preset; executive hides guest-eq when off; hotel assert honesty) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261202120000` + clinic (+ hotel) image. UAT-SMOKE § Deny CAP. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-27 capacity tenant thresholds):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-27 SHIPPED deepen (tenant thresholds; guest-eq default off; SatAdmin knobs; executive remaining% + bookingAllowed) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261202120000` + clinic image. UAT-SMOKE § Deny CAP. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-26 SA A check-in plan-fact):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-26 SHIPPED deepen (resources modal green **A check-in**; `admin-plan-check-in`; fact=plan; SA only; live cabin assert; past end→complete) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §4 resources (+ SA A check-in). `era-readiness-matrix` N/A.

**Closeout (2026-12-02 assign modal polish + stay/bath honesty + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 SCREEN deepen (no Saxla №1 hint jump; omit «N gün» on cards/grid/tooltips via `stripAssignParamNoise`; catalog locale names; weekday row; hard `maxStayGoalQty` without soft checkout; Sunday/checkout closed for soft; Saxla stamps `restYmds` + no plant on checkout; ADR assign-modal + bath-rhythm) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6/§6d. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 stay-seat no fake-40 / no qty sessionStorage + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 SCREEN deepen (`staySeatMax` 0 until load; no F5 qty restore; soft checkout only if stay>0; one `canAddOneStaySeat` refuse incl. **Əvəz et**) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image `2fb0b0f` (PR #503). UAT-SMOKE §6/§6d. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-57 locked card + stays active):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 SCREEN deepen (`lanePlusDisabled` = stay free only; − peels unpaid or rem/draft above kept; first paid + confirm once per code:regime; second-pass − after + on locked) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6c/§8. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-34 omit dayBlock on guest procedure print):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-34 SHIPPED deepen (`/print/procedures` Qeyd without «N gün») — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE Print forms. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 SA course procedure feed + Trace drill-down + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-38 SCREEN deepen — SA Course history tab **Procedures** (`GET …/procedure-journal`) + row/History → Trace; fact-only feed copy — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §17. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-23 connector `0.3.0` Waves A–G + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. A–G + B1 fallback / badges / LocalOverride — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.3.md` field UAT open). Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic migrate+image. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-23 connector `0.3.0` C5–C9/B4 deepen):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Agent OpsUI deepen (OrderWorkflow 1–4, outbox queue/audit, sendMode, forced Giriş, config-cache) + clinic B4 pairing-code — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.3.md` field UAT open). Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-23 connector `0.3.0` ERA login/pair/B1–B3):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Agent OpsUI deepen (Giriş/session/pair + ERA orders fetch) + clinic LIS B1–B3 — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW (`UAT-APP-V0.3.md` open). Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 CLI-23 connector `0.2.1` PIN/pause):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Connector OpsUI deepen (bcrypt PIN + pause confirm) — **do not** lift Demo/Pilot/sell; CLI-23 stays API/SCREEN not SHOW. Rollup stays 🟡. `clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 stay-seat checkout soft-slot sticky):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 SCREEN deepen (checkout soft +1 not sticky after tail overflow; Naftalan extras) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6d. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 stay-seat stepper double-dip):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 SCREEN deepen (unsaved package + extras share free tail; no stepper double-dip) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image `ac95cad` (PR #502). UAT-SMOKE §6d. `era-readiness-matrix` N/A.

**Closeout (2026-12-02 stay-seat tail + checkout ask + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 SCREEN deepen (free days in stay tail; inclusive checkout−1; PROPOSED not in occupancy; soft checkout morning on Saxla) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image `e70a812` (PR #501). UAT-SMOKE §6d. `era-readiness-matrix` N/A.

**Closeout (2026-12-01 prod harden login/care-team/episodes/billing + LIS client-safe build):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Reliability + admin Field/build fixes only — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-12-01 SA procedure journal + home-pair-first Approve + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-38 SCREEN deepen — SA History on `/sanatorium/resources` + guest Plan + `/nurse` info (`GET /api/procedures/:id/trace`); home-pair-first Approve + `roster_reseat` (Approve/Saxla actor) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §17. `era-readiness-matrix` N/A.

**Closeout (2026-12-01 nurse roster Approve miss + in-pass cabin + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-38 `/sanatorium/nurse-roster` SCREEN deepen (in-pass reseat + miss toast/audit; dual-post warnings; override home in lists; matrix staff hint) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §17. `era-readiness-matrix` N/A.

**Closeout (2026-12-01 LIS S8 + HMAC rawBody / CLI-23 API):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-23 **API** + SatAdmin SCREENs (`/admin/lis-connectors`, templates, labels) + lab reprint — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate + clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-11-30 staff duty home cabin + Approve reseat + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-38 `/sanatorium/nurse-roster` SCREEN deepen (home cabin chip; Təsdiqlə reseats pair; LOCATION-only pool) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image `f15f008` (PR #491). UAT-SMOKE §17. `era-readiness-matrix` N/A.

**Closeout (2026-11-30 SatAdmin nav IA + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Admin left-nav split + Facility `?tab=` highlight — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-11-30 open-guest list filter chrome):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-12 SCREEN deepen (shared Extra tickets ↔ lab/diag filter chrome; dates always on; unpaid hint) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**Closeout (2026-11-30 after-Saxla board refresh + paid extras):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (`refreshBoard` package+extras before parent onSaved; open stale paid clear) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b. `era-readiness-matrix` N/A.

**Closeout (2026-11-27 assign after-Saxla honesty + miss audit + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (no preserveGoals; gray=seated / blue=fact; full miss audit; EPISODE_SCOPE/gate i18n on Package + Extras; UAT §6b honesty) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image `24196f4b` (PR #482). UAT-SMOKE §6b. `era-readiness-matrix` N/A.

**Closeout (2026-11-27 unpaid extras same-day orphans + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (PROPOSED until seat; same_day unseated unpaid; seat leftover delete; never-seated hard cancel; Plan hides unseated FIXED; Save lock; 504 purge; abandoned mid-seat `PROPOSED` purge; extra-tickets due hides raw `PROPOSED`) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image `24196f4b` (PR #482). UAT-SMOKE §3/§6b. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 package+extras shared staySeatMax + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (shared stay headcount; confirm first paid +; extras multi-line preflight; form/replace stay room) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image `24196f4b` (PR #482). UAT-SMOKE §6b/§6d. `era-readiness-matrix` N/A.

**Closeout (2026-11-27 check-in cabin atomic + busy UX second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CODE `/check-in` busy + Nest unwrap + non-busy toast honesty — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image `b1cbba14` (PR #483). Nurse APK is not rebuilt. `era-readiness-matrix` N/A.

**Closeout (2026-11-27 check-in cabin atomic + busy UX):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Assert-before-actual; busy guest/time on nurse/matrix/tablet; FIXED wait (no fallthrough); droplet residue 70→0 — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image `b1cbba14` (PR #483). Nurse APK is not rebuilt. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 plan vs actual second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Auto-complete on `actualEndsAt`; nurse-day print plan/actual; OPEN cabin free-now fallthrough — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 OPEN pin STAFF):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-62 stays SCREEN (plan STAFF on pin; mine queue before check-in). CLI-38/26 SHIPPED deepen. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §11b. `era-readiness-matrix` N/A. Droplet backfill applied 184 STAFF (15 karboks miss) — still not SHOW / not Pilot.

**Closeout (2026-11-26 plan vs actual occupancy + Nest admin frame):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-62 stays SCREEN (`actualStartsAt`/`actualEndsAt`, plan cabin/STAFF, board plan vs actual); CLI-26 SHIPPED deepen (board clock); SatAdmin catalogs/rules session frame fix — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging clinic image is `b0396cabe4` (migrate `20261126150000` ships with it). Nurse APK is not rebuilt. UAT-SMOKE §11b. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 package-assign regime/paid UI):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (regime fingerprint, Cancel draft v2, paid badge, done ring, legend sync, paid shape/`regimeOf`, unpaid SCHEDULED repair) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging image is `d15da5f`. UAT-SMOKE §6b/§6c. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 Baku stay nights):** Package nights, the course card «Gecə», and print use the Baku civil difference of the hotel stay, not the UTC date of the clock and not the day the therapist opened the course. «Qalan gün» stays days left until checkout. The placer is unchanged. Gate / BE / UI / Demo / Pilot / Edition `mvp` / Sell unchanged. Rollup stays 🟡. `clinic.yaml` untouched. Staging image is `d15da5f`. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 ModalShell hug + Group modal):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Small modals hug content (kit); New course→Group modal on `/sanatorium` — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Staging image is `d15da5f` (kit and clinic). `era-readiness-matrix` N/A.

**Closeout (2026-11-26 walk-in HttpException + RBAC catalog v4):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-61 stays SCREEN (toast honesty + episodes.read with sanatorium screen) — **do not** lift Demo/Pilot/sell. CLI-RBAC-01 SHIPPED deepen only. Rollup stays 🟡. `clinic.yaml` untouched. Staging image is `d15da5f`. Role ensure/relogin still needed for catalog v4. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 kit handlers on dev):** `writeFrom` is in the kit. Staging image `d15da5f` includes it. CLI-54 stays SCREEN. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup stays 🟡. `clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-25 clinic Sync headers):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-54 stays SCREEN. The stay-reconcile screen did not change. Rollup stays 🟡. `clinic.yaml` untouched. `era-readiness-matrix` N/A. The public URL is still empty on the droplet until Sync and a clinic recreate.

**Closeout (2026-11-25 closed-course Plan archive toggle):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-25 SHIPPED deepen (archive CANCELLED/NO_SHOW + guest prints; setting default on). Does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261125180000` + clinic image.

**Closeout (2026-11-25 CLI-69 courses without room):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. New course menu + ambulatory/staff + card Course end DatePicker deepen OpsUI SCREEN — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate `20261125160000` + nest/image. UAT-SMOKE §11c.

**Closeout (2026-11-25 MED AuthZ/nav second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. AuthZ admin map + public telehealth + nav/i18n + UI board MED rows — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate + nest/image + UAT.

**Closeout (2026-11-25 clinic medical full wave):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. ADR split to `docs/adr/clinic/`; Nest-native MED-P0/P1 scaffolds (notes, doctor desk, booking slots, inpatient MVP, portal/telehealth/ITS/forms/diets/waitlist) as SCREEN — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate + nest/image + UAT. Honesty: M8/M12/M13 PARTIAL, M14 STUB; CLI-15/22 SCREEN.

**Closeout (2026-11-25 second-pass trash honesty):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. D6/UAT honesty only — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs nest/image. UAT-SMOKE §6b/§6c.


**Closeout (2026-11-25 FILL + unpaid trash):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. FILL size + unpaid trash deepen OpsUI honesty — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs nest/image. UAT-SMOKE §6b/§6c.


**Closeout (2026-11-24 second-pass mark priority):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Same-day mark pick + doc honesty deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6c/§6d.


**Closeout (2026-11-24 assign chrome A–D):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Modal/size + flush heat + % cells + four stay marks deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6c/§6d.


**Closeout (2026-11-24 second-pass paid OPEN):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. OPEN noon-ask honesty + stay qty BE/UI deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6d.


**Closeout (2026-11-24 second-pass outcome/heat):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Cache invalidate + focus/clear deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6b/§6c.

**Closeout (2026-11-24 Saxla outcome + heat %):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Outcome panel + capacity heat deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6b/§6c.

**Closeout (2026-11-24 paid OPEN + stay qty):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Money truth + OPEN drop + stay qty cap deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6d.

**Closeout (2026-11-24 modal polish A–D):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Size/locale/axis+H-scroll/dirty deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6c.

**Closeout (2026-11-24 second-pass unified/XFER/load):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Load refresh + stay-aligned empty heat + OPS anyOf deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. UAT-SMOKE §6c.

**Closeout (2026-11-24 unified stepper / XFER physio / load page):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/58 SCREEN deepen + resources/load sibling. Does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. UAT-SMOKE §6c.

**Closeout (2026-11-24 second-pass holes queue / AuthZ / extras toast):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-58 stay SCREEN. Dialog order + ExtrasAssignModal toast + procedure-load AuthZ deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. UAT-SMOKE §6c.

**Closeout (2026-11-24 package card / package-first / holes / load heat):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-58 stay SCREEN; resources procedure-load tab deepens OpsUI under same SCREEN. Does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. UAT-SMOKE §6c.

**Closeout (2026-11-23 goal+fact circle + foreign-day streak):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-58 stay SCREEN. Goal stepper + fact circle, Saxla N↔F anti-inflation, foreign-day streak break, MODAL_FULL parity deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image.

**Closeout (2026-11-23 Saxla outcome edge Nina-class):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-58 stay SCREEN. ≤2 list toasts (placed SKU / miss SKU+reason), noon-hold honesty, draft reload, goal+fact circle, foreign-day streak break, longer Saxla budget deepen OpsUI — do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image.

**Closeout (2026-11-23 Saxla list-toast second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Multi-line toast render (`pre-line`) + short-row wording — does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image.

**Closeout (2026-11-20 episode card journal + delete guards):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12/25/39 stay SHIPPED deepen (confirm deletes, last ICD, course history, package miss banner + recalculate; second-pass unpaid-delete audit + journal GET read door). Does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate + clinic image.

**Closeout (2026-11-20 seat budget second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-58 stay SCREEN. Cap/budget miss no longer looks like checkout-morning hold. Does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image.

**Closeout (2026-11-20 seat time-budget + unpinned cap):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-58 stay SCREEN. Seating budget/`hitAttemptCap` toast does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image.

**Closeout (2026-11-20 pin jump abort + Saxla draft):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-58 stay SCREEN. Faster pin miss + draft retain / `same_day` toast (extras/checkout catch on second-pass) do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image.

**Closeout (2026-11-20 stable hard-series rhythm):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-58 stays SCREEN. Rhythm-stable packing + `SERIES_RHYTHM` on illegal day move do not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image.

**Closeout (2026-11-20 own-blank modals + restore):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12 stays SHIPPED; CLI-25 intake own-blank deepen. Set/edit/clear modals, clear restore when no other order, create blocked while blank. Does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs clinic image.

**Closeout (2026-11-19 hard-series append streak):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-58 stays SCREEN. Hard-series streak keep on Saxla append does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Image `dev-046514e`; PROPOSED after repair need Saxla reseat.

**Closeout (2026-11-19 day-series second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-58 stays SCREEN (clinic defaults on Day series tab). Does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched.

**Closeout (2026-11-18 day-series joint Saxla + admin constructor):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-58 stay SCREEN. Day series constructor + joint Saxla/fact-replan deepen SatAdmin/API; does not lift Demo or Pilot. Rollup stays 🟡. `clinic.yaml` untouched. Needs migrate + image + UAT (incl. RSS on full Saxla).

**Closeout (2026-11-17 excluded auto lab stays priced):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12 stays SHIPPED, CLI-60 stays SCREEN. A lab block that is not in the package stays on the extra-ticket desk. Rollup stays 🟡. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-17 CHECKIN step on arrival):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-60 stays SCREEN. A block set to CHECKIN runs when the guest arrives and when the stay dates or package are updated. The rest of the package still waits for the doctor. Rollup stays 🟡. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-17 Saxla start hour and missing order):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 and CLI-58 stay SCREEN. The start hour is one door for package and paid, including after a successful save that has not reloaded yet. A missing procedure row no longer shows a Prisma update error. Rollup stays 🟡. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-16 ICD card delete query):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-39 stays SHIPPED. Trash on the course diagnosis list merges `id` into the existing episode query. Complaint trash toasts on failure. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs clinic image (droplet diagnosis chunk overlay until then).

**Closeout (2026-11-16 infect paid auto block charge):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12 stays SHIPPED. Charge fix for CHECKIN `LAB_INFECT` → priced `LAB-BIOCHEM-INFECT` does not lift Demo or Pilot. `clinic.yaml` untouched. Needs clinic image (droplet overlay until then).

**Closeout (2026-11-13 nurse tablet UI/PIN):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup unchanged. Card/header polish and admin-set service PIN / `versionCode` 4 do not lift Demo or Pilot. `clinic.yaml` untouched.

**Closeout (2026-11-13 nurse tablet kiosk/OTA):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup stays worst-of layers (UI/Demo 🟡, Pilot open). HyperOS kiosk harden and published `versionCode` 3 do not lift Demo or Pilot. CLI-26 web `/nurse` stays SHIPPED. `clinic.yaml` untouched.

**Closeout (2026-11-11 nurse tablet):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-26 web `/nurse` stays SHIPPED. The Android tablet is not Demo, not Pilot, and not a sell claim until a device UAT. Offline session restore and a per-login outbox do not lift Demo or Pilot. `clinic.yaml` untouched.

**Closeout (2026-11-13 template codes):** AC-CLI-GUEST-CARE 🟡. CLI-GUEST-CARE-01 API. BE stays the guest-care layer; no new staff screen. Gate/Sell/`clinic.yaml` unchanged. Not SHOW.

**Closeout (2026-11-11 guest-care S2S):** AC-CLI-GUEST-CARE 🟡. CLI-GUEST-CARE-01 API. Gate/Sell/`clinic.yaml` unchanged. Not SHOW.

**Closeout (2026-11-11 unpaid cheque copy):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12 stays SHIPPED. Copy on the three assign surfaces does not lift Demo or Pilot. `clinic.yaml` untouched.

**Closeout (2026-11-11 open lab cheques):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12 stays SHIPPED. The desk change does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-11 unpaid completed lab):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12 stays SHIPPED. The duplicate block does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-10 access denied):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. A missing screen grant opens `/access-denied`. Lab action buttons follow the grant. AC-CLI-RBAC stays 🟡. `clinic.yaml` untouched.

**Closeout (2026-11-10 catalog v3):** Links are their own screen. Lab collect, complete, publish, and blank are copied once from `api:lab_orders`. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. AC-CLI-RBAC stays 🟡. `clinic.yaml` untouched.

**Closeout (2026-11-10 entity access grid):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-RBAC-01 stays SCREEN. AC-CLI-RBAC stays 🟡. The grid does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy and migration `20261110180000_role_permission_catalog_version`.

**Closeout (2026-11-10 paid punches):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-63 stays SCREEN. Storno drops the line from the report. The new line report does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy and migration `20261110160000_paid_punch_actor`.

**Closeout (2026-11-10 nurse staff bundle):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-26 stays SHIPPED. The nurse day sheet puts the room in its own column. Print all builds one sheet per masseur plus a sheet for sessions with nobody assigned. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-10 procedure card stepper):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN. Plus and minus stay on a procedure card after sessions are done. Minus stops at the done count. Lab extras stay off this modal. Bath and paraffin replacement asks for 7 characters and names the source line. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-10 lab journal groups):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12 stays SHIPPED. Grouping does not lift Demo or Pilot. A patient can still split across pages. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-10 lane gates):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-55 stays SCREEN. Labs and visits follow their own checkboxes. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy and migration `20261110120000_lane_gate_json`.

**Sources:** Sprint-Index · Implementation-Matrix · UAT-SMOKE · COVERAGE · Pilot · [`docs/editions/clinic.yaml`](../editions/clinic.yaml)

**Closeout (2026-11-11 scarce series first):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. A tight cabin series is seated before looser procedures in the same batch. Does not lift Demo or Pilot. `clinic.yaml` untouched.

**Closeout (2026-11-10 package switch drops empty labs):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. An empty lab left behind by a package change is cancelled, and a finished lab of a removed code does not keep its quota line. The next auto-apply reads the lines after that recalc. Does not lift Demo or Pilot. `clinic.yaml` untouched.

**Closeout (2026-11-10 lab correction + one infect):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Lab journal names align left. A published blank can be corrected in place. Does not lift Demo or Pilot. `clinic.yaml` untouched.

**Closeout (2026-11-10 bonus roster):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. The bonus page is the period table; rates and the chosen staff open from Settings. Does not lift Demo or Pilot. `clinic.yaml` untouched.

**Closeout (2026-11-09 bonus schedule):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-53 stays SCREEN. Bonus calculation is `/reports/bonus`. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy and migration `20261109180000_bonus_schedule_json`.

**Closeout (2026-11-09 checkout edge + closed course file):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 and CLI-55 stay SCREEN. Paid cabin extras stop the day before checkout. A closed course shows what was delivered, not the forward plan. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 stay-day past pink):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN. Past working days on the procedure grid are pale pink. Non-working days stay gray. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 urine plus grades):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-32 stays SHIPPED. Same lab blank. No Demo or Pilot lift. `clinic.yaml` untouched. Droplet overlay applied and the clinic process restarted.

**Closeout (2026-11-09 checkout leaves the lab journal):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Checked-out guests leave the lab journal, nurse sheet, cabin grid, open-attendance queue, and cashier. The night no-show sweep skips them. Completed labs stay on the card. No Demo or Pilot lift. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 in-house reservation on pay):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Cashier pay fills a missing reservation from the episode. Word unpaid copy is translated. No Demo or Pilot lift. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 staff Word blank):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Staff Word upload follows the lab journal gate. Guest print stays closed until payment. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 paid lab repeat):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-12 stays SHIPPED. A paid repeat after a completed package lab stays. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 infect biochem own blank):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. The intake date moves from package blood biochemistry to infection biochemistry. Other package labs that already had a window keep theirs. Saving it still cancels the open in-house order. No Demo or Pilot lift. `clinic.yaml` untouched. Needs image deploy and migration `20261109140000_infect_biochem_own_blank`.

**Closeout (2026-11-09 seating save):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 and CLI-62 stay SCREEN. CLI-26 stays SHIPPED. The procedure modal asks the start hour, holds paid misses for the checkout morning, and cuts only the latest future session. No-show quota is a clinic switch, default on. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy and migration `20261109120000_no_show_burns_quota`.

**Closeout (2026-11-09 urine salts list):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-32 stays SHIPPED. Duzlar gains 12 crystal choices beside Yoxdur. Does not lift Demo or Pilot. `clinic.yaml` untouched. Overlay applied on the Nafta clinic droplet; clinic process restarted.

**Closeout (2026-11-09 bath series second pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Elective visits use the clinic week. Recalc continues the seated bath block. CLI-05 stays SHIPPED. CLI-58 stays SCREEN. Does not lift Demo or Pilot. `clinic.yaml` untouched.

**Closeout (2026-11-09 bath series + clinic calendar):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-58 and CLI-59 stay SCREEN. Country holidays do not close a clinic day. A new bath batch continues the seated block. One bath regime stays one package card. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Legend:** ✅ · 🟡 · ❌/`[ ]` · ⏸ external · `n/a`  
**Row rollup** = worst(Gate, BE, UI, Demo/TE, Pilot lab, Pilot field) — not BE alone.

**Closeout (2026-11-09 stay-day grid chrome):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN. The procedure modal keeps a fixed height. The date grid is sized for 23 days. The month name sits over its days. The split is 40% assign / 60% grid. Saturday is not gray. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 episode card chrome):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-55 stays SCREEN. Add sits above the doctor legend boxes. Tab-row icons cover Diaqnostika, Plan, and İcra planı. Seated plan rows show name, time, code, and regime (blank when there is none). An unseated row has no clock. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 stay-day grid):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN. The procedure modal shows where saved sessions landed. Quota drops only for a session that has a date. Opening the modal again returns a session that still has no day. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 checkout horizon + catalog search):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 and CLI-62 stay SCREEN. Checkout day is consent for every procedure. Catalog search on the two assign modals matches the row name or the group title. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-07 Sollyuks cabin repair):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Droplet orders only. `restore-sollyuks-type.sql` and the twin remap removed. CLI-26 stays SHIPPED. No Demo or Pilot lift. `clinic.yaml` untouched.

**Closeout (2026-11-07 urine color and clarity lists):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-32 stays SHIPPED. Closed lists only; no Demo or Pilot lift. `clinic.yaml` untouched.

**Closeout (2026-11-06 working-hours admin API map, second pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-59 stays SCREEN. Schedule chip error banner + page-route exact map; no Demo/Pilot lift. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 working-hours admin API map):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-59 stays SCREEN (not SHOW). Calendar/peaks load under `screen:admin.settings`; bulk recalc/reseat stay platform SA. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 diagnostic modality save + create default):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-32 SHIPPED deepen: edit save keeps Modality (`formRef`); second-pass extends functional/`formRef` to modality, category, and analyte editors. Create defaults LAB for lab panel. Droplet `LAB-GLU`→LAB. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-07 matrix queue label):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-62 stays SCREEN. Band text is larger; only the first cabin repeats the full counts. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 second-pass OPEN-first + lab omit):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-62 stays SCREEN; CLI-34 SHIPPED deepen. Episode summary + card `mergeDays` keep OPEN-first; ADR print forms synced. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 lab print omit empty):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-34 SHIPPED deepen: lab blank drops empty/dash/echo rows and renumbers. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 open-attendance matrix bands):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-62 stays SCREEN (UAT §11b open → not SHOW). The resource matrix shows the open-attendance queue as morning and afternoon bands. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 OPEN-first day sort):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-62 stays SCREEN (UAT §11b open → not SHOW). Plan/print/nurse list OPEN unseated first that day. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-09 episode card boxes):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-55 stays SCREEN. One course on the card (Personal + Course legend boxes; edit on the Personal legend). Other courses stay under the patient row. An empty expand stays on that row. Does not lift Demo or Pilot. `clinic.yaml` untouched. Image `dev-c4224ee` deployed.

**Closeout (2026-11-08 regime cards):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN. Same regime is one card (package count and paid count). A different regime is another card. Done sessions stay as a count. OPEN movable sessions reseat in card order. Minus and a paid draft stay on that regime. Lab and visit rows in the procedure modal keep their own lane. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 failed Saxla leaves no plan draft):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN. A failed save deletes unseated package drafts, restores lifted seats, and returns the seat reason (anamnesis included). Checkout-morning seating and a masseur reseat delete rows that stay unseated. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 day-1 package night toasts):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN. Clearer error toasts when stay nights are below package min or the template is missing. Does not lift Demo or Pilot. Hotel FO nights validation still open debt. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 extra-tickets OPEN-only):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Extra tickets desk stays SHOW; CLI-57 stays SCREEN. Checked-out guests hidden on every scope. No Demo or Pilot lift. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-05 working hours second pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Working-hours kit polish; Settings day chip → link only. Still SCREEN, not SHOW. Does not lift Demo or Pilot. `clinic.yaml` untouched.

**Closeout (2026-11-05 working hours + peak journal):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. New `/admin/working-hours` (Schedule / Day calendar / Peaks). Matrix outside hours darkened like lunch. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs migrate + image deploy.

**Closeout (2026-11-05 execution-plan chip):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. The guest-card package chip is labeled İcra planı / План исполнения / Execution plan. Study fulfillment scales sit on that chip with the procedure scales. Diagnostics keeps assign, the intake list, and results. No Demo or Pilot lift. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-05 infection note parentheses):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Same lab blank. The boxed note drops the parenthetical method names. No Demo or Pilot lift. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-05 extra tickets date pickers):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Same `/reception/extra-tickets` desk. Period filters are kit date pickers. No Demo or Pilot lift. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-05 catalog range is not a result):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Same lab blank. A copied range is an empty cell. No Demo or Pilot lift. `clinic.yaml` untouched. Needs image deploy.

**Closeout (2026-11-06 package DAILY_RATE quotas):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Admin wizard FIXED vs DAILY_RATE; dynamic nights × quotaPerNight + Sunday + dailyUseCap; open-course recalc preview. CLI-51 stays SCREEN. AC-CLI-SAN-QUOTA stays 🟡. No Demo or Pilot lift. `clinic.yaml` untouched. Needs migrate + image deploy.

**Closeout (2026-11-07 per-block dynamic quotas):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Per-block `blockQuotaMode` DAILY_RATE (ceil fractional rate) \| WEEKLY \| PER_STAY; no KNOTS mode; FIXED = legacy knots until publish; SatAdmin cutover rates panel on FIXED before publish-daily. CLI-51 stays SCREEN. AC-CLI-SAN-QUOTA stays 🟡. No Demo/Pilot/edition lift. `clinic.yaml` untouched (`pilot_ready: false`). Needs migrate + image deploy + ops publish-daily with agreed rates.

**Closeout (2026-11-05 infection card note + diagnostics row):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Same lab print and the same diagnostics modal. The note and the row order wait for the image. No Demo or Pilot lift. `clinic.yaml` untouched.

**Closeout (2026-11-05 extra tickets keep today's paid rows):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. The default extra-tickets desk still lists unpaid rows and also keeps procedures, labs, and visits scheduled today that are already paid, with the hotel in-house amber row. Pay and cancel stay on unpaid due and overdue rows. A mixed patient total is the unpaid sum; an all-paid group total is those amber rows. Columns are Appointment and Payment. No new screen. No Demo or Pilot lift. `clinic.yaml` untouched.

**Closeout (2026-11-05 package biochem own blank):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. The own-blank control is the existing course list, not a new screen. The 30-day window is on the clinic droplet. The list shows it after the image deploy. No Demo or Pilot lift. `clinic.yaml` untouched.

**Closeout (2026-11-05 auto block members):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Auto package labs and visits book catalog members, not the quota key. Open courses on the clinic droplet were repaired; the clinic image still has the old resolver until deploy. No new screen. No Demo or Pilot lift. `clinic.yaml` untouched.

**Closeout (2026-11-05 package-only catalog map):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Guest card keeps the package-only flag; lab picker and walk-in hide those rows. Live image still shows the four biochem panels until this map ships. `clinic.yaml` untouched. No Demo or Pilot lift.

**Closeout (2026-11-05 droplet package-only biochem):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. The four biochem panels are package-only in the DB. The running guest card still lists them as extras because `clinic:master-72341e9` has no `packageOnly` filter. `clinic.yaml` untouched. No Demo or Pilot lift.

**Closeout (2026-11-05 blank Tarix + serology options):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index notes the single issue date. Serology options are on the clinic droplet DB; the single Tarix line waits for the image. `clinic.yaml` untouched. No Demo or Pilot lift.

**Closeout (2026-11-05 paid lab on episode open):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched. The contour checkbox is removed from procedure and lab cards and no longer zeros an extra. A lab panel checkbox `autoPaidOnOpen` creates one priced order when the episode opens; the lab sees it before pay; the guest blank waits for payment; a package or finished order of the same code does not block the paid one; a missing price is a line on the episode and does not block the open; day-end and checkout leave that order until it is paid or cancelled. No new screen. No Demo or Pilot lift.

**Closeout (2026-11-05 diagnostic catalog active / package-only / categories):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Existing catalog screens deepen. An inactive category leaves pickers and keeps order titles. Does not lift Demo or Pilot.

**Closeout (2026-11-05 own lab blank, second pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched. Assign refuses a lab the fresh blank already covers, and saving the blank drops an uncollected order. No Demo or Pilot lift.

**Closeout (2026-11-05 own lab blank):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched. A catalog day count shows a checkbox and blank date on that intake row only. A fresh blank skips the in-house order. Nafta data sets 30 days on `LAB-INFECT`. No Demo or Pilot lift.

**Closeout (2026-11-05 droplet route axes):** Migration `20261105010000_service_route_axes` is on the clinic droplet. Procedure categories 75 PHYSIO / 10 BATH / 4 PARAFFIN. Menu surfaces 110 LAB / 86 DIAGNOSTIC / 14 VISIT match modality kind. Three BATH rows are name collisions (`SVC-NAFTALAN-APLIKASIYA`, `SVC-NAFTALAN-APLIKASIYA-KISI`, `SVC-ULTRAFONOFOREZ-YAG`) and stay for a card edit. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched.

**Closeout (2026-11-05 settings chips + service route axes):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched. Settings are the same keys, grouped into chips. Package route, block category, guest/internal contour, diagnostic menu surface, and diagnostic slot are catalog fields. They do not add a screen and do not lift Demo or Pilot.

**Closeout (2026-11-05 org payment methods):** Cashier consumes orch Sync catalog (CLI-33 deepen). Catalog SoR is Platform CP-PAY-METHODS-01 API. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched.

**Closeout (2026-11-04 Nafta lab norms + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Norm sentence + bound kind + sex/zones; catalog/lab editors; urine align + EXTERNAL/import; droplet overlay. Existing screens deepen only — not Demo/Pilot lift.

**Closeout (2026-11-04 Nafta lab blank norms wave):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Norm sentence + bound kind + sex pairs; catalog/lab editors; droplet overlay. Does not lift Demo or Pilot.

**Closeout (2026-11-04 Nafta lab blank norms):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Droplet catalog and saved lab results match the Word blanks. No new screen. Does not lift Demo or Pilot.

**Closeout (2026-11-03 extras draft + blank name):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Staging extra +/− until Saxla and printing the result-enterer name do not lift Demo or Pilot.

**Closeout (2026-11-03 yesterday start + diagnostics sheet):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Yesterday start (only with no seated procedures) and the studies list (labs plus package and payable visits) do not lift Demo or Pilot.

**Closeout (2026-11-02 print extra language + lab rooms):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Extra language is a print-branding option, not a new screen. Lab room filter does not lift Demo or Pilot.

**Closeout (2026-11-02 nurse list + lab clicks):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Nurse list and print are the same `/nurse` surface (not a new sell screen). Lab click and lab-tech room filter do not lift Demo or Pilot.

**Closeout (2026-11-02 stay reconcile):** CLI-54 stays SCREEN. AC-CLI-SAN-PAX stays 🟡. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. The reconcile is HEADLESS (no new screen).

---

## Line summary (SSOT readiness)

| Edition | Gate | Scaffold BE | UI | Demo / TE | Pilot lab | Pilot field | Edition | Sell / show |
|---------|------|-------------|----|-----------|-----------|-------------|---------|-------------|
| **Clinic** | ✅ | ✅ | 🟡 | 🟡 | [ ] | [ ] | `mvp` | do not claim GA — fiscal STUB; CLI-23 LIS **API**/`/lis/*` SCREEN + agent `0.4.7` (live analyzer External; `UAT-APP-V0.4.7.md` field open); pilot open. DatePicker on package start, shifts, and same-day-until does not move this rollup |

---

## UI (short)

**UI class rollup:** SCREEN — [UI-COVERAGE-BOARD.md](./UI-COVERAGE-BOARD.md). This table is sell/show; «is there a screen?» lives on the board.

| Surface | Path | Level |
|---------|------|-------|
| Ops home / appointments / nurse | `/, /appointments, /nurse, /check-in` | 🟡 (CLI-26 Late + day list/print `/print/nurse-day`; home live vs period + OPEN-episode labs/visits + PENDING_PAY + overdue 100+; **Owner KPI** hero=`paidAt` + completed/pending + status×paket + signals; CLI-27 capacity; SatAdmin knobs; SA History on nurse info — does not lift Demo/Pilot) |
| Resource day matrix | `/sanatorium/resources` | 🟡 SCREEN (CLI-26: modal Check-in when `receptionProcedureCheckIn`; busy cabin toast; no bar Köçür/Ləğv et; **2026-12-01** SA History → procedure journal; **2026-12-05** SA second-row A check-in / A NO_SHOW / A Restore (+ A-Pay stub); UAT §4 deepen — not Demo lift) |
| Patient registry (P-codes, Ad/Soyad/Ata; Open-course badge; room/package on `/sanatorium`) | `/patients` | 🟡 SCREEN (wave UX landed; field UAT open) |
| Nurse / lab monthly rotation | `/sanatorium/nurse-roster` | ✅ SCREEN (CLI-38 + CLI-38b: dual view + day override + home cabin; Approve/Save home-pair-first + in-pass reseat + miss toast + `roster_reseat` audit) |
| МКБ санаторий | `/sanatorium` | 🟡 (2026-10-30 arrival + sort; 2026-11-02 1-click select / 2-click open Guest — list deepen only; not SHOW) |
| Lab orders (q filter, Name (CODE), cancel ORDERED, repeat confirm) | `/lab-orders?lane=lab` and `?lane=diagnostic` + patient-card **Diagnostics** tab | 🟡 SCREEN (1-click select / 2-click open; lab-tech room filter via episode read; two list lanes (unlinked ECG/US/endoscopy stay on diagnostic); open duplicate of the same code blocked per patient; `AFTER_PAYMENT` services show on the lab lane before pay and stay off the guest blank until settled; reception day sheets at `/reception/nurse-sheets` (sortable board + home cabin + checkbox print selected + session modal); same order card; assign modal = package lanes + modality folders + Ödəniləcək; locked auto studies; package and study fulfillment scales sit on the execution-plan chip (İcra planı), not this tab; no Pay on card; Extra tickets hide CLOSED episodes; UAT open — not SHOW) |
| МКБ карточка пациента | `/patients/[id]` (after contraindications) | 🟡 (Course history: SA tab Procedures → feed + Trace drill-down; Plan row History shortcut — internal; not SHOW) |
| Nafta intake checklist (CLI-25/32/34) | `/patients/[id]` İlkin diaqnostik prosedurlar; `/print/checkup/[patientId]` 4 sections | 🟡 SCREEN (not WO `#33`; UAT open) |
| Nafta slots clock (CLI-25/48) | Card now/next + compact PLAN — Baku labels, `scheduledAt >= now` | 🟡 SCREEN (re-Apply `#23` required on droplet) |
| МКБ визит/стационар | `/visits/[id]`, `/inpatient` | 🟡 — notes + care plan lite + inpatient MVP SCREEN (CLI-NOTE-01 / CLI-65 / CLI-INP-01; UAT open — not SHOW) |
| Doctor day desk (CLI-DOCTOR-DESK) | `/doctor` | 🟡 SCREEN (timeline + video enable; UAT open — not SHOW) |
| Public booking (CLI-BOOKING-01) | `/booking` | 🟡 SCREEN (slot picker; notify stub; UAT open — not SHOW) |
| Patient portal (CLI-PORTAL-V2) | `/portal` | 🟡 SCREEN (token session; OTP/docs/pay OUT — not SHOW) |
| Telehealth join (CLI-TELEHEALTH-01) | `/telehealth` + `/doctor` | 🟡 SCREEN (public join; Jitsi only — not SHOW) |
| Insurance register (CLI-INS-ITS-01) | `/reports/insurance` | 🟡 SCREEN (OUTPATIENT nav only; manual ITS; API mode OUT — not SHOW; R0 chrome) |
| Patient form templates (CLI-PATIENT-FORMS) | `/admin/patient-form-templates` | 🟡 SCREEN (ASAN İmza OUT — not SHOW) |
| Diet tables (CLI-66) | `/admin/diet-tables`; `/print/diet-portions` | 🟡 SCREEN (kitchen export minimal — not SHOW) |
| Waitlist (CLI-67) | `/appointments` panel + `/admin/waitlist` | 🟡 SCREEN (auto-offer deferred — not SHOW) |
| Visit exam CPOE + print (CLI-10) | `/visits/[id]` CPOE; `/patients/[id]` exam notes; `/print/visit-exam/[id]` | ✅ SHOW (UAT-SMOKE punched; FHIR/whole-visit debt) |
| МКБ отчёт | `/reports/diagnoses` + `/reports/diagnoses-by-doctor` | 🟡 (Fəsil `CatalogField`; by-doctor pivot SCREEN deepen — not SHOW) |
| Пациенты по странам | `/reports/patients-by-country` + walk-in | 🟡 SCREEN (CLI-56; hotel stay nights when reservation linked; ISO→Baku YMD harden 2026-12-02; UAT open) |
| ICD favorites admin | `/admin/icd-favorites` | 🟡 |
| SatAdmin catalogs | `/admin/*` | 🟡 (**2026-12-04** Settings Cron / night jobs `noShowNightSweepEnabled` + hour picker; **2026-12-02** CLI-27 capacity thresholds + guest-eq mode; deepen only — not SHOW) |
| LIS connectors + labels (CLI-23) | **`/lis/*`** + unmatched LabRawResult tabs + connectors/devices; agent **`0.4.7`** ordered lab panels + Hamısını göndər + independent scroll + PIN tech mode + Uyğunsuz operator-only + qualitative microscopy (0.4.5 shell/settings still in) | 🟡 SCREEN (LIS v0.4.7; `UAT-APP-V0.4.7.md` field open — not SHOW / not Demo lift; live analyzer proof open; Windows exe not built in this closeout) |
| Working hours (CLI-59) | `/admin/working-hours` Schedule / Day calendar / Peaks | 🟡 SCREEN (settings permission loads schedule/calendar/peaks with load-error banners; SA-only bulk recalc/reseat; calendar + peaks do not reseat; a clinic day is the week template plus a manual override, not the country calendar; UAT open; not SHOW) |
| Cashier | `/cashier` | 🟡 |
| Print | `/print/*` | 🟡 — procedure, episode, and checkup dates render `дд.мм.гггг`. Guest procedure sheet can repeat name and note in `procedurePrintExtraLang` (lighter line; off by default); **2026-12-02** Qeyd omits physio `dayBlock` («N gün»). Lab/USM blanks: modality signer, then result author; one **Tarix** (issue date; draw date is not printed); a dash result has no norm on the blank or the order screen; **lab** blank omits empty/dash/echo rows and renumbers 1…N (not USM). Assigned studies list is `/print/studies`. Plan print and + sit on the day-chip row. Package start, practitioner dates, and same-day-until are `DatePicker` |
| Procedure TTK BOM (CLI-47) | `/admin/master-data` (procedure types) | 🟡 API (UAT sign-off open) |
| Physio sites S (CLI-49) | `/admin/physio-sites` (Unmatched); card chips + Solyuks/`NAFTALAN_FILL` + empty-catalog banner + PLAN site titles | 🟡 SCREEN (seed S then re-Apply `#23`; UAT open) |
| Extra tickets (Nafta dual-run) | `/reception/extra-tickets` + `/print/extra-ticket/[ticketId]` | ✅ SHOW (procedures + unpaid labs/visits Pay desk; only `OPEN` episodes — checked-out hidden in every scope; kind badge + title search; scope due by default keeps today's already-paid rows (amber, same as hotel in-house) with Appointment and Payment columns; overdue/noshow/issued/all with a kit `DatePicker` range; HOT-06 extension write still HEADLESS; not SHIPPED) |
| Local staff password (CLI-WF-PWD-01) | `/account/password` | 🟡 SCREEN (UAT listed; not SHOW / not GA) |
| Doctor first-day confirm (CLI-52 / Wave C) | `/sanatorium` + card proposed; `/admin/settings` scheduling mode | 🟡 SCREEN (no Confirm all; FIFO kept; UAT open; not SHIPPED) |
| Doctor bonus extras (CLI-53 / Wave D) | `/reports/procedures` (+ lab/diag) + `/reports/procedures-by-doctor` (+ lab/diag); `/reports/bonus` | 🟡 SCREEN (paid-extras-only base = Yekun; Tamamlanan card; category AZN footers; empty `0`; Pay %; wide settings; care-doctor fallback; UAT open; not SHIPPED) |
| Paid revenue by code (CLI-63) | `/reports/revenue` + `/reports/paid-punches` | 🟡 SCREEN (BE hotel catalog `name`/`label` fail-soft + footer grand total; paid-punches doctor care-doctor fallback; UAT open; not SHIPPED) |
| Patient assignment ledger (CLI-64) | `/reports/patient-assignments` + print | 🟡 SCREEN (status/inPackage columns + R0 chrome; UAT open — not SHOW / not Pilot) |
| One stay two episodes (CLI-54 / Wave E) | `/sanatorium` multi-row same room | 🟡 SCREEN (same surname stays two rows; 1-click select / 2-click open Guest; nationality code, first doctor, hotel checkout; UAT open; not SHIPPED) |
| Episode as care course (CLI-55) | `/patients/[id]` one course: Personal + Course boxes; other courses on `/patients` | 🟡 SCREEN (built; in-house room change and stay-product room write the door on open episodes; UAT open — not SHOW / not Pilot) |
| Role access matrix (CLI-RBAC-01) | `/admin/access` entity grid | 🟡 SCREEN (catalog v2; UAT listed; not SHOW / not Pilot) |
| Package/extras assign (CLI-57) | `/sanatorium` patient card Package + **Diagnostics** tabs + `/reception/extra-tickets` Pay + `/sanatorium/resources/load` | 🟡 SCREEN (plan-before-pay; **2026-12-04** card + soft `maxEditableStayGoalQty` (hard soft-free); **2026-12-02** assign polish: no №1 hint jump; omit «N gün»; locale catalog names; weekday row; hard maxStayGoalQty helper; Saxla restYmds + no checkout plant; **2026-12-02** no fake-40 / no qty sessionStorage (+ second-pass Əvəz et refuse); **2026-12-02** locked card: `+` while stay free (not `pkgLocked`); − peels unpaid or rem/draft above kept; first paid + confirm once per code:regime; **2026-12-02** checkout soft +1 not sticky after tail overflow; **2026-12-02** unsaved package goal + unpaid extras share free tail (no stepper double-dip); **2026-11-27** PROPOSED until seat; same_day unseated unpaid; seat leftover delete; never-seated hard cancel; Plan hides unseated FIXED; Save lock; abandoned mid-seat `PROPOSED` purge; due desk hides raw `PROPOSED`; **2026-11-26** package+extras share staySeatMax + confirm first paid + + extras multi-line preflight; **2026-11-26** regime empty-physio one card; Cancel clears draft; paid amber badge beside one ±; stay done=ring keep money fill; repair unpaid SCHEDULED; **2026-11-24** Saxla outcome panel (swap heat; reason+tip) + load cells `%` (count/capacity hover); **2026-11-24** unified −/+ (package→extra; Paketdən/Əlavə display-only); XFER never procedureCode; Əvəz et+physio; `/sanatorium/resources/load` 21d; shared stayWindowDays + months + one H-scroll; `MODAL_FULL_FILL` visual size; unpaid trash (draft/pending); locale-only params; dirty honesty; stay money marks + done ring; flush stay+load + legends below; paidAt paid-extra; OPEN miss drops (no noon-ask); staySeatMax/fill-all/STAY_QTY; QUOTA_REMAINING; holes continue/fresh; start→holes→Saxla + Extras QUOTA toast; **2026-11-23** ≤2 list toasts — green `N × name` / red `N × name — reason`; budget/`hitAttemptCap` ≠ Gediş; goal stepper + fact circle; foreign-day streak break; draft clear+load after partial; failed Saxla, checkout-morning, and masseur reseat delete unseated drafts; day-1 toasts for nights-below-min / template missing; extra +/− is draft until Saxla; cards split by regime; Saxla reseats movable OPEN in card order; bath pin walk + `seatMiss`; package_assign audit startOn; auto LAB/visits; Extra tickets hide CLOSED; UAT open — not SHOW). Fizio/special merge is on the clinic DB; sell does not change |
| Walk-in groups (CLI-61) | `/sanatorium/walk-in-parties` list + ModalShell CRUD; also New course→Group on `/sanatorium` | 🟡 SCREEN (shared workspace; empty selects; sticky doctor; physio on procedure; line grid + Eye; no journal in ops modal; hotel pending basket with `revenueCode`; UAT §11a open — not SHOW) |
| Courses without room (CLI-69) | `/sanatorium` **New course** menu → Ambulatory / Group / Staff; card Course end DatePicker | 🟡 SCREEN (Workforce picker staff Standart; ambulatory N-day extras; course-window on card; UAT §11c open — not SHOW) |
| Open attendance (CLI-62) | Admin type checkbox; plan/print/episode (OPEN first that day); `/nurse` (+ tablet) + `/print/nurse-day` seat-on-arrival (queue=plan, in-cabin=actual); `/sanatorium/resources` morning/afternoon queue bands; settings SAME_DAY | 🟡 SCREEN (day-bucket + SAME_DAY; **2026-12-03** pin writes plan STAFF from roster; mine sees OPEN before check-in; Approve creates orphan OPEN STAFF; different OPEN codes share a day, same code once; OPEN unseated day-anchor excluded from FIXED restGap / overlap / compatibility; Pay keeps pin; OPEN miss drops (no checkout hold/ask); OPEN-first day sort incl. `mergeDays`; matrix bands (full counts on the first cabin); **2026-11-26** plan vs actual + auto-complete `actualEndsAt`; **2026-11-27** FIXED assert-before-actual + busy UX (no FIXED fallthrough); UAT §11b open — not SHOW / not Pilot) |
| List / filter kit (CLI-37) | `EraListFilterBar` / `EraListWorkspace` + kit `CatalogField` SEARCHABLE | ✅ — 2026-11-02 combobox dismiss (outside pointer/focus / Escape / clear). Cross-satellite kit; does not move Gate, Demo, Pilot, or Sell |
| Mutation audit (CLI-19) | `/admin/audit` + `GET /api/admin/audit` (CatalogField incl. ClinicReceipt/ClinicShift; nav Mutation audit en/az/ru) | 🟡 SCREEN/SHIPPED viewer — Layer A + Wave B cashier SETTLE/VOID + shift + Wave E compound index (2026-10-29); HTTP_MUTATION UAT open; hash-chain deferred. Does not move Gate, Demo, Pilot, or Sell |

**Having routes ≠ UI ready for sell.** Demo/TE stays 🟡 until live sign-off. TTK is documented only — does not change sell (still do not claim GA). CLI-55 episode-course card is **SCREEN** (built; UAT open) — not SHOW / not Pilot. CLI-57 plan-before-pay is **SCREEN** on the same row: it does not lift UI, Demo, or Pilot. Paid diagnostics money/UX amend (2026-11-01) stays **SCREEN** on Lab + CLI-57 + Extra tickets rows — same rule (assign ≠ cash desk). CLI-61 walk-in groups are **SCREEN** on the same rule. CLI-62 open attendance is **SCREEN** on the same rule (2026-12-05 SA past attend + Nafta ozone OPEN deepen — not SHOW / not Pilot). CLI-69 courses without room are **SCREEN** on the same rule. CLI-64 patient assignment ledger is **SCREEN** on the same rule (print included; not SHOW / not Pilot). MED-P0/P1 (notes/doctor/booking/inpatient/portal/telehealth/ITS/Rx/forms/care-plan/diets/waitlist/KPI) stay **SCREEN** on the same rule — not SHOW / not Pilot. Line rollup stays 🟡 (worst of Gate ✅, BE ✅, UI 🟡, Demo 🟡, Pilot open → edition `mvp`).

---

## Pilot / field

| Item | Status | Evidence |
|------|--------|----------|
| Lab RT (UAT-SMOKE) | [ ] | `era-clinic/doc/UAT-SMOKE.md` |
| Field checklist | [ ] | — |
| Partner / customer sign-off | [ ] | — |

---

## Sell / show rules

- Edition column copies `docs/editions/clinic.yaml`.
- Sell text must not contradict the worst layer above.
- Forbidden: «ready» / «GA» while Pilot field open or Demo ❌.
- Forbidden: «SHARED / multi-tenant clinic SaaS» — AC-CLI-TENANT 🟡 until field two-org UAT. Nafta clinic already runs SHARED; that placement is not a sell claim.
