# Prepara en dist-nas/ lo que necesita el contenedor de nginx: la app compilada (con los datos y la
# colección), compose.yaml, nginx.conf y el certificado en PEM. Con -Deploy lo copia además a la
# carpeta del proyecto en el NAS (o en cualquier equipo con Docker). Ver docs/despliegue-docker.md.
#
# Uso: .\publish-nas.ps1 -Deploy \\mi-nas\docker\CruciGramix
#      .\publish-nas.ps1 -NoBuild -Deploy ...                 (copia el dist/ que ya haya, sin compilar)
#      .\publish-nas.ps1 -Pfx C:\certs\servidor.pfx ...        (certificado propio; contraseña en servidor.pfx.password)
#      .\publish-nas.ps1 -Nombres mi-nas,192.168.1.10 ...      (sin -Pfx: certificado autofirmado para esos nombres)
#
# Los valores de cada instalación pueden ir en deploy/nas/local.psd1 (git lo ignora), así basta con
# «.\publish-nas.ps1». Ejemplo de ese fichero:
#   @{ Deploy = '\\mi-nas\docker\CruciGramix'; Pfx = 'C:\certs\servidor.pfx' }
param(
    [string]$Deploy = '',
    [switch]$NoBuild,
    [string]$Pfx = '',
    [string[]]$Nombres = @()
)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$out = Join-Path $root 'dist-nas'

$local = Join-Path $root 'deploy/nas/local.psd1'
if (Test-Path $local) {
    $conf = Import-PowerShellDataFile $local
    if (-not $Deploy -and $conf.Deploy) { $Deploy = $conf.Deploy }
    if (-not $Pfx -and $conf.Pfx) { $Pfx = $conf.Pfx }
    if (-not $Nombres -and $conf.Nombres) { $Nombres = $conf.Nombres }
}
if ($Nombres.Count -eq 1) { $Nombres = $Nombres[0] -split ',' }

$openssl = (Get-Command openssl -ErrorAction SilentlyContinue).Source
if (-not $openssl) { $openssl = 'C:\Program Files\Git\usr\bin\openssl.exe' }
if (-not (Test-Path $openssl)) { throw 'No se encuentra openssl (viene con Git para Windows).' }

# 1. Compilar. La colección (public/coleccion) y los datos (public/datos) van dentro de dist/.
if (-not $NoBuild) {
    if (-not (Test-Path (Join-Path $root 'public/datos/lexico.json'))) { throw 'Falta public/datos/lexico.json: ejecuta antes «npm run datos».' }
    Push-Location $root
    # Con 'Stop', PowerShell 5.1 corta ante cualquier aviso que npm escriba en stderr.
    $ErrorActionPreference = 'Continue'
    try { npm run build 2>&1 | ForEach-Object { "$_" }; if ($LASTEXITCODE -ne 0) { throw 'La compilación ha fallado.' } }
    finally { Pop-Location; $ErrorActionPreference = 'Stop' }
}
$dist = Join-Path $root 'dist'
if (-not (Test-Path (Join-Path $dist 'index.html'))) { throw 'No hay dist/: compila antes (sin -NoBuild).' }

# 2. Montar dist-nas/.
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item $dist (Join-Path $out 'web') -Recurse
Copy-Item (Join-Path $root 'deploy/nas/compose.yaml'), (Join-Path $root 'deploy/nas/nginx.conf') $out
Copy-Item (Join-Path $root 'deploy/nas/api') (Join-Path $out 'api') -Recurse

