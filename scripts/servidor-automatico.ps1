# Liga ou desliga o início automático do backend do MyHub com o Windows.
#
# Uso:  npm run servidor:auto            (cria a tarefa e já sobe o servidor)
#       npm run servidor:auto -- -Remover (apaga a tarefa)
#
# Cria a tarefa "MyHub - servidor" no Agendador de Tarefas do usuário atual:
# roda scripts/iniciar-servidor.ps1 sem janela ao entrar no Windows e tenta de
# novo se o servidor cair. Não precisa de administrador.

param([switch]$Remover)

$ErrorActionPreference = "Stop"
$nome = "MyHub - servidor"

if ($Remover) {
    Stop-ScheduledTask -TaskName $nome -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $nome -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "Início automático removido."
    exit 0
}

$script = Join-Path $PSScriptRoot "iniciar-servidor.ps1"
$projeto = Split-Path -Parent $PSScriptRoot

$acao = New-ScheduledTaskAction -Execute "powershell.exe" `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`"" `
    -WorkingDirectory $projeto
$gatilho = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$ajustes = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) `
    -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $nome -Action $acao -Trigger $gatilho -Settings $ajustes -Principal $principal `
    -Description "Sobe o backend do MyHub (server/index.js) ao entrar no Windows. Log em server\data\servidor.log." `
    -Force | Out-Null

Write-Host "Tarefa '$nome' criada: o servidor sobe sozinho ao entrar no Windows."
Write-Host "Log: $(Join-Path $projeto 'server\data\servidor.log')"
