// Membaca seluruh data blog dari sebuah sumber (folder saat membuat halaman, repo saat di app Kelola).
import { DataError } from './check.js';
import { FILE as REVIEWS, parseReviews } from './reviews.js';
import { FILE as LISTS, parseLists } from './lists.js';
import * as sampul from './sampul.js';
import { FILE as SITE, parseSite } from './site.js';
import { DIR as POSTS, internalLinks, mediaOf, parsePost } from './post.js';
import { DIR as MEDIA, mediaProblem } from './media.js';

const newest = (a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : a.id < b.id ? -1 : 1);

/**
 * @param {{ list: () => Promise<string[]>, read: (path: string) => Promise<Uint8Array> }} source
 * @returns {Promise<{ site: object, reviews: object[], lists: object[], posts: object[], hidden: { reviews: object[], lists: object[] }, media: Map<string, Uint8Array>, warnings: string[] }>}
 *   `reviews` dan `lists` hanya berisi yang tampil; yang ditarik ada di `hidden`. Isi diurutkan dari yang terbaru. Kunci `media`: "<id tulisan>/<nama berkas>".
 * @throws {DataError} berisi semua masalah sekaligus
 */
export async function loadData(source) {
  const paths = new Set(await source.list());
  const problems = [];
  const warnings = [];
  const attempt = async (path, parse, missing) => {
    if (!paths.has(path)) {
      if (missing === undefined) problems.push(`${path}: tidak ada`);
      return missing;
    }
    const bytes = await source.read(path);
    let json;
    try { json = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { problems.push(`${path}: bukan teks UTF-8`); return missing; }
    try { return parse(json); } catch (e) {
      if (!(e instanceof DataError)) throw e;
      problems.push(...e.problems);
      return missing;
    }
  };

  const site = await attempt(SITE, parseSite);
  const allReviews = [...await attempt(REVIEWS, parseReviews, []), ...await attempt(sampul.REVIEWS, sampul.parseReviews, [])];
  const allLists = [...await attempt(LISTS, parseLists, []), ...await attempt(sampul.LISTS, sampul.parseLists, [])];
  // Di dalam satu berkas sudah diperiksa; di sini antara kedua app, karena alamat halamannya bersama.
  for (const [name, all] of [['review', allReviews], ['List', allLists]]) {
    for (const key of ['id', 'slug']) if (new Set(all.map(x => x[key])).size !== all.length) problems.push(`cinescope dan sampul: ada ${key} ${name} yang sama`);
  }
  const posts = [];
  for (const path of [...paths].filter(p => p.startsWith(`${POSTS}/`)).sort()) {
    if (!path.endsWith('.json')) { warnings.push(`${path}: bukan tulisan, dilewati`); continue; }
    const post = await attempt(path, json => parsePost(path, json), null);
    if (post) posts.push(post);
  }
  if (new Set(posts.map(p => p.id)).size !== posts.length) problems.push(`${POSTS}: ada id ganda`);

  const media = new Map();
  for (const post of posts) {
    for (const name of mediaOf(post)) {
      const path = `${MEDIA}/${post.id}/${name}`;
      if (!paths.has(path)) { problems.push(`${path}: gambar tidak ada`); continue; }
      const bytes = await source.read(path);
      const why = await mediaProblem(name, bytes);
      if (why) problems.push(`${path}: ${why}`); else media.set(`${post.id}/${name}`, bytes);
    }
  }
  if (problems.length) throw new DataError(problems);

  for (const path of paths) {
    if (path.startsWith(`${MEDIA}/`) && !media.has(path.slice(MEDIA.length + 1))) warnings.push(`${path}: tidak dipakai, dilewati`);
  }
  const withdrawn = new Set(site.hidden.map(h => `${h.type}:${h.id}`));
  const isHidden = type => x => withdrawn.has(`${type}:${x.id}`);
  const split = (all, type) => [all.filter(x => !isHidden(type)(x)).sort(newest), all.filter(isHidden(type)).sort(newest)];
  const [reviews, hiddenReviews] = split(allReviews, 'review');
  const [lists, hiddenLists] = split(allLists, 'list');
  const ids = { post: posts, review: reviews, list: lists };
  for (const p of site.pinned) if (!ids[p.type].some(x => x.id === p.id)) warnings.push(`${SITE} pinned: sematan ${p.type} tidak ditemukan, dilewati`);
  const slugs = { t: posts, r: reviews, l: lists };
  for (const post of posts) {
    for (const href of internalLinks(post)) {
      const [type, slug] = href.split('/');
      if (!slugs[type].some(x => x.slug === slug)) warnings.push(`${POSTS}/${post.slug}.json: tautan ${href} tidak punya tujuan`);
    }
  }
  return { site, reviews, lists, posts: posts.sort(newest), hidden: { reviews: hiddenReviews, lists: hiddenLists }, media, warnings };
}
