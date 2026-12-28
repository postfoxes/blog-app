// Layar depan Kelola: draf, tulisan yang sudah terbit, ekspor, dan impor.
import { DataError } from '../shared/data/check.js';
import { draftsMedia, exportDrafts, mergeDrafts, parseDrafts } from '../shared/data/draft.js';
import { mediaOf } from '../shared/data/post.js';
import { buildResult } from './github.js';
import { blobOf } from './images.js';
import { addDrafts, allDrafts, askPersist, cleanMedia, deleteDraft, dropSent, getBackup, getDraft, getGitHub, getMedia, getSent, putSent, saveDraft } from './storage.js';
import { ago, alertSheet, bar, busySheet, button, confirmSheet, download, h, pickFile } from './dom.js';
import { keepTheme } from './look.js';
import { fetchPost, withdraw } from './publish.js';
import { connection, needConnection, tell } from './session.js';
import { hiddenItems, lookKey, setHidden } from './settings.js';
import { backupOn, last, sync } from './sync.js';
import { publishedIndex } from './titles.js';

const IMPORT_MAX = 300 * 1024 * 1024;
const POLL = 10_000;
// Hasil workflow dibaca tanpa token, dan GitHub membatasinya 60 kali per jam.
const RESULT_EVERY = 40_000;
const SYNC_EVERY = 60_000;
const PAGE = 30;
const FORGET_AFTER = 86_400_000;

