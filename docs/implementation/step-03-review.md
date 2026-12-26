Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 3: Halaman review

## Tujuan

Halaman `/blog/r/<slug>/` untuk setiap review yang tampil, sesuai contoh tampilan yang disetujui.

## Yang dibuat

| Bagian | Isi |
|---|---|
| Kepala halaman | Bidang warna berisi sampul, judul, judul Inggris, info judul, rating besar, dan tanda suka |
| Info tonton | Satu baris kecil di bawah kepala halaman: tanggal, status, tonton ulang, cara menonton |
| Isi | Satu kolom, huruf Literata |
| Spoiler | Tertutup dengan `<details>`, bisa dibuka tanpa JavaScript |
| Warna | Empat paket warna dari `blog/site.json`, mode terang dan gelap |
| Pratinjau tautan | Open Graph: judul, rating, cuplikan, dan sampul |

## Aturan

- Rating ditulis dengan koma dan selalu satu desimal: `8,5`, `10,0`.
- Tanpa rating, tempatnya hilang. Tanda suka pindah ke baris info tonton sebagai "Disukai".
- Tanpa sampul, tempatnya berisi huruf pertama judul.
- Tiga susunan kepala halaman: HP (di bawah 760 px), tablet (760 sampai 1079 px, judul di atas rating), dan desktop (rating, judul, sampul berjajar).
- Judul panjang, atau yang punya kata panjang, memakai ukuran yang lebih kecil supaya rating tetap terlihat di layar pertama HP.
- Pada review spoiler, cuplikan dan deskripsi diganti kalimat umum. Isinya juga ditandai `data-nosnippet`, supaya Google tidak menampilkannya di hasil pencarian.
- Status "selesai" tidak ditulis karena itu keadaan biasa.

## Alamat situs

Pratinjau tautan butuh alamat lengkap. Alamat diberikan saat membuat situs: `node src/build/cli.mjs <data> <hasil> https://postfoxes.github.io/blog/`. Tanpa alamat, tag yang membutuhkannya tidak ditulis.

## Sementara

Data contoh bertambah satu review (7 review) untuk menguji judul panjang dan rating `10,0`. Halaman depan hanya berisi daftar judul supaya halaman review bisa dibuka. Bentuk aslinya, menu, dan arsip dibuat di langkah 5.

## Cara menguji

`scripts/manual-test/step-03.ps1` menjalankan tes, lalu membuka server lokal. Bandingkan dengan contoh tampilan di lebar HP dan desktop.
