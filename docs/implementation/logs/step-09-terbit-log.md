# Log langkah 9: Terbit dari app

Dikonfirmasi user: 2026-12-26. Commit: `d8284f2`. Dikirim ke `blog-app` atas izin user, lalu situs dibuat ulang.

## Dikerjakan

Layar Koneksi, terbit, perbarui, tarik, status kiriman, dan pencarian TMDB. User mencobanya dengan token asli: satu tulisan diterbitkan, diperbarui, lalu ditarik, dan ketiga pembuatan situs berhasil. Commit memakai alamat noreply.

## Perubahan keputusan

- Bila halaman gagal dibuat, app menautkan ke hasil workflow di GitHub, bukan memeriksa data sendiri.
- Setelah terkirim, versi lama app bisa tetap terpakai sampai 10 menit. Diatasi di langkah 10.

## Belum diuji

Pencarian TMDB dengan token asli.