function row({ title, note, bad, cover, plain }, ...actions) {
  return h('li', null,
    h('div.th', null, cover && h('img', { src: cover, alt: '', loading: 'lazy' })),
    h('div', null, h(plain ? 'h3' : 'h3.lit', null, title.trim() || 'Tanpa judul'), h(`p.small${bad ? '.bad' : ''}`, null, note)),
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

const NAME = { post: 'Tulisan', review: 'Review', list: 'List' };

/** Menarik review atau List, atau menampilkannya lagi. */
async function toggle(x, hide) {
  if (!await needConnection()) return;
  if (hide && !await confirmSheet(`Tarik ${x.type === 'review' ? 'review' : 'List'} ini?`, `“${x.title}” hilang dari blog. Kamu bisa menampilkannya lagi dari sini.`, 'Tarik',
    'Isinya masih ada di data publik. Untuk menghapusnya dari sana, tarik juga dari app pengirimnya (Cinescope atau Sampul). Riwayat repo tetap menyimpannya.')) return;
  const busy = busySheet(hide ? 'Menarik…' : 'Menampilkan lagi…');
  try {
    const commit = await setHidden(await connection(), x.type, x.id, hide);
    putSent({ id: x.id, action: hide ? 'hide' : 'show', type: x.type, title: x.title, commit, at: Date.now() });
  } catch (e) {
    busy.close();
    await alertSheet(hide ? 'Tidak ditarik' : 'Tidak ditampilkan', tell(e));
  }
  busy.close();
}

const PROGRESS = {
  publish: ['Sedang diproses', 'Terkirim, tetapi halamannya gagal dibuat'],
  site: ['Sedang diproses', 'Terkirim, tetapi halamannya gagal dibuat'],
  show: ['Sedang ditampilkan lagi', 'Terkirim, tetapi halamannya gagal dibuat'],
  withdraw: ['Sedang ditarik', 'Gagal ditarik dari halaman blog'],
  hide: ['Sedang ditarik', 'Gagal ditarik dari halaman blog'],
};

/** Alamat sementara untuk sampul draf dari gambar sendiri. */
async function coverUrls(drafts) {
  const own = drafts.filter(d => d.cover && mediaOf({ body: [], cover: d.cover }).length);
  const media = await getMedia(own.map(d => d.cover.src));
  return new Map(own.filter(d => media.has(d.cover.src)).map(d => [d.id, URL.createObjectURL(blobOf(d.cover.src, media.get(d.cover.src)))]));
}

/** Membuang catatan kiriman yang hasilnya sudah terlihat di blog. */
function settle(index) {
  for (const s of getSent()) {
    const live = [...index.posts, ...index.reviews, ...index.lists].find(x => x.id === s.id);
    const seen = index.format && {
      publish: () => live?.updatedAt >= s.updatedAt, withdraw: () => !live, hide: () => !live, show: () => !!live,
      site: () => !!index.site && lookKey(index.site) === s.look,
    }[s.action]?.();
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
  let limit = PAGE;
  let tried = 0;
  const withdrawn = { key: '', items: [], why: '' };

  /** Judul yang ditarik tidak ada di situs, jadi dibaca dari repo. */
  async function loadWithdrawn(hidden) {
    const key = JSON.stringify(hidden);
    if (key === withdrawn.key && !withdrawn.why) return;
    Object.assign(withdrawn, { key, items: [], why: '' });
    if (!hidden.length) return;
    if (!getGitHub()) { withdrawn.why = `${hidden.length} review atau List ditarik. Hubungkan GitHub untuk menampilkannya lagi.`; return; }
    try { withdrawn.items = await hiddenItems((await connection()).client); } catch (e) { withdrawn.why = tell(e); }
  }

  const body = h('div');
  app.replaceChildren(h('div', null, bar('isi'),
    h('main.w.acol', null, h('div.ahead', null, h('h1.wide', null, 'Isi blog'), link(`#tulis/${crypto.randomUUID()}`, 'Tulis baru', 'pri')), body)));
  document.title = 'Kelola blog';

  const act = work => async () => { await work(); await draw(); backUp().catch(() => {}); };
  const doImport = async () => {
    const file = await pickFile('.json,application/json');
    if (!file) return;
    try { await alertSheet('Impor selesai', await importFile(file)); } catch (e) {
      await alertSheet('Draf tidak diimpor', e instanceof DataError
        ? `Berkas itu bukan ekspor draf yang utuh. Tidak ada yang berubah. ${e.problems.slice(0, 3).join('; ')}`
        : e.message);
    }
  };

  async function backUp() {
    if (!backupOn()) return;
    const work = sync();
    await draw(true);
    await work;
    await draw(true);
  }
  const autoBackUp = () => { if (Date.now() - tried >= SYNC_EVERY) { tried = Date.now(); backUp().catch(() => {}); } };

  /** Yang perlu diketahui penulis, ditaruh paling atas. */
  function backupAlerts() {
    if (!backupOn()) return [];
    const names = last.copied.map(t => `“${t}”`).join(', ');
    return [
      last.error && !last.busy && h('p.warn', null, `Cadangan draf gagal: ${last.error} Draf tetap ada di perangkat ini.`),
      ...last.problems.map(p => h('p.warn', null, `Draf ini tidak disamakan. ${p}`)),
      names && h('div.warn', null, h('p', null, `${names} diubah di dua perangkat, jadi keduanya disimpan. Versi perangkat ini ditandai “Salinan”. Pilih yang dipakai, lalu hapus yang lain.`),
        h('div.act', null, button('Mengerti', () => { last.copied = []; draw(); }))),
    ].filter(Boolean);
  }

  function backupNote() {
    if (!backupOn()) return [h('h2', null, 'Pindahkan draf'),
      h('p.small', null, 'Draf hanya tersimpan di browser ini. Menghapus data situs di browser juga menghapus draf. Aktifkan cadangan di ', h('a', { href: '#koneksi' }, 'Koneksi'), ', atau ekspor sesekali.')];
    const { at } = getBackup();
    return [h('h2', null, 'Cadangan draf'),
      h('p.small', { role: 'status' }, last.busy ? 'Menyamakan draf…' : at ? `Terakhir disamakan ${ago(new Date(at).toISOString())}.` : 'Belum pernah disamakan.'),
      h('div.act', null, button('Samakan sekarang', () => { tried = Date.now(); backUp(); }))];
  }

  /** @param {boolean} [quiet] hanya menggambar bila ada yang berubah */
  async function draw(quiet = false) {
    const [drafts, index] = [await allDrafts(), await publishedIndex(quiet)];
    settle(index);
    // Selama kiriman tampilan belum tayang, situs masih memuat warna lama.
    if (index.site && !getSent().some(s => s.action === 'site')) keepTheme(index.site.theme);
    await loadWithdrawn(index.hidden ?? []);
    const sent = new Map(getSent().map(s => [s.id, s]));
    const key = JSON.stringify([drafts.map(d => [d.id, d.rev]), index, [...sent.values()], [...results], withdrawn, limit, last, backupOn(), last.busy ? 0 : getBackup()?.at]);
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
      const [doing, broken] = PROGRESS[s.action] || PROGRESS.publish;
      const note = failed ? `${broken}. Blog masih menampilkan versi sebelumnya.`
        : state === 'done' ? 'Selesai diproses, tampil sebentar lagi' : `${doing}, biasanya sekitar satu menit`;
      return row({ title: s.title, note, bad: failed }, failed && url && h('a.btn', { href: url, target: '_blank', rel: 'noopener' }, 'Lihat penyebabnya'), s.action === 'publish' && !changed.has(s.id) && link(`#ubah/${s.id}`, 'Ubah'));
    });
    const typed = (all, type) => all.filter(x => !sent.has(x.id)).map(x => ({ ...x, type }));
    const all = [...typed(index.posts, 'post'), ...typed(index.reviews, 'review'), ...typed(index.lists, 'list')].sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
    const live = all.slice(0, limit).map(p => (p.type !== 'post' ? row(
      { title: p.title, note: [NAME[p.type], p.count && `${p.count} judul`, day(p.publishedAt)].filter(Boolean).join(' · '), cover: p.cover, plain: true },
      link(`../${p.type === 'review' ? 'r' : 'l'}/${p.slug}/`, 'Buka'), button('Tarik', act(() => toggle(p, true)))) : row(
      { title: p.title, note: `Tulisan · ${day(p.publishedAt)}`, cover: p.cover && (p.cover.src.startsWith('https://') ? p.cover.src : `../media/${p.id}/${p.cover.src}`) },
      link(`../t/${p.slug}/`, 'Buka'), !changed.has(p.id) && link(`#ubah/${p.id}`, 'Ubah'), button('Tarik', act(() => withdrawPost(p))))));
    const gone = withdrawn.items.filter(x => !sent.has(x.id)).map(x => row({ title: x.title, note: NAME[x.type], cover: x.cover, plain: true }, button('Tampilkan lagi', act(() => toggle(x, false)))));

    const group = (name, rows) => (rows.length ? [h('h2', null, name), h('ul.items', null, ...rows)] : []);
    body.replaceChildren(
      ...backupAlerts(),
      ...group('Perlu diperbarui', changes.map(d => draftRow(d, 'Tulisan · ada perubahan yang belum terbit', 'Lanjut mengubah'))),
      h('h2', null, 'Draf'),
      fresh.length ? h('ul.items', null, ...fresh.map(d => draftRow(d, `${d.copy ? 'Salinan' : 'Tulisan'} · diubah ${ago(d.updatedAt)}`, 'Lanjut menulis'))) : h('p.small', null, 'Belum ada draf.'),
      ...group('Baru dikirim', waiting),
      ...group('Terbit', live),
      all.length > limit ? h('div.act', null, button(`Tampilkan lebih banyak (${all.length - limit})`, () => { limit += PAGE * 3; draw(); })) : '',
      ...group('Ditarik', gone),
      withdrawn.why ? h('p.small', null, withdrawn.why) : '',
      index.format ? '' : h('p.small', null, 'Daftar tulisan terbit tidak bisa dimuat. Periksa koneksi internet, lalu muat ulang.'),
      ...backupNote(),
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
  const onVisible = () => { if (document.visibilityState === 'visible' && !document.querySelector('dialog')) { draw(true).catch(() => {}); autoBackUp(); } };

  await draw();
  document.addEventListener('visibilitychange', onVisible);
  timer = setTimeout(poll, POLL);
  autoBackUp();
  cleanMedia().catch(() => { /* dicoba lagi saat daftar dibuka berikutnya */ });
  return () => {
    closed = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
    for (const url of covers.values()) URL.revokeObjectURL(url);
    return true;
  };
}
