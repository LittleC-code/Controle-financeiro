param(
  [Parameter(Mandatory = $true)][string]$BackupPath,
  [string]$DatabaseUrl = $env:DATABASE_URL,
  [switch]$ConfirmRestore
)

$ErrorActionPreference = 'Stop'
if (-not $ConfirmRestore) { throw 'Use -ConfirmRestore para confirmar a substituição do banco de destino.' }
if (-not $DatabaseUrl) { throw 'DATABASE_URL não foi definida.' }
if (-not (Test-Path -LiteralPath $BackupPath -PathType Leaf)) { throw 'Arquivo de backup não encontrado.' }
if (-not (Get-Command pg_restore -ErrorAction SilentlyContinue)) { throw 'pg_restore não está disponível no PATH.' }

$databaseUri = [System.UriBuilder]$DatabaseUrl
$databaseUri.Query = (($databaseUri.Query.TrimStart('?') -split '&') |
  Where-Object { $_ -and -not $_.StartsWith('schema=', [System.StringComparison]::OrdinalIgnoreCase) }) -join '&'
$postgresClientUrl = $databaseUri.Uri.AbsoluteUri

$resolvedRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\backups'))
$resolvedBackup = [System.IO.Path]::GetFullPath($BackupPath)
if (-not $resolvedBackup.StartsWith($resolvedRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw 'Somente backups armazenados no diretório backups/ podem ser restaurados.'
}

$checksumPath = "$resolvedBackup.sha256"
if (-not (Test-Path -LiteralPath $checksumPath)) { throw 'Checksum do backup não encontrado.' }
$expected = ((Get-Content -LiteralPath $checksumPath -Raw).Trim() -split '\s+')[0]
$actual = (Get-FileHash -LiteralPath $resolvedBackup -Algorithm SHA256).Hash.ToLowerInvariant()
if ($expected -ne $actual) { throw 'Checksum inválido. A restauração foi interrompida.' }

pg_restore --dbname=$postgresClientUrl --clean --if-exists --single-transaction $resolvedBackup
if ($LASTEXITCODE -ne 0) { throw 'Falha na restauração; a transação foi revertida.' }
Write-Output 'Restauração concluída e checksum validado.'
