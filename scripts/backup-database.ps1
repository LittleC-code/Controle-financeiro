param(
  [string]$OutputDirectory = (Join-Path $PSScriptRoot '..\backups'),
  [string]$DatabaseUrl = $env:DATABASE_URL
)

$ErrorActionPreference = 'Stop'
if (-not $DatabaseUrl) { throw 'DATABASE_URL não foi definida.' }
if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) { throw 'pg_dump não está disponível no PATH.' }

$databaseUri = [System.UriBuilder]$DatabaseUrl
$databaseUri.Query = (($databaseUri.Query.TrimStart('?') -split '&') |
  Where-Object { $_ -and -not $_.StartsWith('schema=', [System.StringComparison]::OrdinalIgnoreCase) }) -join '&'
$postgresClientUrl = $databaseUri.Uri.AbsoluteUri

$resolvedRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$resolvedOutput = [System.IO.Path]::GetFullPath($OutputDirectory)
if (-not $resolvedOutput.StartsWith($resolvedRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw 'O diretório de backup deve permanecer dentro do projeto.'
}

New-Item -ItemType Directory -Force -Path $resolvedOutput | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupPath = Join-Path $resolvedOutput "database-$timestamp.dump"
$checksumPath = "$backupPath.sha256"

pg_dump --dbname=$postgresClientUrl --format=custom --file=$backupPath
if ($LASTEXITCODE -ne 0) { throw 'Falha ao executar pg_dump.' }

$hash = (Get-FileHash -LiteralPath $backupPath -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath $checksumPath -Value "$hash  $([System.IO.Path]::GetFileName($backupPath))" -Encoding utf8NoBOM
Write-Output "Backup criado: $backupPath"
Write-Output "SHA-256: $hash"
