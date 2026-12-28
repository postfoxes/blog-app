// Halaman satu tulisan: judul, sampul bila ada, isi, lalu judul yang dibahas.
import { serviceOf, splitTrack } from '../shared/data/post.js';
import { esc } from '../shared/escape.js';
import { bar, coverHtml, isSquare, page, sourceName } from './page.mjs';
import { clip, dates } from './format.mjs';
import { reviewPath } from './review.mjs';

const SPOILER = 'Tulisan ini berisi spoiler.';
const ROOT = '../../';

export const postPath = p => `t/${p.slug}/`;
export const mediaPath = (post, name) => `media/${post.id}/${name}`;
export const isOwn = src => !src.startsWith('https://');

const plain = runs => runs.map(r => r.t).join('');
const textOf = post => post.body.map(b => (b.text ? plain(b.text) : b.items ? b.items.map(plain).join(' ') : '')).filter(Boolean).join(' ');

/** Lama baca dalam menit, dengan 200 kata per menit. */
export const minutes = post => Math.max(1, Math.round((textOf(post).match(/\S+/g) || []).length / 200));
/** Cuplikan yang aman tampil di luar halaman tulisan. */
export const postExcerpt = (post, max) => (post.spoiler ? SPOILER : clip(post.subtitle || textOf(post) || post.title, max));

/** @param {object[]} runs @param {Set<string>} paths halaman yang ada; tautan ke halaman yang sudah ditarik menjadi teks biasa */
function inline(runs, paths) {
  return runs.map(r => {
    let h = esc(r.t).replace(/\n/g, '<br>');
    if (r.i) h = `<em>${h}</em>`;
    if (r.b) h = `<strong>${h}</strong>`;
    if (!r.href) return h;
    if (r.href.startsWith('https://')) return `<a href="${esc(r.href)}">${h}</a>`;
    return paths.has(r.href) ? `<a href="${ROOT}${esc(r.href)}">${h}</a>` : h;
  }).join('');
}

function figure(b, post) {
  const url = name => esc(ROOT + mediaPath(post, name));
  // Gambar mendatar mengisi kolom. Gambar kecil dan gambar berdiri tidak dibesarkan.
  const fill = b.width >= 400 && b.width >= b.height ? ' class="fill"' : '';
  const img = `<img${fill} src="${url(b.src)}" alt="${esc(b.alt)}" width="${b.width}" height="${b.height}" loading="lazy">`;
  return `<figure>${b.type === 'gif' ? `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${url(b.still)}">${img}</picture>` : img}${
    b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}</figure>`;
}

/** Daftar lagu yang panjang tertutup dulu, supaya tulisan di bawahnya tetap mudah dicapai. */
const TRACKS_OPEN = 12;
const CLOCK = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="7"/><path d="M8 4v4l2.5 1.5"/></svg>';
function playlist(b, post) {
  const service = serviceOf(b.link);
  const count = b.tracks.length;
  const tracks = b.tracks.map(splitTrack);
  const timed = tracks.some(t => t.time);
  const rows = `<div class="plt" aria-hidden="true"><span>#</span><span>Judul</span>${timed ? CLOCK : ''}</div>
<ol>${tracks.map(t => `<li><b>${esc(t.name)}</b>${t.artist ? ` <span class="ar">${esc(t.artist)}</span>` : ''}${t.time ? ` <span class="du">${t.time}</span>` : ''}</li>`).join('')}</ol>`;
  const art = b.cover && esc(ROOT + mediaPath(post, b.cover));
  return `<section class="pl">
<div class="plh">${art ? `<img class="plbg" src="${art}" alt="" loading="lazy"><img class="plart" src="${art}" alt="" width="184" height="184" loading="lazy">` : '<span class="plart" aria-hidden="true">♫</span>'}<div>
<p class="small">${['Playlist', service, count && `${count} lagu`].filter(Boolean).join(' · ')}</p>
<h2>${esc(b.title)}</h2>
${b.note ? `<p>${esc(b.note).replace(/\n/g, '<br>')}</p>\n` : ''}</div></div>
<a class="go" href="${esc(b.link)}">${service ? `Buka di ${service}` : 'Buka playlist'}</a>
${!count ? '' : count <= TRACKS_OPEN ? `${rows}\n` : `<details><summary>Lihat ${count} lagu</summary>${rows}</details>\n`}</section>`;
}

function block(b, post, paths) {
  switch (b.type) {
    case 'p': case 'h2': return `<${b.type}>${inline(b.text, paths)}</${b.type}>`;
    case 'quote': return `<blockquote>${inline(b.text, paths)}</blockquote>`;
    case 'ul': case 'ol': return `<${b.type}>${b.items.map(x => `<li>${inline(x, paths)}</li>`).join('')}</${b.type}>`;
    case 'image': case 'gif': return figure(b, post);
    case 'playlist': return playlist(b, post);
    default: throw new Error('Jenis blok tidak dikenal.');
  }
}

function hero(post) {
  const { cover } = post;
  if (!cover) return '';
  return isOwn(cover.src)
    ? `<img class="hero" src="${esc(ROOT + mediaPath(post, cover.src))}" alt="${esc(cover.alt)}">\n`
    : `<div class="poster"><img class="cov${isSquare({ cover: cover.src }) ? ' sq' : ''}" src="${esc(cover.src)}" alt="${esc(cover.alt)}"></div>\n`;
}

function about(post, reviewOf) {
  if (!post.titles.length) return '';
  const rows = post.titles.map(t => {
    const review = reviewOf.get(t.titleId);
    const href = review ? ROOT + reviewPath(review) : t.link;
    const label = review ? 'Baca review' : t.link ? sourceName(t.link) : '';
    const inner = `${coverHtml(t, { small: true })}<span>${esc(t.title)}</span><span class="small">${label}</span>`;
    return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : `<div>${inner}</div>`}</li>`;
  }).join('\n');
  return `<aside class="about">\n<h2>Dibahas di tulisan ini</h2>\n<ul>\n${rows}\n</ul>\n</aside>\n`;
}

export function postPage(post, ctx) {
  const { site, base, reviewOf, paths } = ctx;
  const { cover } = post;
  const body = post.body.map(b => block(b, post, paths)).join('\n');
  return page({
    site, base, path: postPath(post), type: 'article',
    image: cover && (isOwn(cover.src) ? base && base + mediaPath(post, cover.src) : cover.src),
    title: `${post.title} · ${site.title}`,
    description: postExcerpt(post, 180),
    body: `${bar(ctx, ROOT)}
<main class="w">
<article>
<header class="thead">
<h1>${esc(post.title)}</h1>
${post.subtitle ? `<p class="sub">${esc(post.subtitle)}</p>\n` : ''}<p class="small">${dates(post)} · ${minutes(post)} menit baca</p>
</header>
${hero(post)}<div class="read">
${post.spoiler ? `<details class="sp" data-nosnippet>
<summary>${SPOILER} <u>Buka tulisan</u></summary>
${body}
</details>` : body}
</div>
</article>
${about(post, reviewOf)}</main>`,
  });
}
