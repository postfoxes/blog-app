// Mencari judul untuk ditautkan: review yang sudah terbit di blog ini, dan anime dari AniList (tanpa token).
import { RE } from '../shared/data/check.js';

const QUERY = `query ($q: String) { Page(perPage: 12) { media(search: $q, type: ANIME, isAdult: false) {
  id title { romaji english } seasonYear format coverImage { large } } } }`;

let published = null;
/** Daftar isi yang sudah terbit, dibuat bersama situsnya. Bila gagal dimuat, daftarnya kosong dan dicoba lagi nanti. */
export async function publishedIndex(fresh = false) {
  if (published && !fresh) return published;
  try {
    // Alamat yang selalu baru, supaya salinan lama di server GitHub Pages tidak terpakai.
    const res = await fetch(`isi.json?t=${Date.now()}`, { cache: 'no-store' });
    const data = res.ok && await res.json();
    if (data?.format === 'blog-index') published = data;
  } catch { /* sedang luring */ }
  return published || { posts: [], reviews: [], lists: [], hidden: [] };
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

const TMDB = 'https://api.themoviedb.org/3';
/** "API Read Access Token" dari TMDB. Kunci pendek ditolak karena harus ditulis di alamat permintaan. */
export const isTmdbToken = v => /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(v) && v.length < 1000;

async function tmdb(token, path, signal) {
  let res;
  try {
    res = await fetch(TMDB + path, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('TMDB tidak bisa dihubungi. Periksa koneksi internet.');
  }
  if (res.status === 401) throw new Error('Token TMDB ditolak. Periksa di Koneksi.');
  if (!res.ok) throw new Error(`TMDB menjawab dengan galat ${res.status}. Coba lagi nanti.`);
  return res.json();
}

const isId = v => Number.isInteger(v) && v > 0 && v < 1e9;
const poster = path => {
  const url = typeof path === 'string' ? `https://image.tmdb.org/t/p/w342${path}` : '';
  return RE.cover.test(url) ? url : null;
};
const year = v => (/^\d{4}/.test(v ?? '') ? v.slice(0, 4) : '');

/** Jawaban pencarian TMDB. Series punya `showId`; musimnya dipilih kemudian. */
export function readTmdb(json) {
  return (Array.isArray(json?.results) ? json.results : []).flatMap(r => {
    const title = r?.title || r?.name;
    if (!isId(r?.id) || typeof title !== 'string' || !['movie', 'tv'].includes(r.media_type)) return [];
    const film = r.media_type === 'movie';
    return [{
      ...(film ? { titleId: `tmdb-movie:${r.id}` } : { showId: r.id }), title: title.slice(0, 500),
      link: `https://www.themoviedb.org/${film ? 'movie' : 'tv'}/${r.id}`, cover: poster(r.poster_path),
      note: [film ? 'Film' : 'Series', year(r.release_date || r.first_air_date)].filter(Boolean).join(' · '),
    }];
  }).slice(0, 12);
}

/** Musim sebuah series, masing-masing menjadi satu judul seperti di Cinescope. */
export function readSeasons(show, json) {
  const all = (Array.isArray(json?.seasons) ? json.seasons : []).filter(s => Number.isInteger(s?.season_number) && s.season_number >= 0 && s.season_number < 1000);
  return all.map(s => ({
    titleId: `tmdb-tv:${show.showId}:${s.season_number}`,
    title: all.filter(x => x.season_number > 0).length > 1 || s.season_number === 0 ? `${show.title} (${s.season_number ? `Musim ${s.season_number}` : 'Spesial'})` : show.title,
    link: `https://www.themoviedb.org/tv/${show.showId}/season/${s.season_number}`,
    cover: poster(s.poster_path) || show.cover, note: year(s.air_date),
  }));
}

export const searchTmdb = async (token, q, signal) => readTmdb(await tmdb(token, `/search/multi?include_adult=false&query=${encodeURIComponent(q)}`, signal));
export const tmdbSeasons = async (token, show, signal) => readSeasons(show, await tmdb(token, `/tv/${show.showId}`, signal));
export const checkTmdb = token => tmdb(token, '/authentication');
