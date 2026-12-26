// Menjalankan cadangan draf dari layar: kapan berjalan, dan apa hasil terakhirnya.
import { syncDrafts } from './backup.js';
import { DRAFTS, github } from './github.js';
import { applySync, getBackup, getGitHub, getMedia, readSync, setBackup } from './storage.js';
import { tell } from './session.js';

const store = { read: readSync, media: getMedia, apply: applySync };
let held = null;
let running = null;
let queued = null;
/** Hasil terakhir selama app terbuka. */
export const last = { busy: false, error: '', copied: [], problems: [] };

export const backupOn = () => !!getGitHub() && !!getBackup();

/** Draf yang sedang dibuka di editor tidak diganti oleh versi dari perangkat lain. */
export const hold = id => { held = id; };

export async function turnOn() {
  await github(getGitHub().token, undefined, DRAFTS).check();
  setBackup({ at: 0 });
}
export const turnOff = () => setBackup(null);

async function run() {
  const { token, login, email } = getGitHub();
  const work = async () => {
    const result = await syncDrafts({ client: github(token, undefined, DRAFTS), who: { login, email } }, store, { held: () => held });
    if (backupOn()) setBackup({ at: Date.now() });
    // Pemberitahuan salinan bertahan sampai dibaca di daftar draf.
    Object.assign(last, { error: '', copied: [...last.copied, ...result.copied], problems: result.problems });
  };
  // Satu tab saja yang menyamakan pada satu waktu.
  if (navigator.locks) await navigator.locks.request('blogkelola-cadangan', work); else await work();
}

/** Menyamakan draf. Galat tidak dilempar, tetapi dicatat di `last`. */
export function sync() {
  if (!backupOn()) return Promise.resolve();
  // Penyamaan yang sedang berjalan mungkin belum memuat perubahan terakhir, jadi satu lagi menyusul.
  if (running) { queued ??= running.then(() => { queued = null; return sync(); }); return queued; }
  last.busy = true;
  running = run().catch(e => { last.error = tell(e); }).finally(() => { running = null; last.busy = false; });
  return running;
}
