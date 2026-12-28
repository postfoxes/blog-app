import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DataError } from '../src/shared/data/check.js';
import { parseReviews } from '../src/shared/data/reviews.js';
import { parseLists } from '../src/shared/data/lists.js';
import { parseSite } from '../src/shared/data/site.js';
import { isHref, parsePost, serviceOf } from '../src/shared/data/post.js';

const POST = 'blog/posts/kenapa-aku-suka-cerita-yang-berjalan-pelan.json';
const read = f => JSON.parse(readFileSync(`contoh/${f}`, 'utf8'));
const KINDS = {
  review: { raw: () => read('cinescope/reviews.json'), parse: parseReviews },
  list: { raw: () => read('cinescope/lists.json'), parse: parseLists },
  site: { raw: () => read('blog/site.json'), parse: parseSite },
  post: { raw: () => read(POST), parse: json => parsePost(POST, json) },
};
const run = (kind, change = () => {}) => {
  const raw = KINDS[kind].raw();
  return KINDS[kind].parse(JSON.stringify(change(raw) ?? raw));
};

for (const kind of Object.keys(KINDS)) {
  test(`${kind}: contoh diterima`, () => assert.ok(run(kind)));
  test(`${kind}: JSON rusak, format lain, dan versi lebih baru ditolak`, () => {
    for (const bad of ['', '{', 'null', '[]', '"x"']) assert.throws(() => KINDS[kind].parse(bad), DataError, bad);
    assert.throws(() => run(kind, r => { r.format = 'lain'; }), DataError);
    assert.throws(() => run(kind, r => { r.version = 99; }), e => /lebih baru/.test(e.problems[0]));
  });
}

test('kolom yang tidak dikenal tidak ikut terbawa', () => {
  const [p] = run('review', r => { r.posts[0].rahasia = 'x'; });
  assert.ok(!('rahasia' in p));
  assert.ok(!('html' in run('post', r => { r.body[0].html = '<b>'; }).body[0]));
});

test('karakter kendali dibuang, baris baru disamakan, waktu dijadikan UTC', () => {
  const [p] = run('review', r => { Object.assign(r.posts[0], { review: ' a\u0000\r\nb\u0007 ', publishedAt: '2026-12-20T07:00:00+07:00' }); });
  assert.equal(p.review, 'a\nb');
  assert.equal(p.publishedAt, '2026-12-20T00:00:00.000Z');
});

