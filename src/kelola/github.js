// Penghubung ke repo data blog dan repo cadangan draf. Token hanya dikirim di header ke api.github.com, dan tidak pernah masuk pesan galat.
import { fromBase64, toBase64 } from '../shared/base64.js';

export const REPO = 'postfoxes/blog';
/** @typedef {{ repo: string, isPrivate: boolean, paths: string[] }} Target repo dan folder yang boleh ditulis */
const BLOG = { repo: REPO, isPrivate: false, paths: ['blog/'] };
/** Repo cadangan draf. Harus privat. */
export const DRAFTS = { repo: 'postfoxes/blog-draf', isPrivate: true, paths: ['draf/', 'dihapus/'] };
const API = 'https://api.github.com';
const BRANCH = 'main';
const TRIES = 3;

/** Hanya token fine-grained: token classic berlaku untuk semua repo sekaligus. */
export const isToken = v => /^github_pat_[A-Za-z0-9_]{20,255}$/.test(v);

export class GitHubError extends Error {
  constructor(message, status = 0) { super(message); this.name = 'GitHubError'; this.status = status; }
}

const REASONS = {
  401: 'Token ditolak GitHub. Mungkin sudah kedaluwarsa atau dihapus. Pasang token baru di Koneksi.',
  403: 'Token tidak punya izin yang diperlukan, atau GitHub sedang membatasi permintaan. Periksa izin token, lalu coba lagi nanti.',
  429: 'GitHub sedang membatasi permintaan. Coba lagi beberapa menit lagi.',
};

const encode = content => toBase64(typeof content === 'string' ? new TextEncoder().encode(content) : content);

