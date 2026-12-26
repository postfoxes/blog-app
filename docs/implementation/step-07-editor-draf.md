Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 7: Editor dan draf di perangkat

## Tujuan

Pemilik bisa menulis di `/blog/kelola/`, dengan draf yang tersimpan otomatis di perangkat dan bisa dipindahkan lewat berkas. Belum ada yang dikirim ke GitHub dari app ini.

## Cakupan

- Daftar draf, tulis baru, lanjut menulis, ekspor semua, dan impor.
- Editor: judul, subjudul, tebal, miring, subjudul bagian, kutipan, daftar, urungkan, tautan.
- Mencari judul dari review yang sudah terbit dan dari AniList. Judul yang dipilih ditautkan dan masuk "Dibahas di tulisan ini".
- Pilihan draf: tanda spoiler, ekspor satu draf, hapus.

Belum termasuk: gambar dan GIF (langkah 8), tombol Terbitkan dan pencarian film di TMDB (langkah 9, karena keduanya memerlukan token), cadangan ke repo privat (langkah 11).

## Cara kerja

| Berkas | Isi |
|---|---|
| `src/shared/data/draft.js` | Bentuk draf, berkas ekspor `blog-drafts`, dan penggabungan saat impor |
| `src/kelola/storage.js` | Satu-satunya kode yang menyentuh penyimpanan browser: IndexedDB `blogkelola` |
| `src/kelola/doc.js`, `editor.js` | Bidang tulisan, memakai ProseMirror |
| `src/kelola/list.js`, `write.js`, `titles.js` | Layar daftar, layar menulis, pencarian judul |
| `src/kelola/vendor/` | ProseMirror dari npm, disimpan di repo. `scripts/vendor.mjs` mengambilnya; tes mencocokkan checksum dengan `manifest.json` |
| `kelola/isi.json` | Judul dan alamat isi yang sudah terbit, dibuat bersama situs. Tidak memuat teks atau rating |

- Draf disimpan sekitar setengah detik setelah ketikan terakhir, saat halaman disembunyikan, dan saat keluar dari editor. Draf kosong tidak disimpan.
- Bila penyimpanan gagal, statusnya tampil di atas dan app bertanya sebelum meninggalkan editor.
- Draf yang sama diubah di dua tab: versi kedua menjadi draf terpisah. Impor juga tidak pernah menimpa draf yang ada.
- Berkas impor yang rusak ditolak seluruhnya.
- App Kelola hanya boleh menghubungi alamatnya sendiri dan `graphql.anilist.co`. Kata yang dicari dikirim ke AniList; isi draf tidak.

## Batasan

Draf hanya ada di browser tempat menulisnya. Menghapus data situs menghapus draf. Sampai langkah 11 selesai, ekspor adalah satu-satunya cadangan.

## Cara menguji

Jalankan `scripts/manual-test/step-07.ps1`. Setelah browser terbuka:

1. Tekan **Tulis baru**, isi judul dan beberapa paragraf. Status di atas berubah menjadi "Draf tersimpan".
2. Coba tombol format. Mengetik `- ` di awal baris membuat daftar.
3. Tekan **Sisipkan**, pilih **Film atau anime**, cari `frieren`, lalu pilih review di blog ini. Judulnya tertaut dan muncul di "Dibahas di tulisan ini".
4. Tutup browser, buka lagi alamat yang sama. Draf masih ada.
5. Tekan **Ekspor semua draf**, hapus drafnya lewat **Pilihan**, lalu **Impor draf** dari berkas tadi. Draf kembali.

## Hasil pemeriksaan

- 125 tes otomatis dan pemeriksaan keamanan lulus.
- Di browser bawaan pada lebar 360 px dan 1280 px: menulis, format, tautan, muat ulang, dua versi, ekspor, impor, dan hapus berjalan. Tidak ada isi yang keluar layar.
- Tempelan HTML dengan skrip dan tautan `javascript:` hanya menyisakan teks dan tautan yang sah.
- Belum diuji: HP sungguhan, termasuk papan ketiknya. Ini memerlukan app yang sudah dikirim ke situs, karena server lokal hanya bisa dibuka di komputer ini.
