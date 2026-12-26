// Halaman satu review: kepala halaman berisi sampul, judul, dan rating; lalu info tonton; lalu isi.
import { esc } from '../shared/escape.js';
import { bar, page } from './page.mjs';
import { clip, longDate, paragraphs, rating } from './format.mjs';

export const SPOILER = 'Review ini berisi spoiler.';
const STATUS = { watching: 'Masih ditonton', dropped: 'Tidak dilanjutkan' };
const MODE = { binge: 'Binge', live: 'Mengikuti saat tayang' };

export const reviewPath = r => `r/${r.slug}/`;
/** Cuplikan yang aman tampil di luar halaman review. */
export const reviewExcerpt = (r, max) => (r.spoiler ? SPOILER : clip(r.review, max));

export const coverHtml = r => (r.cover
  ? `<img class="cov" src="${esc(r.cover)}" alt="Sampul ${esc(r.title)}" width="230" height="326">`
  : `<div class="cov blank" aria-hidden="true">${esc([...r.title][0].toUpperCase())}</div>`);

const HEART = '<span class="heart" role="img" aria-label="Disukai">♥</span>';
// Kata yang panjang ikut dihitung supaya tidak terpotong di kolom judul yang sempit.
function size(title) {
  const word = Math.max(...title.split(/[\s-]+/).map(w => w.length));
  return title.length > 70 || word > 12 ? ' xlong' : title.length > 32 || word > 8 ? ' long' : '';
}

function facts(r) {
  return [
    `Ditonton ${longDate(r.watchedOn)}`, STATUS[r.status], r.rewatch && 'Tonton ulang', MODE[r.watchMode],
    r.liked && r.rating === null && 'Disukai',
  ].filter(Boolean).join(' · ');
}

export function reviewPage(r, { site, base }) {
  const score = r.rating === null ? '' : `
<p class="score"><b>${rating(r.rating)}<span class="sr"> dari 10</span></b>${r.liked ? HEART : ''}</p>`;
  const text = paragraphs(r.review);
  const source = r.link && (r.link.startsWith('https://anilist.co/') ? 'AniList' : 'TMDB');
  return page({
    site, base, path: reviewPath(r), type: 'article', image: r.cover,
    title: `${r.title}${r.rating === null ? '' : ` (${rating(r.rating)})`} · ${site.title}`,
    description: reviewExcerpt(r, 180),
    body: `<header class="field">
${bar(site, '../../')}
<div class="w rhead${score ? '' : ' nos'}">
${coverHtml(r)}
<div class="rt">
<h1 class="wide${size(r.title)}">${esc(r.title)}</h1>
${r.sub ? `<p class="sub">${esc(r.sub)}</p>\n` : ''}${r.meta ? `<p class="meta">${esc(r.meta)}</p>\n` : ''}</div>${score}
</div>
</header>
<main class="w">
<p class="facts">${esc(facts(r))}</p>
<div class="read">
${r.spoiler ? `<details class="sp" data-nosnippet>
<summary>${SPOILER} <u>Buka review</u></summary>
${text}
</details>` : text}
</div>
${source ? `<p class="source"><a href="${esc(r.link)}">Tentang judul ini di ${source}</a></p>\n` : ''}</main>`,
  });
}
