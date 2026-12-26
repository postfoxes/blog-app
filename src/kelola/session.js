// Penghubung ke GitHub untuk layar yang menulis ke blog.
import { DataError } from '../shared/data/check.js';
import { github, GitHubError } from './github.js';
import { getGitHub } from './storage.js';
import { confirmSheet } from './dom.js';
import { publishedIndex } from './titles.js';

/** Memastikan token sudah dipasang. Bila belum, menawarkan layar Koneksi dan selesai dengan false. */
export async function needConnection() {
  if (getGitHub()) return true;
  if (await confirmSheet('Hubungkan GitHub dulu', 'App ini perlu token GitHub untuk mengubah isi blog. Token hanya disimpan di perangkat ini.', 'Buka Koneksi')) window.location.hash = '#koneksi';
  return false;
}

export async function connection(onUpload) {
  const saved = getGitHub();
  if (!saved) throw new GitHubError('GitHub belum terhubung. Pasang token di Koneksi.');
  return {
    client: github(saved.token), who: { login: saved.login, email: saved.email },
    known: (await publishedIndex()).posts, now: () => new Date().toISOString(), onUpload,
  };
}

/** Pesan galat untuk pengguna. */
export const tell = e => (e instanceof DataError ? `Isinya tidak lolos pemeriksaan: ${e.problems.slice(0, 3).join('; ')}`
  : e instanceof GitHubError ? e.message : `Terjadi galat: ${e?.message || 'tidak dikenal'}`);
