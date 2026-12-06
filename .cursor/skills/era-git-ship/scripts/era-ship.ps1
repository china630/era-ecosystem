# ERA ordered git commit + optional PR publish helper (Windows PowerShell).
# Usage:
#   .\era-ship.ps1 -ListScopes
#   .\era-ship.ps1 -Scope orchestrator -Subject "pricing seeds" [-Branch integration/my-wave]
#   .\era-ship.ps1 -Wave full -Subject "ecosystem integration wave" [-Branch integration/ecosystem-wave]
#   .\era-ship.ps1 -PublishDev -Head integration/ecosystem-wave [-Title "..."] [-Body "..."] [-Full] [-SkipGates] [-SkipStaging]
#   Satellite PublishDev is quality-gates only. -Full runs scoped test/build and labels the PR ci-full.
#   .\era-ship.ps1 -PublishImages -Services orchestrator [-Head dev]
#   .\era-ship.ps1 -PublishDeploy -DeployScope orchestrator [-ImageTag dev] [-Head dev]
#   .\era-ship.ps1 -PublishMaster -Head dev [-SkipGates] [-SkipStaging]
#
# PublishDev / PublishMaster always wait for PR checks then merge (do not stop at --auto).
# After merge they wait Build and push images + Deploy staging on that SHA (default).
# -SkipStaging: git-only publish (explicit user request only). -WaitStaging kept as no-op alias.

param(
    [switch]$ListScopes,
    [ValidateSet("orchestrator", "data-hub", "mdm", "finance", "bank-core", "bank", "packages", "platform", "rest",
        "hotel", "clinic", "wholesale", "logistics", "construction", "crm", "auto-service", "fnb-pos", "retail-pos")]
    [string]$Scope,
    [switch]$Wave,
    [string]$Subject = "",
    [string]$Body = "",
    [string]$Branch = "",
    [switch]$PublishDev,
    [switch]$PublishMaster,
    [switch]$PublishImages,
    [switch]$PublishDeploy,
    [string]$Head = "",
    [string]$Title = "",
    [string]$Services = "",
    [string]$DeployScope = "",
    [string]$ImageTag = "",
    [switch]$WaitStaging,
    [switch]$SkipStaging,
    [switch]$DryRun,
    [switch]$SkipGates,
    [switch]$Full
)

$ErrorActionPreference = "Stop"
$RepoRoot = (git rev-parse --show-toplevel 2>$null)
if (-not $RepoRoot) { throw "Not inside a git repository." }
Set-Location $RepoRoot

function Install-EraGitHook {
    $install = Join-Path $RepoRoot "scripts\install-era-git-hooks.mjs"
    if (-not (Test-Path $install)) { return }
    if ($DryRun) { Write-Host "[dry-run] node scripts/install-era-git-hooks.mjs"; return }
    node $install
    if ($LASTEXITCODE -ne 0) { Write-Warning "Could not install .git/hooks/pre-push" }
}

function Invoke-ShipPrepush {
    param([switch]$QualityOnly)
    if ($SkipGates -or $env:ERA_SHIP_SKIP_GATES -eq "1") {
        Write-Warning "SkipGates / ERA_SHIP_SKIP_GATES -- not running local ship gates."
        return
    }
    $script = Join-Path $RepoRoot "scripts\era-ship-prepush.mjs"
    if (-not (Test-Path $script)) { throw "Missing scripts/era-ship-prepush.mjs" }
    $gateArgs = @($script)
    if ($QualityOnly) { $gateArgs += "--quality-only" }
    if ($DryRun) {
        Write-Host "[dry-run] node $($gateArgs -join ' ')"
        return
    }
    Write-Host "==> local ship gates (quality-gates + scoped test/build)"
    node @gateArgs
    if ($LASTEXITCODE -ne 0) {
        Remove-Item Env:ERA_SHIP_GATES_DONE -ErrorAction SilentlyContinue
        throw "Local ship gates FAILED -- not pushing. Fix, new commit, re-run. Do not skip unless the user explicitly said SkipGates."
    }
    Assert-WorkingTreeShipClean
    $env:ERA_SHIP_GATES_DONE = "1"
}

function Ensure-CiFullLabel {
    if ($DryRun) { Write-Host "[dry-run] gh label create ci-full"; return }
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    gh label create ci-full --color 5319e7 --description "Run the full CI matrix; no stubs" 2>&1 | Out-Null
    $ErrorActionPreference = $prev
}

function Ensure-GhAuth {
    if ($env:GH_TOKEN -or $env:GITHUB_TOKEN) { return }
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { return }
    try {
        $cred = "protocol=https`nhost=github.com`n" | git credential fill 2>$null
        $match = $cred | Select-String '^password=(.+)$'
        if ($match) {
            $env:GH_TOKEN = $match.Matches[0].Groups[1].Value
        }
    }
    catch {
        # fall through -- gh auth status will report clearly
    }
}

$ManifestPath = Join-Path $PSScriptRoot "..\manifests.yaml"
if (-not (Test-Path $ManifestPath)) { throw "Missing manifests.yaml at $ManifestPath" }

