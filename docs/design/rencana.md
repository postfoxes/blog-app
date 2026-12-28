Status: DISETUJUI user (2026-12-26)

# Rencana dan arsitektur app blog

Tanggal: 2026-12-26. Diperiksa terhadap Cinescope 2.6.0 (commit `fddc35f`).

## Ringkasan

- Halaman publik berupa HTML jadi tanpa JavaScript, dibuat oleh GitHub Actions setiap kali ada commit data.
- App pengelola berada di alamat yang sama, di `/kelola/`. Semua orang bisa membuka alamatnya, tetapi isinya kosong tanpa draf dan token yang tersimpan di perangkat pemilik.
- Cinescope dan app blog menulis ke folder yang berbeda di repo yang sama. Keduanya hanya mengirim data; tidak ada yang menulis HTML.
- Draf disimpan di perangkat, lalu dicadangkan ke repo privat. Draf tidak pernah melewati repo publik.

## Tiga repo

| Repo | Sifat | Isi | Yang menulis |
|---|---|---|---|
| `blog-app` | publik | Kode: pembuat halaman, app Kelola, tes, dokumen (folder `D:\blog`) | Pemilik, lewat git |
| `blog` | publik | Data yang terbit dan satu berkas workflow. Menjadi situs `https://postfoxes.github.io/blog/` | Cinescope dan app Kelola, lewat token |
| `blog-draf` | privat | Cadangan draf | App Kelola, lewat token |

Nama repo masih bisa diganti sebelum langkah 1.

### Mengapa kode dan data dipisah

Token fine-grained dengan izin Contents berlaku untuk seluruh isi repo dan tidak bisa dibatasi per folder. Bila kode dan data berada di satu repo, token yang bocor bisa mengubah skrip di `/kelola/`. Skrip itu berjalan di origin yang sama dengan Cinescope, sehingga bisa membaca catatan dan token Cinescope.

Dengan pemisahan ini, token hanya bisa mengubah data. Data selalu divalidasi dan di-escape. Berkas workflow di repo `blog` juga aman, karena GitHub menolak perubahan workflow dari token tanpa izin Workflows.

Alternatif satu repo tetap mungkin, dengan data di branch tersendiri dan `main` dilindungi ruleset. Jumlah repo berkurang satu, tetapi keamanannya bergantung pada pengaturan ruleset dan setiap perubahan kode harus lewat pull request.

## Alur menerbitkan

1. App Kelola atau Cinescope membaca keadaan terakhir branch, mengubah hanya berkas miliknya, lalu menulis satu commit lewat Git Data API. Bila branch bergeser di tengah jalan, prosesnya diulang dari pembacaan.
2. Commit memicu workflow di repo `blog`. Workflow mengambil kode dari `blog-app`, memvalidasi semua data, membuat halaman, lalu menerbitkannya ke GitHub Pages.
3. Bila ada data yang tidak lolos validasi, workflow berhenti dan situs lama tetap tayang.
4. Workflow menulis `build.json` berisi id commit. App Kelola melihat `kelola/isi.json` dan hasil workflow untuk mengubah status dari "Sedang diproses" menjadi terbit, atau menunjukkan bahwa halamannya gagal dibuat dengan tautan ke penyebabnya (diubah di langkah 9).

Pembaruan tidak langsung tampil: ada jeda selama workflow berjalan. Ini harga dari halaman jadi yang tetap punya pratinjau tautan (Open Graph) dan bisa dibaca tanpa JavaScript.

## Isi repo `blog`

```
cinescope/reviews.json      hanya Cinescope
cinescope/lists.json        hanya Cinescope
blog/site.json              hanya app blog
blog/posts/<slug>.json      hanya app blog
blog/media/<id>/<hash>.*    hanya app blog
.github/workflows/publish.yml
README.md
```

Format berkas Cinescope ada di [kontrak data](../kontrak-data-cinescope.md).

### `blog/site.json`

```json
{
  "format": "blog-site",
  "version": 1,
  "title": "Judul blog",
  "author": "Nama penulis",
  "intro": "Perkenalan singkat, teks biasa, maksimal 500 karakter",
  "theme": "kuning",
  "pinned": [{ "type": "post", "id": "…" }, { "type": "review", "id": "…" }],
  "hidden": [{ "type": "review", "id": "…" }]
}
```

