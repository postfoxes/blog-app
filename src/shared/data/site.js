// blog/site.json: judul, perkenalan, warna, dan sematan, dan review atau List yang ditarik.
// Ditulis app Kelola. Berkas milik Cinescope dan Sampul tidak pernah diubah dari sini, jadi penarikan dicatat di `hidden`.
import { parseFile, id, list, oneOf, text } from './check.js';

export const FILE = 'blog/site.json';
export const THEMES = ['kuning', 'langit', 'jambu', 'daun'];
/** Terang atau gelap: mengikuti perangkat pembaca, atau tetap. */
export const MODES = ['auto', 'terang', 'gelap'];
export const PIN_TYPES = ['post', 'review', 'list'];
export const PINS_MAX = 3;
export const HIDE_TYPES = ['review', 'list'];

export function parseSite(json) {
  const { ctx, raw } = parseFile(FILE, json, 'blog-site', 1);
  const site = {
    title: text(ctx, 'title', raw.title, { max: 60 }),
    author: text(ctx, 'author', raw.author, { max: 40, empty: true }),
    intro: text(ctx, 'intro', raw.intro, { max: 500, empty: true }),
    theme: oneOf(ctx, 'theme', raw.theme, THEMES),
    // Ditambahkan di langkah 10; berkas yang lebih lama belum memuatnya.
    mode: oneOf(ctx, 'mode', raw.mode === undefined ? 'auto' : raw.mode, MODES),
    pinned: list(ctx, 'pinned', raw.pinned, { max: PINS_MAX }, (r, at) => ({
      type: oneOf(ctx, `${at}.type`, r.type, PIN_TYPES),
      id: id(ctx, `${at}.id`, r.id),
    })),
    hidden: list(ctx, 'hidden', raw.hidden, { max: 11_000 }, (r, at) => ({
      type: oneOf(ctx, `${at}.type`, r.type, HIDE_TYPES),
      id: id(ctx, `${at}.id`, r.id),
    })),
  };
  if (new Set(site.pinned.map(p => `${p?.type}:${p?.id}`)).size !== site.pinned.length) ctx.fail('pinned', 'ada sematan ganda');
  return ctx.done(site);
}
