import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decide, syncDrafts } from '../src/kelola/backup.js';
import { DRAFTS, github } from '../src/kelola/github.js';
import { mediaName } from '../src/shared/data/media.js';
import { backupJson, newDraft, parseBackup } from '../src/shared/data/draft.js';
import { fakeGitHub } from './github-palsu.mjs';

const README = new Map([['README.md', new Uint8Array([35])]]);
const NOW = '2026-12-26T00:00:00.000Z';
const hubOf = options => fakeGitHub(README, { repo: DRAFTS.repo, isPrivate: true, ...options });

/** Perangkat tiruan. Aturannya sama dengan storage.js, yang diuji di browser. */
function device(hub, name) {
  const drafts = new Map();
  const entries = new Map();
  const media = new Map();
  let n = 0;
  const d = {
    drafts, entries, media, held: null, beforeApply: null,
    titles: () => [...drafts.values()].map(x => x.title).sort(),
    save(id, title, more = {}) { const old = drafts.get(id); drafts.set(id, { ...newDraft(id, NOW), ...old, title, ...more, rev: (old?.rev ?? 0) + 1 }); },
    remove(id) { drafts.delete(id); if (entries.has(id)) entries.set(id, { ...entries.get(id), deleted: true }); },
    sync: () => syncDrafts({ client: github('rahasia', hub.fetch, DRAFTS), who: { login: 'a', email: 'a@users.noreply.github.com' } }, {
      read: async () => ({ drafts: [...drafts.values()], entries: [...entries.values()] }),
      media: async names => new Map(names.filter(x => media.has(x)).map(x => [x, media.get(x)])),
      apply: async steps => {
        d.beforeApply?.();
        d.beforeApply = null;
        return steps.filter(s => {
          const local = drafts.get(s.id);
          if (s.type === 'link') { entries.set(s.id, { id: s.id, sha: s.sha, rev: s.rev, ...(!local && { deleted: true }) }); return true; }
          if ((local?.rev ?? 0) !== s.expect) return false;
          if (s.type === 'put') {
            if (s.copyId) drafts.set(s.copyId, { ...local, id: s.copyId, base: null, copy: true, rev: 1 });
            drafts.set(s.id, { ...s.draft, rev: s.expect + 1 });
            for (const [k, v] of s.media) media.set(k, v);
            entries.set(s.id, { id: s.id, sha: s.sha, rev: s.expect + 1 });
          } else { if (s.type === 'delete') drafts.delete(s.id); entries.delete(s.id); }
          return true;
        });
      },
    }, { held: () => d.held, newId: () => `${name}-salinan-${++n}` }),
  };
  return d;
}
const pair = () => { const hub = hubOf(); return [hub, device(hub, 'hp'), device(hub, 'laptop')]; };

test('draf pindah ke perangkat lain bersama gambar dan dasar terbitnya, lalu perubahannya kembali', async () => {
  const [hub, a, b] = pair();
  const bytes = new Uint8Array(await readFile(new URL('../contoh/blog/media/0000000a-3333-4333-8333-333333333333/' + (await (await import('node:fs/promises')).readdir('contoh/blog/media/0000000a-3333-4333-8333-333333333333')).find(f => f.endsWith('.webp')), import.meta.url)));
  const src = await mediaName(bytes, 'webp');
  a.media.set(src, bytes);
  const base = { slug: 'satu', sha: 'a'.repeat(40) };
  a.save('d1', 'Satu', { cover: { src, alt: '' }, base });
  assert.equal((await a.sync()).sent, 1);
  assert.equal((await b.sync()).received, 1);
  assert.deepEqual([b.drafts.get('d1').title, b.drafts.get('d1').base, b.media.get(src).length], ['Satu', base, bytes.length]);
  b.save('d1', 'Satu, diubah');
  await b.sync();
  await a.sync();
  assert.deepEqual(a.titles(), ['Satu, diubah']);
  // Tidak ada yang berubah: tidak ada commit baru.
  const { head } = hub;
  await a.sync(); await b.sync();
  assert.equal(hub.head, head);
  // Gambar yang tidak dipakai lagi ikut dibuang.
  a.save('d1', 'Satu', { cover: null });
  await a.sync();
  assert.deepEqual([...hub.files().keys()].filter(f => f.startsWith('draf/')), ['draf/d1/draf.json']);
  assert.ok(hub.log().every(c => !c.message.includes('Satu')));
});

test('draf yang diubah di dua perangkat disimpan keduanya, di kedua perangkat', async () => {
  const [, a, b] = pair();
  a.save('d1', 'Awal');
  await a.sync(); await b.sync();
  a.save('d1', 'Dari HP');
  b.save('d1', 'Dari laptop');
  await a.sync();
  assert.deepEqual((await b.sync()).copied, ['Dari HP']);
  assert.deepEqual(b.titles(), ['Dari HP', 'Dari laptop']);
  assert.ok([...b.drafts.values()].find(x => x.title === 'Dari laptop').copy);
  await b.sync(); await a.sync();
  assert.deepEqual(a.titles(), ['Dari HP', 'Dari laptop']);
});

