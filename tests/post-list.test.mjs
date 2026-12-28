import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, renderSite } from '../src/build/build.mjs';
import { diskSource } from '../src/build/disk.mjs';
import { dates, localDay } from '../src/build/format.mjs';
import { minutes } from '../src/build/post.mjs';
import { splitTrack } from '../src/shared/data/post.js';
import { loadData } from '../src/shared/data/load.js';
import { checkFile } from '../scripts/check-security.mjs';

const BASE = 'https://contoh.example/blog/';
const data = await loadData(diskSource('contoh'));
const files = await render('contoh', BASE);
const SLOW = 'kenapa-aku-suka-cerita-yang-berjalan-pelan';
const slow = data.posts.find(p => p.slug === SLOW);
const html = path => files.get(`${path}/index.html`);
const list = slug => html(`l/${data.lists.find(l => l.slug.startsWith(slug)).slug}`);
const postHtml = async change => (await renderSite({ ...data, posts: [{ ...slow, ...change }] }, BASE)).get(`t/${SLOW}/index.html`);

test('setiap tulisan dan List punya halaman yang lolos pemeriksaan keamanan', () => {
  for (const path of [...data.posts.map(p => `t/${p.slug}`), ...data.lists.map(l => `l/${l.slug}`)]) {
    assert.deepEqual(checkFile(`dist/${path}/index.html`, html(path)), []);
    assert.ok(files.get('index.html').includes(`href="${path}/"`), path);
  }
});

test('semua berkas lokal yang dirujuk halaman benar-benar ada', () => {
  for (const [name, content] of files) {
    if (!name.endsWith('.html') || name.startsWith('kelola/')) continue;
    for (const [, url] of content.matchAll(/(?:src|srcset|href)="([^"]+)"/g)) {
      if (/^https:/.test(url)) continue;
      const path = new URL(url, `https://x.example/blog/${name}`).pathname.replace('/blog/', '');
      assert.ok(files.has(path.endsWith('/') || !path ? `${path}index.html` : path), `${name}: ${url}`);
    }
  }
});

test('tanggal memakai waktu Indonesia Barat', () => {
  assert.equal(localDay('2026-12-24T18:30:00.000Z'), '2026-12-25');
  assert.equal(dates({ publishedAt: '2026-12-24T08:00:00.000Z', updatedAt: '2026-12-24T09:00:00.000Z' }), '24 Desember 2026');
  assert.equal(dates({ publishedAt: '2026-12-24T08:00:00.000Z', updatedAt: '2026-12-26T09:00:00.000Z' }), '24 Desember 2026 · Diperbarui 26 Desember 2026');
});

test('lama baca paling sedikit satu menit', () => {
  const words = n => ({ body: [{ type: 'p', text: [{ t: 'kata '.repeat(n) }] }] });
  assert.deepEqual([1, 200, 900].map(n => minutes(words(n))), [1, 1, 5]);
  assert.equal(minutes({ body: [{ type: 'image' }] }), 1);
});

test('GIF punya bingkai diam untuk pembaca yang mengurangi gerakan', () => {
  const gif = slow.body.find(b => b.type === 'gif');
  const h = html(`t/${SLOW}`);
  assert.ok(h.includes(`<source media="(prefers-reduced-motion: reduce)" srcset="../../media/${slow.id}/${gif.still}">`));
  assert.ok(h.includes(`src="../../media/${slow.id}/${gif.src}"`));
  assert.ok(files.has(`media/${slow.id}/${gif.src}`));
});

test('sampul sendiri dan sampul AniList', async () => {
  assert.ok(html(`t/${SLOW}`).includes(`<meta property="og:image" content="${BASE}media/${slow.id}/${slow.cover.src}">`));
  const src = slow.titles[0].cover;
  const h = await postHtml({ cover: { src, alt: '' } });
  assert.ok(h.includes('class="poster"') && !h.includes('class="hero"') && h.includes(`og:image" content="${src}"`));
  assert.ok(!/og:image|class="(hero|poster)"/.test(await postHtml({ cover: null })));
});