/** @param {string} token @param {typeof fetch} [send] @param {Target} [target] */
export function github(token, send = (...a) => fetch(...a), { repo: name, isPrivate, paths } = BLOG) {
  const reasons = {
    ...REASONS, 404: `Repo ${name} tidak bisa dibuka dengan token ini. Periksa apakah repo itu ada dan dipilih di pengaturan token.`,
    409: `Repo ${name} masih kosong. Tambahkan berkas README lewat situs GitHub.`,
  };
  async function call(method, path, body) {
    let res;
    try {
      res = await send(API + path, {
        method, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
      });
    } catch { throw new GitHubError('GitHub tidak bisa dihubungi. Periksa koneksi internet.'); }
    if (!res.ok) throw new GitHubError(reasons[res.status] || `GitHub menjawab dengan galat ${res.status}. Coba lagi nanti.`, res.status);
    return res.json();
  }
  const repo = (method, path, body) => call(method, `/repos/${name}${path}`, body);
  const makeBlob = async content => (await repo('POST', '/git/blobs', { content: encode(content), encoding: 'base64' })).sha;

  /** Isi satu berkas dari id blob-nya. */
  async function readBlob(sha) {
    const bytes = fromBase64(((await repo('GET', `/git/blobs/${sha}`)).content ?? '').replace(/\s/g, ''));
    if (!bytes) throw new GitHubError('Jawaban GitHub tidak bisa dibaca.');
    return bytes;
  }

  /** Keadaan terakhir repo. `files`: jalan berkas ke id blob-nya; `bytes`: ukuran seluruh isinya. */
  async function snapshot() {
    const commit = (await repo('GET', `/git/ref/heads/${BRANCH}`)).object.sha;
    const tree = (await repo('GET', `/git/commits/${commit}`)).tree.sha;
    const { tree: entries, truncated } = await repo('GET', `/git/trees/${tree}?recursive=1`);
    if (truncated) throw new GitHubError('Isi repo terlalu banyak untuk dibaca sekaligus.');
    const files = new Map(entries.filter(e => e.type === 'blob').map(e => [e.path, e.sha]));
    const bytes = entries.reduce((n, e) => n + (e.size || 0), 0);
    return { commit, tree, files, bytes, read: path => readBlob(files.get(path)) };
  }

  /** Draf tidak boleh sampai ke repo publik, jadi ini diperiksa lagi sebelum setiap penulisan. */
  async function checkVisibility() {
    if ((await repo('GET', '')).private !== isPrivate) throw new GitHubError(`Repo ${name} seharusnya ${isPrivate ? 'privat' : 'publik'}. App tidak akan menulis ke repo yang tidak sesuai.`);
  }

  return {
    snapshot,

    /**
     * Memeriksa token dan mengenali pemiliknya.
     * @returns {Promise<{ login: string, email: string }>} email noreply, supaya alamat asli tidak tertulis di commit publik
     */
    async check() {
      const user = await call('GET', '/user');
      await checkVisibility();
      if (isPrivate) await snapshot();
      // Satu-satunya cara memastikan izin tulis: membuat blob kosong yang tidak masuk ke commit mana pun.
      try { await makeBlob(''); } catch (e) {
        if (e.status === 403 || e.status === 404) throw new GitHubError('Token bisa membaca tetapi tidak bisa menulis. Beri izin Contents: Read and write.', e.status);
        throw e;
      }
      return { login: user.login, email: `${user.id}+${user.login}@users.noreply.github.com` };
    },

    /**
     * Satu tindakan menjadi satu commit. `plan` dipanggil lagi dengan keadaan terbaru bila repo berubah di tengah jalan,
     * jadi berkas yang ditulis Cinescope tidak pernah tertimpa.
     * Setelah berhasil, `state.written` memuat id blob setiap berkas yang ditulis.
     * @param {{ login: string, email: string }} who
     * @param {string} message pesan umum tanpa judul
     * @param {(state: object) => Promise<Map<string, string|Uint8Array|null>>} plan berkas yang ditulis; null menghapus
     * @param {(done: number, total: number) => void} [onUpload]
     * @returns {Promise<string>} id commit terakhir
     */
    async commit(who, message, plan, onUpload = () => {}) {
      const uploaded = new Map();
      for (let i = 0; i < TRIES; i++) {
        const state = await snapshot();
        const changes = await plan(state);
        for (const path of changes.keys()) if (!paths.some(p => path.startsWith(p))) throw new Error(`App ini hanya boleh menulis ke folder ${paths.join(' dan ')}.`);
        state.written = new Map();
        if (!changes.size) return state.commit;
        if (isPrivate) await checkVisibility();
        const tree = [];
        let done = 0;
        for (const [path, content] of changes) {
          onUpload(done++, changes.size);
          const same = uploaded.get(path);
          const sha = content === null ? null : same?.content === content ? same.sha : await makeBlob(content);
          if (sha) { uploaded.set(path, { content, sha }); state.written.set(path, sha); }
          tree.push({ path, mode: '100644', type: 'blob', sha });
        }
        onUpload(done, changes.size);
        const next = await repo('POST', '/git/trees', { base_tree: state.tree, tree });
        const author = { name: who.login, email: who.email };
        const commit = await repo('POST', '/git/commits', { message, tree: next.sha, parents: [state.commit], author, committer: author });
        try {
          await repo('PATCH', `/git/refs/heads/${BRANCH}`, { sha: commit.sha, force: false });
          return commit.sha;
        } catch (e) {
          if (e.status !== 409 && e.status !== 422) throw e;
        }
      }
      throw new GitHubError('Isi repo terus berubah dari tempat lain. Tunggu sebentar, lalu coba lagi.');
    },
  };
}

/**
 * Hasil workflow untuk satu commit. Repo publik, jadi dibaca tanpa token.
 * @returns {Promise<{ state: 'waiting'|'done'|'failed', url: string|null }>}
 */
export async function buildResult(commit, send = (...a) => fetch(...a)) {
  try {
    const res = await send(`${API}/repos/${REPO}/actions/runs?head_sha=${encodeURIComponent(commit)}&per_page=1`, { cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } });
    const [run] = res.ok ? (await res.json()).workflow_runs : [];
    const url = Number.isInteger(run?.id) ? `https://github.com/${REPO}/actions/runs/${run.id}` : null;
    if (run?.status !== 'completed') return { state: 'waiting', url };
    // "cancelled" berarti digantikan terbitan yang lebih baru, yang juga memuat commit ini.
    return { state: run.conclusion === 'success' ? 'done' : run.conclusion === 'cancelled' ? 'waiting' : 'failed', url };
  } catch { return { state: 'waiting', url: null }; }
}
