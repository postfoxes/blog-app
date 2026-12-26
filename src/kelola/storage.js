// Satu-satunya berkas yang menyentuh penyimpanan browser. Alamat situs ini berbagi penyimpanan dengan app lain
// di postfoxes.github.io, jadi hanya database `blogkelola` yang boleh dibuka.
import { draftsMedia } from '../shared/data/draft.js';

const DB = 'blogkelola';
const DRAFTS = 'drafts';
// Gambar draf, dengan nama dari hash isinya. Satu gambar bisa dipakai beberapa draf.
const MEDIA = 'media';
// Keadaan setiap draf saat terakhir disamakan dengan cadangan: { id, sha, rev, deleted }. Berada di database yang sama
// dengan draf, supaya keduanya selalu berubah atau hilang bersama.
const SYNC = 'sync';

let opening = null;

function open() {
  opening ??= new Promise((done, fail) => {
    const req = indexedDB.open(DB, 3);
    req.onupgradeneeded = e => {
      if (e.oldVersion < 1) req.result.createObjectStore(DRAFTS, { keyPath: 'id' });
      if (e.oldVersion < 2) req.result.createObjectStore(MEDIA);
      if (e.oldVersion < 3) req.result.createObjectStore(SYNC, { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      // Tab lain dengan versi app yang lebih baru perlu memperbarui database.
      db.onversionchange = () => { db.close(); opening = null; };
      db.onclose = () => { opening = null; };
      done(db);
    };
    req.onerror = () => fail(req.error);
    req.onblocked = () => fail(new Error('Tutup tab Kelola yang lain, lalu muat ulang.'));
  }).catch(e => { opening = null; throw e; });
  return opening;
}

/** Menjalankan `work` dalam satu transaksi dan selesai setelah transaksinya benar-benar tersimpan. */
async function transact(mode, work) {
  const db = await open();
  return new Promise((done, fail) => {
    const tx = db.transaction([DRAFTS, MEDIA, SYNC], mode, { durability: 'strict' });
    let result;
    tx.oncomplete = () => done(result);
    tx.onabort = () => fail(tx.error || new Error('Penyimpanan dibatalkan.'));
    work(tx.objectStore(DRAFTS), value => { result = value; }, tx.objectStore(MEDIA), tx.objectStore(SYNC));
  });
}

/** Menulis gambar yang dipakai draf dan belum tersimpan, dalam transaksi yang sama dengan drafnya. */
function putMedia(store, drafts, media) {
  for (const name of draftsMedia(drafts)) {
    store.getKey(name).onsuccess = e => { if (e.target.result === undefined && media.has(name)) store.put(media.get(name), name); };
  }
}

/** Draf terbaru lebih dulu. */
export async function allDrafts() {
  const all = await transact('readonly', (store, set) => { store.getAll().onsuccess = e => set(e.target.result); });
  return all.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export const getDraft = id => transact('readonly', (store, set) => { store.get(id).onsuccess = e => set(e.target.result ?? null); });

/** @param {string[]} names @returns {Promise<Map<string, Uint8Array>>} gambar yang ada saja */
export const getMedia = names => transact('readonly', (_, set, store) => {
  const found = new Map();
  set(found);
  for (const name of names) store.get(name).onsuccess = e => { if (e.target.result) found.set(name, e.target.result); };
});

/**
 * Menyimpan draf. `rev` naik setiap kali disimpan; bila di penyimpanan sudah ada versi lain (diubah atau dihapus di tab lain),
 * versi ini disimpan sebagai salinan supaya tidak ada yang tertimpa.
 * @param {object} draft @param {Map<string, Uint8Array>} media
 * @returns {Promise<{ id: string, rev: number, copied: boolean }>}
 */
export const saveDraft = (draft, media) => transact('readwrite', (store, set, mediaStore) => {
  store.get(draft.id).onsuccess = e => {
    const copied = (e.target.result?.rev ?? 0) !== (draft.rev ?? 0);
    const saved = { ...draft, id: copied ? crypto.randomUUID() : draft.id, base: copied ? null : draft.base ?? null, rev: copied ? 1 : (draft.rev ?? 0) + 1 };
    store.put(saved);
    putMedia(mediaStore, [saved], media);
    set({ id: saved.id, rev: saved.rev, copied });
  };
});

/** Menghapus draf. Bila draf itu sudah dicadangkan, penghapusannya dicatat supaya cadangannya ikut dihapus. */
export const deleteDraft = id => transact('readwrite', (store, _, mediaStore, syncStore) => {
  store.delete(id);
  syncStore.get(id).onsuccess = e => { if (e.target.result) syncStore.put({ ...e.target.result, deleted: true }); };
});

export const readSync = () => transact('readonly', (store, set, _, syncStore) => {
  const all = {};
  set(all);
  store.getAll().onsuccess = e => { all.drafts = e.target.result; };
  syncStore.getAll().onsuccess = e => { all.entries = e.target.result; };
});

/**
 * Menerapkan hasil penyamaan. Draf yang berubah sejak rencananya dibuat dilewati, dan diurus pada penyamaan berikutnya.
 * @param {object[]} steps dari backup.js @returns {Promise<object[]>} langkah yang dijalankan
 */
export const applySync = steps => transact('readwrite', (store, set, mediaStore, syncStore) => {
  const done = [];
  set(done);
  for (const s of steps) {
    store.get(s.id).onsuccess = e => {
      const local = e.target.result;
      if (s.type === 'link') {
        // Dihapus selama dikirim: catat sebagai dihapus, supaya cadangannya menyusul.
        syncStore.put({ id: s.id, sha: s.sha, rev: s.rev, ...(!local && { deleted: true }) });
      } else {
        if ((local?.rev ?? 0) !== s.expect) return;
        if (s.type === 'put') {
          if (s.copyId) store.put({ ...local, id: s.copyId, base: null, copy: true, rev: 1 });
          const rev = s.expect + 1;
          store.put({ ...s.draft, rev });
          putMedia(mediaStore, [s.draft], s.media);
          syncStore.put({ id: s.id, sha: s.sha, rev });
        } else {
          if (s.type === 'delete') store.delete(s.id);
          syncStore.delete(s.id);
        }
      }
      done.push(s);
    };
  }
});

/** Menambah draf hasil impor beserta gambarnya. Semua masuk atau tidak sama sekali. */
export const addDrafts = (drafts, media) => transact('readwrite', (store, _, mediaStore) => {
  for (const d of drafts) store.add({ ...d, rev: 1 });
  putMedia(mediaStore, drafts, media);
});

/**
 * Menghapus gambar yang tidak dipakai draf mana pun. Aman walaupun ada tab lain yang sedang menulis: editor memegang
 * gambarnya sendiri dan menulisnya lagi saat menyimpan.
 */
export const cleanMedia = () => transact('readwrite', (store, _, mediaStore) => {
  store.getAll().onsuccess = e => {
    const used = new Set(draftsMedia(e.target.result));
    mediaStore.getAllKeys().onsuccess = k => { for (const name of k.target.result) if (!used.has(name)) mediaStore.delete(name); };
  };
});

// Pengaturan kecil di perangkat ini. Awalan `bk.` membedakannya dari app lain di alamat yang sama.
function readSetting(key) {
  try { return JSON.parse(localStorage.getItem(`bk.${key}`)); } catch { return null; }
}
const writeSetting = (key, value) => (value === null ? localStorage.removeItem(`bk.${key}`) : localStorage.setItem(`bk.${key}`, JSON.stringify(value)));

/** @returns {{ token: string, login: string, email: string }|null} */
export const getGitHub = () => readSetting('github');
export const setGitHub = value => writeSetting('github', value);
/** @returns {string|null} */
export const getTmdb = () => readSetting('tmdb');
export const setTmdb = value => writeSetting('tmdb', value);

/** Cadangan draf aktif bila tidak null. @returns {{ at: number }|null} `at`: terakhir berhasil disamakan */
export const getBackup = () => { const v = readSetting('cadangan'); return Number.isFinite(v?.at) ? v : null; };
export const setBackup = value => writeSetting('cadangan', value);

/** Mode app Kelola di perangkat ini. @returns {'auto'|'terang'|'gelap'} */
export const getMode = () => { const v = readSetting('mode'); return v === 'terang' || v === 'gelap' ? v : 'auto'; };
export const setMode = value => writeSetting('mode', value === 'auto' ? null : value);

/** Warna blog terakhir yang diketahui, supaya app langsung memakainya saat dibuka. */
export const getTheme = () => readSetting('warna');
export const setTheme = value => writeSetting('warna', value);

/** Tindakan yang sudah dikirim ke GitHub tetapi mungkin belum tampil di blog. @returns {object[]} */
export const getSent = () => { const v = readSetting('terkirim'); return Array.isArray(v) ? v : []; };
export const putSent = entry => writeSetting('terkirim', [...getSent().filter(x => x.id !== entry.id), entry]);
export const dropSent = id => writeSetting('terkirim', getSent().filter(x => x.id !== id));

/** Meminta browser tidak menghapus penyimpanan sendiri saat ruang menipis. */
export const askPersist = async () => {
  try { return await navigator.storage.persisted() || await navigator.storage.persist(); } catch { return false; }
};
