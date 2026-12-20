# CareGrid NAS link for Windows: run "CareGrid NAS.cmd" (double-click) on the office PC.
# It links this PC to the CareGrid NAS: app windows for the admin page and the app, the NAS data folder
# as a drive, this PC's local AI (Ollama) for the NAS, a weekly backup to an external disk, and a status check.
# Nothing here stores a token: the admin token is typed into the admin page when it opens.
# Windows PowerShell 5.1 or newer. ASCII only on purpose.

$ErrorActionPreference = 'Stop'
$Dir = Join-Path $env:LOCALAPPDATA 'CareGrid'
$Cfg = Join-Path $Dir 'nas.json'
New-Item -ItemType Directory -Force $Dir | Out-Null

function Get-Cfg { if (Test-Path $Cfg) { Get-Content $Cfg -Raw | ConvertFrom-Json } else { [pscustomobject]@{ nas = ''; port = 8790; share = 'caregrid'; drive = 'Z'; backup = '' } } }
function Save-Cfg($c) { $c | ConvertTo-Json | Set-Content -Encoding UTF8 $Cfg }
function Get-Base($c) { "http://$($c.nas):$($c.port)" }
function Test-Admin { ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) }
function Get-PcIp { (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1).IPAddress }
function Find-Edge {
  foreach ($p in @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe")) { if (Test-Path $p) { return $p } }
  throw 'Edge or Chrome not found.'
}

function Connect-Nas {
  $c = Get-Cfg
  $a = Read-Host "NAS address on the office network (e.g. 192.168.1.20) [$($c.nas)]"; if ($a) { $c.nas = $a.Trim() }
  $p = Read-Host "Port [$($c.port)]"; if ($p) { $c.port = [int]$p }
  try {
    $h = Invoke-RestMethod -TimeoutSec 8 "$(Get-Base $c)/api/health"
    Write-Host "Connected. Records: $($h.records). Sync on: $($h.sync). Admin page on: $($h.admin)." -ForegroundColor Green
    if (-not $h.admin) { Write-Host 'The admin page is off: set ADMIN_TOKEN in the NAS .env file and restart the container.' -ForegroundColor Yellow }
  } catch { Write-Host "No answer from $(Get-Base $c). Is the container running and the address right? ($($_.Exception.Message))" -ForegroundColor Red }
  Save-Cfg $c
}

function New-AppWindows {
  $c = Get-Cfg; if (-not $c.nas) { Write-Host 'Connect to the NAS first (1).'; return }
  $edge = Find-Edge
  $ico = Join-Path $PSScriptRoot 'caregrid.ico'
  $sh = New-Object -ComObject WScript.Shell
  $places = @([Environment]::GetFolderPath('Desktop'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'))
  foreach ($place in $places) {
    foreach ($app in @(@('CareGrid NAS admin', '/admin/'), @('CareGrid', '/'))) {
      $l = $sh.CreateShortcut((Join-Path $place ($app[0] + '.lnk')))
      $l.TargetPath = $edge
      $l.Arguments = "--app=$(Get-Base $c)$($app[1]) --user-data-dir=`"$Dir\browser`""
      if (Test-Path $ico) { $l.IconLocation = $ico }
      $l.Description = $app[0]; $l.Save()
    }
  }
  Write-Host 'Made "CareGrid NAS admin" and "CareGrid" on the desktop and in the Start menu. They open in their own window.' -ForegroundColor Green
}

function Mount-NasFolder {
  $c = Get-Cfg; if (-not $c.nas) { Write-Host 'Connect to the NAS first (1).'; return }
  $s = Read-Host "NAS shared folder that holds caregrid-data [$($c.share)]"; if ($s) { $c.share = $s.Trim() }
  $d = Read-Host "Drive letter [$($c.drive)]"; if ($d) { $c.drive = $d.Trim().TrimEnd(':').ToUpper() }
  Save-Cfg $c
  Write-Host 'Windows will ask for your NAS user name and password (typed by you, kept by Windows).'
  & net.exe use "$($c.drive):" "\\$($c.nas)\$($c.share)" /persistent:yes
  if ($LASTEXITCODE -eq 0) { Write-Host "The NAS folder is drive $($c.drive):" -ForegroundColor Green }
}

function Enable-LocalAi {
  if (-not (Test-Admin)) { Write-Host 'Run "CareGrid NAS.cmd" as administrator for this step (right-click -> Run as administrator).' -ForegroundColor Yellow; return }
  $c = Get-Cfg; if (-not $c.nas) { Write-Host 'Connect to the NAS first (1).'; return }
  if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) { Write-Host 'Install Ollama for Windows first (ollama.com), then run: ollama pull qwen2.5vl:7b' -ForegroundColor Yellow; return }
  [Environment]::SetEnvironmentVariable('OLLAMA_HOST', '0.0.0.0:11434', 'Machine')
  Get-NetFirewallRule -DisplayName 'CareGrid NAS to Ollama' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName 'CareGrid NAS to Ollama' -Direction Inbound -Protocol TCP -LocalPort 11434 -RemoteAddress $c.nas -Action Allow -Profile Private,Domain | Out-Null
  Write-Host 'Ollama now listens on the office network; only the NAS may reach it.' -ForegroundColor Green
  Write-Host 'Quit Ollama from the tray and start it again, then on the admin page -> Local AI enter:'
  Write-Host "    http://$(Get-PcIp):11434" -ForegroundColor Cyan
  Write-Host 'Keep this PC awake at the AI hour (Settings -> System -> Power -> Sleep: Never while plugged in).'
}

function Register-Backup {
  if (-not (Test-Admin)) { Write-Host 'Run as administrator for this step.' -ForegroundColor Yellow; return }
  $c = Get-Cfg; if (-not $c.nas) { Write-Host 'Connect to the NAS first (1).'; return }
  $b = Read-Host "Backup folder on the external disk (e.g. E:\CareGrid-backup) [$($c.backup)]"; if ($b) { $c.backup = $b.Trim() }
  Save-Cfg $c
  $src = "\\$($c.nas)\$($c.share)\caregrid-data\snapshots"
  $act = New-ScheduledTaskAction -Execute 'robocopy.exe' -Argument "`"$src`" `"$($c.backup)`" /E /XO /R:2 /W:30 /LOG+:`"$Dir\backup.log`""
  $trg = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Friday -At 5pm
  Register-ScheduledTask -TaskName 'CareGrid weekly NAS backup' -Action $act -Trigger $trg -RunLevel Highest -Force | Out-Null
  Write-Host "Every Friday 5 pm the NAS snapshots are copied to $($c.backup) (log: $Dir\backup.log)." -ForegroundColor Green
  Write-Host 'The task uses the NAS sign-in Windows saved in step 3. Take the disk home or to another building after each copy.'
}

function Show-Status {
  $c = Get-Cfg; if (-not $c.nas) { Write-Host 'Connect to the NAS first (1).'; return }
  try { $h = Invoke-RestMethod -TimeoutSec 8 "$(Get-Base $c)/api/health"; Write-Host "NAS server: OK, $($h.records) records" -ForegroundColor Green } catch { Write-Host 'NAS server: no answer' -ForegroundColor Red }
  try { $t = Invoke-RestMethod -TimeoutSec 5 'http://localhost:11434/api/tags'; Write-Host "Local AI: OK, models: $(($t.models | ForEach-Object { $_.name }) -join ', ')" -ForegroundColor Green } catch { Write-Host 'Local AI on this PC: not running' -ForegroundColor Yellow }
  $snap = "\\$($c.nas)\$($c.share)\caregrid-data\snapshots"
  if (Test-Path $snap) { $f = Get-ChildItem $snap | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if ($f) { Write-Host "Last NAS snapshot: $($f.Name) ($($f.LastWriteTime))" } } else { Write-Host 'NAS snapshots folder not reachable (map it in step 3).' -ForegroundColor Yellow }
  if ($c.backup -and (Test-Path $c.backup)) { $f = Get-ChildItem $c.backup | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if ($f) { Write-Host "Last copy on the backup disk: $($f.Name) ($($f.LastWriteTime))" } } elseif ($c.backup) { Write-Host 'Backup disk not plugged in.' -ForegroundColor Yellow }
}

while ($true) {
  $c = Get-Cfg
  Write-Host ''
  Write-Host "CareGrid NAS link    NAS: $(if ($c.nas) { Get-Base $c } else { 'not set' })" -ForegroundColor Cyan
  Write-Host ' 1  Connect to the NAS'
  Write-Host ' 2  Make app windows: NAS admin and CareGrid (desktop + Start menu)'
  Write-Host ' 3  Open the NAS data folder as a drive'
  Write-Host ' 4  Let the NAS use this PC for local AI (Ollama)      [administrator]'
  Write-Host ' 5  Weekly backup of NAS snapshots to an external disk [administrator]'
  Write-Host ' 6  Status'
  Write-Host ' 7  Open the NAS admin now'
  Write-Host ' 0  Exit'
  switch (Read-Host 'Choose') {
    '1' { Connect-Nas } '2' { New-AppWindows } '3' { Mount-NasFolder } '4' { Enable-LocalAi } '5' { Register-Backup } '6' { Show-Status }
    '7' { if ($c.nas) { Start-Process (Find-Edge) "--app=$(Get-Base $c)/admin/" } }
    '0' { return } default { }
  }
}
