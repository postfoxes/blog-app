Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 1: Fondasi

## Tujuan

Kerangka yang dipakai semua langkah berikutnya: repo git, pembuat halaman, server lokal, tes, dan pemeriksaan keamanan. Belum ada fitur blog.

## Susunan folder

| Folder | Isi |
|---|---|
| `src/shared/` | Kode yang dipakai pembuat halaman dan app Kelola |
| `src/build/` | Pembuat halaman: membaca folder data, menghasilkan HTML |
| `src/public/` | Gaya dan huruf halaman publik |
| `src/kelola/` | App pengelola |
| `contoh/` | Data contoh dengan susunan yang sama seperti repo `blog` |
| `tests/`, `scripts/` | Tes, server lokal, pemeriksaan keamanan, skrip uji manual |
| `dist/` | Hasil, tidak masuk git |

App ditulis dengan JavaScript biasa tanpa dependensi. Dependensi baru masuk di langkah 7 untuk editor.

## Cara kerja

- `render()` membuat seluruh situs di memori. Bila data rusak, prosesnya berhenti sebelum ada berkas yang ditulis.
- `npm run build` menulis hasilnya ke `dist/`. Program ini tidak pernah menghapus folder. Folder yang sudah berisi berkas lain ditolak; `dist/` dikenali dari berkas penanda `.blog-dist.json`, dan hanya berkas yang tercatat di sana yang dibuang bila sudah tidak dipakai.
- `npm run dev` menyajikan situs dari memori di `http://127.0.0.1:5180/blog/`. Alamat memakai `/blog/` supaya sama dengan GitHub Pages. Server hanya bisa dibuka dari komputer sendiri, dan memulai ulang saat `src/` atau `contoh/` berubah.
- `npm run check` menjalankan pemeriksaan keamanan.

## Yang diperiksa `npm run check`

| Aturan | Berlaku untuk |
|---|---|
| Tidak ada `innerHTML`, `eval`, dan sejenisnya | `src/` |
| Tidak menyebut kunci `cs.*`; tidak mengosongkan penyimpanan; tidak mendaftar database milik app lain | `src/` |
| `localStorage`, `sessionStorage`, dan `indexedDB` hanya boleh dipakai di `src/kelola/storage.js` | `src/` |
| Tidak ada skrip, gaya, atau modul dari situs lain | `src/` dan `dist/` |
| Tidak ada token GitHub atau TMDB | Seluruh isi repo |
| Halaman publik tanpa skrip dan memakai CSP `default-src 'none'` | `dist/` selain `kelola/` |

Pemeriksaan ini mencari pola teks, jadi berguna untuk mencegah kelalaian, bukan jaminan mutlak.

## Di luar langkah ini

Validasi data (langkah 2), halaman review (langkah 3), repo di GitHub dan penayangan (langkah 6).

## Cara menguji

Skrip: `scripts/manual-test/step-01.ps1`. Hasil yang diharapkan: semua baris LULUS, lalu browser menampilkan halaman depan kosong. Halaman Kelola ada di `/blog/kelola/`.
