$ErrorActionPreference = 'Stop'

docker compose --file (Join-Path $PSScriptRoot 'compose.yaml') up --detach --build
if ($LASTEXITCODE -ne 0) {
    throw "Letterfest kon niet worden gestart (Docker Compose exitcode $LASTEXITCODE)."
}

Write-Host 'Letterfest draait op http://localhost:8101/'
