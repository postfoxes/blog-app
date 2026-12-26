Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 2: Data dan validasi

## Tujuan

Semua data dari repo `blog` diperiksa sebelum dipakai. Pemeriksa yang sama dipakai pembuat halaman, dan nanti app Kelola sebelum menulis.

## Berkas

| Berkas | Isi |
|---|---|
| `src/shared/data/check.js` | Pemeriksa dasar: teks, angka, tanggal, alamat, daftar |
| `src/shared/data/reviews.js` | `cinescope/reviews.json` |
| `src/shared/data/lists.js` | `cinescope/lists.json` |
| `src/shared/data/site.js` | `blog/site.json` |
| `src/shared/data/post.js` | `blog/posts/<slug>.json` |
| `src/shared/data/media.js` | Jenis dan ukuran gambar, diperiksa dari isinya |
| `src/shared/data/load.js` | Membaca semuanya dan memeriksa hubungan antarberkas |
| `src/build/disk.mjs` | Membaca dari folder, menolak tautan (symlink) |
| `scripts/check-data.mjs` | `npm run data`: memeriksa satu folder data dan menampilkan hasilnya |

## Aturan

- Kolom yang dikenal disalin satu per satu ke objek baru. Kolom lain diabaikan dan tidak pernah sampai ke halaman.
- Kesalahan apa pun menggagalkan seluruh proses, jadi situs lama tetap tayang. Semua kesalahan dilaporkan sekaligus, dengan letak dan alasan, tanpa menampilkan isi datanya.
- `blog/site.json` wajib ada. Berkas Cinescope dan tulisan boleh belum ada.
- Versi yang lebih baru dari yang dikenal ditolak.

Yang hanya menjadi peringatan: sematan ke isi yang sudah ditarik, tautan dalam blog yang tujuannya tidak ada, dan berkas yang tidak dipakai.

## Tambahan pada rancangan

- Tautan di tulisan boleh `https://…`, atau tautan dalam blog berbentuk `r/<slug>/`, `t/<slug>/`, dan `l/<slug>/`. Dengan bentuk ini, tautan tetap benar bila alamat situs berubah.
- Nama berkas gambar adalah 32 karakter pertama SHA-256 dari isinya, dan kecocokannya diperiksa. Gambar biasa paling besar 5 MB, GIF 8 MB.
- Symlink ditolak. Token yang bocor bisa membuat symlink di repo data untuk menarik berkas lain dari mesin GitHub Actions ke situs publik.
- `blog/site.json` punya `hidden`: review dan List yang ditarik dari app Kelola (permintaan user, 2026-12-26).
- `kind` review harus cocok dengan awalan `titleId`.

## Cara menguji

`scripts/manual-test/step-02.ps1`. Hasil yang diharapkan: data contoh diterima, folder data rusak ditolak dengan daftar alasan, dan semua baris ringkasan LULUS.
