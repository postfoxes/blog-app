Status: DISETUJUI user (2026-12-26)

# Kontrak data Cinescope dan app blog

Versi dokumen: 2 (2026-12-26). Format data tidak berubah dari versi 1; yang bertambah adalah aturan penulis commit dan token, dan isi `build.json` diperbaiki. Dokumen ini berdiri sendiri supaya bisa dibawa ke sesi Cinescope. Dasarnya adalah kode Cinescope 2.6.0 (`app/js/blog.js`, `app/js/logic/blog.js`).

**Jangan hubungkan Cinescope ke repo blog sebelum perubahan di bagian "Yang berubah di Cinescope" selesai.**

## Pembagian

Cinescope mengirim data. App blog membuat semua halaman. Keduanya menulis ke branch default repo data yang sama (`postfoxes/blog`, situs <https://postfoxes.github.io/blog/>).

| Berkas | Menulis | Membaca |
|---|---|---|
| `cinescope/reviews.json` | Cinescope saja | keduanya |
| `cinescope/lists.json` | Cinescope saja | keduanya |
| `blog/site.json` | app blog saja | keduanya |
| `blog/posts/*.json` | app blog saja | app blog |
| `blog/media/**` | app blog saja | app blog |
| `sampul/*.json` | Sampul saja ([kontrak](kontrak-data-sampul.md)) | app blog, Sampul |
| lainnya (`.github/`, `README.md`) | pemilik, lewat git | – |

Aturan untuk kedua penulis:

1. Tulis hanya berkas milik sendiri. Jangan menghapus atau mengubah berkas lain, termasuk yang tidak dikenal.
2. Satu tindakan (terbit, perbarui, atau tarik) = satu commit lewat Git Data API, dengan `base_tree` dari commit terakhir, supaya berkas lain ikut terbawa tanpa berubah.
3. Pindahkan branch dengan `force: false`. Bila ditolak (409 atau 422), baca ulang dari awal lalu terapkan perubahan lagi, paling banyak 3 kali.
4. Bila berkas milik sendiri tidak bisa dibaca, atau versinya lebih baru dari yang dikenal, berhenti sebelum menulis dan beri tahu pemilik.
5. Jangan menaruh token, alamat email, atau catatan yang tidak dipilih pemilik ke dalam data.
6. Setiap commit menyebut `author` dan `committer` secara eksplisit: `name` berisi login GitHub, `email` berisi `<id>+<login>@users.noreply.github.com` dari `GET /user`. Tanpa ini, GitHub bisa memakai alamat email asli akun, dan alamat itu tetap ada di riwayat publik.
7. Token Cinescope adalah token fine-grained tersendiri, hanya untuk repo `blog`, dengan izin Contents: Read and write. Jangan memakai token app Kelola, karena token itu juga bisa membuka cadangan draf.

## Mengenali repo

Sebelum menulis, Cinescope memeriksa bahwa `blog/site.json` ada dan berisi `"format": "blog-site"`. Bila tidak, Cinescope berhenti dengan pesan: "Repo ini belum disiapkan oleh app blog."

- Cinescope tidak lagi menyiapkan repo kosong dan tidak membuat `README.md`.
- `version` di `blog/site.json` tidak perlu diperiksa Cinescope. Kolom yang boleh dibaca: `title` dan `author` untuk ditampilkan, serta `hidden`.

Cinescope 2.6.0 menolak repo yang akarnya berisi folder yang tidak dikenal dan tidak punya `reviews.json` di akar. Repo yang sudah disiapkan app blog masuk dalam kelompok itu, jadi versi lama berhenti sebelum menulis. Repo yang **masih kosong** tidak terlindungi.

## `cinescope/reviews.json`

```json
{
  "format": "cinescope-blog",
  "version": 2,
  "posts": [
    {
      "id": "3f0c2a52-6f0e-4b52-9a55-0d6f3c1f7a10",
      "slug": "perfect-blue-3f0c2a52",
      "titleId": "anilist:437",
      "kind": "anime",
      "title": "PERFECT BLUE",
      "sub": null,
      "meta": "1998 · MOVIE · 1 EPS",
      "cover": "https://s4.anilist.co/…",
      "link": "https://anilist.co/anime/437",
      "rating": 85,
      "liked": true,
      "rewatch": false,
      "watchMode": null,
      "status": "completed",
      "watchedOn": "2026-12-20",
      "review": "Teks biasa.\n\nParagraf kedua.",
      "spoiler": false,
      "publishedAt": "2026-12-21T09:00:00.000Z",
      "updatedAt": "2026-12-21T09:00:00.000Z"
    }
  ]
}
```

Perbedaan dari versi 1:

- `template`, `title`, dan `author` di tingkat atas dihapus. Judul blog, nama penulis, dan tampilan milik `blog/site.json`.
- Setiap post mendapat `titleId` dan `kind`. Keduanya sudah ada di Cinescope. `titleId` dipakai untuk menautkan tulisan dan List ke review.

| Kolom | Aturan |
|---|---|
| `id` | `^[A-Za-z0-9-]{1,64}$`, unik |
| `slug` | `^[a-z0-9]+(?:-[a-z0-9]+)*$`, maksimal 80, unik, tetap setelah terbit |
| `titleId` | `anilist:<n>`, `tmdb-movie:<n>`, `tmdb-tv:<n>:<musim>`, atau `manual:<uuid>` |
| `kind` | `anime`, `film`, atau `series`; harus cocok dengan awalan `titleId` (`anilist` = `anime`, `tmdb-movie` = `film`, `tmdb-tv` = `series`; `manual` bebas) |
| `title` | teks, wajib, maksimal 600 |
| `sub` | teks maksimal 500, atau `null` |
| `meta` | teks maksimal 200, boleh kosong |
| `cover` | URL `https://s4.anilist.co/…` atau `https://image.tmdb.org/…`, atau `null` |
| `link` | URL `https://anilist.co/…` atau `https://www.themoviedb.org/…`, atau `null` |
| `rating` | bilangan bulat 10–100, atau `null` |
| `liked`, `rewatch`, `spoiler` | boolean |
| `watchMode` | `binge`, `live`, atau `null` |
| `status` | `completed`, `watching`, atau `dropped` |
| `watchedOn` | `YYYY-MM-DD` |
| `review` | teks biasa, wajib, maksimal 10.000 |
| `publishedAt`, `updatedAt` | ISO 8601 |

**Semua kolom wajib ada**, termasuk yang bernilai `null` atau `false`. Kolom yang hilang membuat blog menolak seluruh berkas. Waktu ISO 8601 harus menyebut zona (`Z` atau `+07:00`).

Paling banyak 5.000 post. Urutan di berkas bebas; blog mengurutkan menurut `publishedAt`.

## `cinescope/lists.json`

```json
{
  "format": "cinescope-lists",
  "version": 1,
  "lists": [
    {
      "id": "uuid List",
      "slug": "anime-terbaik-a1b2c3d4",
      "title": "Anime terbaik",
      "kind": "ranked",
      "showRatings": false,
      "items": [
        {
          "titleId": "anilist:437",
          "kind": "anime",
          "title": "PERFECT BLUE",
          "sub": null,
          "meta": "1998 · MOVIE · 1 EPS",
          "cover": "https://s4.anilist.co/…",
          "link": "https://anilist.co/anime/437"
        }
      ],
      "publishedAt": "ISO 8601",
      "updatedAt": "ISO 8601"
    }
  ]
}
```

- `id`, `slug`, `title` (maksimal 60), dan waktu mengikuti aturan yang sama seperti review. `kind` List: `ranked` atau `plain`.
- `items` berurutan. Pada `ranked`, posisi pertama adalah nomor 1. Isi 1 sampai 1.000 judul, tanpa `titleId` ganda. Paling banyak 500 List.
- Judul yang ada di List dikirim utuh, karena blog tidak bisa membaca data di perangkat.

### Rating di List

- Pilihan "Sertakan rating" ada di Cinescope, per List, dan **mati** secara bawaan.
- Bila mati: `showRatings` bernilai `false` dan **tidak ada kolom `rating` sama sekali** di `items`. Menyembunyikan rating di tampilan saja tidak cukup, karena berkas ini publik.
- Bila hidup: `showRatings` bernilai `true` dan setiap item punya `rating` (10–100 atau `null`). Sebelum terbit, Cinescope menyebutkan berapa rating yang berasal dari catatan yang reviewnya tidak diterbitkan.
- Blog menolak berkas yang punya `rating` sementara `showRatings` bernilai `false`. Ini pengaman kedua: saat ditolak, datanya sudah ada di riwayat publik. Pencegahan utama tetap tes di Cinescope.
- Bila sebuah judul di List punya review yang terbit, blog menautkannya lewat `titleId`. Bila ada beberapa review, yang dipakai adalah `watchedOn` terbaru.

## Contoh dan pemeriksa

Repo `blog-app` (folder `D:\blog`) berisi contoh yang lolos pemeriksaan: `contoh/cinescope/reviews.json` dan `contoh/cinescope/lists.json`. Salin keduanya sebagai data tes di Cinescope. Untuk memeriksa hasil Cinescope, taruh berkasnya di folder dengan susunan yang sama seperti `contoh/` (termasuk `blog/site.json`), lalu jalankan dari `D:\blog`:

```powershell
node scripts/check-data.mjs C:\folder\hasil
```

## Alamat halaman

Dipakai Cinescope untuk tombol "Buka di blog" dan bagikan tautan:

- Situs: `https://<owner>.github.io/<repo>/` (fungsi `siteUrl` yang ada tidak berubah)
- Review: `r/<slug>/`
- List: `l/<slug>/`

Halaman baru tampil setelah workflow blog selesai, jadi Cinescope menulis "Terkirim. Halaman tampil sebentar lagi", bukan "Sudah tampil". `build.json` di akar situs berisi `{ "format": "blog-build", "version": 1, "commit": "<sha data>", "app": "<sha kode>" }` bila Cinescope ingin memeriksanya.

## Menarik

Menarik review atau List berarti menghapus entrinya dari berkas. Cinescope wajib memberi tahu bahwa isi lama masih bisa ditemukan di riwayat repo publik.

### Ditarik dari app blog

App blog juga bisa menarik review dan List. Ia tidak mengubah berkas `cinescope/`, tetapi mencatatnya di `blog/site.json`:

```json
"hidden": [{ "type": "review", "id": "…" }, { "type": "list", "id": "…" }]
```

- Blog tidak menampilkan isi yang ada di `hidden`, walaupun Cinescope mengirimnya lagi.
- Cinescope membaca `hidden` setiap kali membaca repo, dan menampilkan "Disembunyikan di blog" pada catatan itu, bukan "Terbit".
- Cinescope tidak pernah mengubah `hidden`. Menampilkannya lagi dilakukan di app blog.
- Menarik dari Cinescope menghapus datanya dari berkas, jadi itu yang dipakai bila teksnya sendiri harus hilang dari berkas publik terbaru.

## Versi

- Menambah kolom yang boleh diabaikan: versi tetap. Pembaca mengabaikan kolom yang tidak dikenal, dan penulis mempertahankannya saat menulis ulang.
- Mengubah arti atau menghapus kolom: versi naik. App blog dirilis lebih dulu supaya bisa membaca versi lama dan baru, baru kemudian Cinescope menulis versi baru.
- Blog tidak membaca versi 1 dari `cinescope-blog`.

## Yang berubah di Cinescope

1. `planFiles`: hanya menghasilkan `cinescope/reviews.json`. Hapus pembuatan `index.html`, `r/…/index.html`, `style.css`, `.nojekyll`, dan pengiriman `archivo.woff2`, berikut `indexPage`, `postPage`, `CSS`, dan `TEMPLATE`.
2. `DATA_FILE` pindah ke `cinescope/reviews.json`. Pembacaan tree harus masuk ke subfolder.
3. `foreignFiles` diganti pemeriksaan `blog/site.json`. Hapus penyiapan repo kosong.
4. `parseSite` dan `cleanPost`: baca versi 2, dengan `titleId` dan `kind`. Kolom yang tidak dikenal dipertahankan.
5. `postFromEntry`: tambahkan `titleId` dan `kind`.
6. Pengaturan → Blog: hapus isian judul blog.
7. Pesan commit umum tanpa judul, misalnya "Perbarui review".
8. Baru: terbitkan, perbarui, dan tarik List, dengan pilihan "Sertakan rating" dan tanda "perlu diperbarui" seperti pada review.
9. Pesan tentang riwayat publik saat menarik.
10. Baca `hidden` dari `blog/site.json`, dan tampilkan "Disembunyikan di blog".
11. Pembuatan commit: isi `author` dan `committer` dengan alamat noreply.

Selesai bila tes Cinescope membuktikan: berkas di luar `cinescope/` tidak berubah setelah terbit; kolom `rating` tidak ada bila pilihan mati; repo tanpa `blog/site.json` ditolak sebelum ada penulisan; setiap commit memakai alamat noreply dan pesan tanpa judul; dan perubahan app blog di tengah jalan tidak hilang.
