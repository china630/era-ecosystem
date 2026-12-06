# ERA Lab Connector 0.4.5

Portable Windows app (Go + Wails v3): receive lab analyzers, pair with ERA Clinic, unmatched handling, tray.

## Build

```powershell
.\build.ps1
```

Generates bindings, frontend (`check-i18n` + `tsc`), `wails3 build`, `verify-exe`.

## PC package

From `bin\`: `era-lab-connector.exe`, `portable.flag`, `capture.yaml.example`, `settings.yaml.example`, `.sha256`.

## Registration / approval

After staff login the connector calls `POST /api/lis/connectors/register` (installId + fingerprint). UI shows **waiting for admin approval**; machine channel only after `ACTIVE`. Manual 8-digit pairing code remains a fallback via admin «pairing code».

## Mythic C2 control frames

`CONNECT` / `STARTUP` single-line frames are stored as **control** packets (not unmatched, no patient ID). Result frames end at `END_RESULT;<decimal_crc>\r` with `ACK_RESULT;OK;\r` (15 bytes in fixtures). **TODO(verify):** whether Mythic expects ACK on control frames (`PDW` unit and ACK length on site hardware).

## UI (0.4.5)

- Shell: **MenuBar** / tabs / toolbar / statusbar (lucide); language under **Görünüş → Dil**.
- Tabs: **Pasiyent lövhəsi**, **Uyğunsuz**, **Gələnlər** (Ctrl+1/2/3). Lab-order list stays in ERA web `/lab-orders`.
- **Parametrlər / Cihazlar / Alətlər** open **dialogs only** (no in-body settings or Texnik page). Texnik rejimi is a Tools toggle (PIN).
- **İxrac CSV** exports the visible filtered table; **Diaqnostika paketi** is `ExportCapture` (logs/frames, not CSV).
- Quit confirm (Alt+F4 / tray); org URL resolve via control-plane `GET /v1/connector/resolve`.
- Tray: close window hides (`RegisterHook`); quit from tray / File → Proqramdan çıx.

## Policy (from ERA)

Agent pulls `GET /api/lis/policy` / config `policy`: **72h** auto-archive without ID, **30d** local retention, checkout archive + **grace hours** (clinic Settings). Legacy day fields ignored when hours/local fields are present.

## Tests

```powershell
go test ./internal/core/... ./internal/app/... -count=1 -parallel 2
go vet ./internal/core/... ./internal/app/...
```

## UAT

See `UAT-APP-V0.4.5.md` (Russian checklist). Priors: `UAT-APP-V0.4.3.md` … `UAT-APP-V0.4.md`.
