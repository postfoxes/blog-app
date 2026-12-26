Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 8: Gambar dan GIF

## Tujuan

Tulisan bisa memakai sampul, gambar di tengah tulisan, dan GIF. Semua diolah dan disimpan di perangkat; belum ada yang dikirim ke GitHub.

## Cakupan

- Sampul: gambar sendiri, poster judul yang dibahas, atau poster dari pencarian.
- Sisipkan: **Gambar** (JPEG, PNG, WebP) dan **GIF** (maksimal 8 MB).
- Teks alternatif dan keterangan, yang bisa diubah lewat tombol **Ubah** di gambar.
- Gambar ikut dalam ekspor dan impor draf.

## Cara kerja

| Berkas | Isi |
|---|---|
| `src/kelola/images.js` | Memeriksa jenis berkas dari isinya, memperkecil sampai 1600 px, dan menyimpan ulang |
| `src/shared/data/gif.js` | Membuang komentar dan data XMP dari GIF tanpa mengubah gambar dan gerakannya |
| `src/kelola/storage.js` | Database `blogkelola` versi 2, dengan tempat baru `media` |
| `tests/browser/`, `scripts/test-browser.mjs` | Tes di Edge atau Chrome tanpa jendela (`npm run test:browser`) |

- Gambar digambar ulang di canvas, sehingga data lokasi dan kamera tidak ikut. Hasilnya WebP, atau JPEG dan PNG di Safari.
- Draf dan gambarnya disimpan dalam satu transaksi. Gambar yang tidak dipakai draf mana pun dihapus saat daftar draf dibuka.
- Berkas ekspor sekarang versi 2. Ekspor versi 1 dari langkah 7 masih bisa diimpor. Satu gambar yang hilang atau berubah membuat seluruh impor ditolak.

## Batasan

- WebP dan PNG yang bergerak menjadi gambar diam.
- Berkas asli lebih besar dari 40 MB ditolak.
- Tampilan di blog publik memakai halaman dari langkah 4; draf baru bisa terbit di langkah 9.

## Cara menguji

Jalankan `scripts/manual-test/step-08.ps1`. Setelah browser terbuka:

1. Buka atau buat draf, lalu tekan **Tambah sampul** dan pilih satu foto.
2. Tekan **Sisipkan**, pilih **Gambar**, pilih foto, isi teks alternatif, lalu tekan **Pasang**.
3. Tekan **Sisipkan**, pilih **GIF**, lalu pilih berkas GIF. GIF bergerak di editor.
4. Tekan **Ubah** di gambar, ganti keterangannya, lalu simpan.
5. Tutup browser dan buka lagi. Semua gambar masih ada.

## Hasil pemeriksaan

- 128 tes otomatis, 5 tes di Edge, dan pemeriksaan keamanan lulus.
- Di browser bawaan pada lebar 360 px dan 1280 px: sampul, poster, gambar, GIF, ubah, hapus, urungkan, ekspor, dan impor berjalan. Draf dari langkah 7 tetap terbuka.
- Belum diuji: HP sungguhan dan Safari.
