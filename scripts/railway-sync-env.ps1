# Sync local .env to Railway getpower-api (excludes DATABASE_URL, WEBHOOK_CALLBACK_URL, PORT)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

$skip = @("DATABASE_URL", "WEBHOOK_CALLBACK_URL", "PORT")
$envFile = Join-Path $PWD ".env"
if (-not (Test-Path $envFile)) {
  Write-Error ".env not found"
}

Get-Content $envFile | ForEach-Object {
  $line = $_.Trim()
  if (-not $line -or $line.StartsWith("#")) { return }
  $eq = $line.IndexOf("=")
  if ($eq -lt 1) { return }
  $key = $line.Substring(0, $eq).Trim()
  $value = $line.Substring($eq + 1).Trim()
  if ($skip -contains $key) { return }
  if ([string]::IsNullOrWhiteSpace($value)) { return }
  Write-Host "Setting $key"
  railway variable set "${key}=${value}" --skip-deploys --service getpower-api 2>&1 | Out-Null
}

Write-Host "Setting DATABASE_URL reference to Postgres"
railway variable set 'DATABASE_URL=${{Postgres.DATABASE_URL}}' --skip-deploys --service getpower-api 2>&1 | Out-Null
Write-Host "Done."