function Read-YamlManifest {
    param([string]$Path)
    # Minimal YAML reader for this manifest (no external deps).
    $text = Get-Content -Raw -Path $Path
    $result = @{ full_wave_order = @(); scopes = @{}; satellites = @{}; never_commit = @() }
    $section = $null
    $current = $null
    $currentKey = $null
    foreach ($line in ($text -split "`n")) {
        $trim = $line.TrimEnd()
        if ($trim -match '^full_wave_order:\s*$') { $section = 'wave'; continue }
        if ($trim -match '^scopes:\s*$') { $section = 'scopes'; $current = $null; continue }
        if ($trim -match '^satellites:\s*$') { $section = 'satellites'; $current = $null; continue }
        if ($trim -match '^never_commit:\s*$') { $section = 'never'; continue }

        if ($section -eq 'wave' -and $trim -match '^\s*-\s+(\S+)') {
            $result.full_wave_order += $Matches[1]
            continue
        }
        if ($section -eq 'never' -and $trim -match '^\s*-\s+(.+)') {
            $result.never_commit += $Matches[1].Trim()
            continue
        }
        if ($section -eq 'scopes' -and $trim -match '^  (\S+):\s*$') {
            $current = $Matches[1]
            $result.scopes[$current] = @{ paths = @(); also_stage_if_touched = @(); path_globs = @(); commit_prefix = "" }
            continue
        }
        if ($section -eq 'satellites' -and $trim -match '^  (\S+):\s*$') {
            $current = $Matches[1]
            $result.satellites[$current] = @{ dir = ""; commit_prefix = "" }
            continue
        }
        if ($null -eq $current) { continue }
        if ($trim -match '^\s+dir:\s+(.+)') {
            if ($section -eq 'satellites') { $result.satellites[$current].dir = $Matches[1].Trim() }
            continue
        }
        if ($trim -match '^\s+commit_prefix:\s+"(.+)"') {
            if ($section -eq 'scopes') { $result.scopes[$current].commit_prefix = $Matches[1] }
            if ($section -eq 'satellites') { $result.satellites[$current].commit_prefix = $Matches[1] }
            continue
        }
        if ($trim -match '^\s+-\s+(.+)') {
            $val = $Matches[1].Trim()
            if ($section -eq 'scopes') {
                if ($currentKey -eq 'paths' -or $line -match '^\s+paths:') { } 
                if ($line -match 'paths:' -or ($result.scopes[$current].paths.Count -eq 0 -and $trim -notmatch 'also_stage|path_globs|commit_prefix|label|aliases')) {
                    # detect list context from previous line -- simplified: append to last opened list key
                }
            }
        }
    }
    return $result
}

# Robust manifest load via regex blocks (keep script self-contained).
function Get-Manifest {
    $raw = Get-Content -Raw $ManifestPath
    $m = @{
        full_wave_order = @('orchestrator', 'data-hub', 'mdm', 'rest')
        scopes          = @{}
        satellites      = @{}
        never_commit    = @('docker-data/', '.env', '.env.local', '.cursor/', 'node_modules/')
    }

    function Parse-ListBlock {
        param([string]$Block)
        [regex]::Matches($Block, '(?m)^\s*-\s+(.+)$') | ForEach-Object { $_.Groups[1].Value.Trim() }
    }

    if ($raw -match '(?s)scopes:\s*\n(.*?)satellites:') {
        $scopesRaw = $Matches[1]
        [regex]::Matches($scopesRaw, '(?ms)^  (\w[\w-]*):\s*\n(.*?)(?=^  \w|\z)') | ForEach-Object {
            $name = $_.Groups[1].Value
            $body = $_.Groups[2].Value
            $entry = @{
                paths                   = @()
                also_stage_if_touched   = @()
                path_globs              = @()
                commit_prefix           = ""
            }
            if ($body -match 'commit_prefix:\s*"([^"]+)"') { $entry.commit_prefix = $Matches[1] }
            if ($body -match '(?s)paths:\s*\n((?:\s+-\s+.+\n?)*)') { $entry.paths = @(Parse-ListBlock $Matches[1]) }
            if ($body -match '(?s)also_stage_if_touched:\s*\n((?:\s+-\s+.+\n?)*)') { $entry.also_stage_if_touched = @(Parse-ListBlock $Matches[1]) }
            if ($body -match '(?s)path_globs:\s*\n((?:\s+-\s+.+\n?)*)') { $entry.path_globs = @(Parse-ListBlock $Matches[1]) }
            $m.scopes[$name] = $entry
        }
    }

    if ($raw -match '(?s)satellites:\s*\n(.*?)never_commit:') {
        $satRaw = $Matches[1]
        [regex]::Matches($satRaw, '(?ms)^  (\w[\w-]*):\s*\n(.*?)(?=^  \w|\z)') | ForEach-Object {
            $name = $_.Groups[1].Value
            $body = $_.Groups[2].Value
            $dir = ""
            $prefix = "feat($name)"
            if ($body -match 'dir:\s+(\S+)') { $dir = $Matches[1] }
            if ($body -match 'commit_prefix:\s*"([^"]+)"') { $prefix = $Matches[1] }
            $m.satellites[$name] = @{ dir = $dir; commit_prefix = $prefix }
        }
    }

    if ($raw -match '(?s)never_commit:\s*\n((?:\s+-\s+.+\n?)*)') {
        $m.never_commit = @(Parse-ListBlock $Matches[1])
    }

    return $m
}

