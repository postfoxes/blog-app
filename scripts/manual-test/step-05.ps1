# Uji manual Langkah 5 - halaman depan dan arsip (PowerShell 5.1+)
# Menjalankan tes dan pemeriksaan keamanan, membuat situs contoh di dist, lalu menyalakan server lokal.
# Tidak mengubah apa pun di luar folder proyek. Pakai -TanpaServer untuk berhenti setelah ringkasan.
param([switch]$TanpaServer)

$ErrorActionPreference = 'Stop'
$Project = 'D:\blog'   # folder proyek
$Port = 5180           # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}
function Add-Result($name, $ok) { $script:results[$name] = if ($ok) { 'LULUS' } else { 'GAGAL' } }

Write-Host "`n== 1. Tes otomatis ==" -ForegroundColor Cyan
npm test
Add-Result 'Tes otomatis' ($LASTEXITCODE -eq 0)

Write-Host "`n== 2. Membuat situs contoh ==" -ForegroundColor Cyan
npm run build
Add-Result 'Membuat situs' ($LASTEXITCODE -eq 0)

Write-Host "`n== 3. Pemeriksaan keamanan ==" -ForegroundColor Cyan
npm run check
Add-Result 'Keamanan' ($LASTEXITCODE -eq 0)

Write-Host "`n== 4. Kebocoran spoiler ==" -ForegroundColor Cyan
# Teks penanda di data contoh hanya boleh ada di dua halaman spoiler itu sendiri.
$allowed = @('r\sousou-no-frieren-00000002\index.html', 't\akhir-yang-tidak-kuduga\index.html')
$dist = (Resolve-Path -LiteralPath 'dist').Path
$found = @(Get-ChildItem -LiteralPath $dist -Recurse -File -Include *.html, *.js, *.json, *.css |
  Select-String -SimpleMatch 'CONTOH-SPOILER' -List | ForEach-Object { $_.Path.Substring($dist.Length + 1) } | Sort-Object)
$found | ForEach-Object { Write-Host $_ }
Add-Result 'Spoiler tertutup' (($found -join '|') -eq ($allowed -join '|'))

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-16} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }
if ($TanpaServer) { exit 0 }

Write-Host "`n== 5. Server lokal ==" -ForegroundColor Cyan
Write-Host "Membuka http://127.0.0.1:$Port/blog/ . Coba juga menu di kanan atas." -ForegroundColor Yellow
Write-Host "Bila browser terbuka lebih dulu daripada server, muat ulang halamannya. Ctrl+C untuk berhenti." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/blog/"
node scripts/dev-server.mjs $Port
