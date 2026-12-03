# ERA Lab Connector 0.3.1

Portable Windows app (Go + Wails v3): receive lab analyzers, ERA lab orders UI, unmatched handling, tray.

## Build

```powershell
.\build.ps1
```

Generates bindings, frontend (`check-i18n` + `tsc`), `wails3 build`, `verify-exe`.

## PC package

From `bin\`: `era-lab-connector.exe`, `portable.flag`, `capture.yaml.example`, `settings.yaml.example`, `.sha256`.

## Registration / approval (0.3.1)

After staff login the connector calls `POST /api/lis/connectors/register` (installId + fingerprint). UI shows **waiting for admin approval**; machine channel only after `ACTIVE`. Manual 8-digit pairing code remains a fallback via admin «pairing code».

## Mythic C2 control frames

`CONNECT` / `STARTUP` single-line frames are stored as **control** packets (not unmatched, no patient ID). Result frames end at `END_RESULT;<decimal_crc>\r` with `ACK_RESULT;OK;\r` (15 bytes in fixtures). **TODO(verify):** whether Mythic expects ACK on control frames (`PDW` unit and ACK length on site hardware).

## UI

- **Analizlər** — ERA `GET /api/lab-orders` (filters, badges, order workflow modal).
- **Uyğunsuz** — reason codes i18n, device listener name, reviewed flag, link to order.
- **Parametrlər** — listeners (JSON camelCase), send modes, ID trial, connection.
- **Servis** — export bundle (packets + diagnostics), queue, test map table, logs.

## Tests

```powershell
go test ./internal/core/... -count=1
go vet ./internal/core/... ./internal/app/...
```

## UAT

See `UAT-APP-V0.3.1.md` (Russian checklist).