function Test-NeverCommit {
    param([string]$Path, [string[]]$Patterns)
    # Prefix / glob only -- never bare substring (e.g. "data/" must not exclude "database/" or "admin/data/").
    $normPath = ($Path -replace '\\', '/').TrimStart('./')
    foreach ($p in $Patterns) {
        $pat = ($p -replace '\\', '/').Trim()
        if (-not $pat) { continue }
        if ($pat.StartsWith('**/')) {
            $suffix = $pat.Substring(3).TrimStart('/')
            if ($normPath -eq $suffix -or $normPath.EndsWith("/$suffix") -or $normPath -like "*/$suffix" -or $normPath -like "*/$suffix/*") { return $true }
            continue
        }
        if ($pat -eq '.cursor/' -or $pat -eq '.cursor') {
            if ($normPath.StartsWith('.cursor/rules/') -or $normPath.StartsWith('.cursor/skills/')) { continue }
        }
        if ($normPath -eq $pat.TrimEnd('/') -or $normPath.StartsWith($pat)) { return $true }
    }
    return $false
}

function Get-ChangedFiles {
    $files = @()
    git status --porcelain | ForEach-Object {
        $line = $_.Substring(3)
        if ($line -match '^(.+) -> (.+)$') { $files += $Matches[2] } else { $files += $line.Trim('"') }
    }
    $files | Where-Object { -not (Test-NeverCommit $_ $manifest.never_commit) } | Select-Object -Unique
}

function Get-ShipBucket {
    param([string]$Path)
    $norm = ($Path -replace '\\', '/').TrimStart('./')
    $parts = $norm -split '/'
    if ($parts[0] -eq 'packages' -and $parts.Length -gt 1) { return "packages/$($parts[1])" }
    # Product acceptance / product ADR: own bucket so clinic ship ignores dirty Hotel-* docs.
    if ($parts[0] -eq 'docs' -and $parts.Length -gt 2 -and $parts[1] -eq 'acceptance') {
        if ($parts[2] -match '^(Hotel|Clinic|Finance|Bank-DBO|Bank|Platform|Fnb|Retail|Crm|Logistics|Wholesale|Construction|Auto|Data-Hub)-') {
            return "docs/acceptance/$($Matches[1].ToLower())"
        }
    }
    if ($parts[0] -eq 'docs' -and $parts.Length -gt 2 -and $parts[1] -eq 'adr') {
        if ($parts[2] -eq 'clinic' -or $parts[2] -match '^clinic[-_]') { return 'docs/adr/clinic' }
        if ($parts[2] -match '^hotel[-_]') { return 'docs/adr/hotel' }
        if ($parts[2] -match '^finance[-_]') { return 'docs/adr/finance' }
        if ($parts[2] -match '^bank[-_]') { return 'docs/adr/bank' }
    }
    if ($parts[0] -eq 'docs' -and $parts.Length -gt 2 -and $parts[1] -eq 'editions') {
        return "docs/editions/$($parts[2])"
    }
    return $parts[0]
}

# Buckets of commits ahead of origin/dev. $null = HEAD is not ahead, so the whole tree is in scope.
function Get-CommittedShipBuckets {
    $base = "origin/dev"
    git rev-parse --verify $base 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) { return $null }
    $names = @(git diff --name-only "${base}...HEAD" 2>$null)
    if ($LASTEXITCODE -ne 0 -or $names.Count -eq 0 -or ($names.Count -eq 1 -and -not $names[0])) { return $null }
    $set = @{}
    foreach ($n in $names) {
        if (-not $n) { continue }
        $set[(Get-ShipBucket $n)] = $true
    }
    if ($set.Count -eq 0) { return $null }
    return $set
}

function Assert-WorkingTreeShipClean {
    $buckets = Get-CommittedShipBuckets
    $all = @(Get-ChangedFiles)
    $dirty = @()
    $foreign = @()
    foreach ($f in $all) {
        if ($null -eq $buckets -or $buckets.ContainsKey((Get-ShipBucket $f))) { $dirty += $f }
        else { $foreign += $f }
    }
    if ($foreign.Count -gt 0) {
        $dirs = ($foreign | ForEach-Object { Get-ShipBucket $_ } | Select-Object -Unique | Select-Object -First 12) -join ', '
        Write-Host ("Protected {0} uncommitted file(s) outside this ship's commits ({1}). Not restored, not a push blocker." -f $foreign.Count, $dirs)
    }
    if ($dirty.Count -eq 0) { return }
    Remove-Item Env:ERA_SHIP_GATES_DONE -ErrorAction SilentlyContinue
    $preview = ($dirty | Select-Object -First 20) -join ', '
    throw ("Working tree dirty inside this ship's scope ({0} files). Commit generate/build output, clear ERA_SHIP_GATES_DONE, re-run ship:prepush. Do not push. Do not checkout/restore/stash/reset other satellites. Files: {1}" -f $dirty.Count, $preview)
}

function Test-PathMatch {
    param([string]$File, [hashtable]$Entry, [string]$SatelliteDir = "")
    foreach ($p in $Entry.paths) {
        if ($File -eq $p -or $File.StartsWith($p)) { return $true }
    }
    foreach ($g in $Entry.path_globs) {
        $pattern = $g -replace '\*\*', '.*' -replace '/', '[\\/]'
        if ($File -match $pattern) { return $true }
    }
    if ($SatelliteDir -and $File.StartsWith("$SatelliteDir/")) { return $true }
    return $false
}

function Resolve-ScopeEntry {
    param([string]$Name)
    if ($manifest.scopes.ContainsKey($Name)) { return $manifest.scopes[$Name] }
    if ($manifest.satellites.ContainsKey($Name)) {
        $sat = $manifest.satellites[$Name]
        return @{ paths = @("$($sat.dir)/"); also_stage_if_touched = @(); path_globs = @(); commit_prefix = $sat.commit_prefix }
    }
    throw "Unknown scope: $Name"
}

