$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & ./setup.ps1
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Install Docker Desktop and reopen PowerShell.' }
    docker compose config --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Compose configuration failed.' }
    docker compose up -d --build --wait --wait-timeout 300
    if ($LASTEXITCODE -ne 0) { throw 'Startup failed. Check Docker Desktop and docker compose logs --tail 80.' }
    & ./check.ps1
} finally { Pop-Location }
