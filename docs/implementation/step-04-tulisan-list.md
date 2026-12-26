Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 4: Halaman tulisan dan List

## Tujuan

Halaman `/blog/t/<slug>/` dan `/blog/l/<slug>/`, sesuai contoh tampilan yang disetujui.

## Tulisan

- Judul, subjudul, tanggal, dan lama baca (200 kata per menit, paling sedikit 1 menit).
- Tanggal memakai waktu Indonesia Barat. "Diperbarui" muncul hanya bila harinya berbeda dari hari terbit.
- Sampul sendiri tampil lebar 16:9. Sampul dari AniList atau TMDB tampil sebagai poster kecil, karena gambarnya kecil dan berdiri.
- Gambar mendatar mengisi kolom. Gambar berdiri dibatasi setinggi 85% layar, dan gambar kecil tidak dibesarkan.
- GIF diganti bingkai diam bila pembaca mengaktifkan "kurangi gerakan".
- "Dibahas di tulisan ini" membuka review bila ada, atau AniList/TMDB bila tidak ada.
- Tulisan spoiler tertutup seperti review. Judul, subjudul, sampul, dan daftar judul yang dibahas tetap terlihat.

## List

- Nomor besar hanya di List berperingkat. List biasa memakai sampul lebih kecil tanpa nomor.
- Rating hanya tampil bila dipilih saat menerbitkan dari Cinescope.
- Judul yang punya review membuka review itu. Judul lain tidak berupa tautan, dan tidak ada tanda bahwa judul itu pernah diberi rating.

## Menarik isi

Tautan ke review, tulisan, atau List yang sudah ditarik menjadi teks biasa, supaya tidak ada tautan rusak.

## Sementara

Halaman depan masih berupa daftar judul, sekarang dibagi menjadi Tulisan, Review, dan List. Bentuk aslinya dibuat di langkah 5.

Data contoh bertambah satu gambar berdiri (sekarang 4 gambar).

## Cara menguji

`scripts/manual-test/step-04.ps1` menjalankan tes, lalu membuka server lokal.
