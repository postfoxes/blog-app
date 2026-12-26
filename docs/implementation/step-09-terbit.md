Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 9: Terbit dari app

## Tujuan

Tulisan bisa diterbitkan, diperbarui, dan ditarik dari app Kelola, tanpa menimpa kiriman Cinescope.

## Cakupan

- Layar **Koneksi**: token GitHub dan token TMDB ([panduan](../panduan-token.md)).
- **Terbitkan** di editor, dengan peringatan riwayat publik dan jumlah gambar yang ikut publik.
- Daftar **Terbit** dengan **Buka**, **Ubah**, dan **Tarik**; **Perlu diperbarui** untuk perubahan yang belum terbit; **Baru dikirim** sampai hasilnya tampil.
- Pencarian film dan series di TMDB, termasuk pilihan musim.

Belum termasuk: menarik review dan List, sematan, dan pengaturan tampilan (langkah 10).

## Cara kerja

| Berkas | Isi |
|---|---|
| `src/kelola/github.js` | Git Data API: satu tindakan menjadi satu commit, diulang paling banyak 3 kali bila repo berubah di tengah jalan |
| `src/kelola/publish.js` | Draf menjadi berkas tulisan, pencarian versi lama, dan penarikan |
| `src/kelola/session.js`, `connect.js` | Token yang terpasang dan layar Koneksi |
| `tests/github-palsu.mjs` | GitHub tiruan untuk tes |

- Token disimpan di `localStorage` dengan kunci `bk.github` dan `bk.tmdb`, dan hanya dikirim di header ke `api.github.com` dan `api.themoviedb.org`. Token classic ditolak.
- Saat dipasang, token diuji dengan membuat blob kosong di repo `blog`. Blob itu tidak masuk ke commit mana pun.
- Commit memakai pesan umum tanpa judul dan alamat noreply GitHub, sehingga alamat email akun tidak ikut publik.
- Berkas tulisan diperiksa validator pembuat halaman sebelum dikirim. App hanya bisa menulis ke folder `blog/`.
- Setelah terkirim, draf di perangkat dihapus. **Ubah** mengambilnya lagi dari GitHub.
- Bila versi di blog bukan dasar draf ini, app bertanya sebelum menggantinya.
- **Tarik** menyimpan tulisan dan gambarnya sebagai draf di perangkat dulu, baru menghapusnya dari blog. Riwayat repo tetap menyimpannya.

## Cara menguji

Penerbitan sungguhan memakai alamat publik, setelah kode dikirim ke `blog-app`:

1. Pasang token GitHub menurut [panduan](../panduan-token.md).
2. Buat tulisan uji berisi satu gambar, lalu tekan **Terbitkan**. Judul dan isinya akan tetap ada di riwayat publik, jadi pakai isi yang tidak pribadi.
3. Tunggu sampai tulisan pindah dari **Baru dikirim** ke **Terbit**, lalu tekan **Buka**.
4. Tekan **Ubah**, ganti satu kalimat, lalu terbitkan lagi. Alamatnya tetap sama.
5. Tekan **Tarik**. Tulisan kembali menjadi draf, dan halamannya hilang setelah sekitar satu menit.

`scripts/manual-test/step-09.ps1` menjalankan semua tes. Tombol Terbitkan di server lokal juga mengirim ke blog publik.

## Hasil pemeriksaan

- 141 tes otomatis, 5 tes di Edge, dan pemeriksaan keamanan lulus. Tes memakai GitHub tiruan, termasuk kiriman Cinescope di saat yang sama.
- Di browser bawaan dengan GitHub tiruan: memasang token, terbit, memperbarui, menarik, halaman gagal dibuat, dan token yang ditolak.
- Belum diuji: GitHub dan TMDB sungguhan, karena keduanya memerlukan token pemilik.
