import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc } from '../src/shared/escape.js';
import { render, renderSite, staleFiles, writeSite } from '../src/build/build.mjs';
import { checkFile } from '../scripts/check-security.mjs';

test('esc mengamankan isi elemen dan atribut', () => {
  assert.equal(esc(`<a href="x" title='y'>&`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;');
  assert.equal(esc(null), '');
  assert.equal(esc(0), '0');
});

test('situs contoh lengkap, dan halamannya lolos pemeriksaan keamanan', async () => {
  const files = await render('contoh');
  for (const f of ['index.html', 'style.css', 'fonts/archivo-latin-var.woff2', 'fonts/LICENSE.txt', 'kelola/index.html', 'kelola/main.js', 'kelola/kelola.css']) {
    assert.ok(files.has(f), f);
  }
  assert.deepEqual(checkFile('dist/index.html', files.get('index.html')), []);
});

test('teks data tidak bisa menjadi HTML', async () => {
  const bad = '"><script>alert(1)</script>';
  const html = (await renderSite({ site: { title: bad, intro: bad, theme: 'kuning', author: bad, pinned: [] }, reviews: [], posts: [], lists: [], media: new Map() })).get('index.html');
  assert.ok(!/<script/i.test(html));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('berkas lama yang dibuang tidak pernah berada di luar folder hasil', () => {
  const before = ['r/lama/index.html', 'index.html', '../a', 'r/../../a', '..\\a', '/etc/a', 'C:\\a', '\\a', 5];
  assert.deepEqual(staleFiles(before, new Map([['index.html', '']])), ['r/lama/index.html']);
});

test('folder yang berisi berkas lain ditolak', async () => {
  await assert.rejects(writeSite(new Map(), 'docs'), /berisi berkas lain/);
});
