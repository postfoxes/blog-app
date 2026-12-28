Status: MENUNGGU KONFIRMASI

# Langkah 14: Kartu playlist

**Tujuan:** membagikan playlist di dalam tulisan, tanpa pemutar dan tanpa pelacak.

- Di Kelola: **+ Sisipkan**, lalu **Playlist**. Tautan dan nama wajib. Keterangan, gambar, dan daftar lagu opsional.
- Lagu ditulis satu per baris, paling banyak 300. Nomor di depan dibuang bila semua baris bernomor, karena blog memberi nomor sendiri.
- Nama layanan di tombol dibaca dari alamatnya (`serviceOf` di `src/shared/data/post.js`). Alamat lain memakai "Buka playlist".
- Gambar diolah di perangkat seperti gambar lain, dengan sisi terpanjang 480 px, dan disimpan di repo blog. Tidak ada gambar yang dimuat dari layanan musik.
- Daftar lebih dari 12 lagu tertutup sampai pembaca membukanya.
- Kartunya selalu gelap, dengan sampul besar, warna latar dari gambar yang dikaburkan, dan tombol bulat hijau. Tombolnya membuka layanan musik, tidak memutar lagu di blog.
- Lagu ditulis "Judul - Artis - 3:51" dan tampil sebagai tabel: nomor, judul dengan artis di bawahnya, dan durasi. Artis dan durasi opsional. Kolom durasi hilang bila tidak ada satu pun yang diisi. Bila ada beberapa tanda hubung, artis adalah bagian terakhir sebelum durasi.
- Tidak ada pemutar tertanam. CSP halaman publik tidak berubah.
- Isi playlist tidak diambil otomatis. Perubahan di layanan musik tidak ikut berubah di blog.

## Urutan tayang

Push app blog sebelum menerbitkan tulisan yang berisi playlist. Pembuat halaman versi lama menolak jenis blok ini. Perangkat lain yang memakai cadangan draf perlu memuat ulang Kelola.

## Uji

`npm test`, `npm run test:browser`, dan `npm run check`.
