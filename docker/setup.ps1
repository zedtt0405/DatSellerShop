$ErrorActionPreference = 'Stop'
$path = Join-Path $PSScriptRoot '.env'
if (Test-Path -LiteralPath $path) {
    Write-Host 'Keeping existing docker/.env'
    return
}
function New-ShopSecret {
    $bytes = New-Object byte[] 48
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($bytes)
}
$lines = foreach ($line in Get-Content -LiteralPath (Join-Path $PSScriptRoot '.env.example')) {
    if ($line -match '^SHOP_(DB_PASSWORD|ROOT_PASSWORD|JWT_SECRET)=$') {
        $line + (New-ShopSecret)
    } else { $line }
}
New-Item -ItemType File -Path $path -Value ($lines -join [Environment]::NewLine) | Out-Null
Write-Host 'Created docker/.env. Keep it private and retain it with your local database.'