- `theme` adalah nama salah satu paket warna yang disediakan app, bukan kode warna bebas, supaya kontras teks selalu terjaga dan tidak ada CSS yang bisa disisipkan lewat data.
- `hidden` berisi review dan List yang ditarik dari app Kelola. Keduanya tidak tampil di blog, termasuk halamannya sendiri.
- Paling banyak 3 sematan. Sematan yang menunjuk ke isi yang sudah ditarik dilewati, dan app Kelola menandainya.

### `blog/posts/<slug>.json`

```json
{
  "format": "blog-post",
  "version": 1,
  "id": "uuid",
  "slug": "judul-tulisan",
  "title": "…",
  "subtitle": "… atau null",
  "cover": { "src": "nama berkas di blog/media, atau URL sampul AniList/TMDB", "alt": "…" },
  "titles": [{ "titleId": "anilist:437", "title": "PERFECT BLUE", "link": "https://anilist.co/anime/437", "cover": "…" }],
  "spoiler": false,
  "body": [
    { "type": "p", "text": [{ "t": "Teks " }, { "t": "tebal", "b": true }, { "t": "tautan", "href": "https://…" }] },
    { "type": "h2", "text": [{ "t": "Subjudul" }] },
    { "type": "quote", "text": [{ "t": "…" }] },
    { "type": "ul", "items": [[{ "t": "…" }]] },
    { "type": "ol", "items": [[{ "t": "…" }]] },
    { "type": "image", "src": "<hash>.webp", "alt": "…", "caption": "… atau null", "width": 1600, "height": 900 },
    { "type": "gif", "src": "<hash>.gif", "still": "<hash>.webp", "alt": "…", "caption": null, "width": 480, "height": 270 },
    { "type": "playlist", "title": "…", "link": "https://…", "note": "… atau null", "cover": "<hash>.webp atau null", "tracks": ["Judul lagu - Artis"] }
  ],
  "publishedAt": "ISO 8601",
  "updatedAt": "ISO 8601"
}
```

`cover` boleh `null`. Isi disimpan sebagai blok, bukan HTML. Hanya jenis blok di atas yang dikenal. Blok `playlist` ditambahkan di [langkah 14](../implementation/step-14-playlist.md). Tautan hanya boleh `https:`, atau tautan dalam blog berbentuk `r/<slug>/`, `t/<slug>/`, dan `l/<slug>/` (ditambahkan di [langkah 2](../implementation/step-02-validasi.md)). Lama baca dihitung saat halaman dibuat (200 kata per menit, minimal 1 menit). Slug tidak berubah setelah terbit, walaupun judul diganti.

## Alamat halaman

| Alamat | Isi |
|---|---|
| `/blog/` | Halaman depan |
| `/blog/r/<slug>/` | Review |
| `/blog/t/<slug>/` | Tulisan |
| `/blog/l/<slug>/` | List |
| `/blog/kelola/` | App pengelola |

## Bentuk tiap jenis

| | Review | Tulisan | List |
|---|---|---|---|
| Berpusat pada | Satu judul | Gagasan | Urutan sampul |
| Kepala halaman | Bidang warna berisi rating, judul, dan sampul | Judul besar, subjudul, tanggal, lama baca | Judul dan jumlah |
| Huruf judul | Archivo lebar (sama dengan Cinescope) | Literata (huruf baca) | Archivo lebar |
| Rating | Besar | Tidak ada | Kecil, hanya bila dipilih di Cinescope |
| Di halaman depan | Kartu kecil bersampul | Kartu lebar dengan judul dan cuplikan | Deretan sampul |

Huruf membedakan asalnya: Archivo untuk kiriman Cinescope, Literata untuk tulisan. Keduanya berlisensi OFL dan disimpan di repo, tidak dimuat dari pihak ketiga.

### Yang diambil dari Pitchfork

Tata letak dilihat langsung di versi desktop pada 2026-12-26, di dua halaman review. Kepala halaman terdiri atas rating di kiri, judul di tengah, dan sampul di kanan. Info album tampil kecil di bawah garis pemisah, lalu ringkasan dan teks dalam satu kolom.

Versi HP belum terlihat, karena jendela Chrome tidak bisa dikecilkan ke lebar HP. Susunan HP di contoh tampilan dirancang dari syarat pemilik blog, bukan meniru Pitchfork. Lingkaran di sekitar rating sengaja tidak dipakai karena itu ciri khas mereka.

