# Uji manual Langkah 10 - halaman Kelola dan tampilan (PowerShell 5.1+)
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

Write-Host "`n== 4. Gambar di browser ==" -ForegroundColor Cyan
# Memakai Edge atau Chrome tanpa jendela, dengan profil sementara yang kosong. Browser Anda tidak tersentuh.
npm run test:browser
Add-Result 'Gambar dan GIF' ($LASTEXITCODE -eq 0)

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-16} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }
if ($TanpaServer) { exit 0 }

Write-Host "`n== 5. Server lokal ==" -ForegroundColor Cyan
Write-Host "Membuka http://127.0.0.1:$Port/blog/kelola/ . Ikuti langkah di docs/implementation/step-10-tampilan.md." -ForegroundColor Yellow
Write-Host "PERHATIAN: tombol Terbitkan dan Tarik di server lokal ini juga mengirim ke blog publik yang sebenarnya." -ForegroundColor Red
Write-Host "Bila browser terbuka lebih dulu daripada server, muat ulang halamannya. Ctrl+C untuk berhenti." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/blog/kelola/"
node scripts/dev-server.mjs $Port