function Get-BestWaveScope {
    param([string]$File)
    $norm = ($File -replace '\\', '/').TrimStart('./')
    $bestName = $null
    $bestLen = -1
    foreach ($wave in $manifest.full_wave_order) {
        if ($wave -eq 'rest') { continue }
        $entry = $manifest.scopes[$wave]
        if (-not $entry) { continue }
        foreach ($p in @($entry.paths)) {
            $pat = ($p -replace '\\', '/').Trim()
            if (-not $pat) { continue }
            if ($norm -eq $pat.TrimEnd('/') -or $norm.StartsWith($pat)) {
                if ($pat.Length -gt $bestLen) {
                    $bestLen = $pat.Length
                    $bestName = $wave
                }
            }
        }
        foreach ($g in @($entry.path_globs)) {
            $pattern = $g -replace '\*\*', '.*' -replace '/', '[\\/]'
            if ($norm -match $pattern -or $File -match $pattern) {
                $score = 1000 + $g.Length
                if ($score -gt $bestLen) {
                    $bestLen = $score
                    $bestName = $wave
                }
            }
        }
    }
    if ($bestName) { return $bestName }
    return 'rest'
}

function Get-ScopeName {
    param([string]$File)
    Get-BestWaveScope $File
}

function Stage-ScopeFiles {
    param([string]$ScopeName, [string[]]$Files)
    $entry = Resolve-ScopeEntry $ScopeName
    $satDir = ""
    if ($manifest.satellites.ContainsKey($ScopeName)) {
        $satDir = $manifest.satellites[$ScopeName].dir
    }
    $toStage = @()
    foreach ($f in $Files) {
        $norm = ($f -replace '\\', '/').TrimStart('./')
        # Wave buckets use longest-prefix (clinic files fall in "rest").
        # Named satellite/core -Scope must match that scope's paths/dir.
        if ($ScopeName -eq "rest") {
            if ((Get-BestWaveScope $norm) -eq "rest") { $toStage += $f }
        }
        elseif ((Get-BestWaveScope $norm) -eq $ScopeName -or (Test-PathMatch $norm $entry $satDir)) {
            $toStage += $f
        }
    }
    foreach ($extra in $entry.also_stage_if_touched) {
        if ($Files -contains $extra) { $toStage += $extra }
    }
    $toStage = $toStage | Select-Object -Unique
    if ($toStage.Count -eq 0) { return 0 }
    foreach ($f in $toStage) {
        if ($DryRun) { Write-Host "[dry-run] git add $f" }
        else { git add -- "$f" }
    }
    return $toStage.Count
}

