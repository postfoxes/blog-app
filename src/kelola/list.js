// Layar depan Kelola: daftar draf, ekspor, dan impor.
import { DataError } from '../shared/data/check.js';
import { draftsMedia, exportDrafts, mergeDrafts, parseDrafts } from '../shared/data/draft.js';
import { mediaOf } from '../shared/data/post.js';
import { blobOf } from './images.js';
import { addDrafts, allDrafts, askPersist, cleanMedia, getMedia } from './storage.js';
import { ago, alertSheet, button, download, h } from './dom.js';

const IMPORT_MAX = 300 * 1024 * 1024;

function row(d, coverUrl) {
  const src = coverUrl || d.titles[0]?.cover;
  return h('li', null,
    h('div.th', null, src && h('img', { src, alt: '', loading: 'lazy' })),
    h('div', null, h('h3.lit', null, d.title.trim() || 'Tanpa judul'), h('p.small', null, `Tulisan · diubah ${ago(d.updatedAt)}`)),
    h('div.act', null, h('a.btn', { href: `#tulis/${d.id}` }, 'Lanjut menulis')));
}

/** @param {Map<string, Uint8Array>} [media] gambar draf; tanpa ini diambil dari penyimpanan */
export const saveExport = async (drafts, media) => {
  const images = media || await getMedia(draftsMedia(drafts));
  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  download(`draf-blog-${day}.draf.json`, exportDrafts(drafts, images, now.toISOString()));
};

async function importFile(file) {
  if (file.size > IMPORT_MAX) throw new Error('Berkas terlalu besar.');
  const { drafts: incoming, media } = await parseDrafts(await file.text());
  const { add, added, copied, same } = mergeDrafts(await allDrafts(), incoming, () => crypto.randomUUID());
  await addDrafts(add, media);
  if (add.length) askPersist();
  return [
    added && `${added} draf ditambahkan.`,
    copied && `${copied} draf sudah ada dengan isi berbeda, jadi ditambahkan sebagai draf terpisah.`,
    same && `${same} draf sudah ada dengan isi yang sama, jadi dilewati.`,
  ].filter(Boolean).join(' ') || 'Berkas itu tidak berisi draf.';
}

/** Alamat sementara untuk sampul dari gambar sendiri. */
async function coverUrls(drafts) {
  const own = drafts.filter(d => d.cover && mediaOf({ body: [], cover: d.cover }).length);
  const media = await getMedia(own.map(d => d.cover.src));
  return new Map(own.filter(d => media.has(d.cover.src)).map(d => [d.id, URL.createObjectURL(blobOf(d.cover.src, media.get(d.cover.src)))]));
}

export async function listScreen(app) {
  const drafts = await allDrafts();
  const covers = await coverUrls(drafts);
  cleanMedia().catch(() => { /* dicoba lagi saat daftar dibuka berikutnya */ });
  const picker = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    async onchange() {
      const [file] = picker.files;
      picker.value = '';
      if (!file) return;
      try {
        const text = await importFile(file);
        await refresh();
        await alertSheet('Impor selesai', text);
      } catch (e) {
        await alertSheet('Draf tidak diimpor', e instanceof DataError
          ? `Berkas itu bukan ekspor draf yang utuh. Tidak ada yang berubah. ${e.problems.slice(0, 3).join('; ')}`
          : e.message);
      }
    },
  });

  const refresh = async () => { if (app.contains(root)) { stop(); app.replaceChildren(); await listScreen(app); } };
  const onVisible = () => { if (document.visibilityState === 'visible' && !document.querySelector('dialog')) refresh(); };
  const stop = () => {
    document.removeEventListener('visibilitychange', onVisible);
    for (const url of covers.values()) URL.revokeObjectURL(url);
  };
  document.addEventListener('visibilitychange', onVisible);

  const root = h('div', null,
    h('div.abar', null, h('a.wide', { href: '#' }, 'Kelola'), h('nav', { 'aria-label': 'Menu' }, h('a', { href: '../' }, 'Lihat blog'))),
    h('main.w.acol', null,
      h('div.ahead', null, h('h1.wide', null, 'Isi blog'), h('a.btn.pri', { href: `#tulis/${crypto.randomUUID()}` }, 'Tulis baru')),
      h('h2', null, 'Draf'),
      drafts.length ? h('ul.items', null, ...drafts.map(d => row(d, covers.get(d.id) || d.cover?.src))) : h('p.small', null, 'Belum ada draf.'),
      h('h2', null, 'Pindahkan draf'),
      h('p.small', null, 'Draf hanya tersimpan di browser ini. Menghapus data situs di browser juga menghapus draf, jadi ekspor sesekali.'),
      h('div.act', null, drafts.length > 0 && button('Ekspor semua draf', () => saveExport(drafts)), button('Impor draf', () => picker.click()), picker)));
  app.replaceChildren(root);
  document.title = 'Kelola blog';
  return () => { stop(); return true; };
}
