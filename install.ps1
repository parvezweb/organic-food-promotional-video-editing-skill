# Installs the reference-video-editor skill for Claude Code and/or Google Antigravity (Windows).
#   powershell -ExecutionPolicy Bypass -File install.ps1                 -> both apps
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Target claude
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Target antigravity
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Workspace "D:\Videos\shop"   -> one project only (Antigravity)
param([ValidateSet('both','claude','antigravity')][string]$Target = 'both', [string]$Workspace = '', [string]$HomeDir = $env:USERPROFILE)
$ErrorActionPreference = 'Stop'
$src = Join-Path $PSScriptRoot 'reference-video-editor'
if (-not (Test-Path (Join-Path $src 'SKILL.md'))) { throw "reference-video-editor\SKILL.md not found next to install.ps1" }
$dests = @()
if ($Workspace) { $dests += Join-Path $Workspace '.agents\skills' }
else {
  if ($Target -ne 'antigravity') { $dests += Join-Path $HomeDir '.claude\skills' }
  if ($Target -ne 'claude') {
    $dests += Join-Path $HomeDir '.gemini\config\skills'          # Antigravity IDE
    $dests += Join-Path $HomeDir '.gemini\antigravity-cli\skills' # Antigravity CLI
    $dests += Join-Path $HomeDir '.gemini\antigravity\skills'     # older Antigravity versions
  }
}
foreach ($d in $dests) {
  $to = Join-Path $d 'reference-video-editor'
  New-Item -ItemType Directory -Force $d | Out-Null
  if (Test-Path $to) { Remove-Item -Recurse -Force $to }
  Copy-Item -Recurse $src $to
  Write-Host "installed: $to"
}
Write-Host "Done. Restart Claude / Antigravity, open your footage folder and ask: set up video editing (or in Bangla: video editing setup koro)"
