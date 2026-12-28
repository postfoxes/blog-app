import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diskSource } from '../src/build/disk.mjs';
import { github, isToken } from '../src/kelola/github.js';
import { ConflictError, fetchPost, missing, publish, slugify, withdraw } from '../src/kelola/publish.js';
import { isTmdbToken, readSeasons, readTmdb } from '../src/kelola/titles.js';
import { DataError } from '../src/shared/data/check.js';
import { newDraft } from '../src/shared/data/draft.js';
import { loadData } from '../src/shared/data/load.js';
import { fakeGitHub } from './github-palsu.mjs';

const disk = diskSource('contoh');
const START = new Map();
for (const p of await disk.list()) START.set(p, new Uint8Array(await disk.read(p)));
const before = await loadData(disk);
const old = before.posts.find(p => p.slug.startsWith('kenapa'));
const text = t => [{ type: 'p', text: [{ t }] }];
const who = { login: 'penulis', email: '42+penulis@users.noreply.github.com' };
const NOW = '2026-12-26T10:00:00.000Z';

function setup(options) {
  const hub = fakeGitHub(START, options);
  const client = github('rahasia', hub.fetch);
  const env = { client, who, known: before.posts.map(({ id, slug }) => ({ id, slug })), now: () => NOW };
  return { hub, client, env, data: () => { const f = hub.files(); return loadData({ list: async () => [...f.keys()], read: async p => f.get(p) }); } };
}
const fresh = (change = {}) => ({ ...newDraft('baru-1', NOW), title: 'Tulisan Pertamaku', body: text('Halo.'), ...change });

test('tulisan baru terbit dalam satu commit dan lolos pemeriksaan pembuat halaman', async () => {
  const { hub, env, data } = setup();
  const [name, bytes] = [...before.media].find(([k]) => k.endsWith('.webp'));
  const src = name.split('/')[1];
  const body = [{ type: 'p', text: [] }, ...text('Halo.'), { type: 'ul', items: [[], [{ t: 'x' }]] }, { type: 'quote', text: [{ t: ' ' }] }];
  const r = await publish(env, fresh({ cover: { src, alt: '' }, body }), new Map([[src, bytes]]));
  assert.equal(r.slug, 'tulisan-pertamaku');
  assert.equal(r.commit, hub.head);
  const d = await data();
  const post = d.posts.find(p => p.id === 'baru-1');
  assert.deepEqual([post.publishedAt, post.updatedAt, post.subtitle], [NOW, NOW, null]);
  assert.deepEqual(post.body, [...text('Halo.'), { type: 'ul', items: [[{ t: 'x' }]] }]);
  assert.ok(d.media.has(`baru-1/${src}`));
  assert.deepEqual([d.reviews.length, d.lists.length, d.posts.length], [before.reviews.length, before.lists.length, before.posts.length + 1]);
  const [last, ...rest] = hub.log();
  assert.equal(rest.length, 1);
  assert.equal(last.message, 'Terbitkan tulisan');
  assert.deepEqual([last.author, last.committer], [{ name: who.login, email: who.email }, { name: who.login, email: who.email }]);
});

test('token hanya ada di header', async () => {
  const { hub, env } = setup();
  await publish(env, fresh(), new Map());
  assert.ok(hub.calls.every(c => c.auth === 'Bearer rahasia' && !c.path.includes('rahasia')));
  await assert.rejects(github('salah', hub.fetch).snapshot(), e => /Token ditolak/.test(e.message) && !e.message.includes('salah'));
});

test('kiriman Cinescope di saat yang sama tidak tertimpa', async () => {
  const { hub, env, data } = setup();
  const reviews = JSON.parse(new TextDecoder().decode(START.get('cinescope/reviews.json')));
  reviews.posts.pop();
  hub.beforePatch = () => hub.push('cinescope/reviews.json', new TextEncoder().encode(JSON.stringify(reviews)));
  await publish(env, fresh(), new Map());
  const d = await data();
  assert.equal(d.reviews.length + d.hidden.reviews.length, before.reviews.length - 1);
  assert.ok(d.posts.some(p => p.id === 'baru-1'));
  assert.deepEqual(hub.log().map(c => c.message), ['Terbitkan tulisan', 'lain', 'awal']);
});

test('memperbarui: alamat dan tanggal terbit tetap, gambar yang tak dipakai dihapus', async () => {
  const { env, data } = setup();
  const { draft, media } = await fetchPost(env, old.id);
  assert.equal(media.size, new Set([...before.media.keys()].filter(k => k.startsWith(old.id))).size);
  await publish(env, { ...draft, title: 'Judul baru', cover: null, body: draft.body.filter(b => b.type !== 'gif') }, media);
  const d = await data();
  const post = d.posts.find(p => p.id === old.id);
  assert.deepEqual([post.slug, post.title, post.publishedAt, post.updatedAt], [old.slug, 'Judul baru', old.publishedAt, NOW]);
  assert.ok(![...d.media.keys()].some(k => k.startsWith(old.id) && k.endsWith('.gif')));
  assert.ok(!d.warnings.some(w => w.includes('tidak dipakai')));
});

test('mengirim ulang versi yang sama tidak membuat commit', async () => {
  const { hub, env } = setup();
  await publish(env, fresh(), new Map());
  const head = hub.head;
  await publish(env, fresh(), new Map());
  assert.equal(hub.head, head);
});

