// Kerangka HTML halaman publik. Halaman publik tidak memuat JavaScript sama sekali, dan CSP melarangnya.
import { esc } from '../shared/escape.js';

// covers.openlibrary.org meneruskan gambarnya ke archive.org, jadi keduanya harus diizinkan.
export const PUBLIC_CSP = "default-src 'none'; img-src 'self' https://s4.anilist.co https://image.tmdb.org https://covers.openlibrary.org https://archive.org https://*.archive.org https://*.mzstatic.com; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'";

const SCHEME = { terang: 'light', gelap: 'dark' };

const meta = (name, value) => (value ? `<meta property="${name}" content="${esc(value)}">\n` : '');

/**
 * @param {object} p
 * @param {{ title: string, theme: string, mode?: string }} p.site
 * @param {string|null} p.base alamat lengkap situs, diakhiri "/", atau null bila belum diketahui
 * @param {string|null} p.path jalan halaman dari akar situs: '' atau 'r/<slug>/'; null untuk halaman tanpa alamat tetap (404)
 * @param {string} p.title
 * @param {string} p.description teks yang boleh terlihat tanpa membuka halaman; jangan pernah isi spoiler
 * @param {string|null} [p.image] alamat lengkap gambar
 * @param {'website'|'article'} [p.type]
 * @param {string} p.body HTML yang sudah aman
 */
export function page({ site, base, path, title, description, image = null, type = 'website', body }) {
  const root = path === null ? new URL(base).pathname : '../'.repeat(path.split('/').length - 1);
  const url = path !== null && base ? base + path : null;
  return `<!DOCTYPE html>
<html lang="id" data-warna="${esc(site.theme)}"${SCHEME[site.mode] ? ` data-mode="${esc(site.mode)}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${PUBLIC_CSP}">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="${SCHEME[site.mode] || 'light dark'}">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n` : ''}${path === null ? '<meta name="robots" content="noindex">\n' : ''}${url ? `<link rel="canonical" href="${esc(url)}">\n` : ''}${meta('og:type', type)}${meta('og:site_name', site.title)}${meta('og:title', title)}${meta('og:description', description)}${meta('og:url', url)}${meta('og:image', image)}<link rel="stylesheet" href="${root}style.css">
</head>
<body>
${body}
<footer class="w">${site.author ? `<p>Ditulis oleh ${esc(site.author)}.</p>\n` : ''}Gambar dan data judul dari <a href="https://anilist.co/">AniList</a>, <a href="https://www.themoviedb.org/">TMDB</a>, <a href="https://openlibrary.org/">Open Library</a>, dan <a href="https://music.apple.com/">Apple Music</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</footer>
</body>
</html>
`;
}

/** Jenis isi, urutannya sama di menu dan halaman depan. `dir` juga menjadi alamat arsipnya. */
export const SECTIONS = [
  { dir: 't', key: 'posts', name: 'Tulisan' },
  { dir: 'r', key: 'reviews', name: 'Review' },
  { dir: 'l', key: 'lists', name: 'List' },
];

/**
 * Baris atas: nama blog yang membuka halaman depan, lalu menu arsip. Jenis yang masih kosong tidak ada di menu.
 * @param {{ site: object, sections: typeof SECTIONS }} ctx
 * @param {string} root jalan ke akar situs; kosong berarti halaman depan, yang sudah memuat nama blog sebagai judul
 * @param {string} [current] `dir` arsip yang sedang dibuka
 */
export function bar({ site, sections }, root, current) {
  const links = sections.map(s => `<a href="${root}${s.dir}/"${s.dir === current ? ' aria-current="page"' : ''}>${s.name}</a>`).join('');
  return `<div class="w bar">${root ? `<a class="home" href="${root}">${esc(site.title)}</a>` : ''}${links ? `<nav aria-label="Menu">${links}</nav>` : ''}</div>`;
}

const SOURCES = { 'anilist.co': 'AniList', 'www.themoviedb.org': 'TMDB', 'openlibrary.org': 'Open Library', 'music.apple.com': 'Apple Music' };
/** Nama situs sebuah tautan judul. */
export const sourceName = link => SOURCES[new URL(link).hostname];

/** Sampul album persegi; yang lain berdiri. Tulisan hanya menyimpan alamat sampulnya, tanpa jenis judul. */
export const isSquare = r => r.kind === 'album' || /^https:\/\/is\d-ssl\.mzstatic\.com\//.test(r.cover ?? '');

/**
 * Sampul judul, atau huruf pertamanya bila tidak ada sampul.
 * `small`: sampul di daftar, dimuat saat hampir terlihat; tanpa teks alternatif karena judulnya tertulis di dekatnya.
 */
export const coverHtml = (r, { small = false } = {}) => (r.cover
  ? `<img class="cov${isSquare(r) ? ' sq' : ''}" src="${esc(r.cover)}" alt="${small ? '' : `Sampul ${esc(r.title)}`}" width="230" height="${isSquare(r) ? 230 : 326}"${small ? ' loading="lazy"' : ''}>`
  : `<div class="cov blank${isSquare(r) ? ' sq' : ''}" aria-hidden="true">${esc([...r.title][0].toUpperCase())}</div>`);
