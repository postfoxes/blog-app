# Log langkah 2: Data dan validasi

Dikonfirmasi user: 2026-12-26. Commit: `6400267`, `5e76344`.

## Dikerjakan

Pemeriksa untuk semua jenis data, pembaca folder data, data contoh, data rusak, `npm run data`, dan skrip uji `scripts/manual-test/step-02.ps1`. 86 tes.

## Perubahan keputusan

- **Menarik review dan List dari app Kelola** (permintaan user). Tautan "Ubah di Cinescope" dihapus. Penarikan dicatat di `hidden` pada `blog/site.json`, supaya berkas `cinescope/` tetap hanya ditulis Cinescope. Dicatat di rencana dan kontrak data.
- **Tautan dalam blog** berbentuk `r/<slug>/` dan sejenisnya, supaya tidak bergantung pada alamat situs.
- **Semua kolom wajib ada** di berkas Cinescope, supaya kesalahan di sisi Cinescope langsung terlihat.
