# Uji manual Langkah 1 - fondasi (PowerShell 5.1+)
# Menjalankan tes dan pemeriksaan keamanan, membuat situs contoh di dist, lalu menyalakan server lokal.
# Tidak mengubah apa pun di luar folder proyek. Pakai -TanpaServer untuk berhenti setelah ringkasan.
param([switch]$TanpaServer)

$ErrorActionPreference = 'Stop'
$Project = 'D:\blog'   # folder proyek
$Port = 5180           # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}
function Add-Result($name, $ok) { $script:results[$name] = if ($ok) { 'LULUS' } else { 'GAGAL' } }

Write-Host "`n== 1. Versi Node ==" -ForegroundColor Cyan
$node = node --version
Write-Host $node
Add-Result 'Node 22+' ([int]($node.TrimStart('v').Split('.')[0]) -ge 22)

Write-Host "`n== 2. Tes otomatis (termasuk server lokal) ==" -ForegroundColor Cyan
npm test
Add-Result 'Tes otomatis' ($LASTEXITCODE -eq 0)

Write-Host "`n== 3. Membuat situs contoh ==" -ForegroundColor Cyan
npm run build
Add-Result 'Membuat situs' ($LASTEXITCODE -eq 0)

Write-Host "`n== 4. Pemeriksaan keamanan ==" -ForegroundColor Cyan
npm run check
Add-Result 'Keamanan' ($LASTEXITCODE -eq 0)

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-16} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }
if ($TanpaServer) { exit 0 }

Write-Host "`n== 5. Server lokal ==" -ForegroundColor Cyan
Write-Host "Membuka http://127.0.0.1:$Port/blog/ . Halaman Kelola: http://127.0.0.1:$Port/blog/kelola/" -ForegroundColor Yellow
Write-Host "Bila browser terbuka lebih dulu daripada server, muat ulang halamannya. Ctrl+C untuk berhenti." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/blog/"
node scripts/dev-server.mjs $Port
