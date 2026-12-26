// Draf tulisan dan berkas ekspornya. Draf boleh belum lengkap; tulisan yang terbit diperiksa lebih ketat oleh post.js.
import { bool, id, list, parseFile, stamp, text, unique } from './check.js';
import { block, titles } from './post.js';

export const FORMAT = 'blog-drafts';
const DRAFTS_MAX = 2000;

const KEYS = ['id', 'title', 'subtitle', 'titles', 'spoiler', 'body', 'createdAt', 'updatedAt'];

export const newDraft = (draftId, now) => ({
  id: draftId, title: '', subtitle: '', titles: [], spoiler: false, body: [], createdAt: now, updatedAt: now,
});

/** Hanya kolom draf, dalam urutan tetap: tanpa catatan milik perangkat ini. */
export const cleanDraft = draft => Object.fromEntries(KEYS.map(k => [k, draft[k]]));

const hasText = runs => runs.some(r => r.t.trim());
export const isEmptyDraft = d => !d.title.trim() && !d.subtitle.trim() && !d.titles.length
  && !d.body.some(b => (b.items ? b.items.some(hasText) : hasText(b.text)));

/** Isi yang dilihat penulis sama, walaupun waktunya berbeda. */
export function sameDraft(a, b) {
  const key = d => JSON.stringify([d.title, d.subtitle, d.titles, d.spoiler, d.body]);
  return key(a) === key(b);
}

export const exportDrafts = (drafts, now) => `${JSON.stringify({ format: FORMAT, version: 1, exportedAt: now, drafts: drafts.map(cleanDraft) }, null, 1)}\n`;

/** @param {string} json isi berkas ekspor @returns {object[]} @throws {import('./check.js').DataError} */
export function parseDrafts(json) {
  const { ctx, raw } = parseFile('Berkas draf', json, FORMAT, 1);
  const drafts = list(ctx, 'drafts', raw.drafts, { max: DRAFTS_MAX }, (r, at) => ({
    id: id(ctx, `${at}.id`, r.id),
    title: text(ctx, `${at}.title`, r.title, { max: 1000, empty: true }),
    subtitle: text(ctx, `${at}.subtitle`, r.subtitle, { max: 2000, empty: true }),
    titles: titles(ctx, `${at}.titles`, r.titles),
    spoiler: bool(ctx, `${at}.spoiler`, r.spoiler),
    body: list(ctx, `${at}.body`, r.body, { max: 2000 }, (b, where) => block(ctx, b, where, true)),
    createdAt: stamp(ctx, `${at}.createdAt`, r.createdAt),
    updatedAt: stamp(ctx, `${at}.updatedAt`, r.updatedAt),
  }));
  unique(ctx, 'drafts', drafts, 'id');
  return ctx.done(drafts);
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