function New-CommitMessage {
    param([string]$ScopeName, [string]$Subj, [string]$Bod)
    $entry = Resolve-ScopeEntry $ScopeName
    $prefix = $entry.commit_prefix
    if (-not $Subj) {
        $Subj = switch ($ScopeName) {
            'orchestrator' { 'control plane updates' }
            'data-hub' { 'reference registry and consumer clients' }
            'mdm' { 'person identity contracts and BFF wiring' }
            'rest' { 'satellite integration gaps and platform docs' }
            default { "$ScopeName updates" }
        }
    }
    $title = "$prefix`: $Subj"
    if ($DryRun) {
        if ($Bod) { Write-Host "[dry-run] git commit -m `"$title`" -m `"$Bod`"" }
        else { Write-Host "[dry-run] git commit -m `"$title`"" }
        return
    }
    if ($Bod) { git commit -m $title -m $Bod }
    else { git commit -m $title }
}

function Ensure-Branch {
    param([string]$Name)
    if (-not $Name) { return }
    $current = git branch --show-current
    if ($current -ne $Name) {
        if ($DryRun) { Write-Host "[dry-run] git checkout -b $Name"; return }
        git rev-parse --verify $Name 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { git checkout $Name }
        else { git checkout -b $Name }
    }
}

function Wait-PrChecksThenMerge {
    param([string]$PrRef)
    if (-not $PrRef) { throw "Wait-PrChecksThenMerge requires a PR number" }
    Write-Host "Waiting for PR checks to pass ($PrRef)..."
    # Pipe to Out-Host: gh stdout must not enter the function success stream
    # (PowerShell `return` concatenates all success output; that poisoned WaitStaging SHA).
    gh pr checks $PrRef --watch --interval 20 | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "PR checks failed for $PrRef -- not merging." }
    Write-Host "Merging $PrRef..."
    $deadline = (Get-Date).AddMinutes(40)
    $merged = $false
    while ((Get-Date) -lt $deadline) {
        $err = gh pr merge $PrRef --merge 2>&1 | Out-String
        if ($LASTEXITCODE -eq 0) { $merged = $true; break }
        Write-Host $err.Trim()
        if ($err -match 'checks failed|not mergeable because of failing') {
            throw "gh pr merge failed for $PrRef (failing checks)"
        }
        Write-Host "Merge blocked (queued protection or stale watch). Retrying $PrRef..."
        Start-Sleep -Seconds 20
    }
    if (-not $merged) { throw "gh pr merge timed out for $PrRef" }
    $sha = (gh pr view $PrRef --json mergeCommit --jq ".mergeCommit.oid").Trim()
    if (-not $sha) { throw "empty merge SHA for $PrRef" }
    Write-Host "Merged: $sha"
    return $sha
}

function Wait-WorkflowOnSha {
    param(
        [string]$WorkflowName,
        [string]$Sha,
        [string]$Branch = "dev",
        [int]$TimeoutSec = 3600
    )
    Write-Host "Waiting for workflow '$WorkflowName' on $Sha..."
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    $runId = $null
    while ((Get-Date) -lt $deadline) {
        $json = gh run list --workflow $WorkflowName --branch $Branch --limit 15 --json databaseId,headSha,status,conclusion,url,createdAt |
            ConvertFrom-Json
        $hit = $json | Where-Object { $_.headSha -eq $Sha } | Select-Object -First 1
        if ($hit) {
            $runId = $hit.databaseId
            if ($hit.status -eq "completed") {
                if ($hit.conclusion -eq "success") {
                    Write-Host ("OK {0}: {1}" -f $WorkflowName, $hit.url)
                    return $hit
                }
                if ($hit.conclusion -eq "failure" -or $hit.conclusion -eq "cancelled") {
                    # One automatic rerun for transient infra (e.g. Docker Hub timeout)
                    Write-Warning "$WorkflowName concluded $($hit.conclusion); rerunning failed jobs once..."
                    gh run rerun $runId --failed 2>$null
                    Start-Sleep -Seconds 15
                    gh run watch $runId --exit-status
                    if ($LASTEXITCODE -ne 0) { throw ("{0} failed after rerun: {1}" -f $WorkflowName, $hit.url) }
                    Write-Host ("OK {0} after rerun: {1}" -f $WorkflowName, $hit.url)
                    return $hit
                }
            }
            else {
                gh run watch $runId --exit-status
                if ($LASTEXITCODE -ne 0) {
                    Write-Warning "$WorkflowName watch failed; attempting one rerun of failed jobs..."
                    gh run rerun $runId --failed 2>$null
                    Start-Sleep -Seconds 15
                    gh run watch $runId --exit-status
                    if ($LASTEXITCODE -ne 0) { throw ("{0} failed: see Actions for run {1}" -f $WorkflowName, $runId) }
                }
                Write-Host ("OK {0} (watched)" -f $WorkflowName)
                return $hit
            }
        }
        Start-Sleep -Seconds 15
    }
    throw ("Timeout waiting for '{0}' on sha {1}" -f $WorkflowName, $Sha)
}

function ConvertTo-UtcFromGhTime {
    param($Raw)
    if ($null -eq $Raw -or $Raw -eq "") { throw "Empty createdAt from gh" }
    # ConvertFrom-Json on Windows PS 5.1 often yields [datetime] already; stringifying
    # that uses the UI locale (e.g. 30.10.2026) and breaks InvariantCulture parse.
    if ($Raw -is [datetimeoffset]) { return $Raw.UtcDateTime }
    if ($Raw -is [datetime]) { return $Raw.ToUniversalTime() }
    $text = [string]$Raw
    # Prefer invariant parse (ISO 8601 from gh --json, or locale-neutral MM/dd/yyyy).
    # Culture-default [datetime]::Parse fails on some Windows locales (outage follow-up 2026-10-28).
    try {
        return [datetimeoffset]::Parse(
            $text,
            [System.Globalization.CultureInfo]::InvariantCulture,
            [System.Globalization.DateTimeStyles]::RoundtripKind
        ).UtcDateTime
    }
    catch {
        # PS 5.1 may stringify [datetime] as locale dd.MM.yyyy; try current culture next.
        try {
            return [datetime]::Parse(
                $text,
                [System.Globalization.CultureInfo]::CurrentCulture,
                [System.Globalization.DateTimeStyles]::AssumeLocal
            ).ToUniversalTime()
        }
        catch {
            $parsed = [datetime]::MinValue
            if ([datetime]::TryParse($text, [ref]$parsed)) { return $parsed.ToUniversalTime() }
            throw ("ConvertTo-UtcFromGhTime: cannot parse createdAt '{0}'" -f $text)
        }
    }
}

function Test-ShouldWaitStaging {
    # Default ON for PublishDev/PublishMaster. Opt out only with -SkipStaging.
    # -WaitStaging remains accepted (agents already pass it) but is not required.
    if ($SkipStaging) { return $false }
    return $true
}

function Assert-DeployStagingSshApplied {
    param(
        [Parameter(Mandatory = $true)]$RunId,
        [string]$Url = ""
    )
    # Job conclusion=success is not enough: SKIP=true can skip Write/SSH and still
    # leave the job green (2026-10-31 false-green after jq `deploySkip // skip`).
    $payload = gh run view $RunId --json jobs | ConvertFrom-Json
    $job = @($payload.jobs) | Where-Object { $_.name -eq "deploy" } | Select-Object -First 1
    if (-not $job) { throw "Deploy staging: no deploy job on run $RunId ($Url)" }
    $ssh = @($job.steps) | Where-Object { $_.name -eq "Deploy over SSH" } | Select-Object -First 1
    if (-not $ssh) { throw "Deploy staging: missing Deploy over SSH step ($Url)" }
    if ($ssh.conclusion -eq "skipped") {
        throw ("Deploy staging false-green: Deploy over SSH was skipped -- droplet not updated ({0}). " +
            "Pass -SkipStaging only for intentional git-only / docs-only ships.") -f $Url
    }
    if ($ssh.conclusion -ne "success") {
        throw "Deploy staging: Deploy over SSH conclusion=$($ssh.conclusion) ($Url)"
    }
}

function Assert-StagingPublicSmoke {
    # After SSH success: prove money/control plane answers publicly (not only job green).
    $urls = @(
        "https://finance-api.era-365.online/api/health",
        "https://api.era-365.online/health",
        "https://data.era-365.online/healthz",
        "https://app.era-365.online/"
    )
    $deadline = (Get-Date).AddMinutes(3)
    $failed = @()
    while ((Get-Date) -lt $deadline) {
        $failed = @()
        foreach ($u in $urls) {
            try {
                $resp = Invoke-WebRequest -Uri $u -TimeoutSec 12 -UseBasicParsing
                if ($resp.StatusCode -lt 200 -or $resp.StatusCode -ge 500) {
                    $failed += "$u -> $($resp.StatusCode)"
                }
            }
            catch {
                $code = $null
                if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
                $failed += "$(if ($code) { "$u -> $code" } else { "$u -> $($_.Exception.Message)" })"
            }
        }
        if ($failed.Count -eq 0) {
            Write-Host "OK staging public smoke ($($urls.Count) URLs)"
            return
        }
        Start-Sleep -Seconds 10
    }
    throw ("Staging public smoke FAILED after Deploy SSH -- droplet not healthy:`n  " + ($failed -join "`n  "))
}

function Complete-DeployStagingRun {
    param(
        [Parameter(Mandatory = $true)]$RunId,
        [string]$Url = "",
        [string]$Label = "OK Deploy staging"
    )
    Assert-DeployStagingSshApplied -RunId $RunId -Url $Url
    Assert-StagingPublicSmoke
    Write-Host ("{0}: {1}" -f $Label, $Url)
}

function Wait-DeployStagingAfterBuild {
    param([string]$Sha, [int]$TimeoutSec = 2400)
    Write-Host "Waiting for Deploy staging after build of $Sha..."
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    $short = if ($Sha.Length -ge 7) { $Sha.Substring(0, 7) } else { $Sha }
    $waitStartedUtc = (Get-Date).ToUniversalTime()
    while ((Get-Date) -lt $deadline) {
        $json = @(gh run list --workflow "deploy-staging.yml" --limit 15 --json databaseId,status,conclusion,url,createdAt,displayTitle,event,headSha |
            ConvertFrom-Json)
        # workflow_run deploys often have headSha = default-branch tip -- also match displayTitle.
        $forSha = @($json | Where-Object {
            ($_.headSha -and ($_.headSha -eq $Sha -or $_.headSha.StartsWith($short))) -or
            ($_.displayTitle -and $_.displayTitle -match [regex]::Escape($short))
        })
        # Never accept a SHA-unrelated recent success (false green from prior wave).
        # While unmatched, only watch active runs that started after this wait began.
        if ($forSha.Count -eq 0) {
            # workflow_run headSha is often the default-branch tip, not the merge SHA,
            # and displayTitle may be plain "Deploy staging". Accept only runs that
            # started around this wait (not a prior wave's 12m-old success).
            $fresh = @($json | Where-Object {
                (ConvertTo-UtcFromGhTime $_.createdAt) -gt $waitStartedUtc.AddMinutes(-2)
            })
            $activeAny = @($fresh | Where-Object {
                $_.status -in @("queued", "in_progress", "waiting", "pending")
            } | Select-Object -First 1)
            if ($activeAny) {
                Write-Host "Watching Deploy staging $($activeAny.databaseId) (post-build, SHA unmatched)..."
                gh run watch $activeAny.databaseId --exit-status
                if ($LASTEXITCODE -ne 0) { throw "Deploy staging failed: $($activeAny.url)" }
                Complete-DeployStagingRun -RunId $activeAny.databaseId -Url $activeAny.url
                return
            }
            $doneFresh = @($fresh | Where-Object {
                $_.status -eq "completed" -and $_.conclusion -eq "success"
            } | Select-Object -First 1)
            if ($doneFresh) {
                Complete-DeployStagingRun -RunId $doneFresh.databaseId -Url $doneFresh.url -Label "OK Deploy staging (fresh post-build)"
                return
            }
            $failedFresh = @($fresh | Where-Object {
                $_.status -eq "completed" -and $_.conclusion -eq "failure"
            } | Select-Object -First 1)
            if ($failedFresh) { throw "Deploy staging failed: $($failedFresh.url)" }
            Start-Sleep -Seconds 20
            continue
        }

        $active = $forSha | Where-Object { $_.status -in @("queued", "in_progress", "waiting", "pending") } | Select-Object -First 1
        if ($active) {
            Write-Host "Watching Deploy staging $($active.databaseId)..."
            gh run watch $active.databaseId --exit-status
            if ($LASTEXITCODE -ne 0) { throw "Deploy staging failed: $($active.url)" }
            Complete-DeployStagingRun -RunId $active.databaseId -Url $active.url
            return
        }
        $done = $forSha | Where-Object { $_.status -eq "completed" -and $_.conclusion -eq "success" } | Select-Object -First 1
        if ($done) {
            $created = ConvertTo-UtcFromGhTime $done.createdAt
            # Do not accept a previous wave's staging success (was 45m and SHA-unrelated).
            if ($created -gt (Get-Date).ToUniversalTime().AddMinutes(-12)) {
                Complete-DeployStagingRun -RunId $done.databaseId -Url $done.url -Label "OK Deploy staging (recent success)"
                return
            }
        }
        $failed = $forSha | Where-Object { $_.status -eq "completed" -and $_.conclusion -eq "failure" } | Select-Object -First 1
        if ($failed) {
            $created = ConvertTo-UtcFromGhTime $failed.createdAt
            if ($created -gt (Get-Date).ToUniversalTime().AddMinutes(-12)) {
                throw "Deploy staging failed: $($failed.url)"
            }
        }
        Start-Sleep -Seconds 20
    }
    throw "Timeout waiting for Deploy staging (no run matched SHA $short)"
}

function Invoke-PublishDev {
    param([string]$HeadBranch, [string]$PrTitle, [string]$PrBody)
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw "gh CLI not found. Run: gh auth login" }
    Ensure-GhAuth
    gh auth status 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "gh not authenticated. Set GH_TOKEN or run: gh auth login" }

    Install-EraGitHook
    if ($Full) { Invoke-ShipPrepush }
    else {
        Write-Host "==> satellite ship: quality-gates only (CI runs test/build)"
        Invoke-ShipPrepush -QualityOnly
    }

    $waitStg = Test-ShouldWaitStaging
    if ($DryRun) {
        Write-Host "[dry-run] git push -u origin $HeadBranch"
        Write-Host "[dry-run] gh pr create --base dev --head $HeadBranch ..."
        Write-Host "[dry-run] wait PR checks -> gh pr merge --merge"
        if ($waitStg) { Write-Host "[dry-run] wait Build and push images + Deploy staging" }
        else { Write-Host "[dry-run] SkipStaging -- not waiting for droplet deploy" }
        return
    }
    git push -u origin $HeadBranch
    if ($Full) { Ensure-CiFullLabel }
    $existing = gh pr list --base dev --head $HeadBranch --state open --json number,url --jq ".[0]"
    $prRef = $null
    if ($existing -and $existing -ne "null") {
        $prObj = $existing | ConvertFrom-Json
        $prRef = $prObj.number
        Write-Host "Reusing open PR #$prRef $($prObj.url)"
        if ($Full) { gh pr edit $prRef --add-label ci-full }
    }
    else {
        $prArgs = @('pr', 'create', '--base', 'dev', '--head', $HeadBranch, '--title', $PrTitle)
        if ($Full) { $prArgs += @('--label', 'ci-full') }
        if ($PrBody) { $prArgs += @('--body', $PrBody) }
        $prUrl = gh @prArgs
        Write-Host $prUrl
        if ($prUrl -match '/pull/(\d+)') {
            $prRef = $Matches[1]
        }
        else {
            throw "Could not parse PR number from: $prUrl"
        }
    }

    # --auto is optional and often rejected; never treat open PR as completion.
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    gh pr merge $prRef --merge --auto 2>$null | Out-Null
    $ErrorActionPreference = $prevEap
    $prState = gh pr view $prRef --json state,mergeCommit | ConvertFrom-Json
    $mergedSha = $null
    if ($prState.state -eq "MERGED" -and $prState.mergeCommit) {
        $mergedSha = $prState.mergeCommit.oid
        Write-Host "PR already merged (auto): $mergedSha"
    }
    else {
        $mergedSha = Wait-PrChecksThenMerge -PrRef $prRef
    }

    if ($waitStg) {
        Wait-WorkflowOnSha -WorkflowName "Build and push images" -Sha $mergedSha -Branch "dev"
        Wait-DeployStagingAfterBuild -Sha $mergedSha
        Write-Host "Staging deploy complete for $mergedSha"
    }
    else {
        Write-Host "SkipStaging: merge done; droplet deploy not awaited."
    }
}

function Invoke-PublishImages {
    param([string]$HeadBranch, [string]$ServiceList)
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw "gh CLI not found. Run: gh auth login" }
    Ensure-GhAuth
    if (-not $HeadBranch) { $HeadBranch = "dev" }
    $wfArgs = @("workflow", "run", "build-images.yml", "--ref", $HeadBranch)
    if ($ServiceList) { $wfArgs += @("-f", "services=$ServiceList") }
    if ($DryRun) {
        Write-Host "[dry-run] gh $($wfArgs -join ' ')"
        return
    }
    gh @wfArgs
    if ($LASTEXITCODE -ne 0) { throw "gh workflow run build-images.yml failed" }
    Write-Host "Dispatched Build and push images (ref=$HeadBranch services=$ServiceList)."
}

