# Creates backend\.venv with Python 3.12 and installs dependencies.
# Run from the backend folder:  powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot
$py312   = "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
if (-not (Test-Path $py312)) { throw "Python 3.12 not found at $py312" }

$venv = Join-Path $backend '.venv'
if (-not (Test-Path $venv)) { & $py312 -m venv $venv }
$vpy = Join-Path $venv 'Scripts\python.exe'

& $vpy -m pip install --only-binary=:all: -r (Join-Path $backend 'requirements.txt')

# Pure-Python SQLAlchemy wheel (compiled extensions are blocked by Application Control).
$tmp = Join-Path $env:TEMP 'ourframes_sqlalchemy'
New-Item -ItemType Directory -Force $tmp | Out-Null
& $vpy -m pip download 'sqlalchemy==2.1.10' --no-deps --only-binary=:all: --platform any --python-version 3.12 -d $tmp
$whl = Get-ChildItem $tmp -Filter 'sqlalchemy-*-py3-none-any.whl' | Select-Object -First 1
& $vpy -m pip install --force-reinstall --no-deps $whl.FullName
Write-Host 'Backend environment ready.'
