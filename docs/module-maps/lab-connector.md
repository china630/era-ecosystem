<!-- created 2026-12-06 for apps/era-lab-connector (Go + Wails desktop agent) -->

# ERA Lab Connector module map

Portable Windows agent: `apps/era-lab-connector` (Go + Wails v3 + React/Vite). Pairs with clinic LIS (`era-clinic` `/lis/*`). Specs: `docs/era-lis-v0.4-spec.md`, `docs/era-lab-connector-v0.4.6-send-and-ui-cursor-prompt.md`, glossary `docs/era-lis-ui-glossary.md`, UAT `docs/UAT-APP-V0.4.6.md` and `docs/UAT-APP-V0.4.7.md`. Local mock UI: `VITE_MOCK=1` on Vite **9245**; `npm run qa:ui -- --project=lab-connector`.

## Shell (0.4.7)

| Surface | Notes |
|---------|--------|
| MenuBar / ShellTabs / Toolbar / StatusBar | `frontend/src/shell/*`; language under Görünüş → Dil (`SetLanguage` → `settings.yaml`) |
| Tabs | Pasiyent lövhəsi · Uyğunsuz · Gələnlər (Ctrl+1/2/3) |
| Dialogs only | Parametrlər / Cihazlar / Alətlər — no in-body settings page |
| Alətlər → Hadisə jurnalı | `ListDiagnosticJournalJSON` → `{ journal[], currentStatus[] }`; live errors in **Cari vəziyyət**, history below with dedup `count` / `at` / `atEnd` (×N) |

## Capture / fixtures

- Config: `capture.yaml` (+ example). Engine: `internal/core/capture`.
- Frames: `testdata/frames/{mindray,finecare,mythic}/` + `*.expected.json`; folder test `frames_dir_test.go`. Lab-PC Mindray: `testdata/mindray/from_lab_pc.hl7` (optional).
- Diagnostic journal: SQLite `diagnostic_journal` (v5: `count`, `at_end`); writers via `AppendDiagnosticJournal` on device/listener/ERA/heartbeat/frame reject/send-mode/shift login.

## Build

`.\build.ps1` → bindings + frontend build + `wails3 build` + `verify-exe` → `bin/era-lab-connector.exe` (+ portable.flag, examples, `.sha256`).
