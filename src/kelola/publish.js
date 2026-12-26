// Menerbitkan, memperbarui, dan menarik tulisan. Draf menjadi berkas yang diperiksa validator pembuat halaman sebelum dikirim.
import { DataError } from '../shared/data/check.js';
import { DIR as MEDIA, mediaProblem } from '../shared/data/media.js';
import { DIR as POSTS, mediaOf, parsePost } from '../shared/data/post.js';
import { FILE as SITE, parseSite } from '../shared/data/site.js';

const SLUG_MAX = 70;
const pathOf = slug => `${POSTS}/${slug}.json`;
const decode = bytes => new TextDecoder().decode(bytes);

/** Versi di blog bukan versi yang menjadi dasar draf ini. */
export class ConflictError extends Error {
  constructor(sha) { super('Versi di blog sudah berubah.'); this.name = 'ConflictError'; this.sha = sha; }
}

/** Bagian alamat dari judul. Judul tanpa huruf Latin memakai "tulisan". */
export function slugify(title) {
  const words = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  let slug = '';
  for (const w of words) {
    if (slug && slug.length + 1 + w.length > SLUG_MAX) break;
    slug = slug ? `${slug}-${w}` : w.slice(0, SLUG_MAX);
  }
  return slug || 'tulisan';
}

function freeSlug(title, files) {
  const slug = slugify(title);
  let n = 1;
  let free = slug;
  while (files.has(pathOf(free))) free = `${slug}-${++n}`;
  return free;
}

/** Blok kosong yang wajar saat menulis tidak ikut terbit. */
function cleanBody(body) {
  const filled = runs => runs.some(r => r.t.trim());
  return body.flatMap(b => {
    if (b.text) return filled(b.text) ? [b] : [];
    if (!b.items) return [b];
    const items = b.items.filter(filled);
    return items.length ? [{ ...b, items }] : [];
  });
}

const hasWords = d => cleanBody(d.body).length > 0;
/** @returns {string|null} yang harus dilengkapi sebelum terbit */
export const missing = d => (!d.title.trim() ? 'Tulisan ini belum punya judul.' : !hasWords(d) ? 'Tulisan ini belum punya isi.' : null);

/** Draf menjadi isi berkas tulisan. @throws {DataError} */
export function toPost(draft, { slug, publishedAt, updatedAt }) {
  const post = {
    format: 'blog-post', version: 1, id: draft.id, slug, title: draft.title.trim(), subtitle: draft.subtitle.trim() || null,
    cover: draft.cover ?? null, titles: draft.titles, spoiler: draft.spoiler, body: cleanBody(draft.body), publishedAt, updatedAt,
  };
  const json = `${JSON.stringify(post, null, 1)}\n`;
  parsePost(pathOf(slug), json);
  return json;
}

/** Tulisan terbit menjadi draf perubahan. */
export const toDraft = (post, sha, now) => ({
  id: post.id, title: post.title, subtitle: post.subtitle ?? '', cover: post.cover, titles: post.titles, spoiler: post.spoiler, body: post.body,
  createdAt: post.publishedAt, updatedAt: now, base: { slug: post.slug, sha }, rev: 0,
});

/**
 * Tulisan terbit dengan id tertentu, atau null.
 * @param {object} state dari github().snapshot()
 * @param {{ id: string, slug: string }[]} known isi.json. Hanya petunjuk supaya tidak semua berkas perlu dibaca; bisa tertinggal dari repo.
 */
export async function findPost(state, id, known, hint) {
  const read = async path => {
    try { return parsePost(path, decode(await state.read(path))); } catch (e) { if (e instanceof DataError) return null; throw e; }
  };
  const others = new Set(known.filter(p => p.id !== id).map(p => pathOf(p.slug)));
  const first = [hint, known.find(p => p.id === id)?.slug].filter(Boolean).map(pathOf);
  const paths = [...state.files.keys()].filter(p => p.startsWith(`${POSTS}/`) && p.endsWith('.json'));
  for (const path of [...new Set([...first, ...paths.filter(p => !others.has(p))])]) {
    if (!state.files.has(path)) continue;
    const post = await read(path);
    if (post?.id === id) return { post, path, sha: state.files.get(path) };
  }
  return null;
}

