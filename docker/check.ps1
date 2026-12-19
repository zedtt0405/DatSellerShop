$ErrorActionPreference = 'Stop'
$base = 'http://127.0.0.1:3000'
$page = Invoke-WebRequest "$base/shop" -UseBasicParsing -TimeoutSec 15
if ($page.Content -notmatch 'id="root"') { throw 'Invalid React page' }
$products = Invoke-RestMethod "$base/api/products?page=0&size=5" -TimeoutSec 20
if ($null -eq $products.totalElements) { throw 'Invalid catalog response' }
$ai = Invoke-RestMethod "$base/ai-api/health" -TimeoutSec 15
if ($ai.status -ne 'ok') { throw 'AI service unavailable' }
Write-Host "Shop OK. Products: $($products.totalElements). AI service OK. Open http://localhost:3000/shop"
