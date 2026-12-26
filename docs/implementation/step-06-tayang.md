Status: SELESAI (dikonfirmasi user 2026-12-26)

# Langkah 6: Tayang di GitHub Pages

## Tujuan

Blog kosong tayang di `https://postfoxes.github.io/blog/`, dan setiap commit data membuat halamannya lagi.

## Yang disiapkan di komputer ini

| Berkas | Isi |
|---|---|
| `templates/blog/` | Isi awal repo `blog`: workflow, `README.md`, dan `blog/site.json`. Folder `cinescope/` belum ada; Cinescope yang membuatnya |
| `build.json` | Commit data dan commit kode yang sedang tayang |
| `404.html` | Halaman untuk alamat yang salah atau isi yang sudah ditarik |

## Workflow

- Berjalan setiap ada commit di `main`, atau saat dijalankan dengan tangan di tab Actions. Perubahan kode di `blog-app` baru tampil setelah salah satunya terjadi.
- Data rusak menghentikan pembuatan halaman, jadi langkah penerbitan tidak berjalan dan situs lama tetap tayang.
- Izin bawaan kosong. Pembuatan halaman hanya boleh membaca. Penerbitan hanya boleh menulis ke Pages, dan hanya dari `main`.
- Action dari GitHub dikunci ke id commit, bukan ke nama versi.

## Yang dilakukan setelah diizinkan user (2026-12-26)

1. Membuat repo publik `blog-app` dan mengirim seluruh riwayat `D:\blog`.
2. Membuat repo publik `blog`, menyalakan GitHub Pages, dan mengirim isi `templates/blog/`.
3. Mengirim data rusak ke branch uji, memastikan workflow gagal dan situs tetap tayang, lalu menghapus branch itu.
4. Menjalankan `scripts/manual-test/step-06.ps1 -Tayang`.

Repo privat `blog-draf` baru dibuat di langkah 11.

## Pemeriksaan sebelum mengirim

Seluruh riwayat git dicari untuk nama, alamat email, jalan folder pengguna, dan token. Tidak ada yang ditemukan. Semua commit memakai alamat noreply GitHub.

## Hasil

- `blog-app` dan `blog` dibuat sebagai repo publik, dan GitHub Pages menyala dengan sumber GitHub Actions.
- Penerbitan pertama berhasil: pembuatan halaman 8 detik, penerbitan 9 detik.
- `step-06.ps1 -Tayang`: lima baris LULUS.
- Data rusak di branch uji: pembuatan halaman gagal dengan 16 masalah, penerbitan dilewati, dan `build.json` tetap menunjuk commit lama. Branch uji sudah dihapus.
