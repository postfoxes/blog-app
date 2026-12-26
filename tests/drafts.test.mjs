import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fromDoc, schema, toDoc } from '../src/kelola/doc.js';
import { findReviews, readAnilist } from '../src/kelola/titles.js';
import { exportDrafts, isEmptyDraft, mergeDrafts, newDraft, parseDrafts } from '../src/shared/data/draft.js';
import { render } from '../src/build/build.mjs';

const NOW = '2026-12-26T08:00:00.000Z';
const post = JSON.parse(await readFile('contoh/blog/posts/kenapa-aku-suka-cerita-yang-berjalan-pelan.json', 'utf8'));
const body = post.body.filter(b => b.type !== 'image' && b.type !== 'gif');
const draft = (change = {}) => ({ ...newDraft('00000001-aaaa-4aaa-8aaa-aaaaaaaaaaaa', NOW), title: 'Judul', body, titles: post.titles, ...change });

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

test('ekspor lalu impor mengembalikan draf yang sama, tanpa catatan perangkat', () => {
  const json = exportDrafts([draft({ rev: 7 })], NOW);
  assert.ok(!json.includes('"rev"'));
  assert.deepEqual(parseDrafts(json), [draft()]);
});

test('berkas impor yang rusak ditolak', () => {
  const bad = change => () => parseDrafts(exportDrafts([draft(change)], NOW));
  assert.throws(() => parseDrafts('{'), /masalah/);
  assert.throws(() => parseDrafts('{"format":"blog-post","version":1}'), /masalah/);
  assert.throws(bad({ body: [{ type: 'html', text: [] }] }));
  assert.throws(bad({ body: [{ type: 'p', text: [{ t: 'x', href: 'javascript:alert(1)' }] }] }));
  assert.throws(bad({ body: [{ type: 'image', src: 'a' }] }));
  assert.throws(bad({ titles: [{ ...post.titles[0], cover: 'https://a.example/x.jpg' }] }));
  assert.throws(bad({ id: '../x' }));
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
  assert.equal(index.reviews.length, 7);
  assert.deepEqual(Object.keys(index.reviews[0]), ['id', 'slug', 'title', 'titleId', 'cover', 'link']);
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
