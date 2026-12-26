// Halaman depan dan arsip per jenis. Hanya memakai cuplikan yang aman; isi spoiler tidak pernah sampai di sini.
import { esc } from '../shared/escape.js';
import { bar, coverHtml, page, SECTIONS } from './page.mjs';
import { longDate, localDay, paragraphs, rating } from './format.mjs';
import { HEART, reviewPath } from './review.mjs';
import { isOwn, mediaPath, minutes, postExcerpt, postPath } from './post.mjs';
import { listFacts, listPath } from './list.mjs';

/** Jumlah isi di halaman depan, di luar tulisan yang disematkan. */
export const HOME_MAX = { posts: 4, reviews: 12, lists: 4 };
const PIN = 'Disematkan';

// `h` adalah tag judul kartu: h3 di halaman depan, h2 di arsip.
function postCard(p, { root, h, pinned }) {
  const image = pinned && p.cover && isOwn(p.cover.src);
  return `<a class="art${pinned ? ' pin' : ''}${image ? ' pic' : ''}" href="${root}${esc(postPath(p))}">${
    image ? `<img src="${root}${esc(mediaPath(p, p.cover.src))}" alt="">` : ''}<div>
<${h}>${esc(p.title)}</${h}>
<p class="ex">${esc(postExcerpt(p, 180))}</p>
<p class="small">${pinned ? `${PIN} · ` : ''}${longDate(localDay(p.publishedAt))} · ${minutes(p)} menit baca</p>
</div></a>`;
}

function reviewCard(r, { root, h, pinned }) {
  const score = r.rating === null ? '' : `<b>${rating(r.rating)}<span class="sr"> dari 10</span></b>`;
  const notes = [pinned && PIN, r.spoiler && 'Ada spoiler'].filter(Boolean).join(' · ');
  return `<a href="${root}${esc(reviewPath(r))}">${coverHtml(r, { small: true })}
${score || r.liked ? `<div class="cap">${score}${r.liked ? HEART : ''}</div>` : ''}<${h}>${esc(r.title)}</${h}>${notes ? `<p class="small">${notes}</p>` : ''}</a>`;
}

function listCard(l, { root, h, pinned }) {
  return `<a class="row" href="${root}${esc(listPath(l))}"><div class="strip">${l.items.slice(0, 5).map(x => coverHtml(x, { small: true })).join('')}</div>
<${h} class="wide">${esc(l.title)}</${h}><p class="small">${pinned ? `${PIN} · ` : ''}${listFacts(l)}</p></a>`;
}

const CARD = {
  posts: { type: 'post', cls: 'arts', html: postCard },
  reviews: { type: 'review', cls: 'revs', html: reviewCard },
  lists: { type: 'list', cls: 'rows', html: listCard },
};

const cards = (key, items, options, isPinned = () => false) => `<div class="${CARD[key].cls}">
${items.map(x => CARD[key].html(x, { ...options, pinned: isPinned(x) })).join('\n')}
</div>`;

export function homePage(data, ctx) {
  const { site, base, sections } = ctx;
  const blocks = sections.map(({ dir, key, name }) => {
    const all = data[key];
    const pins = site.pinned.filter(p => p.type === CARD[key].type).map(p => all.find(x => x.id === p.id)).filter(Boolean);
    const rest = all.filter(x => !pins.includes(x));
    // Tulisan yang disematkan punya kartu sendiri yang lebar. Di jenis lain, sematan hanya pindah ke depan.
    const shown = [...pins, ...rest.slice(0, HOME_MAX[key] - (key === 'posts' ? 0 : pins.length))];
    const more = all.length > shown.length ? `\n<p class="more"><a href="${dir}/">Semua ${name === 'List' ? name : name.toLowerCase()} (${all.length})</a></p>` : '';
    const inner = `<h2>${name}</h2>\n${cards(key, shown, { root: '', h: 'h3' }, x => pins.includes(x))}${more}`;
    return key === 'lists' ? `<section class="shelf sh"><div class="w">\n${inner}\n</div></section>` : `<section class="w sec">\n${inner}\n</section>`;
  });
  return page({
    site, base, path: '', title: site.title, description: site.intro.replace(/\s+/g, ' '),
    body: `<header class="field">
${bar(ctx, '')}
<div class="w hello">
<h1 class="wide">${esc(site.title)}</h1>
${paragraphs(site.intro)}
</div>
</header>
<main>
${blocks.join('\n') || '<p class="w sec">Belum ada tulisan.</p>'}
</main>`,
  });
}

/** GitHub Pages menampilkan berkas ini untuk alamat apa pun yang tidak ada, jadi tautannya memakai jalan lengkap. */
export function notFoundPage(ctx) {
  const { site, base } = ctx;
  const root = new URL(base).pathname;
  return page({
    site, base, path: null, title: `Halaman tidak ada · ${site.title}`, description: '',
    body: `${bar(ctx, root)}
<main class="w">
<header class="lhead">
<h1 class="wide">Halaman tidak ada</h1>
<p class="small">Alamatnya mungkin salah, atau isinya sudah ditarik.</p>
</header>
<p class="more"><a href="${root}">Buka halaman depan</a></p>
</main>`,
  });
}

/** Semua isi satu jenis, dari yang terbaru. */
export function archivePage(dir, data, ctx) {
  const { site, base } = ctx;
  const { key, name } = SECTIONS.find(s => s.dir === dir);
  const inner = `<main class="w">
<header class="lhead">
<h1 class="wide">${name}</h1>
<p class="small">${data[key].length} ${name === 'List' ? name : name.toLowerCase()}</p>
</header>
${cards(key, data[key], { root: '../', h: 'h2' })}
</main>`;
  return page({
    site, base, path: `${dir}/`, title: `${name} · ${site.title}`, description: `Semua ${name === 'List' ? name : name.toLowerCase()} di ${site.title}.`,
    body: key === 'lists' ? `<div class="shelf">\n${bar(ctx, '../', dir)}\n${inner}\n</div>` : `${bar(ctx, '../', dir)}\n${inner}`,
  });
}