test('menghapus draf menghapusnya di perangkat lain, kecuali di sana sudah diubah', async () => {
  const [hub, a, b] = pair();
  a.save('d1', 'Satu'); a.save('d2', 'Dua');
  await a.sync(); await b.sync();
  a.remove('d1'); a.remove('d2');
  b.save('d2', 'Dua, diubah');
  await a.sync();
  assert.ok(![...hub.files().keys()].some(f => f.startsWith('draf/')));
  assert.equal((await b.sync()).removed, 1);
  assert.deepEqual(b.titles(), ['Dua, diubah']);
  await a.sync();
  assert.deepEqual(a.titles(), ['Dua, diubah']);
  assert.ok(!hub.files().has('dihapus/d2'));
  // Draf dengan id yang sama dibuat lagi, seperti saat tulisan ditarik.
  a.save('d1', 'Ditarik dari blog');
  await a.sync(); await b.sync();
  assert.ok(b.titles().includes('Ditarik dari blog'));
});

test('perubahan di perangkat lain menang atas penghapusan yang belum terkirim', async () => {
  const [, a, b] = pair();
  a.save('d1', 'Satu');
  await a.sync(); await b.sync();
  a.remove('d1');
  b.save('d1', 'Satu, diubah');
  await b.sync(); await a.sync();
  assert.deepEqual(a.titles(), ['Satu, diubah']);
});

test('repo cadangan yang dikosongkan tidak menghapus draf di perangkat', async () => {
  const [, a] = pair();
  a.save('d1', 'Satu');
  await a.sync();
  const fresh = hubOf();
  const again = device(fresh, 'hp');
  again.drafts.set('d1', a.drafts.get('d1'));
  again.entries.set('d1', a.entries.get('d1'));
  assert.equal((await again.sync()).sent, 1);
  assert.deepEqual(again.titles(), ['Satu']);
  assert.ok(fresh.files().has('draf/d1/draf.json'));
});

test('repo publik ditolak sebelum apa pun dikirim', async () => {
  const hub = hubOf();
  const a = device(hub, 'hp');
  a.save('d1', 'Rahasia');
  hub.isPrivate = false;
  await assert.rejects(a.sync(), /seharusnya privat/);
  assert.ok(hub.calls.every(c => c.method === 'GET'));
  await assert.rejects(github('rahasia', hub.fetch, DRAFTS).check(), /seharusnya privat/);
  assert.ok(hub.calls.every(c => c.method === 'GET'));
});

test('draf yang terbuka di editor tidak diganti, dan ketikan selama penyamaan tidak hilang', async () => {
  const [, a, b] = pair();
  a.save('d1', 'Awal');
  await a.sync(); await b.sync();
  a.save('d1', 'Baru dari HP');
  await a.sync();
  b.held = 'd1';
  await b.sync();
  assert.deepEqual(b.titles(), ['Awal']);
  b.held = null;
  b.beforeApply = () => b.save('d1', 'Diketik saat menyamakan');
  await b.sync();
  assert.deepEqual(b.titles(), ['Diketik saat menyamakan']);
  await b.sync();
  assert.deepEqual(b.titles(), ['Baru dari HP', 'Diketik saat menyamakan']);
});

test('dua perangkat mengirim bersamaan: rencana dihitung ulang', async () => {
  const [hub, a, b] = pair();
  a.save('d1', 'Awal');
  await a.sync(); await b.sync();
  a.save('d1', 'Dari HP'); b.save('d1', 'Dari laptop');
  hub.beforePatch = () => hub.push('draf/d1/draf.json', new TextEncoder().encode(backupJson(a.drafts.get('d1'))));
  await b.sync();
  assert.deepEqual(b.titles(), ['Dari HP', 'Dari laptop']);
});

test('cadangan yang rusak dilaporkan, tidak ditimpa, dan tidak menghalangi draf lain', async () => {
  const [hub, a] = pair();
  hub.push('draf/d1/draf.json', new TextEncoder().encode('{"format":"lain"}'));
  a.save('d1', 'Satu'); a.save('d2', 'Dua');
  const r = await a.sync();
  assert.equal(r.problems.length, 1);
  assert.ok(hub.files().has('draf/d2/draf.json'));
  assert.equal(new TextDecoder().decode(hub.files().get('draf/d1/draf.json')), '{"format":"lain"}');
  assert.deepEqual(a.titles(), ['Dua', 'Satu']);
});

test('keputusan per draf dan pemeriksaan berkas cadangan', () => {
  assert.equal(decide(undefined, undefined, undefined, true), 'none');
  assert.equal(decide({ rev: 1 }, { sha: 'x', rev: 1, deleted: true }, undefined, true), 'upload');
  assert.equal(decide({ rev: 1 }, undefined, 'x', false), 'both');
  const good = JSON.parse(backupJson(newDraft('d1', NOW)));
  assert.equal(parseBackup(JSON.stringify(good)).draft.id, 'd1');
  for (const bad of [{ draft: null }, { base: { slug: '../x', sha: 'a'.repeat(40) } }, { base: 1 }, { copy: 'ya' }, { version: 2 }]) assert.throws(() => parseBackup(JSON.stringify({ ...good, ...bad })));
});
