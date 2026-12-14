# Gera o APK de release do MyHub.
#
# No Windows, o CMake das partes nativas (expo-modules-core, reanimated) entra
# em loop ("build.ninja still dirty after 100 tries") quando o caminho do
# projeto é longo e tem espaços. Por isso a build é feita numa cópia em um
# caminho curto (D:\myhub-build por padrão), e o APK volta para dist\MyHub.apk.
#
# Uso:  npm run apk
#       npm run apk -- -Destino C:\mb          (outra pasta de build)
#       npm run apk -- -Arquiteturas arm64-v8a  (só celular, mais rápido)

param(
    [string]$Destino = "D:\myhub-build",
    [string]$Arquiteturas = "arm64-v8a,x86_64"
)

$ErrorActionPreference = "Stop"
$projeto = Split-Path -Parent $PSScriptRoot

if (-not $env:ANDROID_HOME) {
    $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA "Android\Sdk"
}

if (Test-Path (Join-Path $projeto "google-services.json")) {
    Write-Host "Firebase: google-services.json encontrado (push ligado no APK)."
} else {
    Write-Host "Aviso: sem google-services.json - o APK funciona, mas sem push." -ForegroundColor Yellow
}

Write-Host "1/3 Copiando o projeto para $Destino ..."
# Exclusões pelo caminho completo: só a pasta android/ da raiz (gerada) e os
# dados locais do backend. Bancos (dados reais), a chave do Firebase e os .env
# não vão para a cópia: o APK não precisa deles (só do google-services.json).
robocopy $projeto $Destino /MIR /NFL /NDL /NJH /NJS /NP /MT:16 `
    /XD (Join-Path $projeto "android") (Join-Path $projeto ".git") (Join-Path $projeto ".expo") `
        (Join-Path $projeto "server\data") (Join-Path $projeto "server\certs") `
        (Join-Path $projeto "coverage") (Join-Path $projeto "dist") (Join-Path $Destino "android") `
    /XF (Join-Path $projeto "server\.env") (Join-Path $projeto ".env") | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy falhou (código $LASTEXITCODE)." }

Push-Location $Destino
try {
    # Um Gradle da build anterior pode continuar aberto segurando arquivos da
    # pasta android/ ("EBUSY: resource busy or locked"); encerra antes de apagá-la.
    if (Test-Path "android\gradlew.bat") {
        Push-Location android
        .\gradlew.bat --stop | Out-Null
        Pop-Location
    }

    Write-Host "2/3 Gerando o projeto Android (expo prebuild) ..."
    npx expo prebuild -p android --clean --no-install
    if ($LASTEXITCODE -ne 0) { throw "expo prebuild falhou." }

    # O padrão do template (2 GB de heap, 512 MB de Metaspace) estoura com o
    # Firebase ("Metaspace"). A pasta android/ é regenerada a cada build, então
    # o ajuste é feito aqui, depois do prebuild.
    $propriedades = "android\gradle.properties"
    (Get-Content $propriedades) -replace '^org\.gradle\.jvmargs=.*$', 'org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1536m' |
        Set-Content -Encoding ascii $propriedades

    Write-Host "3/3 Compilando o APK (alguns minutos) ..."
    Push-Location android
    try {
        .\gradlew.bat assembleRelease "-PreactNativeArchitectures=$Arquiteturas"
        if ($LASTEXITCODE -ne 0) { throw "Gradle falhou." }
    } finally {
        Pop-Location
    }
} finally {
    Pop-Location
}

$apk = Join-Path $Destino "android\app\build\outputs\apk\release\app-release.apk"
$saida = Join-Path $projeto "dist"
New-Item -ItemType Directory -Force $saida | Out-Null
Copy-Item $apk (Join-Path $saida "MyHub.apk") -Force

Write-Host ""
Write-Host "Pronto: dist\MyHub.apk" -ForegroundColor Green
Write-Host "Instalar com o celular no cabo:  adb install -r dist\MyHub.apk"
