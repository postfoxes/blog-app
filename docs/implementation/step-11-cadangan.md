Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 11: Cadangan draf

## Tujuan

Draf aman di repo privat dan bisa dilanjutkan di perangkat lain, tanpa ada versi yang tertimpa.

## Cakupan

- Kartu **Cadangan draf** di layar Koneksi ([panduan](../panduan-token.md)). Mati sampai diaktifkan di setiap perangkat.
- Draf disamakan saat layar **Isi** dibuka atau dilihat lagi, setelah hapus, impor, terbit, atau tarik, dan setiap menit selama menulis bila ada perubahan. Ada juga tombol **Samakan sekarang**.
- Draf yang diubah di dua perangkat disimpan keduanya. Versi perangkat yang menyamakan belakangan ditandai **Salinan**.

## Cara kerja

| Berkas | Isi |
|---|---|
| `src/kelola/backup.js` | Keputusan per draf, isi repo cadangan, dan penyamaannya |
| `src/kelola/sync.js` | Kapan penyamaan berjalan dan hasil terakhirnya |
| `src/kelola/storage.js` | Database versi 3 dengan catatan `sync` per draf |
| `src/kelola/github.js` | Penghubung yang sama untuk dua repo, masing-masing dengan folder yang boleh ditulis |

- Isi repo: `draf/<id>/draf.json` beserta gambarnya, dan `dihapus/<id>` untuk draf yang sengaja dihapus.
- Sebelum setiap penulisan, app memeriksa bahwa repo itu privat. Bila publik, tidak ada yang dikirim.
- Repo yang dikosongkan atau dibuat ulang tidak menghapus draf di perangkat; drafnya dikirim lagi.
- Draf yang dihapus ikut hilang dari cadangan dan perangkat lain. Bila di sana sudah diubah, perubahannya dipertahankan. Riwayat repo privat tetap menyimpan versi lama.
- Draf yang sedang dibuka di editor tidak pernah diganti dari perangkat lain.
- Salinan tidak lagi terhubung ke tulisan yang sudah terbit. Menerbitkannya membuat tulisan baru.
- Cadangan yang rusak dilaporkan dan tidak ditimpa.

## Cara menguji

Setelah kode dikirim ke `blog-app`, di HP dan laptop:

1. Siapkan repo dan token menurut [panduan](../panduan-token.md), lalu aktifkan cadangan di kedua perangkat.
2. Buat draf di laptop, kembali ke **Isi**, lalu tunggu **Terakhir disamakan baru saja**.
3. Buka **Isi** di HP. Draf itu harus muncul.
4. Matikan internet di HP, ubah draf itu, lalu ubah juga di laptop dengan isi lain dan kembali ke **Isi**.
5. Nyalakan internet di HP, lalu tekan **Samakan sekarang**. Kedua versi harus ada, dan versi HP ditandai **Salinan**.
6. Hapus salah satu. Setelah disamakan, draf itu juga hilang di perangkat lain.

`scripts/manual-test/step-11.ps1` menjalankan semua tes.

## Hasil pemeriksaan

- 157 tes otomatis, 6 tes di Edge, dan pemeriksaan keamanan lulus. Tes memakai dua perangkat dan repo tiruan.
- Di browser bawaan dengan GitHub tiruan: menolak repo publik, mengaktifkan, mencadangkan, dan menyimpan dua versi.
- Belum diuji: repo privat sungguhan dan Safari.
