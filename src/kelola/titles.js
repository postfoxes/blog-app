// Mencari judul untuk ditautkan: review yang sudah terbit di blog ini, dan anime dari AniList (tanpa token).
import { RE } from '../shared/data/check.js';

const QUERY = `query ($q: String) { Page(perPage: 12) { media(search: $q, type: ANIME, isAdult: false) {
  id title { romaji english } seasonYear format coverImage { large } } } }`;

let published = null;
/** Daftar isi yang sudah terbit, dibuat bersama situsnya. Bila gagal dimuat, daftarnya kosong dan dicoba lagi nanti. */
export async function publishedIndex() {
  if (published) return published;
  try {
    const res = await fetch('isi.json', { cache: 'no-cache' });
    const data = res.ok && await res.json();
    if (data?.format === 'blog-index') published = data;
  } catch { /* sedang luring */ }
  return published || { posts: [], reviews: [], lists: [] };
}

/** Kecocokan sederhana: semua kata ada di judul. */
export function findReviews(reviews, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return reviews.filter(r => words.every(w => r.title.toLowerCase().includes(w))).slice(0, 8);
}

/** Jawaban AniList menjadi judul yang dikenal. Baris yang bentuknya tidak dikenal dibuang. */
export function readAnilist(json) {
  const media = json?.data?.Page?.media;
  if (!Array.isArray(media)) return [];
  return media.flatMap(m => {
    const title = m?.title?.romaji || m?.title?.english;
    if (!Number.isInteger(m?.id) || m.id < 1 || typeof title !== 'string') return [];
    const cover = m.coverImage?.large;
    return [{
      titleId: `anilist:${m.id}`, title: title.slice(0, 600), link: `https://anilist.co/anime/${m.id}`,
      cover: typeof cover === 'string' && RE.cover.test(cover) ? cover : null,
      note: [m.title.english !== title && m.title.english, m.seasonYear, m.format].filter(Boolean).join(' · '),
    }];
  });
}

/** @throws {Error} dengan pesan untuk pengguna */
export async function searchAnilist(q, signal) {
  let res;
  try {
    res = await fetch('https://graphql.anilist.co', {
      method: 'POST', signal, credentials: 'omit',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { q } }),
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('AniList tidak bisa dihubungi. Periksa koneksi internet.');
  }
  if (res.status === 429) throw new Error('Terlalu banyak pencarian. Coba lagi sebentar lagi.');
  if (!res.ok) throw new Error(`AniList menjawab dengan galat ${res.status}. Coba lagi nanti.`);
  return readAnilist(await res.json());
}
