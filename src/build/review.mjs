// Halaman satu review: kepala halaman berisi sampul, judul, dan rating; lalu info tonton; lalu isi.
import { esc } from '../shared/escape.js';
import { bar, coverHtml, page, sourceName } from './page.mjs';
import { clip, longDate, paragraphs, rating, size } from './format.mjs';

export const SPOILER = 'Review ini berisi spoiler.';
const READ = { done: 'Dibaca', now: 'Masih dibaca', again: 'Baca ulang' };
const WORDS = { book: READ, manga: READ, comic: READ, album: { done: 'Didengar', now: 'Masih didengar', again: 'Dengar ulang' } };
const WATCH = { done: 'Ditonton', now: 'Masih ditonton', again: 'Tonton ulang' };
const MODE = { binge: 'Binge', live: 'Mengikuti saat tayang' };

export const reviewPath = r => `r/${r.slug}/`;
/** Cuplikan yang aman tampil di luar halaman review. */
export const reviewExcerpt = (r, max) => (r.spoiler ? SPOILER : clip(r.review, max));

export const HEART = '<span class="heart" role="img" aria-label="Disukai">♥</span>';
function facts(r) {
  const words = WORDS[r.kind] || WATCH;
  return [
    `${words.done} ${longDate(r.watchedOn)}`, { watching: words.now, ongoing: words.now, dropped: 'Tidak dilanjutkan' }[r.status], r.rewatch && words.again, MODE[r.watchMode],
    r.liked && r.rating === null && 'Disukai',
  ].filter(Boolean).join(' · ');
}

export function reviewPage(r, ctx) {
  const { site, base } = ctx;
  const score = r.rating === null ? '' : `
<p class="score"><b>${rating(r.rating)}<span class="sr"> dari 10</span></b>${r.liked ? HEART : ''}</p>`;
  const text = paragraphs(r.review);
  const source = r.link && sourceName(r.link);
  return page({
    site, base, path: reviewPath(r), type: 'article', image: r.cover,
    title: `${r.title}${r.rating === null ? '' : ` (${rating(r.rating)})`} · ${site.title}`,
    description: reviewExcerpt(r, 180),
    body: `<header class="field">
${bar(ctx, '../../')}
<div class="w rhead${score ? '' : ' nos'}">
${coverHtml(r)}
<div class="rt">
<h1 class="wide${size(r.title)}">${esc(r.title)}</h1>
${r.sub ? `<p class="sub">${esc(r.sub)}</p>\n` : ''}${r.creators ? `<p class="sub">${esc(r.creators)}</p>\n` : ''}${r.meta ? `<p class="meta">${esc(r.meta)}</p>\n` : ''}</div>${score}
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
