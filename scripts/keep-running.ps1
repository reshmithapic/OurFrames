# Keeps OurFrames online: backend (8000), frontend (3000) and the Cloudflare quick tunnel.
# Every 20 seconds it checks each one and restarts whatever has stopped or lost its connection.
#
# Start (hidden, survives closing the terminal):
#   powershell -ExecutionPolicy Bypass -WindowStyle Hidden -File scripts\keep-running.ps1
# Stop everything it started:
#   powershell -ExecutionPolicy Bypass -File scripts\keep-running.ps1 -Stop
#
# A quick tunnel gets a NEW address every time cloudflared restarts, so links/QR codes shared earlier stop working
# after a restart. For a permanent address use a named Cloudflare tunnel with your own domain (see docs/setup-guide.md).
param([switch]$Stop)

$root = Split-Path -Parent $PSScriptRoot
$log = Join-Path $root "supervisor.log"
$cloudflared = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
$metrics = "http://127.0.0.1:20241/quicktunnel"

function Write-Log($msg) { "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $msg | Add-Content -Path $log }

function Test-Url($url, $seconds = 6) {
  try { return (Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec $seconds).StatusCode -lt 500 } catch { return $false }
}

function Stop-Port($port) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}

function Start-Backend {
  Write-Log "starting backend"
  Stop-Port 8000
  Start-Process -WindowStyle Hidden -WorkingDirectory (Join-Path $root "backend") `
    -FilePath (Join-Path $root "backend\.venv\Scripts\python.exe") `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--port", "8000" `
    -RedirectStandardOutput (Join-Path $root "backend.log") -RedirectStandardError (Join-Path $root "backend.err.log")
}

function Start-Frontend {
  Write-Log "starting frontend"
  Stop-Port 3000
  Start-Process -WindowStyle Hidden -WorkingDirectory (Join-Path $root "frontend") `
    -FilePath "cmd.exe" -ArgumentList "/c", "npm run dev" `
    -RedirectStandardOutput (Join-Path $root "frontend.log") -RedirectStandardError (Join-Path $root "frontend.err.log")
}

function Start-Tunnel {
  Write-Log "starting tunnel"
  Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Seconds 2
  Start-Process -WindowStyle Hidden -FilePath $cloudflared `
    -ArgumentList "tunnel", "--url", "http://localhost:3000", "--metrics", "127.0.0.1:20241", "--no-autoupdate" `
    -RedirectStandardError (Join-Path $root "tunnel.log")
}

function Get-TunnelHost {
  try { return (Invoke-RestMethod -Uri $metrics -TimeoutSec 3).hostname } catch { return $null }
}

if ($Stop) {
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match "keep-running.ps1" -and $_.ProcessId -ne $PID } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Stop-Port 8000; Stop-Port 3000
  Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force
  Write-Log "stopped by user"
  exit 0
}

# Only one supervisor at a time.
$others = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match "keep-running.ps1" -and $_.ProcessId -ne $PID -and $_.Name -match "powershell" }
if ($others) { Write-Output "Already running."; exit 0 }

Write-Log "supervisor started"
$tunnelFails = 0
while ($true) {
  if (-not (Test-Url "http://localhost:8000/api/health")) { Start-Backend; Start-Sleep -Seconds 8 }
  if (-not (Test-Url "http://localhost:3000/login" 15)) { Start-Frontend; Start-Sleep -Seconds 15 }

  $host_ = Get-TunnelHost
  if (-not $host_ -or -not (Get-Process cloudflared -ErrorAction SilentlyContinue)) {
    Start-Tunnel; $tunnelFails = 0; Start-Sleep -Seconds 12
  } elseif (Test-Url "https://$host_/login" 15) {
    $tunnelFails = 0
  } else {
    # Alive but cut off from Cloudflare (error 1033/530): restart after two failed checks in a row.
    $tunnelFails++
    if ($tunnelFails -ge 2) { Write-Log "tunnel unreachable ($host_), restarting"; Start-Tunnel; $tunnelFails = 0; Start-Sleep -Seconds 12 }
  }
  Start-Sleep -Seconds 20
}
