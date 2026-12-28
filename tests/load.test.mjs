import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rmdir, symlink, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { diskSource } from '../src/build/disk.mjs';
import { DataError } from '../src/shared/data/check.js';
import { loadData } from '../src/shared/data/load.js';
import { mediaName, mediaProblem, mediaType } from '../src/shared/data/media.js';

const disk = diskSource('contoh');
const SITE = 'blog/site.json';
const POST = 'blog/posts/kenapa-aku-suka-cerita-yang-berjalan-pelan.json';
const bytes = s => new TextEncoder().encode(s);

/** Contoh di memori; `change(files)` boleh mengubah, menambah, atau membuang berkas. */
async function memory(change = () => {}) {
  const files = new Map();
  for (const p of await disk.list()) files.set(p, new Uint8Array(await disk.read(p)));
  change(files);
  return { list: async () => [...files.keys()], read: async p => files.get(p) };
}
const edit = (path, fn) => files => {
  const raw = JSON.parse(new TextDecoder().decode(files.get(path)));
  fn(raw);
  files.set(path, bytes(JSON.stringify(raw)));
};
const rejects = async (change, re) => assert.rejects(loadData(await memory(change)), e => {
  assert.ok(e instanceof DataError, String(e));
  assert.match(e.problems.join('\n'), re);
  return true;
});

test('contoh terbaca lengkap, terbaru dulu, tanpa peringatan', async () => {
  const d = await loadData(disk);
  assert.deepEqual([d.reviews.length, d.lists.length, d.posts.length, d.media.size], [11, 4, 3, 4]);
  assert.deepEqual(d.warnings, []);
  assert.ok(d.reviews.every((r, i, a) => !i || a[i - 1].publishedAt >= r.publishedAt));
});

test('blog baru: hanya site.json sudah cukup', async () => {
  const d = await loadData(await memory(f => { for (const p of [...f.keys()]) if (p !== SITE) f.delete(p); }));
  assert.deepEqual([d.reviews, d.lists, d.posts], [[], [], []]);
  assert.equal(d.warnings.length, 1);   // sematan ke tulisan yang tidak ada
});

test('review dan List yang ditarik dari Kelola tidak ikut tampil', async () => {
  const all = await loadData(disk);
  const [review, list] = [all.reviews.find(r => r.slug.startsWith('sousou-no-frieren')), all.lists[0]];
  const d = await loadData(await memory(edit(SITE, r => { r.hidden = [{ type: 'review', id: review.id }, { type: 'list', id: list.id }]; })));
  assert.ok(!d.reviews.some(r => r.id === review.id) && !d.lists.some(l => l.id === list.id));
  assert.deepEqual([d.hidden.reviews[0].id, d.hidden.lists[0].id], [review.id, list.id]);
  assert.match(d.warnings.join(), /tidak punya tujuan/);   // tulisan contoh menautkan review itu
});

test('site.json hilang, gambar hilang, dan teks bukan UTF-8 ditolak', async () => {
  await rejects(f => f.delete(SITE), /site\.json: tidak ada/);
  await rejects(f => { for (const p of [...f.keys()]) if (p.endsWith('.gif')) f.delete(p); }, /gambar tidak ada/);
  await rejects(f => f.set(SITE, new Uint8Array([0xff, 0xfe, 0x00])), /UTF-8/);
});

test('masalah dari beberapa berkas dilaporkan sekaligus, tanpa isi datanya', async () => {
  await rejects(f => {
    edit(SITE, r => { r.theme = 'RAHASIA'; })(f);
    edit('cinescope/reviews.json', r => { r.posts[0].slug = 'RAHASIA'; })(f);
  }, /^(?![\s\S]*RAHASIA)(?=[\s\S]*site\.json)(?=[\s\S]*reviews\.json)/);
});

test('id tulisan ganda ditolak', () => rejects(f => {
  f.set('blog/posts/salinan.json', f.get(POST));
  edit('blog/posts/salinan.json', r => { r.slug = 'salinan'; })(f);
}, /id ganda/));

test('tujuan yang hilang dan berkas tak terpakai hanya peringatan', async () => {
  const d = await loadData(await memory(f => {
    edit('cinescope/reviews.json', r => { r.posts.splice(1, 1); })(f);
    f.set('blog/media/x/a.html', bytes('<script>'));
    f.set('blog/posts/catatan.txt', bytes('x'));
  }));
  assert.equal(d.warnings.length, 3);
  assert.ok(![...d.media.keys()].some(k => k.endsWith('.html')));
});

test('gambar diperiksa dari isinya', async () => {
  const gif = bytes('GIF89a....');
  assert.equal(mediaType(gif), 'gif');
  assert.equal(mediaType(bytes('<svg xmlns="x">')), null);
  const name = await mediaName(gif, 'gif');
  assert.equal(await mediaProblem(name, gif), null);
  assert.match(await mediaProblem(name.replace('.gif', '.png'), gif), /bukan gambar/);
  assert.match(await mediaProblem(name, bytes('<html>')), /bukan gambar/);
  assert.match(await mediaProblem(`${'0'.repeat(32)}.gif`, gif), /tidak cocok/);
  const big = new Uint8Array(8 * 1024 * 1024 + 1);
  big.set(gif);
  assert.match(await mediaProblem(await mediaName(big, 'gif'), big), /8 MB/);
});

test('folder data berupa symlink ditolak', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'blog-link-'));
  await symlink(resolve('contoh/blog'), join(dir, 'blog'), 'junction');
  t.after(async () => { await unlink(join(dir, 'blog')); await rmdir(dir); });
  await assert.rejects(diskSource(dir).list(), /symlink/);
});

test('folder data rusak ditolak', async () => {
  await assert.rejects(loadData(diskSource('tests/fixtures/rusak')), e => e instanceof DataError && e.problems.length >= 14);
});