function Invoke-PublishDeploy {
    param([string]$HeadBranch, [string]$ScopeName, [string]$Tag)
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw "gh CLI not found. Run: gh auth login" }
    Ensure-GhAuth
    if (-not $HeadBranch) { $HeadBranch = "dev" }
    if (-not $ScopeName) { $ScopeName = "orchestrator" }
    if (-not $Tag) { $Tag = "dev" }
    $wfArgs = @("workflow", "run", "deploy-staging.yml", "--ref", $HeadBranch, "-f", "scope=$ScopeName", "-f", "image_tag=$Tag")
    if ($DryRun) {
        Write-Host "[dry-run] gh $($wfArgs -join ' ')"
        return
    }
    gh @wfArgs
    if ($LASTEXITCODE -ne 0) { throw "gh workflow run deploy-staging.yml failed" }
    Write-Host "Dispatched Deploy staging (ref=$HeadBranch scope=$ScopeName tag=$Tag)."
}

function Invoke-PublishMaster {
    param([string]$HeadBranch)
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw "gh CLI not found. Run: gh auth login" }
    Ensure-GhAuth
    gh auth status 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "gh not authenticated. Set GH_TOKEN or run: gh auth login" }

    git fetch origin dev master | Out-Null
    $title = "release: promote dev to master"
    Install-EraGitHook
    Ensure-CiFullLabel
    Invoke-ShipPrepush -QualityOnly
    $waitStg = Test-ShouldWaitStaging
    if ($DryRun) {
        Write-Host "[dry-run] gh pr create --base master --head $HeadBranch --title '$title'"
        Write-Host "[dry-run] gh pr merge --merge (after CI green)"
        if ($waitStg) { Write-Host "[dry-run] wait Build and push images + Deploy staging (master)" }
        else { Write-Host "[dry-run] SkipStaging -- not waiting for droplet deploy" }
        return
    }
    $existing = gh pr list --base master --head $HeadBranch --state open --json number,url --jq ".[0]"
    $prRef = $null
    if ($existing -and $existing -ne "null") {
        $prObj = $existing | ConvertFrom-Json
        $prRef = $prObj.number
        Write-Host "Reusing open PR #$prRef $($prObj.url)"
        gh pr edit $prRef --add-label ci-full
    }
    else {
        $prUrl = gh pr create --base master --head $HeadBranch --title $title --label ci-full --body "Promote integrated dev branch to master after CI green."
        Write-Host $prUrl
        if ($prUrl -match '/pull/(\d+)') {
            $prRef = $Matches[1]
        }
        else {
            throw "Could not parse PR number from: $prUrl"
        }
    }
    $mergedSha = Wait-PrChecksThenMerge -PrRef $prRef
    if ($waitStg) {
        Wait-WorkflowOnSha -WorkflowName "Build and push images" -Sha $mergedSha -Branch "master"
        Wait-DeployStagingAfterBuild -Sha $mergedSha
        Write-Host "Staging deploy complete for master $mergedSha"
    }
    else {
        Write-Host "SkipStaging: master merge done; droplet deploy not awaited."
    }
}

