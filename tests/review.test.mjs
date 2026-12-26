import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clip, longDate, paragraphs, rating } from '../src/build/format.mjs';
import { checkBase, render, renderSite } from '../src/build/build.mjs';
import { diskSource } from '../src/build/disk.mjs';
import { reviewPage } from '../src/build/review.mjs';
import { SECTIONS } from '../src/build/page.mjs';
import { loadData } from '../src/shared/data/load.js';
import { checkFile } from '../scripts/check-security.mjs';

const BASE = 'https://contoh.example/blog/';
const data = await loadData(diskSource('contoh'));
const sample = slug => data.reviews.find(r => r.slug.startsWith(slug));
const html = (slug, change = {}) => reviewPage({ ...sample(slug), ...change }, { ...data, base: BASE, sections: SECTIONS });

test('angka, tanggal, cuplikan, dan paragraf', () => {
  assert.deepEqual([10, 85, 90, 100].map(rating), ['1,0', '8,5', '9,0', '10,0']);
  assert.equal(longDate('2026-08-07'), '7 Agustus 2026');
  assert.equal(clip('satu  dua\ntiga', 50), 'satu dua tiga');
  assert.equal(clip('satu dua tiga empat', 14), 'satu dua tiga…');
  assert.ok(clip('😀'.repeat(50), 20).isWellFormed());
  assert.equal(paragraphs('a\nb\n \n\nc <i>'), '<p>a<br>b</p>\n<p>c &lt;i&gt;</p>');
});

test('setiap review punya halaman yang lolos pemeriksaan keamanan', async () => {
  const files = await render('contoh', BASE);
  for (const r of data.reviews) {
    const name = `r/${r.slug}/index.html`;
    assert.deepEqual(checkFile(`dist/${name}`, files.get(name)), []);
    assert.ok(files.get('index.html').includes(`href="r/${r.slug}/"`));
  }
});

test('rating ada di kepala halaman, sebelum teks review', () => {
  const h = html('perfect-blue');
  assert.ok(h.indexOf('>8,5<') > 0 && h.indexOf('>8,5<') < h.indexOf('</header>'));
  assert.ok(h.includes('Ditonton 20 Desember 2026 · Tonton ulang'));
  assert.ok(h.includes(`<meta property="og:url" content="${BASE}r/perfect-blue-00000001/">`));
  assert.ok(h.includes('href="../../style.css"'));
});

test('tanpa rating tidak ada tempat rating, dan suka pindah ke info tonton', () => {
  const h = html('sonny-boy', { liked: true });
  assert.ok(!h.includes('class="score"') && h.includes('rhead nos'));
  assert.match(h, /class="facts">[^<]*Disukai/);
  assert.ok(!/null|undefined/.test(h));
});

test('teks spoiler hanya ada di dalam bagian yang tertutup', () => {
  const h = html('sousou-no-frieren');
  const [head, rest] = h.split('<details class="sp" data-nosnippet>');
  assert.ok(rest.includes('CONTOH-SPOILER'));
  assert.ok(!head.includes('CONTOH-SPOILER') && head.includes('content="Review ini berisi spoiler."'));
  assert.ok(!rest.split('</details>')[1].includes('CONTOH-SPOILER'));
});

test('tanpa sampul, tautan, dan info judul tetap rapi', () => {
  const h = html('film-pendek', { meta: '' });
  assert.ok(h.includes('class="cov blank"') && !h.includes('og:image') && !h.includes('class="source"') && !h.includes('class="meta"'));
  assert.ok(h.includes('Tidak dilanjutkan'));
  assert.ok(h.includes('Tanda &lt;b&gt;, &amp; dan &quot;kutip&quot;'));
});

test('ukuran judul mengikuti panjang judul dan kata terpanjang', () => {
  const cls = title => html('perfect-blue', { title }).match(/<h1 class="([^"]*)"/)[1];
  assert.equal(cls('PERFECT BLUE'), 'wide');
  assert.equal(cls('Neon Genesis Evangelion'), 'wide long');
  assert.equal(cls('Koyaanisqatsi'), 'wide xlong');
  assert.equal(cls('Kata '.repeat(20).trim()), 'wide xlong');
});

test('review yang ditarik tidak punya halaman', async () => {
  const id = sample('odd-taxi').id;
  assert.ok(id);
  const files = await renderSite({ ...data, reviews: data.reviews.filter(r => r.id !== id) });
  assert.ok(![...files.keys()].some(f => f.includes('odd-taxi')) && !files.get('index.html').includes('odd-taxi'));
});

test('alamat situs diperiksa', () => {
  assert.equal(checkBase(undefined), null);
  assert.equal(checkBase(BASE), BASE);
  for (const bad of ['', 'blog/', 'https://a.example/blog', 'javascript:x/', 'https://a.example/"x/']) assert.throws(() => checkBase(bad), bad);
});
