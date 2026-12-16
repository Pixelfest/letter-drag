param(
    [PSCredential] $Credential
)

$ErrorActionPreference = 'Stop'
$taskName = 'Letterfest automatisch uitleveren'
$deployScript = Join-Path $PSScriptRoot 'deploy-auto.ps1'
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$action = New-ScheduledTaskAction -Execute $powershell `
    -Argument ('-NoProfile -NonInteractive -File "{0}"' -f $deployScript) `
    -WorkingDirectory $PSScriptRoot
# Zonder eindduur blijft het herhalingspatroon actief.
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 10)
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable
$registration = @{
    TaskName = $taskName
    Action = $action
    Trigger = $trigger
    Settings = $settings
    Description = 'Controleert origin/main iedere tien minuten en levert Letterfest uit na een update.'
    Force = $true
}

if ($Credential) {
    Register-ScheduledTask @registration -User $Credential.UserName -Password ($Credential.GetNetworkCredential().Password) | Out-Null
} else {
    $account = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive
    Register-ScheduledTask @registration -Principal $principal | Out-Null
}

Write-Host "Geplande taak '$taskName' is ingesteld op iedere tien minuten."
