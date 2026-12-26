# Uji manual Langkah 6 - tayang di GitHub Pages (PowerShell 5.1+)
# Tanpa pilihan: menjalankan tes dan meniru pembuatan situs di GitHub. Tidak mengirim apa pun.
# -Tayang: memeriksa blog yang sudah tayang. Hanya membaca alamat publiknya.
param([switch]$Tayang)

$ErrorActionPreference = 'Stop'
$Project = 'D:\blog'                            # folder proyek
$Site = 'https://postfoxes.github.io/blog/'     # alamat blog

Set-Location -LiteralPath $Project
$results = [ordered]@{}
function Add-Result($name, $ok) { $script:results[$name] = if ($ok) { 'LULUS' } else { 'GAGAL' } }
function Get-Status($url) {
  try { return [int](Invoke-WebRequest -Uri $url -UseBasicParsing).StatusCode }
  catch { if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode } return 0 }
}

if ($Tayang) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Write-Host "`n== Memeriksa $Site ==" -ForegroundColor Cyan
  Add-Result 'Halaman depan' ((Get-Status $Site) -eq 200)
  Add-Result 'Gaya halaman' ((Get-Status ($Site + 'style.css')) -eq 200)
  Add-Result 'Halaman Kelola' ((Get-Status ($Site + 'kelola/')) -eq 200)
  Add-Result 'Alamat salah 404' ((Get-Status ($Site + 'tidak-ada/')) -eq 404)
  $build = try { Invoke-RestMethod -Uri ($Site + 'build.json') } catch { $null }
  if ($build) { Write-Host "Data yang tayang: commit $($build.commit)" }
  Add-Result 'build.json' ($build -and $build.commit)
} else {
  Write-Host "`n== 1. Tes otomatis ==" -ForegroundColor Cyan
  npm test
  Add-Result 'Tes otomatis' ($LASTEXITCODE -eq 0)

  Write-Host "`n== 2. Membuat situs dari data awal repo blog ==" -ForegroundColor Cyan
  node src/build/cli.mjs templates/blog dist $Site
  Add-Result 'Data awal' ($LASTEXITCODE -eq 0)

  Write-Host "`n== 3. Data rusak harus menghentikan penerbitan ==" -ForegroundColor Cyan
  # Lewat cmd supaya PowerShell 5.1 tidak menganggap daftar alasan sebagai galat skrip.
  cmd /c "node src/build/cli.mjs tests/fixtures/rusak dist $Site 2>&1"
  Add-Result 'Rusak berhenti' ($LASTEXITCODE -eq 1)

  Write-Host "`n== 4. Pemeriksaan keamanan ==" -ForegroundColor Cyan
  npm run check
  Add-Result 'Keamanan' ($LASTEXITCODE -eq 0)
}

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-17} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }
exit 0