## Draf

- **Di perangkat:** IndexedDB `blogkelola`, tersimpan otomatis selama mengetik. App meminta penyimpanan persisten ke browser.
- **Cadangan otomatis:** repo privat `blog-draf`, satu folder per draf berisi teks dan gambarnya. Diaktifkan di layar Koneksi (langkah 11). App memeriksa bahwa repo itu benar-benar privat setiap kali akan menulis, dan menolak bila publik.
- **Pindah perangkat:** pasang token di perangkat baru, lalu draf diambil dari `blog-draf`.
- **Draf yang diubah di dua perangkat:** keduanya disimpan. Versi kedua menjadi "salinan" dan pemilik memilih; app tidak menggabungkan sendiri.
- **Menghapus draf** juga menghapusnya dari cadangan dan perangkat lain, kecuali di sana drafnya sudah diubah. Riwayat repo privat tetap menyimpannya.
- **Cadangan manual:** ekspor dan impor satu berkas JSON, tanpa token di dalamnya. Ini berfungsi tanpa GitHub.
- Mengubah tulisan yang sudah terbit membuat draf perubahan. Versi publik tidak berubah sampai diterbitkan ulang.

## Halaman Kelola

| Kelompok | Isi | Yang bisa dilakukan |
|---|---|---|
| Draf | Tulisan yang belum pernah terbit | Lanjut menulis, terbitkan, hapus |
| Perlu diperbarui | Tulisan terbit yang punya draf perubahan, sematan yang tujuannya sudah hilang, terbitan yang gagal diproses | Terbitkan perubahan, perbaiki |
| Terbit | Tulisan, review, dan List | Tulisan: ubah, tarik. Review dan List: buka, tarik |
| Ditarik | Review dan List yang ditarik dari sini | Tampilkan lagi |

### Menarik review dan List

Diputuskan 2026-12-26: di app blog, review dan List hanya bisa ditarik. Tautan "Ubah di Cinescope" dihapus.

Penarikan dicatat di `hidden` pada `blog/site.json`, bukan dengan menghapus isi `cinescope/`. Jadi pembagian penulis berkas tetap utuh, dan penarikan bisa dibatalkan. Akibatnya, teks review yang ditarik dari sini masih ada di `cinescope/reviews.json` yang publik sampai ditarik juga dari Cinescope. App menyebutkannya sebelum menarik. Mengirim ulang review yang sama dari Cinescope tidak menampilkannya lagi. Tanda yang tujuannya sudah tidak ada dibuang saat app Kelola menyimpan pengaturan.

**Batas:** app blog tidak bisa tahu bahwa sebuah catatan di Cinescope sudah berubah tetapi belum dikirim ulang. Tanda itu sudah ada di Cinescope 2.6.0 dan tetap di sana. Membacanya dari sini berarti menyentuh penyimpanan `cs.*`, yang dilarang.

### Mode dan versi

Diputuskan 2026-12-26, dikerjakan di langkah 10:

- **Mode blog:** ikuti perangkat (bawaan), selalu terang, atau selalu gelap. Berlaku untuk semua pembaca setelah diterbitkan. Pembaca tidak mendapat tombol sendiri, karena halaman publik tidak memakai JavaScript.
- **Mode Kelola:** ikuti perangkat (bawaan), terang, atau gelap. Disimpan di perangkat dan langsung berlaku.
- **Versi baru Kelola dimuat otomatis.** GitHub Pages membolehkan browser menyimpan berkas lama sampai 10 menit, sehingga setelah pembaruan app bisa tetap memakai versi lama.

## Gambar dan GIF di tulisan

Diputuskan 2026-12-26: pemilik blog bisa memasang gambar sendiri. Ini mengganti preferensi awal yang hanya memakai sampul dari AniList dan TMDB. Sampul dari kedua layanan itu tetap bisa dipilih.

| | Gambar | GIF |
|---|---|---|
| Tempat | Sampul tulisan dan di tengah tulisan | Di tengah tulisan |
| Yang diterima | JPEG, PNG, WebP | GIF, maksimal 8 MB |
| Diolah di perangkat | Diperkecil sampai sisi terpanjang 1600 px, disimpan ulang. Data lokasi dan data kamera ikut hilang | Gambar dan gerakannya tidak diubah. Komentar dan data XMP di dalamnya dibuang (ditambahkan di langkah 8). Satu bingkai diam dibuat sebagai pengganti |
| Keterangan | Teks alternatif diminta, keterangan gambar opsional | Sama |

