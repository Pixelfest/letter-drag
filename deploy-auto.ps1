$ErrorActionPreference = 'Stop'
$env:GIT_TERMINAL_PROMPT = '0'

function Invoke-Git {
    & git @args
    if ($LASTEXITCODE -ne 0) {
        throw "Git is mislukt: $($args -join ' ') (exitcode $LASTEXITCODE)."
    }
}

Push-Location -LiteralPath $PSScriptRoot
try {
    if ((Invoke-Git branch --show-current) -ne 'main') {
        throw 'De deploymentcheckout moet op main staan.'
    }
    if (Invoke-Git status --porcelain --untracked-files=no) {
        throw 'De deploymentcheckout bevat lokale wijzigingen.'
    }

    Invoke-Git fetch origin main
    $targetCommit = Invoke-Git rev-parse FETCH_HEAD
    Invoke-Git merge --ff-only $targetCommit
    if ((Invoke-Git rev-parse HEAD) -ne $targetCommit) {
        throw 'De lokale main bevat commits die niet op origin/main staan.'
    }

    $marker = Invoke-Git rev-parse --path-format=absolute --git-path letterfest-deployed
    if ((Test-Path -LiteralPath $marker) -and (Get-Content -LiteralPath $marker -Raw).Trim() -eq $targetCommit) {
        return
    }

    & (Join-Path $PSScriptRoot 'deploy.ps1')
    Set-Content -LiteralPath $marker -Value $targetCommit -Encoding Ascii
} finally {
    Pop-Location
}
