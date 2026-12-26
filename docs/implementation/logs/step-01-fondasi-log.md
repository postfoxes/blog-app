# Log langkah 1: Fondasi

Dikonfirmasi user: 2026-12-26. Commit: `ce5e70e`.

## Dikerjakan

Repo git, pembuat halaman, server lokal, pemeriksaan keamanan, 22 tes, dan skrip uji `scripts/manual-test/step-01.ps1`.

## Keputusan di tengah jalan

- **Tidak ada penghapusan folder.** Rancangan pertama mengosongkan folder hasil sebelum mengisinya. Diganti: situs dibuat di memori, lalu ditulis, dan hanya berkas yang tercatat di `.blog-dist.json` yang boleh dibuang.
- **Node 22 ke atas**, karena pembacaan folder memakai `parentPath`.
- **Email commit** di repo ini memakai alamat noreply GitHub, sama seperti repo Cinescope.
