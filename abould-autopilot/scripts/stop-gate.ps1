# Stop gate for abould-autopilot (Windows PowerShell equivalent of stop-gate.sh).
# Allows stopping only when state.json says stage is RELEASE/STOPPED/FAILED,
# awaiting_human is set, blocked is set, or a STOP kill-switch file exists in the active run folder.

$ErrorActionPreference = "SilentlyContinue"

$rawStdin = ""
if ([Console]::IsInputRedirected) {
    $rawStdin = [Console]::In.ReadToEnd()
}

$hookCwd = $null
if ($rawStdin) {
    try {
        $hook = $rawStdin | ConvertFrom-Json
        if ($hook.cwd) { $hookCwd = [string]$hook.cwd }
    } catch {}
}

$roots = @()
if ($hookCwd) { $roots += $hookCwd } else { $roots += (Get-Location).Path }
if ($env:CLAUDE_PROJECT_DIR) { $roots += $env:CLAUDE_PROJECT_DIR }

$cutoff = (Get-Date).AddDays(-3)
$candidates = @()
foreach ($r in $roots | Select-Object -Unique) {
    if (-not (Test-Path $r)) { continue }
    $direct = Join-Path $r "state.json"
    if (Test-Path $direct) {
        $candidates += Get-Item -Path $direct
    }
    $runsDir = Join-Path $r "runs"
    if (Test-Path $runsDir) {
        $candidates += Get-ChildItem -Path $runsDir -Recurse -Depth 2 -Filter "state.json" -File
    }
}

$recent = $candidates | Sort-Object -Property FullName -Unique | Where-Object { $_.LastWriteTime -ge $cutoff } | Sort-Object -Property LastWriteTime -Descending
if (-not $recent) {
    exit 0
}

$stateFile = $recent[0]
$folder = $stateFile.DirectoryName
if (Test-Path (Join-Path $folder "STOP")) {
    exit 0
}

try {
    $st = Get-Content -Path $stateFile.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
} catch {
    exit 0
}

if ($st.blocked -or $st.awaiting_human) {
    exit 0
}

$stage = [string]$st.stage
if ($stage -in @("RELEASE", "STOPPED", "FAILED")) {
    exit 0
}

$n = 1
if ($null -ne $st.gateBlocks) {
    $n = [int]$st.gateBlocks + 1
}
$st | Add-Member -NotePropertyName "gateBlocks" -NotePropertyValue $n -Force
try {
    $st | ConvertTo-Json -Depth 20 | Set-Content -Path $stateFile.FullName -Encoding UTF8
} catch {}

if ($n -gt 80) {
    exit 0
}

$runName = if ($st.run) { [string]$st.run } else { "?" }
$reason = "abould-autopilot is at stage $stage (run $runName) and cannot stop yet. Continue running the state machine (orchestrator / gate scripts / next stage) until stage reaches RELEASE, a human checkpoint sets awaiting_human, or STOP is created."
@{ decision = "block"; reason = $reason } | ConvertTo-Json -Compress
