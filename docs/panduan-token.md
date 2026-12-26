# Membuat token untuk app Kelola

Token dibuat dan dimasukkan sendiri oleh pemilik blog. Jangan mengirim token lewat chat, email, atau menyimpannya di repo.

## GitHub (wajib untuk menerbitkan)

1. Buka <https://github.com/settings/personal-access-tokens/new>.
2. **Token name:** bebas, misalnya `blog-kelola-hp`. Buat satu token untuk setiap perangkat, supaya bisa dicabut satu per satu.
3. **Expiration:** 90 hari atau kurang.
4. **Repository access:** pilih **Only select repositories**, lalu pilih **`postfoxes/blog`** saja. Jangan memilih `blog-app` atau `media-notelist`.
5. **Permissions**, bagian Repository: tambahkan **Contents** dengan akses **Read and write**. Metadata (Read-only) ikut otomatis. Jangan menambahkan izin lain.
6. Tekan **Generate token**, lalu salin tokennya. GitHub hanya menampilkannya sekali.
7. Di app Kelola, buka **Koneksi**, tempel di **Token GitHub**, lalu tekan **Hubungkan**.

Bila perangkat hilang atau token bocor, buka <https://github.com/settings/personal-access-tokens>, pilih tokennya, lalu hapus. Menekan **Putuskan** di app hanya menghapus token dari perangkat itu.

Yang bisa dilakukan token ini bila bocor: mengubah atau menghapus isi repo `blog`. Token tidak bisa mengubah kode, workflow, Cinescope, atau repo lain.

## Cadangan draf (opsional)

1. Buka <https://github.com/new>. Isi nama `blog-draf`, pilih **Private**, centang **Add README**, lalu buat reponya. Jangan pernah mengubahnya menjadi publik.
2. Buka <https://github.com/settings/personal-access-tokens>, pilih token yang sudah dipakai app, lalu tambahkan `postfoxes/blog-draf` di **Repository access**. Izinnya tetap **Contents: Read and write**. Tokennya tidak berubah, jadi tidak perlu dipasang lagi.
3. Di app Kelola, buka **Koneksi**, lalu tekan **Aktifkan cadangan**.
4. Ulangi langkah 2 dan 3 untuk token dan app di perangkat lain.

Setelah itu, token yang bocor juga bisa membaca dan menghapus cadangan draf.

## TMDB (opsional, untuk mencari film dan series)

1. Masuk ke TMDB, lalu buka <https://www.themoviedb.org/settings/api>.
2. Salin **API Read Access Token**, yaitu teks panjang yang diawali `eyJ`. **API Key** yang pendek tidak dipakai.
3. Di app Kelola, buka **Koneksi**, lalu tempel di **Token TMDB**.
