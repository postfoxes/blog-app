// Halaman satu List: deretan sampul berurutan, bernomor bila berperingkat.
import { esc } from '../shared/escape.js';
import { bar, coverHtml, page } from './page.mjs';
import { clip, dates, rating, size } from './format.mjs';
import { reviewPath } from './review.mjs';

const ROOT = '../../';

export const listPath = l => `l/${l.slug}/`;
export const listFacts = l => `${l.kind === 'ranked' ? 'Berperingkat · ' : ''}${l.items.length} judul`;

export function listPage(l, ctx) {
  const { site, base, reviewOf } = ctx;
  const ranked = l.kind === 'ranked';
  const tag = ranked ? 'ol' : 'ul';
  const items = l.items.map((x, i) => {
    // Rating hanya ada di data bila pemilik blog memilih menampilkannya untuk List ini.
    const score = l.showRatings && x.rating !== null ? `<p class="r2">${rating(x.rating)}<span class="sr"> dari 10</span></p>` : '';
    const inner = `${coverHtml(x, { small: true })}
<div class="cap">${ranked ? `<span class="num${i >= 99 ? ' tiny' : ''}">${i + 1}</span>` : ''}<div><h2>${esc(x.title)}</h2>${x.creators ? `<p class="small">${esc(x.creators)}</p>` : ''}${score}</div></div>`;
    const review = reviewOf.get(x.titleId);
    return `<li>${review ? `<a href="${ROOT}${esc(reviewPath(review))}">${inner}</a>` : inner}</li>`;
  }).join('\n');
  return page({
    site, base, path: listPath(l), type: 'article', image: l.items.find(x => x.cover)?.cover ?? null,
    title: `${l.title} · ${site.title}`,
    description: clip(`${listFacts(l)}: ${l.items.slice(0, 5).map(x => x.title).join(', ')}`, 180),
    body: `<div class="shelf">
${bar(ctx, ROOT)}
<main class="w">
<header class="lhead">
<h1 class="wide${size(l.title)}">${esc(l.title)}</h1>
<p class="small">${listFacts(l)} · ${dates(l)}</p>
</header>
<${tag} class="grid${ranked ? '' : ' plain'}" role="list">
${items}
</${tag}>
</main>
</div>`,
  });
}
