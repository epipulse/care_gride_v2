# CareGrid NAS link and AI station for Windows: run "CareGrid NAS.cmd" (double-click) on the office PC.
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

# ---------- AI station: every AI job runs on this PC's GPU (Ollama) ----------
$script:AdminTok = $null
function Get-AdminTok {
  if (-not $script:AdminTok) {
    $s = Read-Host 'Admin token (ADMIN_TOKEN from the NAS .env; kept only until you close this window)' -AsSecureString
    $script:AdminTok = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
  }
  @{ Authorization = 'Bearer ' + $script:AdminTok }
}
function Invoke-Admin($c, $method, $path, $body) {
  $p = @{ Method = $method; Uri = "$(Get-Base $c)/api/admin$path"; Headers = (Get-AdminTok); TimeoutSec = 120 }
  if ($null -ne $body) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 6 -Compress)); $p.ContentType = 'application/json' }
  try { Invoke-RestMethod @p } catch { if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) { $script:AdminTok = $null; throw 'Wrong admin token.' } throw }
}
function Get-Gps($img) {
  # EXIF GPS: 0x0001 N/S, 0x0002 latitude, 0x0003 E/W, 0x0004 longitude, 0x0132 date taken
  $ids = $img.PropertyIdList
  if (-not ($ids -contains 2 -and $ids -contains 4)) { return $null }
  $deg = { param($v) $r = @(0..2 | ForEach-Object { [BitConverter]::ToUInt32($v, $_ * 8) / [Math]::Max(1, [BitConverter]::ToUInt32($v, $_ * 8 + 4)) }); $r[0] + $r[1] / 60 + $r[2] / 3600 }
  $lat = & $deg ($img.GetPropertyItem(2).Value); $lon = & $deg ($img.GetPropertyItem(4).Value)
  if ($ids -contains 1 -and [char]$img.GetPropertyItem(1).Value[0] -eq 'S') { $lat = -$lat }
  if ($ids -contains 3 -and [char]$img.GetPropertyItem(3).Value[0] -eq 'W') { $lon = -$lon }
  $taken = $null
  if ($ids -contains 0x0132) { $t = [Text.Encoding]::ASCII.GetString($img.GetPropertyItem(0x0132).Value).Trim([char]0); if ($t -match '^(\d{4}):(\d\d):(\d\d)') { $taken = "$($Matches[1])-$($Matches[2])-$($Matches[3])" } }
  @{ lat = [Math]::Round($lat, 7); lon = [Math]::Round($lon, 7); taken = $taken }
}
function Get-Small($img, $max) {
  $k = [Math]::Min(1.0, [double]$max / [Math]::Max($img.Width, $img.Height))
  $bm = New-Object Drawing.Bitmap ([int]($img.Width * $k)), ([int]($img.Height * $k))
  $g = [Drawing.Graphics]::FromImage($bm); $g.InterpolationMode = 'HighQualityBicubic'; $g.DrawImage($img, 0, 0, $bm.Width, $bm.Height); $g.Dispose()
  $ms = New-Object IO.MemoryStream
  $enc = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $ep = New-Object Drawing.Imaging.EncoderParameters 1; $ep.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), 70L
  $bm.Save($ms, $enc, $ep); $bm.Dispose()
  [Convert]::ToBase64String($ms.ToArray())
}
function Invoke-Survey {
  $c = Get-Cfg; if (-not $c.nas) { Write-Host 'Connect to the NAS first (1).'; return }
  Add-Type -AssemblyName System.Drawing
  $folder = (Read-Host 'Folder with the drone or walk-through photos (JPG with GPS)').Trim('"', ' ')
  if (-not (Test-Path $folder)) { Write-Host 'Folder not found.' -ForegroundColor Red; return }
  $src = if ((Read-Host 'Drone photos? (y = drone, n = walk-through)') -match '^[nN]') { 'walk' } else { 'drone' }
  $min = 0.5; $m = Read-Host 'Lowest AI confidence to send (0-1) [0.5]'; if ($m) { $min = [double]$m }
  $pr = Invoke-Admin $c 'GET' '/ai/prompts' $null
  $files = Get-ChildItem $folder -Recurse -Include *.jpg, *.jpeg | Sort-Object FullName
  $log = Join-Path $Dir ("survey-" + (Get-Date -Format 'yyyyMMdd-HHmm') + '.csv')
  'file,lat,lon,kind,count,confidence,seen,sent' | Set-Content -Encoding UTF8 $log
  Write-Host "$($files.Count) photo(s). Model: $($pr.model). This PC's GPU does the work; photos stay in the office."
  $batch = New-Object Collections.ArrayList; $i = 0; $sent = 0
  foreach ($f in $files) {
    $i++; Write-Progress -Activity 'AI station: survey photos' -Status $f.Name -PercentComplete (100 * $i / $files.Count)
    $img = $null
    try {
      $img = [Drawing.Image]::FromFile($f.FullName)
      $gps = Get-Gps $img
      if (-not $gps) { Add-Content $log "$($f.Name),,,no GPS,,,,no"; continue }
      $big = Get-Small $img 1280
      $req = @{ model = $pr.model; stream = $false; format = 'json'; options = @{ temperature = 0 }; messages = @(@{ role = 'user'; content = $pr.survey; images = @($big) }) } | ConvertTo-Json -Depth 6 -Compress
      $ans = Invoke-RestMethod -Method Post -Uri 'http://localhost:11434/api/chat' -Body ([Text.Encoding]::UTF8.GetBytes($req)) -ContentType 'application/json' -TimeoutSec 300
      $ai = $ans.message.content | ConvertFrom-Json
      $ok = $ai.kind -and $ai.kind -ne 'none' -and [double]$ai.confidence -ge $min
      Add-Content $log ("{0},{1},{2},{3},{4},{5},""{6}"",{7}" -f $f.Name, $gps.lat, $gps.lon, $ai.kind, $ai.count, $ai.confidence, (($ai.seen -join '; ') -replace '"', ''), $(if ($ok) { 'yes' } else { 'no' }))
      if ($ok) {
        [void]$batch.Add(@{ file = $f.Name; source = $src; lat = $gps.lat; lon = $gps.lon; taken = $gps.taken; photo = 'data:image/jpeg;base64,' + (Get-Small $img 640)
          ai = @{ kind = $ai.kind; seen = @($ai.seen); count = $ai.count; severity = $ai.severity; confidence = $ai.confidence; note = $ai.note; model = $pr.model } })
      }
    } catch { Add-Content $log "$($f.Name),,,error: $($_.Exception.Message -replace ',', ' '),,,,no" }
    finally { if ($img) { $img.Dispose() } }
    if ($batch.Count -ge 10) { $r = Invoke-Admin $c 'POST' '/candidates' @{ items = @($batch) }; $sent += $r.added; $batch.Clear() }
  }
  if ($batch.Count) { $r = Invoke-Admin $c 'POST' '/candidates' @{ items = @($batch) }; $sent += $r.added }
  Write-Progress -Activity 'AI station: survey photos' -Completed
  Write-Host "$sent candidate place(s) sent to the team inbox ('drone / walk-through photo, AI candidate'). Field staff confirm or reject each one on the ground." -ForegroundColor Green
  Write-Host "Full list: $log"
}
function Invoke-AiStation {
  $c = Get-Cfg; if (-not $c.nas) { Write-Host 'Connect to the NAS first (1).'; return }
  while ($true) {
    Write-Host ''
    Write-Host 'AI station (all AI runs on this PC; nothing goes outside the office)' -ForegroundColor Cyan
    Write-Host ' a  Status: is the NAS using this PC''s AI, what is waiting'
    Write-Host ' b  Run now: meal photos, bills / food photos, family problem photos (incl. breeding sites)'
    Write-Host ' c  Survey photos: drone or walk-through folder -> candidate places for the field team'
    Write-Host ' d  Download / update the AI model on this PC'
    Write-Host ' x  Back'
    try {
      switch (Read-Host 'Choose') {
        'a' {
          $s = Invoke-Admin $c 'GET' '/ai' $null; $st = Invoke-Admin $c 'GET' '/status' $null
          Write-Host "NAS uses: $($s.settings.url)  model $($s.settings.model)  reachable: $($s.reachable)  nightly: $($s.settings.auto) at $($s.settings.hour):00"
          Write-Host "Photos waiting for AI: $($st.aiTodo)   running now: $($s.running)"
          if ($s.last) { Write-Host "Last run $($s.last.at): $($s.last.meals) meals, $($s.last.reports) reports, $($s.last.purchases) bills; errors $($s.last.errors)" }
          if (-not $s.reachable) { Write-Host 'The NAS cannot reach this PC''s AI: use step 4 in the main menu, then set the address on the admin page.' -ForegroundColor Yellow }
        }
        'b' { $r = Invoke-Admin $c 'POST' '/ai/run' $null; Write-Host 'Started on the NAS (it sends each photo to this PC). Check with "a" or the admin page -> Logs.' -ForegroundColor Green }
        'c' { Invoke-Survey }
        'd' { if (Get-Command ollama -ErrorAction SilentlyContinue) { $pr = Invoke-Admin $c 'GET' '/ai/prompts' $null; & ollama pull $pr.model } else { Write-Host 'Install Ollama for Windows first (ollama.com).' -ForegroundColor Yellow } }
        'x' { return } default { }
      }
    } catch { Write-Host "Error: $_" -ForegroundColor Red }
  }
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
  Write-Host ' 8  AI station: meal, bill, breeding-site, drone and walk-through photos'
  Write-Host ' 0  Exit'
  switch (Read-Host 'Choose') {
    '1' { Connect-Nas } '2' { New-AppWindows } '3' { Mount-NasFolder } '4' { Enable-LocalAi } '5' { Register-Backup } '6' { Show-Status }
    '7' { if ($c.nas) { Start-Process (Find-Edge) "--app=$(Get-Base $c)/admin/" } }
    '8' { Invoke-AiStation }
    '0' { return } default { }
  }
}
