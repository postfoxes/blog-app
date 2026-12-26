Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 5: Halaman depan dan arsip

## Tujuan

Halaman depan sesuai contoh tampilan yang disetujui, menu, dan arsip `/blog/t/`, `/blog/r/`, `/blog/l/`.

## Halaman depan

- Nama blog dan perkenalan di bidang warna, lalu Tulisan, Review, dan List.
- Paling banyak 4 tulisan (di luar sematan), 12 review, dan 4 List terbaru. Bila ada yang tidak muat, muncul tautan "Semua …" ke arsip.
- Tulisan yang disematkan mendapat kartu lebar dengan sampulnya. Review dan List yang disematkan pindah ke urutan pertama di bagiannya dan diberi tanda "Disematkan".
- Sematan yang tujuannya sudah tidak ada dilewati.
- Kartu tulisan memakai subjudul sebagai cuplikan, atau awal isi bila tidak ada subjudul.

## Menu dan arsip

- Menu ada di semua halaman. Jenis yang masih kosong tidak muncul di menu dan tidak punya arsip.
- Arsip memuat semua isi satu jenis dalam satu halaman, dari yang terbaru. Sampul dimuat saat hampir terlihat.
- Nama blog yang panjang membuat menu turun ke baris kedua.

## Spoiler

Isi spoiler tidak pernah masuk halaman depan, arsip, atau deskripsi tautan. Kartunya hanya memuat "Ada spoiler" atau "Tulisan ini berisi spoiler." Subjudul tulisan spoiler juga tidak dipakai sebagai cuplikan. Tes dan skrip uji mencari teks penanda di seluruh hasil.

## Penulis

`author` dari `blog/site.json` tampil di kaki halaman: "Ditulis oleh …". Bila kosong, barisnya hilang.

## Cara menguji

`scripts/manual-test/step-05.ps1` menjalankan tes, mencari kebocoran spoiler, lalu membuka server lokal. Data contoh bertambah satu tulisan (sekarang 3).
