# Build ERA Lab Connector (Wails v3) — GUI subsystem only (no console re-link).
# Usage: .\build.ps1   (−Capture is accepted as no-op alias)
param([switch]$Capture)
$ErrorActionPreference = "Stop"
$env:GOBIN = "D:\tools\go\bin"
$env:GOPATH = "D:\tools\go"
$env:GOMODCACHE = "D:\tools\go\pkg\mod"
$env:GOCACHE = "D:\tools\go\cache"
$env:Path = "D:\tools\go\bin;C:\Program Files\Go\bin;" + $env:Path
$env:CGO_ENABLED = "0"

Set-Location $PSScriptRoot

Write-Host "Sync ERA lab catalog (read-only clinic seeds)..."
node .\scripts\sync-era-catalog.mjs

Write-Host "Generating Wails bindings..."
wails3 generate bindings -ts -names ./...

Write-Host "Frontend i18n + build..."
Push-Location frontend
if (-not (Test-Path node_modules)) { npm install }
node .\scripts\gen-i18n.mjs
node .\scripts\check-i18n.mjs
npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "frontend build failed" }
Pop-Location

Write-Host "Building wails app (production, -H windowsgui via Taskfile)..."
wails3 build
if ($LASTEXITCODE -ne 0) { throw "wails3 build failed" }

$exe = Get-ChildItem -Path "bin","build\bin" -Filter "era-lab-connector.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $exe) { throw "exe not found after wails3 build" }

$binDir = $exe.DirectoryName
Copy-Item (Join-Path $PSScriptRoot "capture.yaml.example") (Join-Path $binDir "capture.yaml.example") -Force
Copy-Item (Join-Path $PSScriptRoot "settings.yaml.example") (Join-Path $binDir "settings.yaml.example") -Force -ErrorAction SilentlyContinue
if (-not (Test-Path (Join-Path $binDir "capture.yaml"))) {
  Copy-Item (Join-Path $binDir "capture.yaml.example") (Join-Path $binDir "capture.yaml") -Force
}
if (-not (Test-Path (Join-Path $binDir "settings.yaml"))) {
  Copy-Item (Join-Path $binDir "settings.yaml.example") (Join-Path $binDir "settings.yaml") -Force -ErrorAction SilentlyContinue
}
Set-Content -Path (Join-Path $binDir "portable.flag") -Value "1" -Encoding ascii

Write-Host "verify-exe..."
go run ./cmd/verify-exe $exe.FullName
if ($LASTEXITCODE -ne 0) { throw "verify-exe failed" }

$hash = (Get-FileHash $exe.FullName -Algorithm SHA256).Hash.ToLower()
Set-Content -Path ($exe.FullName + ".sha256") -Value "$hash  $($exe.Name)" -Encoding ascii
Write-Host "EXE: $($exe.FullName)"
Write-Host "SHA256: $hash"
Write-Host "Size bytes: $($exe.Length)"
# Authenticode (out of this wave) — uncomment when cert available:
# & "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.0.22621.0\x64\signtool.exe" sign /fd SHA256 /a $exe.FullName

Write-Host "Mode: ERA Lab Connector 0.4.0 (buffer raw-results + UX v0.4)"
Get-ChildItem $binDir | Select-Object Name, Length | Format-Table
