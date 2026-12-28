import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fromDoc, schema, toDoc } from '../src/kelola/doc.js';
import { findReviews, readAnilist } from '../src/kelola/titles.js';
import { exportDrafts, isEmptyDraft, mergeDrafts, newDraft, parseDrafts } from '../src/shared/data/draft.js';
import { mediaOf } from '../src/shared/data/post.js';
import { cleanGif } from '../src/shared/data/gif.js';
import { render } from '../src/build/build.mjs';

const NOW = '2026-12-26T08:00:00.000Z';
const post = JSON.parse(await readFile('contoh/blog/posts/kenapa-aku-suka-cerita-yang-berjalan-pelan.json', 'utf8'));
const { body } = post;
const media = new Map(await Promise.all(mediaOf(post).map(async n => [n, new Uint8Array(await readFile(`contoh/blog/media/${post.id}/${n}`))])));
const draft = (change = {}) => ({ ...newDraft('00000001-aaaa-4aaa-8aaa-aaaaaaaaaaaa', NOW), title: 'Judul', cover: post.cover, body, titles: post.titles, ...change });

test('blok tulisan tidak berubah setelah melewati editor', () => {
  const doc = toDoc(body);
  doc.check();
  assert.deepEqual(fromDoc(doc), body);
  const odd = [
    { type: 'p', text: [] },
    { type: 'p', text: [{ t: 'satu\ndua ' }, { t: 'tebal\nmiring', b: true, i: true, href: 'r/a/' }] },
    { type: 'quote', text: [{ t: 'baris\nbaris' }] },
    { type: 'ol', items: [[], [{ t: 'x' }]] },
  ];
  assert.deepEqual(fromDoc(toDoc(odd)), odd);
  assert.deepEqual(fromDoc(toDoc([])), [{ type: 'p', text: [] }]);
});

test('kutipan beberapa paragraf digabung dengan baris baru', () => {
  const p = t => schema.nodes.paragraph.create(null, schema.text(t));
  const doc = schema.nodes.doc.create(null, [schema.nodes.quote.create(null, [p('a'), p('b')])]);
  assert.deepEqual(fromDoc(doc), [{ type: 'quote', text: [{ t: 'a\nb' }] }]);
});

test('ekspor lalu impor mengembalikan draf yang sama, tanpa catatan perangkat', async () => {
  const json = exportDrafts([draft({ rev: 7 })], media, NOW);
  assert.ok(!json.includes('"rev"'));
  assert.ok(media.size >= 3);
  assert.deepEqual(await parseDrafts(json), { drafts: [draft()], media });
});

test('berkas impor yang rusak ditolak', async () => {
  const bad = change => () => parseDrafts(exportDrafts([draft(change)], media, NOW));
  await assert.rejects(() => parseDrafts('{'), /masalah/);
  await assert.rejects(() => parseDrafts('{"format":"blog-post","version":1}'), /masalah/);
  await assert.rejects(bad({ body: [{ type: 'html', text: [] }] }));
  await assert.rejects(bad({ body: [{ type: 'p', text: [{ t: 'x', href: 'javascript:alert(1)' }] }] }));
  await assert.rejects(bad({ body: [{ type: 'image', src: 'a' }] }));
  await assert.rejects(bad({ titles: [{ ...post.titles[0], cover: 'https://a.example/x.jpg' }] }));
  await assert.rejects(bad({ id: '../x' }));
});

test('impor menolak gambar yang hilang, diganti, atau salah nama', async () => {
  const edit = change => { const o = JSON.parse(exportDrafts([draft()], media, NOW)); change(o); return () => parseDrafts(JSON.stringify(o)); };
  const [name] = media.keys();
  await assert.rejects(edit(o => { delete o.media[name]; }));
  await assert.rejects(edit(o => { delete o.media; }));
  await assert.rejects(edit(o => { o.media[name] = btoa('<script>'); }));
  await assert.rejects(edit(o => { o.media[name] = '%%'; }));
});

