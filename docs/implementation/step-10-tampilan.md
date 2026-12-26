Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 10: Halaman Kelola dan tampilan

## Tujuan

Tampilan blog dan seluruh isinya bisa diatur dari app Kelola.

## Cakupan

- Layar **Tampilan**: nama blog, penulis, perkenalan, warna, mode untuk pembaca, paling banyak 3 sematan, dan contoh tampilannya.
- Mode app Kelola per perangkat: ikuti perangkat, terang, atau gelap.
- Daftar **Terbit** memuat review dan List, dengan **Buka** dan **Tarik**. Yang ditarik ada di **Ditarik**, dengan **Tampilkan lagi**.
- Versi baru app Kelola dimuat otomatis.
- Pemakaian ruang di layar **Koneksi**.

## Cara kerja

| Berkas | Isi |
|---|---|
| `src/kelola/settings.js` | Mengubah `blog/site.json` dalam satu commit |
| `src/kelola/look.js` | Layar Tampilan |
| `src/kelola/main.js` | Pemuat kecil: membaca `versi.json`, lalu memuat app dari `kelola/v/<versi>/` |
| `src/kelola/app.js` | App Kelola (sebelumnya `main.js`) |

- Menarik review atau List hanya menambah tandanya di `blog/site.json`. Berkas milik Cinescope tidak disentuh, sehingga isinya **masih ada di data publik**. App memberi tahu hal ini.
- Judul yang ditarik tidak ikut ke situs. App membacanya dari repo, jadi memerlukan token.
- Bila tampilan sudah diubah dari perangkat lain, app bertanya sebelum menggantinya. Tanda tarik selalu diambil dari keadaan terbaru.
- `site.json` mendapat kolom `mode` (`auto`, `terang`, `gelap`). Berkas lama tanpa kolom itu dianggap `auto`.
- Nama folder versi berasal dari isi kodenya. Tab lama pindah ke versi baru saat layar **Isi** dibuka atau dilihat lagi, paling sering sekali semenit. Editor tidak pernah dimuat ulang.

## Cara menguji

Di alamat publik, setelah kode dikirim ke `blog-app`:

1. Buka **Tampilan**, ganti warna dan mode untuk pembaca. Contohnya langsung berubah.
2. Tekan **Terbitkan tampilan**. Setelah **Tampilan blog** hilang dari **Baru dikirim**, buka blog dan periksa warnanya.
3. Ganti mode app Kelola. Hanya app di perangkat itu yang berubah.
4. Untuk sematan, terbitkan dulu satu tulisan, lalu pilih di **Tambah sematan**. Isi tulisan tetap ada di riwayat publik.

Menarik review dan List belum bisa dicoba di alamat publik, karena Cinescope baru disambungkan di langkah 12.

`scripts/manual-test/step-10.ps1` menjalankan semua tes. Tombol Terbitkan dan Tarik di server lokal juga mengirim ke blog publik.

## Hasil pemeriksaan

- 147 tes otomatis, 5 tes di Edge, dan pemeriksaan keamanan lulus.
- Di browser bawaan dengan GitHub tiruan, lebar 360 dan 1280 px: mengubah tampilan dan sematan, batal keluar, menarik review, menampilkannya lagi, dan pindah versi otomatis.
- Belum diuji: GitHub sungguhan dan Safari.

## Revisi 2026-12-26

Atas permintaan user, tombol app Kelola memakai warna blog. Warnanya ikut berubah saat memilih di layar Tampilan, dan kembali bila perubahan dibuang. Warna terakhir disimpan di perangkat dengan kunci `bk.warna`.