# 3. Certificado en PEM, que es lo que lee nginx.
$certs = Join-Path $out 'certs'
New-Item -ItemType Directory -Force $certs | Out-Null
$crt = Join-Path $certs 'crucigramix.crt'
$key = Join-Path $certs 'crucigramix.key'
$enc = New-Object System.Text.UTF8Encoding($false)
if ($Pfx) {
    # Certificado propio en .pfx: se extraen el certificado (con su cadena) y la clave.
    $password = "$Pfx.password"
    if (-not ((Test-Path $Pfx) -and (Test-Path $password))) { throw "No están $Pfx y $password." }
    $pfxPath = (Resolve-Path $Pfx).Path
    $pass = "file:$((Resolve-Path $password).Path)"
    $leaf = & $openssl pkcs12 -in $pfxPath -passin $pass -clcerts -nokeys
    $chain = & $openssl pkcs12 -in $pfxPath -passin $pass -cacerts -nokeys
    $pem = & $openssl pkcs12 -in $pfxPath -passin $pass -nocerts -nodes
    if ($LASTEXITCODE -ne 0) { throw 'No se ha podido leer el certificado.' }
    # Solo los bloques PEM, sin las líneas «Bag Attributes» que añade openssl.
    $solo = { param($t) [regex]::Matches(($t -join "`n"), '-----BEGIN [^-]+-----[\s\S]+?-----END [^-]+-----') | ForEach-Object { $_.Value } }
    [IO.File]::WriteAllText($crt, ((@(& $solo $leaf) + @(& $solo $chain)) -join "`n") + "`n", $enc)
    [IO.File]::WriteAllText($key, ((& $solo $pem) -join "`n") + "`n", $enc)
} else {
    # Autofirmado. Se guarda en certs/ (fuera de git) y se reutiliza, para que los dispositivos que
    # ya lo aceptaron no vean uno nuevo en cada publicación; se rehace si cambian los nombres.
    $propio = Join-Path $root 'certs'
    $nombresTxt = Join-Path $propio 'nombres.txt'
    $todos = @('localhost', '127.0.0.1') + $Nombres | Where-Object { $_ } | Select-Object -Unique
    $lista = $todos -join ','
    if (-not (Test-Path $nombresTxt) -or (Get-Content $nombresTxt -Raw).Trim() -ne $lista) {
        New-Item -ItemType Directory -Force $propio | Out-Null
        $san = ($todos | ForEach-Object { if ($_ -match '^[\d.]+$|:') { "IP:$_" } else { "DNS:$_" } }) -join ','
        $ErrorActionPreference = 'Continue'
        & $openssl req -x509 -newkey rsa:2048 -nodes -days 825 -subj '/CN=CruciGramix' -addext "subjectAltName=$san" `
            -keyout (Join-Path $propio 'crucigramix.key') -out (Join-Path $propio 'crucigramix.crt') 2>&1 | Out-Null
        $ErrorActionPreference = 'Stop'
        if ($LASTEXITCODE -ne 0) { throw 'No se ha podido crear el certificado autofirmado.' }
        [IO.File]::WriteAllText($nombresTxt, $lista, $enc)
        Write-Host "Certificado autofirmado nuevo para: $lista"
    }
    Copy-Item (Join-Path $propio 'crucigramix.crt'), (Join-Path $propio 'crucigramix.key') $certs
}
$hasta = & $openssl x509 -in $crt -noout -enddate
Write-Host "Certificado listo ($hasta)."
Write-Host "Listo en $out"

# 4. Copiar al destino. web/ se replica tal cual (/MIR): la colección se genera en este equipo.
if ($Deploy) {
    if (-not (Test-Path $Deploy)) { throw "No se llega a $Deploy" }
    $confAntes = Join-Path $Deploy 'nginx.conf'
    $primera = -not (Test-Path (Join-Path $Deploy 'compose.yaml'))
    $reiniciar = (Test-Path $confAntes) -and ((Get-FileHash $confAntes).Hash -ne (Get-FileHash (Join-Path $out 'nginx.conf')).Hash)
    $apiAntes = Join-Path $Deploy 'api/servidor.mjs'
    if (-not (Test-Path $apiAntes) -or (Get-FileHash $apiAntes).Hash -ne (Get-FileHash (Join-Path $out 'api/servidor.mjs')).Hash) { $reiniciar = $true }
    $composeAntes = Join-Path $Deploy 'compose.yaml'
    if ((Test-Path $composeAntes) -and (Get-FileHash $composeAntes).Hash -ne (Get-FileHash (Join-Path $out 'compose.yaml')).Hash) { $reiniciar = $true }
    $certAntes = Join-Path $Deploy 'certs/crucigramix.crt'
    if ((Test-Path $certAntes) -and ((Get-FileHash $certAntes).Hash -ne (Get-FileHash $crt).Hash)) { $reiniciar = $true }
    robocopy (Join-Path $out 'web') (Join-Path $Deploy 'web') /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw 'La copia de la app ha fallado.' }
    robocopy $certs (Join-Path $Deploy 'certs') /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw 'La copia del certificado ha fallado.' }
    # api/ es el código del servicio; estado/ (los resueltos compartidos) no se toca nunca, pero
    # tiene que existir: Container Manager de Synology no crea las carpetas de los volúmenes.
    $estado = Join-Path $Deploy 'estado'
    if (-not (Test-Path $estado)) { New-Item -ItemType Directory $estado | Out-Null }
    robocopy (Join-Path $out 'api') (Join-Path $Deploy 'api') /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw 'La copia del servicio ha fallado.' }
    Copy-Item (Join-Path $out 'compose.yaml'), (Join-Path $out 'nginx.conf') $Deploy -Force
    if ($primera) { Write-Host "Copiado a $Deploy. Falta crear el proyecto de Docker (ver docs/despliegue-docker.md)." }
    elseif ($reiniciar) { Write-Host "Copiado a $Deploy. Han cambiado nginx.conf, el certificado, compose.yaml o el servicio: vuelve a desplegar el proyecto (docker compose up -d) o reinicia los contenedores." }
    else { Write-Host "Copiado a $Deploy. No hace falta reiniciar: nginx sirve ya la versión nueva." }
}
# robocopy deja códigos de 1 a 7 cuando copia bien; que el guion acabe en 0.
exit 0