// Tiap baris: jenis, nama, perubahan yang membuatnya salah, letak masalah yang harus dilaporkan.
const p0 = o => r => { Object.assign(r.posts[0], o); };
const l0 = o => r => { Object.assign(r.lists[0], o); };
const top = o => r => { Object.assign(r, o); };
const body = b => r => { r.body = [b]; };
const pic = { type: 'image', src: `${'a'.repeat(32)}.webp`, alt: '', caption: null, width: 10, height: 10 };
const songs = { type: 'playlist', title: 'Malam', link: 'https://open.spotify.com/playlist/1', note: null, cover: null, tracks: [] };
const BAD = [
  ['review', 'rating pecahan', p0({ rating: 8.5 }), 'rating'],
  ['review', 'rating di luar rentang', p0({ rating: 101 }), 'rating'],
  ['review', 'rating berupa teks', p0({ rating: '85' }), 'rating'],
  ['review', 'rating hilang', r => { delete r.posts[0].rating; }, 'rating'],
  ['review', 'slug keluar folder', p0({ slug: '../../index' }), 'slug'],
  ['review', 'slug ganda', r => { r.posts[1].slug = r.posts[0].slug; }, 'slug ganda'],
  ['review', 'id ganda', r => { r.posts[1].id = r.posts[0].id; }, 'id ganda'],
  ['review', 'sampul dari situs lain', p0({ cover: 'https://s4.anilist.co.jahat.example/a.jpg' }), 'cover'],
  ['review', 'sampul memutus atribut', p0({ cover: 'https://s4.anilist.co/a" onerror="x' }), 'cover'],
  ['review', 'tautan javascript', p0({ link: 'javascript:alert(1)' }), 'link'],
  ['review', 'jenis tidak cocok dengan titleId', p0({ kind: 'film' }), 'kind'],
  ['review', 'titleId salah', p0({ titleId: 'anilist:0' }), 'titleId'],
  ['review', 'tanggal yang tidak ada', p0({ watchedOn: '2026-02-30' }), 'watchedOn'],
  ['review', 'waktu tanpa zona', p0({ publishedAt: '2026-12-20T07:00:00' }), 'publishedAt'],
  ['review', 'review kosong', p0({ review: ' \n ' }), 'review'],
  ['review', 'review terlalu panjang', p0({ review: 'a'.repeat(10_001) }), 'review'],
  ['review', 'spoiler bukan boolean', p0({ spoiler: 'tidak' }), 'spoiler'],
  ['review', 'posts bukan daftar', top({ posts: {} }), 'posts'],
  ['review', 'isi posts bukan objek', top({ posts: [null] }), 'posts[0]'],
  ['list', 'rating bocor saat showRatings mati', r => { r.lists[0].items[0].rating = 85; }, 'rating'],
  ['list', 'rating null pun ditolak saat showRatings mati', r => { r.lists[0].items[0].rating = null; }, 'rating'],
  ['list', 'rating hilang saat showRatings hidup', l0({ showRatings: true }), 'rating'],
  ['list', 'judul ganda', r => { r.lists[0].items.push(r.lists[0].items[0]); }, 'titleId ganda'],
  ['list', 'List kosong', l0({ items: [] }), 'items'],
  ['list', 'judul List terlalu panjang', l0({ title: 'a'.repeat(61) }), 'title'],
  ['list', 'jenis List lain', l0({ kind: 'podium' }), 'kind'],
  ['site', 'warna di luar pilihan', top({ theme: 'red;}' }), 'theme'],
  ['site', 'warna dari prototype', top({ theme: 'constructor' }), 'theme'],
  ['site', 'perkenalan terlalu panjang', top({ intro: 'a'.repeat(501) }), 'intro'],
  ['site', 'empat sematan', top({ pinned: ['a', 'b', 'c', 'd'].map(id => ({ type: 'post', id })) }), 'pinned'],
  ['site', 'sematan ganda', top({ pinned: [{ type: 'post', id: 'a' }, { type: 'post', id: 'a' }] }), 'pinned'],
  ['site', 'menyembunyikan tulisan', top({ hidden: [{ type: 'post', id: 'a' }] }), 'hidden'],
  ['site', 'daftar yang ditarik hilang', r => { delete r.hidden; }, 'hidden'],
  ['post', 'slug berbeda dari nama berkas', top({ slug: 'lain' }), 'slug'],
  ['post', 'tulisan tanpa isi', top({ body: [] }), 'body'],
  ['post', 'blok HTML', body({ type: 'html', html: '<b>' }), 'type'],
  ['post', 'tautan javascript', body({ type: 'p', text: [{ t: 'x', href: 'javascript:alert(1)' }] }), 'href'],
  ['post', 'format tebal bukan boolean', body({ type: 'p', text: [{ t: 'x', b: 'ya' }] }), '.b'],
  ['post', 'potongan teks kosong', body({ type: 'p', text: [{ t: '' }] }), '.t'],
  ['post', 'gambar keluar folder', body({ ...pic, src: '../../rahasia.png' }), 'src'],
  ['post', 'gambar SVG', body({ ...pic, src: `${'a'.repeat(32)}.svg` }), 'src'],
  ['post', 'GIF tanpa bingkai diam', body({ ...pic, type: 'gif', src: `${'a'.repeat(32)}.gif` }), 'still'],
  ['post', 'playlist dengan tautan javascript', body({ ...songs, link: 'javascript:alert(1)' }), 'link'],
  ['post', 'playlist dengan tautan dalam blog', body({ ...songs, link: 'r/a/' }), 'link'],
  ['post', 'playlist tanpa nama', body({ ...songs, title: ' ' }), 'title'],
  ['post', 'sampul playlist dari situs lain', body({ ...songs, cover: 'https://i.scdn.co/a.jpg' }), 'cover'],
  ['post', 'sampul playlist hilang', body({ ...songs, cover: undefined }), 'cover'],
  ['post', 'lagu berupa objek', body({ ...songs, tracks: [{}] }), 'tracks[0]'],
  ['post', 'terlalu banyak lagu', body({ ...songs, tracks: Array(301).fill('a') }), 'tracks'],
  ['post', 'sampul dari situs lain', top({ cover: { src: 'https://jahat.example/a.jpg', alt: '' } }), 'cover.src'],
];
for (const [kind, name, change, where] of BAD) {
  test(`${kind} ditolak: ${name}`, () => {
    assert.throws(() => run(kind, change), e => {
      assert.ok(e instanceof DataError, String(e));
      assert.ok(e.problems.some(p => p.includes(where)), e.problems.join('\n'));
      return true;
    });
  });
}

test('layanan playlist dikenali dari alamatnya', () => {
  const names = ['open.spotify.com/playlist/1', 'music.youtube.com/playlist?list=1', 'www.youtube.com/playlist?list=1', 'music.apple.com/id/playlist/a', 'open.spotify.com.jahat.example/1', 'a.example'];
  assert.deepEqual(names.map(n => serviceOf(`https://${n}`)), ['Spotify', 'YouTube Music', 'YouTube', 'Apple Music', null, null]);
});

test('tautan tulisan', () => {
  for (const ok of ['https://anilist.co/', 'https://id.wikipedia.org/wiki/Film?a=1#b', 'r/perfect-blue-1/', 't/a/', 'l/a-b/']) assert.ok(isHref(ok), ok);
  for (const bad of ['http://a.com', '//a.com', '/a', 'data:text/html,x', 'JAVASCRIPT:x', 'https://', 'https://u:p@a.com/', 'https://a.com/ x', 'https://a.com/"x', 'r/../a/', 'r/a', 'kelola/', null]) assert.ok(!isHref(bad), String(bad));
});
