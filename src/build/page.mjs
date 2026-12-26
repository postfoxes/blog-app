// Kerangka HTML halaman publik. Halaman publik tidak memuat JavaScript sama sekali, dan CSP melarangnya.
import { esc } from '../shared/escape.js';

export const PUBLIC_CSP = "default-src 'none'; img-src 'self' https://s4.anilist.co https://image.tmdb.org; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'";

const meta = (name, value) => (value ? `<meta property="${name}" content="${esc(value)}">\n` : '');

/**
 * @param {object} p
 * @param {{ title: string, theme: string }} p.site
 * @param {string|null} p.base alamat lengkap situs, diakhiri "/", atau null bila belum diketahui
 * @param {string} p.path jalan halaman dari akar situs: '' atau 'r/<slug>/'
 * @param {string} p.title
 * @param {string} p.description teks yang boleh terlihat tanpa membuka halaman; jangan pernah isi spoiler
 * @param {string|null} [p.image] alamat lengkap gambar
 * @param {'website'|'article'} [p.type]
 * @param {string} p.body HTML yang sudah aman
 */
export function page({ site, base, path, title, description, image = null, type = 'website', body }) {
  const root = '../'.repeat(path.split('/').length - 1);
  const url = base && base + path;
  return `<!DOCTYPE html>
<html lang="id" data-warna="${esc(site.theme)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${PUBLIC_CSP}">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${url ? `<link rel="canonical" href="${esc(url)}">\n` : ''}${meta('og:type', type)}${meta('og:site_name', site.title)}${meta('og:title', title)}${meta('og:description', description)}${meta('og:url', url)}${meta('og:image', image)}<link rel="stylesheet" href="${root}style.css">
</head>
<body>
${body}
<footer class="w">Gambar dan data judul dari <a href="https://anilist.co/">AniList</a> dan <a href="https://www.themoviedb.org/">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</footer>
</body>
</html>
`;
}

/** Baris atas halaman dalam: nama blog yang membuka halaman depan. */
export const bar = (site, root) => `<div class="w bar"><a href="${root || './'}">${esc(site.title)}</a></div>`;

/** Sampul judul, atau huruf pertamanya bila tidak ada sampul. */
export const coverHtml = r => (r.cover
  ? `<img class="cov" src="${esc(r.cover)}" alt="Sampul ${esc(r.title)}" width="230" height="326">`
  : `<div class="cov blank" aria-hidden="true">${esc([...r.title][0].toUpperCase())}</div>`);
