<#
.SYNOPSIS
  Creates the local PostgreSQL role and databases for SmartMarket AI and writes DB URLs to .env.

.DESCRIPTION
  - Creates role `smartmarket` (LOGIN, CREATEDB for Prisma shadow databases; not a superuser).
  - Creates databases `smartmarket_dev` and `smartmarket_test` owned by that role.
  - Generates a random password for the role on first run and stores it only in .env.
  - Idempotent: re-running keeps the existing password from .env.
  - Secrets are passed to psql via stdin, never via command-line arguments, and are never printed.

.PARAMETER SuperUserPasswordFile
  File holding the `postgres` superuser password. If missing, the password is prompted securely.
#>
param(
  [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe',
  [string]$SuperUserPasswordFile = (Join-Path $env:USERPROFILE '.smartmarket\pg-superuser.txt'),
  [string]$DbHost = 'localhost',
  [int]$Port = 5432,
  [string]$AppRole = 'smartmarket',
  [string]$DevDb = 'smartmarket_dev',
  [string]$TestDb = 'smartmarket_test'
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $projectRoot '.env'

if (-not (Test-Path $PsqlPath)) { throw "psql bulunamadi: $PsqlPath (-PsqlPath ile belirtin)" }

if (Test-Path $SuperUserPasswordFile) {
  $superPw = (Get-Content $SuperUserPasswordFile -Raw).Trim()
} else {
  $secure = Read-Host -AsSecureString "postgres kullanicisinin parolasi"
  $superPw = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
}

function New-RandomSecret([int]$length = 32) {
  $chars = [char[]]'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  $bytes = New-Object byte[] $length
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

# Reuse the app password if .env already has one, so re-runs don't break existing connections.
$appPw = $null
if (Test-Path $envFile) {
  $line = Select-String -Path $envFile -Pattern '^DATABASE_URL="postgresql://[^:]+:([^@]+)@' | Select-Object -First 1
  if ($line) { $appPw = $line.Matches[0].Groups[1].Value }
}
if (-not $appPw) { $appPw = New-RandomSecret }

function Invoke-Psql([string]$database, [string]$sql) {
  $env:PGPASSWORD = $superPw
  try {
    $sql | & $PsqlPath -h $DbHost -p $Port -U postgres -d $database -v ON_ERROR_STOP=1 -q -At
    if ($LASTEXITCODE -ne 0) { throw "psql hata kodu: $LASTEXITCODE" }
  } finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  }
}

Write-Host "Rol olusturuluyor/guncelleniyor: $AppRole"
Invoke-Psql 'postgres' @"
DO `$`$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$AppRole') THEN
    CREATE ROLE $AppRole LOGIN CREATEDB PASSWORD '$appPw';
  ELSE
    ALTER ROLE $AppRole LOGIN CREATEDB PASSWORD '$appPw';
  END IF;
END
`$`$;
"@

foreach ($db in @($DevDb, $TestDb)) {
  $exists = Invoke-Psql 'postgres' "SELECT 1 FROM pg_database WHERE datname = '$db';"
  if ($exists -ne '1') {
    Write-Host "Veritabani olusturuluyor: $db"
    Invoke-Psql 'postgres' "CREATE DATABASE $db OWNER $AppRole ENCODING 'UTF8' TEMPLATE template0;"
  } else {
    Write-Host "Veritabani zaten var: $db"
  }
}

# Write/replace only the DB URL lines in .env, keep everything else.
$devUrl = "postgresql://${AppRole}:${appPw}@${DbHost}:${Port}/${DevDb}?schema=public"
$testUrl = "postgresql://${AppRole}:${appPw}@${DbHost}:${Port}/${TestDb}?schema=public"
$lines = @()
if (Test-Path $envFile) {
  $lines = Get-Content $envFile | Where-Object { $_ -notmatch '^(DATABASE_URL|TEST_DATABASE_URL)=' }
}
$lines = @("DATABASE_URL=`"$devUrl`"", "TEST_DATABASE_URL=`"$testUrl`"") + $lines
[System.IO.File]::WriteAllLines($envFile, $lines, (New-Object System.Text.UTF8Encoding $false))

Write-Host "Tamamlandi. Baglanti adresleri .env dosyasina yazildi (parola gosterilmez)."