$manifest = Get-Manifest

if ($ListScopes) {
    Write-Host "Full wave order: $($manifest.full_wave_order -join ' -> ')"
    Write-Host "`nCore scopes:"
    $manifest.scopes.Keys | Sort-Object | ForEach-Object { Write-Host "  $_" }
    Write-Host "`nSatellites:"
    $manifest.satellites.GetEnumerator() | Sort-Object Name | ForEach-Object { Write-Host "  $($_.Key) -> $($_.Value.dir)" }
    exit 0
}

Ensure-Branch $Branch

$changed = @(Get-ChangedFiles)
if ($changed.Count -eq 0 -and -not $PublishDev -and -not $PublishMaster -and -not $PublishImages -and -not $PublishDeploy) {
    Write-Host "Nothing to commit (working tree clean or only excluded paths)."
    exit 0
}

if ($Wave) {
    $remaining = [System.Collections.Generic.List[string]]::new()
    # PS 5.1: AddRange rejects Object[]; normalize slashes so later Remove matches git paths.
    foreach ($c in @($changed)) { [void]$remaining.Add([string]($c -replace '\\', '/')) }
    foreach ($waveName in $manifest.full_wave_order) {
        if ($remaining.Count -eq 0) { break }
        $n = Stage-ScopeFiles -ScopeName $waveName -Files @($remaining)
        if ($n -gt 0) {
            # Capture staged paths BEFORE commit (index is empty after a successful commit).
            $stagedBefore = @(git diff --cached --name-only | ForEach-Object { $_ -replace '\\', '/' })
            New-CommitMessage -ScopeName $waveName -Subj $Subject -Bod $Body
            foreach ($s in $stagedBefore) { [void]$remaining.Remove($s) }
            # Also drop directory placeholders once children were staged
            # Porcelain can list an untracked directory as `foo/` after files
            # inside were staged; `$_/*` would then be `foo//*` and miss.
            # -like treats [id] as a character class, so match by prefix instead.
            $dropDirs = @($remaining | Where-Object {
                $prefix = $_.TrimEnd('/')
                $stagedBefore | Where-Object { $_ -eq $prefix -or $_.StartsWith("$prefix/") }
            })
            foreach ($d in $dropDirs) { [void]$remaining.Remove($d) }
        }
    }
    if ($remaining.Count -gt 0) {
        throw "Unbucketed files remain (fix manifests or path slashes): $($remaining -join ', ')"
    }
}
elseif ($Scope) {
    $n = Stage-ScopeFiles -ScopeName $Scope -Files $changed
    if ($n -eq 0) { Write-Host "No files matched scope '$Scope'."; exit 0 }
    New-CommitMessage -ScopeName $Scope -Subj $Subject -Bod $Body
}
elseif ($PublishDev) {
    if (-not $Head) { $Head = git branch --show-current }
    if (-not $Title) { $Title = "feat: ecosystem wave ($Head)" }
    Invoke-PublishDev -HeadBranch $Head -PrTitle $Title -PrBody $Body
}
elseif ($PublishMaster) {
    if (-not $Head) { $Head = 'dev' }
    Invoke-PublishMaster -HeadBranch $Head
}
elseif ($PublishImages) {
    if (-not $Head) { $Head = "dev" }
    Invoke-PublishImages -HeadBranch $Head -ServiceList $Services
}
elseif ($PublishDeploy) {
    if (-not $Head) { $Head = "dev" }
    Invoke-PublishDeploy -HeadBranch $Head -ScopeName $DeployScope -Tag $ImageTag
}
else {
    Write-Host "Specify -ListScopes, -Scope, -Wave, -PublishDev, -PublishMaster, -PublishImages, or -PublishDeploy. See SKILL.md."
    exit 1
}

Write-Host "Done."
