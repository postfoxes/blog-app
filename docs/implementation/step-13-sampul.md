Status: MENUNGGU KONFIRMASI

# Langkah 13: Kiriman dari Sampul

**Tujuan:** review dan List dari Sampul tampil di blog bersama kiriman Cinescope.

- Data mengikuti [kontrak Sampul](../kontrak-data-sampul.md). Pemeriksanya di `src/shared/data/sampul.js`.
- Halaman memakai kata sesuai jenisnya: Dibaca atau Didengar, Baca ulang atau Dengar ulang. Pengarang atau artis tampil di halaman review dan List.
- Sampul album persegi. Di samping sampul berdiri, letaknya rata bawah.
- CSP halaman publik dan Kelola kini mengizinkan gambar dari Open Library (yang diteruskan ke archive.org) dan Apple Music.
- Review dan List Sampul bisa ditarik, disematkan, dan ditautkan dari Kelola seperti kiriman Cinescope.
- `scripts/check-live.mjs` juga memeriksa commit Sampul.

## Urutan tayang

1. Push app blog. Blog memakai kode baru saat repo `blog` membuat halaman berikutnya.
2. Push Sampul 1.1.0.
3. Buat token khusus Sampul, hubungkan di Pengaturan Sampul, lalu terbitkan satu review.
4. Tambahkan baris `sampul/` ke `README.md` di repo `blog` (lihat `templates/blog/README.md`).

## Uji

`npm test`, `npm run check`, dan `node scripts/check-data.mjs`. Belum diuji dengan GitHub sungguhan.
