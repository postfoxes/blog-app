// Pengaturan di blog/site.json: tampilan, sematan, serta review dan List yang ditarik.
import { DataError } from '../shared/data/check.js';
import { FILE as LISTS, parseLists } from '../shared/data/lists.js';
import { FILE as REVIEWS, parseReviews } from '../shared/data/reviews.js';
import * as sampul from '../shared/data/sampul.js';
import { FILE as SITE, parseSite } from '../shared/data/site.js';
import { ConflictError } from './publish.js';

export const LOOK = ['title', 'author', 'intro', 'theme', 'mode', 'pinned'];
/** Bagian yang diatur di layar Tampilan. */
export const lookOf = site => Object.fromEntries(LOOK.map(k => [k, site[k]]));
/** `pinned` bisa tersimpan dengan urutan kolom berbeda. */
export const lookKey = site => JSON.stringify([...LOOK.slice(0, -1).map(k => site[k]), site.pinned.map(p => [p.type, p.id])]);

const text = async (state, path) => new TextDecoder().decode(await state.read(path));
const write = raw => {
  const json = `${JSON.stringify(raw, null, 1)}\n`;
  parseSite(json);
  return json;
};
async function readSite(state) {
  if (!state.files.has(SITE)) throw new DataError([`${SITE}: tidak ada`]);
  const json = await text(state, SITE);
  return { raw: JSON.parse(json), site: parseSite(json) };
}

/** Review dan List yang dikirim Cinescope dan Sampul, termasuk yang ditarik. */
async function sentByApps(state) {
  const read = async (path, parse) => (state.files.has(path) ? parse(await text(state, path)) : []);
  const [reviews, lists, sampulReviews, sampulLists] = await Promise.all([
    read(REVIEWS, parseReviews), read(LISTS, parseLists), read(sampul.REVIEWS, sampul.parseReviews), read(sampul.LISTS, sampul.parseLists),
  ]);
  return { review: [...reviews, ...sampulReviews], list: [...lists, ...sampulLists] };
}

export async function loadLook(client) { return lookOf((await readSite(await client.snapshot())).site); }

/**
 * Menyimpan tampilan. `hidden` selalu diambil dari keadaan terbaru, jadi penarikan dari perangkat lain tidak hilang.
 * @param {object} before tampilan saat layar dibuka @param {object} look @param {boolean} [force] ganti walaupun sudah diubah dari tempat lain
 */
export const saveLook = ({ client, who }, before, look, force = false) => client.commit(who, 'Perbarui tampilan', async state => {
  const { raw, site } = await readSite(state);
  if (lookKey(site) === lookKey(look)) return new Map();
  if (!force && lookKey(site) !== lookKey(before)) throw new ConflictError(null);
  return new Map([[SITE, write({ ...raw, ...lookOf(look) })]]);
});

/** Menarik review atau List dari blog, atau menampilkannya lagi. Berkas milik Cinescope dan Sampul tidak disentuh. */
export const setHidden = ({ client, who }, type, id, hide) => {
  const name = type === 'review' ? 'review' : 'List';
  return client.commit(who, hide ? `Tarik ${name}` : `Tampilkan lagi ${name}`, async state => {
    const { raw, site } = await readSite(state);
    const same = x => x.type === type && x.id === id;
    if (site.hidden.some(same) === hide) return new Map();
    // Tanda yang isinya sudah tidak ada di kiriman kedua app ikut dirapikan.
    const all = await sentByApps(state);
    const kept = site.hidden.filter(x => !same(x) && all[x.type].some(y => y.id === x.id));
    return new Map([[SITE, write({
      ...raw, hidden: hide ? [...kept, { type, id }] : kept, pinned: hide ? site.pinned.filter(p => !same(p)) : site.pinned,
    })]]);
  });
};

/** @returns {Promise<{ type: 'review'|'list', id: string, title: string, cover: string|null }[]>} */
export async function hiddenItems(client) {
  const state = await client.snapshot();
  const { site } = await readSite(state);
  if (!site.hidden.length) return [];
  const all = await sentByApps(state);
  return site.hidden.flatMap(({ type, id }) => {
    const x = all[type].find(y => y.id === id);
    return x ? [{ type, id, title: x.title, cover: x.cover ?? x.items?.[0]?.cover ?? null }] : [];
  }).reverse();
}
