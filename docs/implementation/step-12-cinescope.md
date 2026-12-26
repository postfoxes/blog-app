Status: MENUNGGU CINESCOPE

# Langkah 12: Menyambungkan Cinescope

## Tujuan

Review dan List dari Cinescope tampil di blog, sementara tulisan tetap dikelola di app Kelola. Keduanya tidak saling menimpa.

## Syarat

Cinescope 2.6.0 masih membuat halaman blog sendiri, jadi **belum boleh dihubungkan ke repo `blog`**. Perubahannya dikerjakan di repo `media-notelist` menurut [kontrak data](../kontrak-data-cinescope.md), di sesi terpisah. Langkah ini dimulai setelah versi baru itu lulus tes dan tayang.

## Yang sudah siap di app blog

- Pembuat halaman, pemeriksa data, penautan review, penarikan dari Kelola, dan tes kiriman bersamaan.
- `scripts/check-live.mjs`: memeriksa data yang tayang dan 10 commit terakhir di repo `blog`. Hanya membaca, tanpa token.

## Uji bersama

1. Buat token GitHub baru khusus Cinescope: hanya repo `blog`, izin Contents: Read and write. Jangan memakai token app Kelola.
2. Di Cinescope, hubungkan `postfoxes/blog`. Terbitkan satu review yang memang ingin ditayangkan. Isinya tetap ada di riwayat publik walaupun ditarik.
3. Tunggu sampai muncul di **Terbit** pada app Kelola, lalu tekan **Buka**.
4. Terbitkan satu List tanpa rating. Halamannya tidak boleh menampilkan angka.
5. Terbitkan satu tulisan dari Kelola dan perbarui review dari Cinescope hampir bersamaan. Keduanya harus tampil.
6. Tarik review dari Kelola. Cinescope harus menampilkan "Disembunyikan di blog". Tampilkan lagi dari Kelola.
7. Jalankan `node scripts/check-live.mjs`. Hasilnya harus LULUS.
