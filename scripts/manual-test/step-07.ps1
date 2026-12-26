# Uji manual Langkah 7 - editor dan draf di perangkat (PowerShell 5.1+)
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

Write-Host "`n== 4. Draf di repo ==" -ForegroundColor Cyan
# Berkas ekspor draf tidak boleh tercatat di git, dan harus diabaikan bila tersimpan di folder proyek.
$tracked = @(git ls-files -- '*.draf.json' 'draf/*' 'blog-draf*')
$tracked | ForEach-Object { Write-Host "Tercatat di git: $_" }
git check-ignore -q 'draf-blog-2026-01-01.draf.json'
$ignored = $LASTEXITCODE -eq 0
Add-Result 'Draf di luar git' ($ignored -and $tracked.Count -eq 0)

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-16} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }
if ($TanpaServer) { exit 0 }

Write-Host "`n== 5. Server lokal ==" -ForegroundColor Cyan
Write-Host "Membuka http://127.0.0.1:$Port/blog/kelola/ . Ikuti langkah di docs/implementation/step-07-editor-draf.md." -ForegroundColor Yellow
Write-Host "Bila browser terbuka lebih dulu daripada server, muat ulang halamannya. Ctrl+C untuk berhenti." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/blog/kelola/"
node scripts/dev-server.mjs $Port
