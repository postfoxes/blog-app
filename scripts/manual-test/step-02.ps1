# Uji manual Langkah 2 - data dan validasi (PowerShell 5.1+)
# Memeriksa data contoh (harus diterima) dan data rusak (harus ditolak).
# Tidak mengubah apa pun di luar folder proyek, selain folder sementara milik tes yang dibuang lagi.

$ErrorActionPreference = 'Stop'
$Project = 'D:\blog'   # folder proyek

Set-Location -LiteralPath $Project
$results = [ordered]@{}
function Add-Result($name, $ok) { $script:results[$name] = if ($ok) { 'LULUS' } else { 'GAGAL' } }

Write-Host "`n== 1. Tes otomatis ==" -ForegroundColor Cyan
npm test
Add-Result 'Tes otomatis' ($LASTEXITCODE -eq 0)

Write-Host "`n== 2. Data contoh: harus DITERIMA ==" -ForegroundColor Cyan
node scripts/check-data.mjs contoh
Add-Result 'Contoh diterima' ($LASTEXITCODE -eq 0)

Write-Host "`n== 3. Data rusak: harus DITOLAK dengan daftar alasan ==" -ForegroundColor Cyan
# Lewat cmd supaya PowerShell 5.1 tidak menganggap daftar alasan sebagai galat skrip.
cmd /c "node scripts/check-data.mjs tests/fixtures/rusak 2>&1"
Add-Result 'Rusak ditolak' ($LASTEXITCODE -eq 1)

Write-Host "`n== 4. Situs contoh dan keamanan ==" -ForegroundColor Cyan
npm run build
Add-Result 'Membuat situs' ($LASTEXITCODE -eq 0)
npm run check
Add-Result 'Keamanan' ($LASTEXITCODE -eq 0)

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-16} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }
exit 0
