// Draf tulisan dan berkas ekspornya. Draf boleh belum lengkap; tulisan yang terbit diperiksa lebih ketat oleh post.js.
import { fromBase64, toBase64 } from '../base64.js';
import { bool, id, isObject, list, parseFile, pattern, slug, stamp, text, unique } from './check.js';
import { mediaProblem } from './media.js';
import { block, mediaOf, postCover, titles } from './post.js';

export const FORMAT = 'blog-drafts';
// Versi 1 belum mengenal sampul dan gambar.
const VERSION = 2;
const DRAFTS_MAX = 2000;

const BACKUP = 'blog-draft-backup';

const KEYS = ['id', 'title', 'subtitle', 'cover', 'titles', 'spoiler', 'body', 'createdAt', 'updatedAt'];

export const newDraft = (draftId, now) => ({
  id: draftId, title: '', subtitle: '', cover: null, titles: [], spoiler: false, body: [], createdAt: now, updatedAt: now,
});

/** Hanya kolom draf, dalam urutan tetap: tanpa catatan milik perangkat ini. */
export const cleanDraft = draft => Object.fromEntries(KEYS.map(k => [k, draft[k] ?? null]));

const hasText = runs => runs.some(r => r.t.trim());
const hasContent = b => (b.text ? hasText(b.text) : b.items ? b.items.some(hasText) : true);
export const isEmptyDraft = d => !d.title.trim() && !d.subtitle.trim() && !d.cover && !d.titles.length && !d.body.some(hasContent);

/** Kolom gambar bisa tersimpan dalam urutan berbeda, jadi urutannya disamakan sebelum dibandingkan. */
const ordered = v => (Array.isArray(v) ? v.map(ordered) : isObject(v) ? Object.keys(v).sort().map(k => [k, ordered(v[k])]) : v);
/** Isi yang dilihat penulis sama, walaupun waktunya berbeda. */
export function sameDraft(a, b) {
  const key = d => JSON.stringify(ordered([d.title, d.subtitle, d.cover ?? null, d.titles, d.spoiler, d.body]));
  return key(a) === key(b);
}

export const draftsMedia = drafts => [...new Set(drafts.flatMap(mediaOf))];

/** @param {object[]} drafts @param {Map<string, Uint8Array>} media gambar yang dipakai draf itu */
export function exportDrafts(drafts, media, now) {
  return `${JSON.stringify({
    format: FORMAT, version: VERSION, exportedAt: now, drafts: drafts.map(cleanDraft),
    media: Object.fromEntries(draftsMedia(drafts).filter(n => media.has(n)).map(n => [n, toBase64(media.get(n))])),
  }, null, 1)}\n`;
}

const readDraft = (ctx, r, at, withCover = true) => ({
  id: id(ctx, `${at}.id`, r.id),
  title: text(ctx, `${at}.title`, r.title, { max: 1000, empty: true }),
  subtitle: text(ctx, `${at}.subtitle`, r.subtitle, { max: 2000, empty: true }),
  cover: postCover(ctx, `${at}.cover`, withCover ? r.cover : null),
  titles: titles(ctx, `${at}.titles`, r.titles),
  spoiler: bool(ctx, `${at}.spoiler`, r.spoiler),
  body: list(ctx, `${at}.body`, r.body, { max: 2000 }, (b, where) => block(ctx, b, where, true)),
  createdAt: stamp(ctx, `${at}.createdAt`, r.createdAt),
  updatedAt: stamp(ctx, `${at}.updatedAt`, r.updatedAt),
});

/** Isi berkas cadangan satu draf. Gambarnya disimpan di berkas terpisah. `base`: versi terbit yang menjadi dasarnya. */
export const backupJson = draft => `${JSON.stringify({
  format: BACKUP, version: 1, base: draft.base ? { slug: draft.base.slug, sha: draft.base.sha } : null, copy: !!draft.copy, draft: cleanDraft(draft),
}, null, 1)}\n`;

/** @param {string} json @returns {{ draft: object }} @throws {import('./check.js').DataError} */
export function parseBackup(json) {
  const { ctx, raw } = parseFile('Cadangan draf', json, BACKUP, 1);
  if (!isObject(raw.draft)) { ctx.fail('draft', 'harus objek'); ctx.done(); }
  const draft = readDraft(ctx, raw.draft, 'draft');
  if (raw.base !== null && !isObject(raw.base)) ctx.fail('base', 'harus objek atau null');
  draft.base = isObject(raw.base) ? { slug: slug(ctx, 'base.slug', raw.base.slug), sha: pattern(ctx, 'base.sha', raw.base.sha, /^[0-9a-f]{40}$/, 'id tidak sah') } : null;
  draft.copy = bool(ctx, 'copy', raw.copy);
  return ctx.done({ draft });
}

/**
 * @param {string} json isi berkas ekspor
 * @returns {Promise<{ drafts: object[], media: Map<string, Uint8Array> }>}
 * @throws {import('./check.js').DataError}
 */
export async function parseDrafts(json) {
  const { ctx, raw } = parseFile('Berkas draf', json, FORMAT, VERSION, 1);
  const drafts = list(ctx, 'drafts', raw.drafts, { max: DRAFTS_MAX }, (r, at) => readDraft(ctx, r, at, raw.version !== 1));
  unique(ctx, 'drafts', drafts, 'id');
  ctx.done();

  const media = new Map();
  for (const name of draftsMedia(drafts)) {
    const v = isObject(raw.media) && Object.hasOwn(raw.media, name) ? raw.media[name] : null;
    const bytes = typeof v === 'string' ? fromBase64(v) : null;
    const why = bytes ? await mediaProblem(name, bytes) : 'gambar tidak ada di berkas';
    if (why) ctx.fail(`media.${name}`, why); else media.set(name, bytes);
  }
  return ctx.done({ drafts, media });
}

/**
 * Menentukan apa yang ditambahkan saat impor. Draf yang sudah ada tidak pernah ditimpa: versi yang berbeda menjadi salinan.
 * @param {object[]} mine draf di perangkat @param {object[]} incoming @param {() => string} newId
 */
export function mergeDrafts(mine, incoming, newId) {
  const byId = new Map(mine.map(d => [d.id, d]));
  const result = { add: [], added: 0, copied: 0, same: 0 };
  for (const d of incoming) {
    // Salinan dari impor sebelumnya punya id lain, jadi isinya yang dibandingkan.
    if (mine.some(m => sameDraft(m, d))) { result.same++; continue; }
    const taken = byId.has(d.id);
    result.add.push(taken ? { ...d, id: newId() } : d);
    if (taken) result.copied++; else result.added++;
  }
  return result;
}
