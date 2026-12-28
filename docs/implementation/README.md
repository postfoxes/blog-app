Status: DISETUJUI user (2026-12-26)

# Langkah implementasi

Satu langkah dikerjakan, diuji, dan disetujui sebelum langkah berikutnya. Setiap langkah menghasilkan:

- `docs/implementation/step-XX-<nama>.md`: tujuan, cakupan, cara kerja. Ditulis di awal langkah, sesudah keputusan yang memengaruhinya jelas.
- `scripts/manual-test/step-XX.ps1`: skrip uji PowerShell 5.1 siap salin, berakhir dengan ringkasan LULUS atau GAGAL.
- Catatan di `docs/implementation/logs/` setelah disetujui.

| # | Langkah | Hasil | Cara menguji | Status |
|---|---|---|---|---|
| 1 | Fondasi | Repo git, server lokal, kerangka tes, pemeriksaan keamanan (kunci `cs.*`, token, skrip luar) | Skrip: semua tes lulus, halaman kosong terbuka di localhost | Selesai 2026-12-26 ([log](logs/step-01-fondasi-log.md)) |
| 2 | Data dan validasi | Validator keempat jenis berkas, contoh data wajar dan data jahat | Skrip: data wajar diterima, setiap data jahat ditolak dengan alasan | Selesai 2026-12-26 ([log](logs/step-02-validasi-log.md)) |
| 3 | Halaman review | Halaman review dari contoh data, termasuk tanpa rating, tanpa sampul, dan spoiler | Buka di 360 px dan desktop, bandingkan dengan contoh tampilan | Selesai 2026-12-26 ([log](logs/step-03-review-log.md)) |
| 4 | Halaman tulisan dan List | Kedua jenis halaman, dengan tautan ke review | Sama seperti langkah 3 | Selesai 2026-12-26 ([log](logs/step-04-tulisan-list-log.md)) |
| 5 | Halaman depan dan arsip | Perkenalan, sematan, kartu per jenis, pratinjau tautan | Skrip memeriksa teks spoiler tidak ada di halaman depan dan deskripsi tautan | Selesai 2026-12-26 ([log](logs/step-05-halaman-depan-log.md)) |
| 6 | Tayang di GitHub Pages | Repo `blog`, workflow, `build.json` | Buka alamat publik; kirim data rusak dan pastikan situs lama tetap tayang | Selesai 2026-12-26 ([log](logs/step-06-tayang-log.md)) |
| 7 | Editor dan draf di perangkat | Menulis, simpan otomatis, menautkan judul, ekspor dan impor | Tulis di HP, tutup browser, buka lagi; pindahkan lewat berkas | Selesai 2026-12-26 ([log](logs/step-07-editor-draf-log.md)) |
| 8 | Gambar dan GIF | Sampul dan sisipan di tulisan, pengolahan di perangkat | Skrip memeriksa data lokasi hilang, GIF tetap bergerak, dan berkas palsu ditolak | Selesai 2026-12-26 ([log](logs/step-08-gambar-log.md)) |
| 9 | Terbit dari app | Token, terbit, perbarui, tarik, peringatan riwayat | Terbitkan satu tulisan uji sampai tampil, lalu tarik | Selesai 2026-12-26 ([log](logs/step-09-terbit-log.md)) |
| 10 | Halaman Kelola dan tampilan | Kelompok isi, menarik review dan List, perkenalan, sematan, pilihan warna, mode terang dan gelap, versi baru dimuat otomatis | Ubah warna dan sematan, terbitkan, lihat hasilnya | Selesai 2026-12-26 ([log](logs/step-10-tampilan-log.md)) |
| 11 | Cadangan draf | Repo privat, pindah perangkat, dua versi | Ubah draf yang sama di dua browser; keduanya harus tetap ada | Selesai 2026-12-26 ([log](logs/step-11-cadangan-log.md)) |
| 12 | Menyambungkan Cinescope | Uji bersama setelah Cinescope selesai diubah | Kirim review dan List dari Cinescope sambil menerbitkan tulisan; tidak ada yang tertimpa | [Menunggu Cinescope](step-12-cinescope.md) |
| 13 | Kiriman dari Sampul | Buku, manga, comic, dan album tampil di blog | Hubungkan Sampul, terbitkan satu review dan satu List | [Menunggu konfirmasi](step-13-sampul.md) |
| 14 | Kartu playlist | Playlist dengan tautan, gambar, dan daftar lagu di dalam tulisan | Sisipkan playlist di Kelola, terbitkan, lalu buka tautannya | [Menunggu konfirmasi](step-14-playlist.md) |

Perubahan Cinescope dikerjakan di sesi terpisah memakai [kontrak data](../kontrak-data-cinescope.md). Sesi itu bisa dimulai setelah langkah 2, karena bentuk datanya sudah teruji. Penyambungan sungguhan menunggu langkah 12.
