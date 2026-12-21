# Capture demo screenshots with Microsoft Edge in headless mode.
# Usage: pwsh -File scripts/screenshots.ps1   (or Windows PowerShell 5.1)
# Writes docs/screenshots/<view>.png at 1440x900. Needs Microsoft Edge. No network access is used.
# Run `npm run demo:data` first if the scenarios or seed have changed.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$edge = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge not found.' }

$outDir = Join-Path $root 'docs\screenshots'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$page = 'file:///' + ((Join-Path $root 'demo\index.html') -replace '\\', '/' -replace ' ', '%20')
$profileDir = Join-Path $root '.edge-shot-profile'

$views = @(
  @{ name = 'register'; hash = 'register' },
  @{ name = 'initiative'; hash = 'initiative/AIG-2026-0142' },
  @{ name = 'copilot'; hash = 'copilot' },
  @{ name = 'teams'; hash = 'teams' },
  @{ name = 'outlook'; hash = 'outlook' }
)

$ErrorActionPreference = 'Continue'
foreach ($v in $views) {
  $file = Join-Path $outDir "$($v.name).png"
  if (Test-Path $file) { Remove-Item $file }
  $edgeArgs = @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', "--user-data-dir=$profileDir",
    '--window-size=1440,900', "--screenshot=$file", "$page#$($v.hash)")
  & $edge @edgeArgs 2>$null | Out-Null
  Start-Sleep -Milliseconds 300
  if (Test-Path $file) { Write-Output "captured $($v.name).png" } else { Write-Warning "failed $($v.name)" }
}
Remove-Item -Recurse -Force $profileDir -ErrorAction SilentlyContinue
