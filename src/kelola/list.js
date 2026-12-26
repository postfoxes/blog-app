// Layar depan Kelola: draf, tulisan yang sudah terbit, ekspor, dan impor.
import { DataError } from '../shared/data/check.js';
import { draftsMedia, exportDrafts, mergeDrafts, parseDrafts } from '../shared/data/draft.js';
import { mediaOf } from '../shared/data/post.js';
import { buildResult } from './github.js';
import { blobOf } from './images.js';
import { addDrafts, allDrafts, askPersist, cleanMedia, deleteDraft, dropSent, getDraft, getMedia, getSent, putSent, saveDraft } from './storage.js';
import { ago, alertSheet, bar, busySheet, button, confirmSheet, download, h, pickFile } from './dom.js';
import { fetchPost, withdraw } from './publish.js';
import { connection, needConnection, tell } from './session.js';
import { publishedIndex } from './titles.js';

const IMPORT_MAX = 300 * 1024 * 1024;
const POLL = 10_000;
// Hasil workflow dibaca tanpa token, dan GitHub membatasinya 60 kali per jam.
const RESULT_EVERY = 40_000;
const FORGET_AFTER = 86_400_000;

function row({ title, note, bad, cover }, ...actions) {
  return h('li', null,
    h('div.th', null, cover && h('img', { src: cover, alt: '', loading: 'lazy' })),
    h('div', null, h('h3.lit', null, title.trim() || 'Tanpa judul'), h(`p.small${bad ? '.bad' : ''}`, null, note)),
    actions.some(Boolean) && h('div.act', null, ...actions));
}
const link = (href, label, cls = '') => h(`a.btn${cls && `.${cls}`}`, { href }, label);
const day = stamp => new Date(stamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

/** @param {Map<string, Uint8Array>} [media] gambar draf; tanpa ini diambil dari penyimpanan */
export const saveExport = async (drafts, media) => {
  const images = media || await getMedia(draftsMedia(drafts));
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  download(`draf-blog-${date}.draf.json`, exportDrafts(drafts, images, now.toISOString()));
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

/** Menarik tulisan: disimpan dulu sebagai draf di perangkat, baru dihapus dari blog. */
async function withdrawPost(post) {
  if (!await needConnection()) return;
  if (!await confirmSheet('Tarik tulisan ini?', `“${post.title}” hilang dari blog dan kembali menjadi draf di perangkat ini.`, 'Tarik',
    'Tulisan dan gambarnya masih bisa ditemukan di riwayat repo publik.')) return;
  const busy = busySheet('Menarik tulisan…');
  let made = false;
  try {
    const env = await connection();
    if (!await getDraft(post.id)) {
      const found = await fetchPost(env, post.id);
      if (found) { await saveDraft({ ...found.draft, base: null }, found.media); made = true; }
    }
    const commit = await withdraw(env, post.id);
    putSent({ id: post.id, action: 'withdraw', slug: post.slug, title: post.title, commit, at: Date.now() });
  } catch (e) {
    if (made) await deleteDraft(post.id);
    busy.close();
    await alertSheet('Tulisan tidak ditarik', tell(e));
  }
  busy.close();
}

/** Alamat sementara untuk sampul draf dari gambar sendiri. */
async function coverUrls(drafts) {
  const own = drafts.filter(d => d.cover && mediaOf({ body: [], cover: d.cover }).length);
  const media = await getMedia(own.map(d => d.cover.src));
  return new Map(own.filter(d => media.has(d.cover.src)).map(d => [d.id, URL.createObjectURL(blobOf(d.cover.src, media.get(d.cover.src)))]));
}

/** Membuang catatan kiriman yang hasilnya sudah terlihat di blog. */
function settle(index) {
  for (const s of getSent()) {
    const live = index.posts.find(p => p.id === s.id);
    const seen = index.format && (s.action === 'withdraw' ? !live : live?.updatedAt >= s.updatedAt);
    if (seen || Date.now() - s.at > FORGET_AFTER) dropSent(s.id);
  }
}

export async function listScreen(app) {
  const results = new Map();
  const asked = new Map();
  let covers = new Map();
  let closed = false;
  let timer = 0;
  let drawn = '';

  const body = h('div');
  app.replaceChildren(h('div', null, bar('isi'),
    h('main.w.acol', null, h('div.ahead', null, h('h1.wide', null, 'Isi blog'), link(`#tulis/${crypto.randomUUID()}`, 'Tulis baru', 'pri')), body)));
  document.title = 'Kelola blog';

  const act = work => async () => { await work(); await draw(); };
  const doImport = async () => {
    const file = await pickFile('.json,application/json');
    if (!file) return;
    try { await alertSheet('Impor selesai', await importFile(file)); } catch (e) {
      await alertSheet('Draf tidak diimpor', e instanceof DataError
        ? `Berkas itu bukan ekspor draf yang utuh. Tidak ada yang berubah. ${e.problems.slice(0, 3).join('; ')}`
        : e.message);
    }
  };

  /** @param {boolean} [quiet] hanya menggambar bila ada yang berubah */
  async function draw(quiet = false) {
    const [drafts, index] = [await allDrafts(), await publishedIndex(quiet)];
    settle(index);
    const sent = new Map(getSent().map(s => [s.id, s]));
    const key = JSON.stringify([drafts.map(d => [d.id, d.rev]), index, [...sent.values()], [...results]]);
    if (closed || (quiet && key === drawn)) return;
    drawn = key;

    const isLive = id => (sent.has(id) ? sent.get(id).action === 'publish' : index.posts.some(p => p.id === id));
    const isChange = d => isLive(d.id) || (!index.format && !sent.has(d.id) && !!d.base);
    const next = await coverUrls(drafts);
    if (closed) return;
    const draftRow = (d, note, label) => row({ title: d.title, note, cover: next.get(d.id) || (d.cover?.src.startsWith('https://') ? d.cover.src : null) || d.titles[0]?.cover }, link(`#tulis/${d.id}`, label));
    const changes = drafts.filter(isChange);
    const fresh = drafts.filter(d => !isChange(d));
    const changed = new Set(changes.map(d => d.id));

    const waiting = [...sent.values()].reverse().map(s => {
      const { state, url } = results.get(s.id) || {};
      const failed = state === 'failed';
      const note = failed ? `${s.action === 'publish' ? 'Terkirim, tetapi halamannya gagal dibuat' : 'Gagal ditarik dari halaman blog'}. Blog masih menampilkan versi sebelumnya.`
        : state === 'done' ? 'Selesai diproses, tampil sebentar lagi' : `Sedang ${s.action === 'publish' ? 'diproses' : 'ditarik'}, biasanya sekitar satu menit`;
      return row({ title: s.title, note, bad: failed }, failed && url && h('a.btn', { href: url, target: '_blank', rel: 'noopener' }, 'Lihat penyebabnya'), s.action === 'publish' && !changed.has(s.id) && link(`#ubah/${s.id}`, 'Ubah'));
    });
    const live = index.posts.filter(p => !sent.has(p.id)).map(p => row(
      { title: p.title, note: `Tulisan · ${day(p.publishedAt)}`, cover: p.cover && (p.cover.src.startsWith('https://') ? p.cover.src : `../media/${p.id}/${p.cover.src}`) },
      link(`../t/${p.slug}/`, 'Buka'), !changed.has(p.id) && link(`#ubah/${p.id}`, 'Ubah'), button('Tarik', act(() => withdrawPost(p)))));

    const group = (name, rows) => (rows.length ? [h('h2', null, name), h('ul.items', null, ...rows)] : []);
    body.replaceChildren(
      ...group('Perlu diperbarui', changes.map(d => draftRow(d, 'Tulisan · ada perubahan yang belum terbit', 'Lanjut mengubah'))),
      h('h2', null, 'Draf'),
      fresh.length ? h('ul.items', null, ...fresh.map(d => draftRow(d, `Tulisan · diubah ${ago(d.updatedAt)}`, 'Lanjut menulis'))) : h('p.small', null, 'Belum ada draf.'),
      ...group('Baru dikirim', waiting),
      ...group('Terbit', live),
      index.format ? '' : h('p.small', null, 'Daftar tulisan terbit tidak bisa dimuat. Periksa koneksi internet, lalu muat ulang.'),
      h('h2', null, 'Pindahkan draf'),
      h('p.small', null, 'Draf hanya tersimpan di browser ini. Menghapus data situs di browser juga menghapus draf, jadi ekspor sesekali.'),
      h('div.act', null, drafts.length > 0 && button('Ekspor semua draf', () => saveExport(drafts)), button('Impor draf', act(doImport))));
    for (const url of covers.values()) URL.revokeObjectURL(url);
    covers = next;
  }

  /** Selama ada kiriman yang belum tampil, blog dilihat lagi secara berkala. */
  async function poll() {
    if (document.visibilityState === 'visible' && !document.querySelector('dialog') && getSent().length) {
      for (const s of getSent()) {
        if (results.get(s.id)?.commit === s.commit && results.get(s.id).state !== 'waiting') continue;
        if (Date.now() - Math.max(asked.get(s.id) ?? 0, s.at) < RESULT_EVERY) continue;
        asked.set(s.id, Date.now());
        results.set(s.id, { ...await buildResult(s.commit), commit: s.commit });
      }
      await draw(true).catch(() => { /* dicoba lagi pada putaran berikutnya */ });
    }
    if (!closed) timer = setTimeout(poll, POLL);
  }
  const onVisible = () => { if (document.visibilityState === 'visible' && !document.querySelector('dialog')) draw(true).catch(() => {}); };

  await draw();
  document.addEventListener('visibilitychange', onVisible);
  timer = setTimeout(poll, POLL);
  cleanMedia().catch(() => { /* dicoba lagi saat daftar dibuka berikutnya */ });
  return () => {
    closed = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
    for (const url of covers.values()) URL.revokeObjectURL(url);
    return true;
  };
}