const timeless = json => { const { publishedAt, updatedAt, ...rest } = JSON.parse(json); return JSON.stringify(rest); };

/**
 * @param {{ client: object, who: object, known: object[], now: () => string, onUpload?: Function }} env
 * @param {object} draft @param {Map<string, Uint8Array>} media
 * @param {string|null} [accepted] id versi di blog yang boleh ditimpa walaupun bukan dasar draf ini
 * @returns {Promise<{ commit: string, slug: string, updatedAt: string }>}
 * @throws {ConflictError|DataError|import('./github.js').GitHubError}
 */
export async function publish({ client, who, known, now, onUpload }, draft, media, accepted = null) {
  let result;
  const stamp = now();
  const commit = await client.commit(who, draft.base ? 'Perbarui tulisan' : 'Terbitkan tulisan', async state => {
    const old = await findPost(state, draft.id, known, draft.base?.slug);
    const slug = old ? old.post.slug : freeSlug(draft.title, state.files);
    const json = toPost(draft, { slug, publishedAt: old ? old.post.publishedAt : stamp, updatedAt: stamp });
    result = { slug, updatedAt: stamp };
    if (old && timeless(json) === timeless(toPost({ ...toDraft(old.post, old.sha, stamp) }, old.post))) {
      // Sudah persis sama, misalnya karena jawaban kiriman sebelumnya hilang di jalan.
      result.updatedAt = old.post.updatedAt;
      return new Map();
    }
    if (old && old.sha !== draft.base?.sha && old.sha !== accepted) throw new ConflictError(old.sha);

    const changes = new Map();
    const dir = `${MEDIA}/${draft.id}/`;
    const names = mediaOf(draft);
    for (const name of names) {
      if (state.files.has(dir + name)) continue;
      const bytes = media.get(name);
      const why = bytes ? await mediaProblem(name, bytes) : 'gambarnya tidak ada di perangkat ini';
      if (why) throw new DataError([`${dir}${name}: ${why}`]);
      changes.set(dir + name, bytes);
    }
    for (const path of state.files.keys()) if (path.startsWith(dir) && !names.includes(path.slice(dir.length))) changes.set(path, null);
    changes.set(pathOf(slug), json);
    return changes;
  }, onUpload);
  return { ...result, commit };
}

/** Mengambil tulisan terbit beserta gambarnya untuk diubah. null bila sudah tidak ada. */
export async function fetchPost({ client, known, now }, id) {
  const state = await client.snapshot();
  const found = await findPost(state, id, known);
  if (!found) return null;
  const names = mediaOf(found.post);
  const media = new Map();
  for (const name of names) {
    const path = `${MEDIA}/${id}/${name}`;
    if (!state.files.has(path)) throw new DataError([`${path}: gambar tidak ada`]);
    const bytes = await state.read(path);
    const why = await mediaProblem(name, bytes);
    if (why) throw new DataError([`${path}: ${why}`]);
    media.set(name, bytes);
  }
  return { draft: toDraft(found.post, found.sha, now()), media };
}

/** Menghapus tulisan, gambarnya, dan sematannya dari blog. Riwayat repo tetap menyimpannya. */
export const withdraw = ({ client, who, known }, id) => client.commit(who, 'Tarik tulisan', async state => {
  const changes = new Map();
  const found = await findPost(state, id, known);
  if (!found) return changes;
  changes.set(found.path, null);
  for (const path of state.files.keys()) if (path.startsWith(`${MEDIA}/${id}/`)) changes.set(path, null);
  if (state.files.has(SITE)) {
    const json = decode(await state.read(SITE));
    const pinned = p => p.type === 'post' && p.id === id;
    if (parseSite(json).pinned.some(pinned)) {
      const raw = JSON.parse(json);
      changes.set(SITE, `${JSON.stringify({ ...raw, pinned: raw.pinned.filter(p => !pinned(p)) }, null, 1)}\n`);
    }
  }
  return changes;
});
