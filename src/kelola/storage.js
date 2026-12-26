// Satu-satunya berkas yang menyentuh penyimpanan browser. Alamat situs ini berbagi penyimpanan dengan app lain
// di postfoxes.github.io, jadi hanya database `blogkelola` yang boleh dibuka.
const DB = 'blogkelola';
const DRAFTS = 'drafts';

let opening = null;

function open() {
  opening ??= new Promise((done, fail) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(DRAFTS, { keyPath: 'id' });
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
    const tx = db.transaction(DRAFTS, mode, { durability: 'strict' });
    let result;
    tx.oncomplete = () => done(result);
    tx.onabort = () => fail(tx.error || new Error('Penyimpanan dibatalkan.'));
    work(tx.objectStore(DRAFTS), value => { result = value; });
  });
}

/** Draf terbaru lebih dulu. */
export async function allDrafts() {
  const all = await transact('readonly', (store, set) => { store.getAll().onsuccess = e => set(e.target.result); });
  return all.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export const getDraft = id => transact('readonly', (store, set) => { store.get(id).onsuccess = e => set(e.target.result ?? null); });

/**
 * Menyimpan draf. `rev` naik setiap kali disimpan; bila di penyimpanan sudah ada versi lain (diubah atau dihapus di tab lain),
 * versi ini disimpan sebagai salinan supaya tidak ada yang tertimpa.
 * @returns {Promise<{ id: string, rev: number, copied: boolean }>}
 */
export const saveDraft = draft => transact('readwrite', (store, set) => {
  store.get(draft.id).onsuccess = e => {
    const copied = (e.target.result?.rev ?? 0) !== (draft.rev ?? 0);
    const saved = { ...draft, id: copied ? crypto.randomUUID() : draft.id, rev: copied ? 1 : (draft.rev ?? 0) + 1 };
    store.put(saved);
    set({ id: saved.id, rev: saved.rev, copied });
  };
});

export const deleteDraft = id => transact('readwrite', store => { store.delete(id); });

/** Menambah draf hasil impor. Semua masuk atau tidak sama sekali. */
export const addDrafts = drafts => transact('readwrite', store => { for (const d of drafts) store.add({ ...d, rev: 1 }); });

/** Meminta browser tidak menghapus penyimpanan sendiri saat ruang menipis. */
export const askPersist = async () => {
  try { return await navigator.storage.persisted() || await navigator.storage.persist(); } catch { return false; }
};
