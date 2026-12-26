import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildInfo, render } from '../src/build/build.mjs';
import { checkFile } from '../scripts/check-security.mjs';

const BASE = 'https://contoh.example/blog/';

test('data awal repo blog menjadi situs kosong yang sah', async () => {
  const files = await render('templates/blog', BASE);
  assert.ok(files.get('index.html').includes('Belum ada tulisan.'));
  assert.ok(!files.has('r/index.html'));
});

test('halaman 404 memakai jalan lengkap, karena bisa muncul di alamat mana pun', async () => {
  const html = (await render('contoh', BASE)).get('404.html');
  assert.deepEqual(checkFile('dist/404.html', html), []);
  assert.ok(html.includes('href="/blog/style.css"') && html.includes('href="/blog/r/"') && html.includes('content="noindex"'));
  assert.ok(!/og:url|canonical|href="\.\.?\//.test(html));
  assert.ok(!(await render('contoh')).has('404.html'));
});

test('build.json hanya memuat id commit yang sah', () => {
  const sha = 'a'.repeat(40);
  assert.deepEqual(JSON.parse(buildInfo(sha, undefined)), { format: 'blog-build', version: 1, commit: sha, app: null });
  assert.equal(JSON.parse(buildInfo('main', sha)).commit, null);
});

test('workflow: action dikunci ke commit, izin sekecil mungkin', async () => {
  const yml = await readFile('templates/blog/.github/workflows/publish.yml', 'utf8');
  const uses = yml.match(/uses: .*/g);
  assert.equal(uses.length, 5);
  for (const u of uses) assert.match(u, /^uses: actions\/[a-z-]+@[0-9a-f]{40} # v/);
  assert.match(yml, /^permissions: \{\}$/m);
  assert.ok(!/contents: write|pull_request|secrets\./.test(yml));
});
