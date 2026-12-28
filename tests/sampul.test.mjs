import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { diskSource } from '../src/build/disk.mjs';
import { render } from '../src/build/build.mjs';
import { github } from '../src/kelola/github.js';
import { hiddenItems, setHidden } from '../src/kelola/settings.js';
import { DataError } from '../src/shared/data/check.js';
import { loadData } from '../src/shared/data/load.js';
import { parseReviews as parseCinescope } from '../src/shared/data/reviews.js';
import { LISTS, parseLists, parseReviews, REVIEWS } from '../src/shared/data/sampul.js';
import { checkFile } from '../scripts/check-security.mjs';
import { fakeGitHub } from './github-palsu.mjs';

const BASE = 'https://contoh.example/blog/';
const read = f => JSON.parse(readFileSync(`contoh/${f}`, 'utf8'));
const disk = diskSource('contoh');
const START = new Map();
for (const p of await disk.list()) START.set(p, new Uint8Array(await disk.read(p)));
const load = files => loadData({ list: async () => [...files.keys()], read: async p => files.get(p) });
const withJson = (path, raw) => new Map(START).set(path, new TextEncoder().encode(JSON.stringify(raw)));
const fails = (parse, raw, where) => assert.throws(() => parse(JSON.stringify(raw)), e => e instanceof DataError && e.problems.some(p => p.includes(where)), where);

test('kolom review Sampul diperiksa', () => {
  assert.equal(parseReviews(JSON.stringify(read(REVIEWS))).length, 4);
  for (const [where, change] of [
    ['cover', { cover: 'https://covers.openlibrary.org.jahat.example/a.jpg' }], ['cover', { cover: 'https://image.tmdb.org/a.jpg' }],
    ['cover', { cover: 'data:image/jpeg;base64,AAAA' }], ['link', { link: 'javascript:alert(1)' }], ['kind', { kind: 'film' }], ['kind', { kind: 'book' }],
    ['titleId', { titleId: 'anilist:437' }], ['titleId', { titleId: 'ol-book:OL1W:v2' }], ['creators', { creators: null }], ['repeat', { repeat: undefined }],
    ['finishedOn', { finishedOn: '2026-02-30' }], ['status', { status: 'watching' }], ['review', { review: ' ' }],
  ]) {
    const raw = read(REVIEWS);
    Object.assign(raw.posts[0], change);
    fails(parseReviews, raw, where);
  }
});

test('List Sampul tidak boleh membocorkan rating, dan jenis tiap app tidak tertukar', () => {
  const raw = read(LISTS);
  assert.deepEqual(parseLists(JSON.stringify(raw))[0].items.map(x => x.rating), [90, 94, null]);
  raw.lists[0].showRatings = false;
  fails(parseLists, raw, 'rating');
  const film = read('cinescope/reviews.json');
  Object.assign(film.posts[0], { titleId: 'itunes:5', kind: 'album' });
  fails(parseCinescope, film, 'titleId');
});

test('id atau alamat yang sama di kedua app ditolak', async () => {
  for (const key of ['id', 'slug']) {
    const raw = read(REVIEWS);
    raw.posts[0][key] = read('cinescope/reviews.json').posts[0][key];
    await assert.rejects(load(withJson(REVIEWS, raw)), e => e instanceof DataError && e.problems.join().includes(`ada ${key} review yang sama`));
  }
});

test('halaman Sampul memakai kata yang sesuai jenisnya', async () => {
  const files = await render('contoh', BASE);
  const page = slug => files.get(`r/${slug}/index.html`);
  const album = page('ok-computer-00000001');
  assert.ok(album.includes('Didengar 5 Desember 2026 · Dengar ulang') && album.includes('Radiohead') && album.includes('di Apple Music'));
  assert.ok(album.includes('class="cov sq"') && album.includes('>9,4<'));
  assert.ok(page('vinland-saga-vol-1-00000003').includes('Dibaca 3 Desember 2026 · Masih dibaca'));
  assert.ok(page('bumi-manusia-00000002').includes('di Open Library') && !page('bumi-manusia-00000002').includes('cov sq'));
  assert.ok(page('batman-year-one-00000004').split('<details')[0].includes('Tidak dilanjutkan'));
  const list = files.get('l/teman-akhir-pekan-00000001/index.html');
  assert.ok(list.includes('href="../../r/ok-computer-00000001/"') && list.includes('Pramoedya Ananta Toer'));
  for (const html of [album, list]) assert.deepEqual(checkFile('dist/x.html', html), []);
});

test('review dan List Sampul bisa ditarik dari Kelola tanpa menyentuh berkasnya', async () => {
  const hub = fakeGitHub(START);
  const env = { client: github('rahasia', hub.fetch), who: { login: 'a', email: 'a@users.noreply.github.com' } };
  const [review, list] = [read(REVIEWS).posts[0], read(LISTS).lists[0]];
  await setHidden(env, 'review', review.id, true);
  await setHidden(env, 'list', list.id, true);   // tanda review di atas tidak boleh ikut dirapikan
  const d = await load(hub.files());
  assert.ok(!d.reviews.some(r => r.id === review.id) && !d.lists.some(l => l.id === list.id));
  assert.deepEqual((await hiddenItems(env.client)).map(x => x.title).sort(), [review.title, list.title].sort());
  for (const p of [REVIEWS, LISTS]) assert.deepEqual(hub.files().get(p), START.get(p));
});
