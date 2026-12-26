import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diskSource } from '../src/build/disk.mjs';
import { render, renderSite } from '../src/build/build.mjs';
import { github } from '../src/kelola/github.js';
import { ConflictError } from '../src/kelola/publish.js';
import { hiddenItems, loadLook, saveLook, setHidden } from '../src/kelola/settings.js';
import { loadData } from '../src/shared/data/load.js';
import { fakeGitHub } from './github-palsu.mjs';

const disk = diskSource('contoh');
const START = new Map();
for (const p of await disk.list()) START.set(p, new Uint8Array(await disk.read(p)));
const before = await loadData(disk);
const review = before.reviews[0];

function setup() {
  const hub = fakeGitHub(START);
  const client = github('rahasia', hub.fetch);
  return { hub, client, env: { client, who: { login: 'a', email: 'a@users.noreply.github.com' } }, data: () => { const f = hub.files(); return loadData({ list: async () => [...f.keys()], read: async p => f.get(p) }); } };
}

test('menyimpan tampilan hanya mengubah site.json, dan penarikan tidak hilang', async () => {
  const { hub, client, env, data } = setup();
  const look = await loadLook(client);
  assert.equal(look.mode, 'auto');
  // Ditarik dari perangkat lain setelah layar Tampilan dibuka.
  await setHidden(env, 'review', review.id, true);
  const files = hub.files();
  await saveLook(env, look, { ...look, title: 'Nama baru', theme: 'langit', mode: 'gelap' });
  const d = await data();
  assert.deepEqual([d.site.title, d.site.theme, d.site.mode], ['Nama baru', 'langit', 'gelap']);
  assert.ok(d.hidden.reviews.some(r => r.id === review.id));
  for (const [path, bytes] of hub.files()) if (path !== 'blog/site.json') assert.deepEqual(bytes, files.get(path), path);
  assert.equal(hub.log()[0].message, 'Perbarui tampilan');
});

test('tampilan yang diubah dari tempat lain tidak ditimpa tanpa persetujuan', async () => {
  const { hub, client, env, data } = setup();
  const look = await loadLook(client);
  await saveLook(env, look, { ...look, title: 'Dari HP' });
  await assert.rejects(saveLook(env, look, { ...look, title: 'Dari laptop' }), ConflictError);
  assert.equal((await data()).site.title, 'Dari HP');
  await saveLook(env, look, { ...look, title: 'Dari laptop' }, true);
  const head = hub.head;
  await saveLook(env, look, { ...look, title: 'Dari laptop' });
  assert.equal(hub.head, head);
  await assert.rejects(saveLook(env, look, { ...look, theme: 'merah' }, true), /masalah/);
});

test('menarik review melepas sematannya, dan bisa ditampilkan lagi tanpa menyentuh berkas Cinescope', async () => {
  const { hub, client, env, data } = setup();
  const look = await loadLook(client);
  await saveLook(env, look, { ...look, pinned: [{ type: 'review', id: review.id }] });
  await setHidden(env, 'review', review.id, true);
  let d = await data();
  assert.ok(!d.reviews.some(r => r.id === review.id));
  assert.deepEqual(d.site.pinned, []);
  assert.ok((await hiddenItems(client)).some(x => x.id === review.id && x.title === review.title && x.type === 'review'));
  await setHidden(env, 'review', review.id, false);
  d = await data();
  assert.ok(d.reviews.some(r => r.id === review.id));
  for (const path of ['cinescope/reviews.json', 'cinescope/lists.json']) assert.deepEqual(hub.files().get(path), START.get(path));
});

test('tanda tarik untuk isi yang sudah tidak ada dirapikan', async () => {
  const { hub, env, data } = setup();
  const site = JSON.parse(new TextDecoder().decode(START.get('blog/site.json')));
  hub.push('blog/site.json', new TextEncoder().encode(JSON.stringify({ ...site, hidden: [{ type: 'review', id: 'sudah-hilang' }] })));
  await setHidden(env, 'list', before.lists[0].id, true);
  assert.deepEqual((await data()).site.hidden, [{ type: 'list', id: before.lists[0].id }]);
});

test('mode tetap berlaku di semua halaman publik; bawaannya mengikuti perangkat', async () => {
  const html = async mode => (await renderSite({ ...before, site: { ...before.site, mode } }, 'https://a.example/blog/'));
  for (const [mode, scheme] of [['terang', 'light'], ['gelap', 'dark']]) {
    for (const [name, page] of await html(mode)) {
      if (!name.endsWith('.html') || name.startsWith('kelola/')) continue;
      assert.ok(page.includes(` data-mode="${mode}"`) && page.includes(`name="color-scheme" content="${scheme}"`), name);
    }
  }
  const auto = (await html('auto')).get('index.html');
  assert.ok(!auto.includes('data-mode') && auto.includes('content="light dark"'));
});

test('kode Kelola ada di folder versinya, dan indeks tidak memuat judul yang ditarik', async () => {
  const files = await render('contoh');
  const { versi } = JSON.parse(files.get('kelola/versi.json'));
  assert.ok(files.has(`kelola/v/${versi}/kelola/app.js`) && files.has(`kelola/v/${versi}/shared/data/post.js`) && files.has(`kelola/v/${versi}/kelola/vendor/prosemirror-view.js`));
  assert.deepEqual([...files.keys()].filter(f => f.startsWith('kelola/') && f.endsWith('.js') && !f.startsWith('kelola/v/')), ['kelola/main.js']);
  assert.equal(JSON.parse((await render('contoh')).get('kelola/versi.json')).versi, versi);
  const hidden = await renderSite({ ...before, reviews: before.reviews.slice(1), site: { ...before.site, hidden: [{ type: 'review', id: review.id }] } });
  assert.ok(!hidden.get('kelola/isi.json').includes(JSON.stringify(review.title)));
});