test('ekspor dari versi sebelum ada gambar masih bisa diimpor', async () => {
  const text = [{ type: 'p', text: [{ t: 'a' }] }];
  const o = JSON.parse(exportDrafts([draft({ body: text })], media, NOW));
  o.version = 1;
  delete o.media;
  delete o.drafts[0].cover;
  assert.deepEqual((await parseDrafts(JSON.stringify(o))).drafts, [draft({ body: text, cover: null })]);
});

test('GIF yang bersih tidak berubah, yang rusak ditolak', () => {
  const gif = [...media].find(([n]) => n.endsWith('.gif'))[1];
  const clean = cleanGif(gif);
  assert.deepEqual(cleanGif(clean), clean);
  assert.throws(() => cleanGif(gif.subarray(0, 500)), /rusak/);
  assert.throws(() => cleanGif(new TextEncoder().encode('GIF89a')), /rusak/);
});

test('impor tidak pernah menimpa draf yang ada', () => {
  const mine = [draft(), draft({ id: 'b', title: 'Lain' })];
  const r = mergeDrafts(mine, [draft({ updatedAt: '2027-01-01T00:00:00.000Z' }), draft({ id: 'b', title: 'Versi lain' }), draft({ id: 'c', title: 'Baru' })], () => 'id-baru');
  assert.deepEqual([r.same, r.copied, r.added], [1, 1, 1]);
  assert.deepEqual(r.add.map(d => [d.id, d.title]), [['id-baru', 'Versi lain'], ['c', 'Baru']]);
});

test('draf kosong dikenali', () => {
  const blank = newDraft('x', NOW);
  assert.ok(isEmptyDraft(blank) && isEmptyDraft({ ...blank, body: [{ type: 'p', text: [{ t: '  ' }] }, { type: 'ul', items: [[]] }] }));
  assert.ok(!isEmptyDraft({ ...blank, cover: post.cover }) && !isEmptyDraft({ ...blank, body: body.filter(b => b.type === 'gif') }));
  assert.ok(!isEmptyDraft({ ...blank, body: [{ type: 'p', text: [{ t: 'a' }] }] }) && !isEmptyDraft({ ...blank, title: 'a' }));
});

test('jawaban AniList disaring', () => {
  const m = { id: 1, title: { romaji: 'Cowboy Bebop', english: 'Cowboy Bebop' }, seasonYear: 1998, format: 'TV', coverImage: { large: 'https://evil.example/a.jpg' } };
  assert.deepEqual(readAnilist({ data: { Page: { media: [m, null, { id: 'x' }, { id: 2, title: {} }] } } }),
    [{ titleId: 'anilist:1', title: 'Cowboy Bebop', link: 'https://anilist.co/anime/1', cover: null, note: '1998 · TV' }]);
  assert.deepEqual(readAnilist({ errors: [] }), []);
});

test('indeks isi terbit untuk Kelola tidak memuat teks atau rating', async () => {
  const index = JSON.parse((await render('contoh')).get('kelola/isi.json'));
  assert.equal(index.reviews.length, 11);
  assert.deepEqual(Object.keys(index.reviews[0]), ['id', 'slug', 'title', 'titleId', 'cover', 'link', 'publishedAt']);
  assert.deepEqual(findReviews(index.reviews, 'no fri').map(r => r.title), ['Sousou no Frieren']);
});

test('pustaka editor sama dengan yang diperiksa saat diambil', async () => {
  const dir = 'src/kelola/vendor';
  const manifest = JSON.parse(await readFile(`${dir}/manifest.json`, 'utf8'));
  assert.deepEqual((await readdir(dir)).filter(f => f.endsWith('.js')).sort(), Object.keys(manifest).sort());
  for (const [name, { sha256 }] of Object.entries(manifest)) {
    const code = await readFile(`${dir}/${name}`, 'utf8');
    assert.equal(createHash('sha256').update(code).digest('hex'), sha256, name);
    assert.ok(![...code.matchAll(/^(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)/gm)].some(m => !m[1].startsWith('./')), name);
  }
});
