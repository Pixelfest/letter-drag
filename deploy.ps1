$ErrorActionPreference = 'Stop'

docker compose --file (Join-Path $PSScriptRoot 'compose.yaml') up --detach --build
if ($LASTEXITCODE -ne 0) {
    throw "Letterronde kon niet worden gestart (Docker Compose exitcode $LASTEXITCODE)."
}

Write-Host 'Letterronde draait op http://localhost:8101/'