test('versi lain di blog tidak ditimpa tanpa persetujuan', async () => {
  const { env, data } = setup();
  await publish(env, fresh(), new Map());
  // Judul yang berbeda tetap dikenali sebagai tulisan yang sama, walaupun belum ada di isi.json.
  const other = fresh({ title: 'Judul lain', body: text('Versi perangkat lain.') });
  let sha;
  await assert.rejects(publish(env, other, new Map()), e => { sha = e.sha; return e instanceof ConflictError; });
  assert.equal((await data()).posts.find(p => p.id === 'baru-1').title, 'Tulisan Pertamaku');
  await publish(env, other, new Map(), sha);
  const post = (await data()).posts.find(p => p.id === 'baru-1');
  assert.deepEqual([post.title, post.slug], ['Judul lain', 'tulisan-pertamaku']);
});

test('judul yang sama mendapat alamat berbeda', async () => {
  const { env } = setup();
  await publish(env, fresh(), new Map());
  assert.equal((await publish(env, fresh({ id: 'baru-2' }), new Map())).slug, 'tulisan-pertamaku-2');
});

test('menarik menghapus tulisan, gambar, dan sematannya saja', async () => {
  const { hub, env, data } = setup();
  const site = JSON.parse(new TextDecoder().decode(START.get('blog/site.json')));
  const other = site.pinned.filter(p => p.id !== old.id).slice(0, 1);
  hub.push('blog/site.json', new TextEncoder().encode(JSON.stringify({ ...site, pinned: [{ type: 'post', id: old.id }, ...other] })));
  await withdraw(env, old.id);
  const d = await data();
  assert.ok(!d.posts.some(p => p.id === old.id));
  assert.ok(![...hub.files().keys()].some(k => k.includes(old.id)));
  assert.deepEqual(d.site.pinned, other);
  assert.deepEqual([d.site.title, d.reviews.length, d.posts.length], [before.site.title, before.reviews.length, before.posts.length - 1]);
  assert.equal(await fetchPost(env, old.id), null);
});

test('gambar yang hilang atau isi yang tidak sah tidak pernah terkirim', async () => {
  const { hub, env } = setup();
  const head = hub.head;
  await assert.rejects(publish(env, fresh({ cover: { src: `${'0'.repeat(32)}.webp`, alt: '' } }), new Map()), DataError);
  await assert.rejects(publish(env, fresh({ body: [{ type: 'p', text: [{ t: 'x', href: 'javascript:1' }] }] }), new Map()), DataError);
  assert.equal(hub.head, head);
  assert.match(missing(fresh({ title: ' ' })), /judul/);
  assert.match(missing(fresh({ body: [{ type: 'p', text: [] }] })), /isi/);
  assert.equal(missing(fresh()), null);
});

test('token diperiksa: izin tulis, repo publik, dan email asli tidak dipakai', async () => {
  assert.deepEqual(await setup().client.check(), who);
  await assert.rejects(setup({ write: false }).client.check(), /tidak bisa menulis/);
  await assert.rejects(setup({ isPrivate: true }).client.check(), /seharusnya publik/);
  assert.ok(isToken(`github_pat_${'a'.repeat(30)}`) && !isToken(`ghp_${'a'.repeat(20)}`) && !isToken(''));
});

test('app hanya bisa menulis ke folder blog/', async () => {
  const { client } = setup();
  for (const path of ['cinescope/reviews.json', '.github/workflows/publish.yml']) await assert.rejects(client.commit(who, 'x', async () => new Map([[path, 'x']])), /hanya boleh/);
});

test('alamat dari judul', () => {
  assert.equal(slugify('Kenapa “Perfect Blue” Masih Relevan?'), 'kenapa-perfect-blue-masih-relevan');
  assert.equal(slugify('Café d’Été'), 'cafe-dete');
  assert.equal(slugify('葬送のフリーレン'), 'tulisan');
  assert.ok(slugify('kata '.repeat(60)).length <= 70 && slugify('x'.repeat(200)).length === 70);
});

test('jawaban TMDB disaring', () => {
  const rows = readTmdb({ results: [
    { media_type: 'movie', id: 550, title: 'Fight Club', release_date: '1999-10-15', poster_path: '/a.jpg' },
    { media_type: 'tv', id: 5, name: 'Dark', first_air_date: '2017-12-01', poster_path: '"><x' }, { media_type: 'person', id: 1, name: 'x' }, null] });
  assert.deepEqual(rows, [
    { titleId: 'tmdb-movie:550', title: 'Fight Club', link: 'https://www.themoviedb.org/movie/550', cover: 'https://image.tmdb.org/t/p/w342/a.jpg', note: 'Film · 1999' },
    { showId: 5, title: 'Dark', link: 'https://www.themoviedb.org/tv/5', cover: null, note: 'Series · 2017' }]);
  assert.deepEqual(readSeasons(rows[1], { seasons: [{ season_number: 1 }, { season_number: 2, air_date: '2019-06-21' }] }).map(s => [s.titleId, s.title, s.note]),
    [['tmdb-tv:5:1', 'Dark (Musim 1)', ''], ['tmdb-tv:5:2', 'Dark (Musim 2)', '2019']]);
  assert.ok(isTmdbToken('eyJ.a.b') === false && isTmdbToken('eyJa.b.c') && !isTmdbToken('0123456789abcdef'));
});