test('isi tulisan di-escape, termasuk format dan tautan', async () => {
  const h = await postHtml({ body: [
    { type: 'p', text: [{ t: '<img onerror=x>\nbaris', b: true, i: true, href: 'https://a.example/?a=1&b=2' }] },
    { type: 'ul', items: [[{ t: '<b>' }]] },
  ] });
  assert.ok(h.includes('<a href="https://a.example/?a=1&amp;b=2"><strong><em>&lt;img onerror=x&gt;<br>baris</em></strong></a>'));
  assert.ok(h.includes('<li>&lt;b&gt;</li>'));
});

test('kartu playlist: isi di-escape, daftar panjang tertutup, sampul ikut terbit', async () => {
  const h = html(`t/${SLOW}`);
  assert.ok(h.includes('Playlist · Spotify · 3 lagu') && h.includes('>Buka di Spotify</a>') && !h.includes('<summary>Lihat'));
  assert.ok(h.includes(`<img class="plart" src="../../media/${slow.id}/${slow.body.find(b => b.type === 'playlist').cover}"`));
  assert.ok(h.includes('<li><b>Contoh lagu satu</b> <span class="ar">Artis A</span> <span class="du">3:51</span></li>'));
  assert.deepEqual(['Lagu - Remastered 2011 - Artis - 03:51', 'Lagu – Artis (1:02:03)', 'Semi-akustik', '- a', 'Lagu 4:05', '4:44 - Artis', '4:44'].map(t => Object.values(splitTrack(t))),
    [['Lagu - Remastered 2011', 'Artis', '3:51'], ['Lagu', 'Artis', '1:02:03'], ['Semi-akustik', null, null], ['- a', null, null], ['Lagu', null, '4:05'], ['4:44', 'Artis', null], ['4:44', null, null]]);
  const made = await postHtml({ body: [{ type: 'playlist', title: '<b>', link: 'https://a.example/?a=1&b=2', note: null, cover: null, tracks: Array(13).fill('<i>') }] });
  assert.ok(made.includes('<h2>&lt;b&gt;</h2>') && made.includes('href="https://a.example/?a=1&amp;b=2">Buka playlist</a>'));
  assert.ok(made.includes('<details><summary>Lihat 13 lagu') && !made.includes('<svg') && made.includes('<li><b>&lt;i&gt;</b></li>') && made.includes('♫') && !made.includes('<i>'));
});

test('tautan ke review yang ditarik menjadi teks biasa', async () => {
  const review = data.reviews.find(r => r.slug.startsWith('sousou'));
  const out = await renderSite({ ...data, reviews: data.reviews.filter(r => r !== review) }, BASE);
  for (const [name, content] of out) if (/^[tl]\/.*html$/.test(name)) assert.ok(!content.includes(review.slug), name);
  assert.ok(out.get(`t/${SLOW}/index.html`).includes('waktu menonton Sousou no Frieren.'));
});

test('isi tulisan spoiler hanya ada di bagian tertutup', () => {
  const [head, rest] = html('t/akhir-yang-tidak-kuduga').split('<details class="sp" data-nosnippet>');
  assert.ok(!head.includes('CONTOH-SPOILER') && head.includes('content="Tulisan ini berisi spoiler."'));
  assert.ok(rest.split('</details>')[0].includes('CONTOH-SPOILER') && !rest.split('</details>')[1].includes('CONTOH-SPOILER'));
});

test('nomor hanya di List berperingkat, rating hanya bila dipilih', () => {
  const [ranked, plain, rated] = ['anime-yang', 'cocok', 'tiga'].map(list);
  assert.ok(ranked.includes('<ol class="grid"') && ranked.includes('<span class="num">7</span>') && !ranked.includes('class="r2"'));
  assert.ok(plain.includes('<ul class="grid plain"') && !plain.includes('class="num"') && !plain.includes('class="r2"'));
  assert.equal(rated.match(/class="r2"/g).length, 2);   // satu judul tanpa rating
  assert.ok(rated.includes('>9,2<'));
});

test('judul di List membuka review bila ada', () => {
  const h = list('anime-yang');
  assert.ok(h.includes('href="../../r/perfect-blue-00000001/"'));
  assert.match(h, /<li><img[^>]*>\n<div class="cap"><span class="num">2<\/span><div><h2>MONSTER/);
});
