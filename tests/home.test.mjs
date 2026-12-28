import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, renderSite } from '../src/build/build.mjs';
import { diskSource } from '../src/build/disk.mjs';
import { HOME_MAX } from '../src/build/home.mjs';
import { loadData } from '../src/shared/data/load.js';
import { checkFile } from '../scripts/check-security.mjs';

const BASE = 'https://contoh.example/blog/';
const data = await loadData(diskSource('contoh'));
const files = await render('contoh', BASE);
const home = files.get('index.html');
const count = (html, re) => (html.match(re) || []).length;
const many = (list, n) => Array.from({ length: n }, (_, i) => ({ ...list[0], id: `x${i}`, slug: `isi-${i}`, title: `Isi ${i}` }));

test('isi spoiler tidak ada di berkas mana pun selain halamannya sendiri', () => {
  const found = [...files].filter(([, c]) => c.includes('CONTOH-SPOILER')).map(([name]) => name).sort();
  assert.deepEqual(found, ['r/batman-year-one-00000004/index.html', 'r/sousou-no-frieren-00000002/index.html', 't/akhir-yang-tidak-kuduga/index.html']);
  for (const name of found) assert.ok(!files.get(name).split('<details')[0].includes('CONTOH-SPOILER'));
  assert.ok(home.includes('Tulisan ini berisi spoiler.') && home.includes('Ada spoiler'));
});

test('halaman depan dan arsip lolos pemeriksaan keamanan, dan arsip memuat semua isi', () => {
  for (const f of ['index.html', 't/index.html', 'r/index.html', 'l/index.html']) assert.deepEqual(checkFile(`dist/${f}`, files.get(f)), []);
  for (const [dir, all] of [['t', data.posts], ['r', data.reviews], ['l', data.lists]]) {
    for (const x of all) assert.ok(files.get(`${dir}/index.html`).includes(`href="../${dir}/${x.slug}/"`), x.slug);
    assert.ok(files.get(`${dir}/index.html`).includes(`href="../${dir}/" aria-current="page"`));
  }
});

test('sematan berada di depan dan tidak muncul dua kali', async () => {
  assert.equal(count(home, /class="art pin pic"/g), 1);
  const review = data.reviews.at(-1);
  const list = data.lists.at(-1);
  const site = { ...data.site, pinned: [{ type: 'review', id: review.id }, { type: 'list', id: list.id }, { type: 'post', id: '0000dead-3333-4333-8333-333333333333' }] };
  const html = (await renderSite({ ...data, site })).get('index.html');
  assert.equal(html.match(/href="(r\/[^"]+\/)"/)[1], `r/${review.slug}/`);
  assert.equal(html.match(/href="(l\/[^"]+\/)"/)[1], `l/${list.slug}/`);
  assert.equal(html.split(`href="r/${review.slug}/"`).length, 2);
  assert.equal(count(html, /Disematkan/g), 2);   // sematan yang tujuannya hilang dilewati
});

test('halaman depan hanya memuat yang terbaru, dengan tautan ke arsip', async () => {
  const html = (await renderSite({ ...data, reviews: many(data.reviews, 40), lists: many(data.lists, 9), posts: many(data.posts, 9), site: { ...data.site, pinned: [{ type: 'post', id: 'x8' }] } })).get('index.html');
  assert.equal(count(html, /href="r\/isi-/g), HOME_MAX.reviews);
  assert.equal(count(html, /href="l\/isi-/g), HOME_MAX.lists);
  assert.equal(count(html, /href="t\/isi-/g), HOME_MAX.posts + 1);
  assert.ok(html.includes('<a href="r/">Semua review (40)</a>') && html.includes('Semua List (9)'));
  assert.ok(!home.includes('class="more"'));
});

test('jenis yang kosong tidak punya menu, bagian, atau arsip', async () => {
  const out = await renderSite({ ...data, lists: [], posts: [], media: new Map() });
  assert.ok(!out.has('l/index.html') && !out.has('t/index.html') && out.has('r/index.html'));
  assert.ok(!/href="(l|t)\/"|<h2>(List|Tulisan)/.test(out.get('index.html')));
  const empty = (await renderSite({ ...data, reviews: [], lists: [], posts: [], site: { ...data.site, intro: '', author: '' } })).get('index.html');
  assert.ok(empty.includes('Belum ada tulisan.') && !empty.includes('<nav') && !empty.includes('name="description"') && !empty.includes('Ditulis oleh'));
});

test('pratinjau tautan halaman depan', () => {
  assert.ok(home.includes(`<meta property="og:url" content="${BASE}">`) && home.includes('<meta property="og:title" content="Catatan Tontonan">'));
  assert.ok(home.includes(`name="description" content="${data.site.intro}"`));
});
