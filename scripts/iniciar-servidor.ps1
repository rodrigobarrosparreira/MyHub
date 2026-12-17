# Sobe o backend do MyHub sem janela, gravando a saída em server/data/servidor.log.
#
# É chamado pela tarefa "MyHub - servidor" do Agendador do Windows (criada por
# scripts/servidor-automatico.ps1) quando você entra no Windows. Também pode
# ser rodado à mão.

$ErrorActionPreference = "Stop"
$projeto = Split-Path -Parent $PSScriptRoot
$pastaDeDados = Join-Path $projeto "server\data"
$log = Join-Path $pastaDeDados "servidor.log"
$porta = 3333

New-Item -ItemType Directory -Force $pastaDeDados | Out-Null

# Log acima de 5 MB vira servidor.log.old (só uma cópia antiga é mantida).
if ((Test-Path $log) -and (Get-Item $log).Length -gt 5MB) {
    Move-Item -Force $log "$log.old"
}

function Write-Log([string]$texto) {
    Add-Content -Encoding utf8 -Path $log -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $texto"
}

# Servidor já rodando (num terminal, por exemplo): não sobe um segundo.
if (Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue) {
    Write-Log "Porta $porta já está em uso; o servidor não foi iniciado de novo."
    exit 0
}

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
    Write-Log "Node.js não encontrado no PATH."
    exit 1
}

Write-Log "Iniciando o servidor ($node)."
Set-Location $projeto
# A redireção fica com o cmd: no PowerShell 5.1, qualquer linha no stderr do
# Node (o aviso "SQLite is experimental", por exemplo) vira erro e encerraria
# este script, e o ">>" dele gravaria o log em UTF-16.
cmd /c "`"$node`" server/index.js >> `"$log`" 2>&1"
$codigo = $LASTEXITCODE
Write-Log "Servidor encerrado com código $codigo."
exit $codigo
