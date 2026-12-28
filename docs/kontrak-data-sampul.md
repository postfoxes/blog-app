Status: MENUNGGU KONFIRMASI

# Kontrak data Sampul dan app blog

Versi dokumen: 1 (2026-12-28). Sampul adalah diary buku, manga, comic, dan album (`D:\book-music-rate`, repo `postfoxes/sampul`).

Aturan penulis, commit, token, mengenali repo, alamat halaman, menarik, `hidden`, rating di List, dan versi **sama dengan [kontrak Cinescope](kontrak-data-cinescope.md)**. Dokumen ini hanya memuat yang berbeda.

| Berkas | Menulis | Membaca |
|---|---|---|
| `sampul/reviews.json` | Sampul saja | Sampul, app blog |
| `sampul/lists.json` | Sampul saja | Sampul, app blog |

Sampul memakai token fine-grained sendiri, terpisah dari token Cinescope dan app Kelola.

## `sampul/reviews.json`

`"format": "sampul-blog"`, `"version": 1`, dan `posts` (paling banyak 5.000). Semua kolom wajib ada.

| Kolom | Aturan |
|---|---|
| `id`, `slug`, `title`, `sub`, `meta`, `rating`, `liked`, `spoiler`, `review`, `publishedAt`, `updatedAt` | Sama seperti Cinescope |
| `titleId` | `ol-book:<OL…W>`, `ol-comic:<OL…W>`, `anilist-manga:<n>`, `itunes:<n>`, atau `manual:<uuid>`. Manga dan comic boleh diakhiri `:v<n>` untuk satu volume |
| `kind` | `book`, `manga`, `comic`, atau `album`; harus cocok dengan awalan `titleId` (`manual` bebas) |
| `creators` | Pengarang atau artis, teks maksimal 300, boleh kosong |
| `cover` | URL `https://covers.openlibrary.org/…`, `https://s4.anilist.co/…`, atau `https://is<n>-ssl.mzstatic.com/…`, atau `null` |
| `link` | URL `https://openlibrary.org/…`, `https://anilist.co/…`, atau `https://music.apple.com/…`, atau `null` |
| `repeat` | boolean: baca ulang atau dengar ulang |
| `status` | `completed`, `ongoing`, atau `dropped` |
| `finishedOn` | `YYYY-MM-DD` |

Gambar sampul yang dipilih dari perangkat tidak dikirim; `cover` diisi `null`. Rating per lagu juga tidak dikirim.

## `sampul/lists.json`

`"format": "sampul-lists"`, `"version": 1`. Susunannya sama dengan `cinescope/lists.json`, dan setiap judul di `items` memakai kolom judul di atas, termasuk `creators`.

## Bersama Cinescope

- Review dan List kedua app tampil bersama, diurutkan menurut `publishedAt`.
- `id` dan `slug` harus unik di antara kedua app, karena alamat halamannya bersama. Slug memuat potongan `id` acak, jadi bentrok praktis tidak terjadi; bila terjadi, blog menolak data dan situs lama tetap tayang.

Contoh yang lolos pemeriksaan ada di `contoh/sampul/`.