- Berkas disimpan di repo `blog`, folder `blog/media/<id tulisan>/`, dengan nama dari hash isinya. Gambar ikut dalam commit yang sama dengan tulisannya, jadi tulisan tidak pernah tayang tanpa gambar.
- Selama masih draf, gambar hanya ada di perangkat dan di repo privat `blog-draf`.
- GIF berputar terus karena halaman publik tidak memakai JavaScript. Pembaca yang mengaktifkan "kurangi gerakan" di perangkatnya melihat bingkai diam.
- GIF dari GIPHY atau Tenor harus diunduh lalu dipilih sebagai berkas. Blog tidak memuat gambar langsung dari sana, supaya pembaca tidak dilacak dan gambar tidak hilang.
- Halaman Kelola menampilkan pemakaian ruang. GitHub Pages membatasi situs 1 GB. Menarik tulisan tidak mengecilkan riwayat repo.
- Gambar yang sudah terbit masih bisa ditemukan di riwayat repo publik, sama seperti teksnya.

## Keamanan

| Risiko | Penanganan |
|---|---|
| Data berisi HTML atau skrip | Validasi daftar-izin untuk setiap kolom, lalu escape saat masuk HTML. Validator yang sama dipakai saat menulis dan saat membuat halaman |
| Skrip di halaman publik | Tidak ada. CSP `default-src 'none'`; gambar hanya dari situs sendiri, `s4.anilist.co`, dan `image.tmdb.org` |
| Berkas berbahaya yang menyamar sebagai gambar | Jenis berkas diperiksa dari isinya, bukan namanya. SVG ditolak. Hanya berkas yang dirujuk tulisan yang disalin ke situs |
| Origin bersama dengan Cinescope | IndexedDB `blogkelola` dan kunci `bk.*`. Tes otomatis menolak kode yang menyebut `cs.` atau database `cinescope`, dan yang memakai `localStorage.clear()` |
| Skrip pihak ketiga di Kelola | CSP `script-src 'self'`; tidak ada yang dimuat dari luar |
| Token bocor | Hanya token fine-grained, disimpan di perangkat, dikirim hanya ke `api.github.com` di header. Tidak ikut ekspor, disamarkan di log. Token blog terpisah dari token Cinescope |
| Draf terbit tanpa sengaja | Kode draf dan kode terbit memakai alamat repo yang berbeda, dengan pemeriksaan privat atau publik sebelum menulis |
| Tulisan yang ditarik | Peringatan sebelum terbit pertama kali dan setiap kali menarik: isi lama masih bisa ditemukan di riwayat repo |
| Spoiler | Tertutup dengan `<details>`. Cuplikan dan deskripsi tautan diganti kalimat umum. Teksnya tetap ada di sumber halaman dan di data publik |

Dua hal yang ikut publik dan mudah terlewat:

- Judul tulisan atau film ikut tertulis di pesan commit Cinescope 2.6.0. App blog memakai pesan umum tanpa judul.
- Commit dari app Kelola selalu memakai alamat noreply GitHub (langkah 9). Commit lain memuat alamat email akun GitHub, kecuali "Keep my email addresses private" diaktifkan di pengaturan email GitHub. Aktifkan sebelum terbitan pertama.

## Biaya

Rp0. Repo publik mendapat GitHub Pages dan Actions gratis, dan repo privat juga gratis. API AniList dan TMDB gratis untuk pemakaian pribadi. Domain sendiri tidak termasuk rencana ini.

## Di luar cakupan

Komentar, statistik pembaca, RSS, kartu Instagram Story, video, beberapa penulis, dan domain sendiri.

## Anggapan yang dipakai bila tidak dikoreksi

- Mesin pencari boleh mengindeks blog.
- Tulisan juga punya tanda spoiler, dengan perilaku yang sama seperti review.
- Mode terang dan gelap mengikuti perangkat pembaca, kecuali pemilik memilih mode tetap (lihat "Mode dan versi").
- Jumlah isi sampai ribuan masih wajar; halaman depan menampilkan yang terbaru dan sisanya ada di halaman arsip per jenis.
