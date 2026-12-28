// blog/posts/<slug>.json: satu tulisan. Isi berupa blok yang dikenal, tidak pernah HTML.
import { parseFile, RE, bool, cover, id, int, isObject, link, list, slug, stamp, text, titleId, unique } from './check.js';

export const DIR = 'blog/posts';
const IMAGE = /^[0-9a-f]{32}\.(?:webp|jpg|png)$/;
const GIF = /^[0-9a-f]{32}\.gif$/;
const INTERNAL = /^[rtl]\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/;

/** Tautan https biasa, atau tautan dalam blog seperti "r/<slug>/". */
export function isHref(v) {
  if (typeof v !== 'string' || v.length > 2000 || /[\s"'<>\\\u0000-\u001f]/.test(v)) return false;
  if (INTERNAL.test(v)) return true;
  if (!v.startsWith('https://')) return false;
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; }
}

function runs(ctx, where, v, draft) {
  if (draft && Array.isArray(v) && !v.length) return [];
  if (!Array.isArray(v) || !v.length || v.length > 1000) { ctx.fail(where, 'harus berisi 1 sampai 1000 potongan teks'); return []; }
  return v.map((r, i) => {
    const at = `${where}[${i}]`;
    if (!isObject(r)) return ctx.fail(at, 'harus objek');
    if (typeof r.t !== 'string' || !r.t || r.t.length > 20_000) return ctx.fail(`${at}.t`, 'harus teks 1 sampai 20000 karakter');
    // Spasi di tepi potongan bermakna, jadi tidak dipangkas.
    const out = { t: r.t.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '') };
    for (const k of ['b', 'i']) if (r[k] !== undefined) out[k] = bool(ctx, `${at}.${k}`, r[k]);
    if (r.href !== undefined) out.href = isHref(r.href) ? r.href : ctx.fail(`${at}.href`, 'harus tautan https atau tautan dalam blog');
    return out;
  });
}

function picture(ctx, at, r) {
  const gif = r.type === 'gif';
  const file = (key, re) => (typeof r[key] === 'string' && re.test(r[key]) ? r[key] : ctx.fail(`${at}.${key}`, 'nama berkas gambar tidak sah'));
  return {
    type: r.type,
    src: file('src', gif ? GIF : IMAGE),
    ...(gif && { still: file('still', IMAGE) }),
    alt: text(ctx, `${at}.alt`, r.alt, { max: 300, empty: true }),
    caption: text(ctx, `${at}.caption`, r.caption, { max: 300, nullable: true }),
    width: int(ctx, `${at}.width`, r.width, 1, 8000),
    height: int(ctx, `${at}.height`, r.height, 1, 8000),
  };
}

export const TRACKS_MAX = 300;
const SERVICES = [
  [/^open\.spotify\.com$|^spotify\.link$/, 'Spotify'], [/^music\.youtube\.com$/, 'YouTube Music'], [/^((www|m)\.)?youtube\.com$|^youtu\.be$/, 'YouTube'],
  [/^music\.apple\.com$/, 'Apple Music'], [/^(www\.|on\.|m\.)?soundcloud\.com$/, 'SoundCloud'], [/^(www\.|link\.)?deezer\.com$/, 'Deezer'], [/^(www\.|listen\.)?tidal\.com$/, 'TIDAL'],
];
/** Nama layanan musik dari alamat playlist, atau null bila tidak dikenal. */
export const serviceOf = href => { const { hostname } = new URL(href); return SERVICES.find(([re]) => re.test(hostname))?.[1] ?? null; };
/**
 * "Judul - Artis - 3:51" menjadi tiga bagian; artis dan durasi boleh tidak ada.
 * Artis dipisah di tanda terakhir, karena judul bisa memuat " - Remastered".
 */
export function splitTrack(t) {
  const d = /^(.*\S)\s+\(?((?:\d{1,2}:)?\d{1,2}:[0-5]\d)\)?$/s.exec(t);
  const rest = d ? d[1].replace(/\s+[-–—|]$/, '') : t;
  const m = /^(.*\S)\s+[-–—]\s+(\S.*)$/s.exec(rest);
  return { name: m ? m[1] : rest, artist: m ? m[2] : null, time: d ? d[2].replace(/^0(?=\d)/, '') : null };
}
export const isOutside = v => isHref(v) && v.startsWith('https://');

/** Kartu playlist. Hanya tautan dan teks; blog tidak memuat apa pun dari layanan musiknya. */
function playlist(ctx, at, r) {
  let tracks = [];
  if (!Array.isArray(r.tracks) || r.tracks.length > TRACKS_MAX) ctx.fail(`${at}.tracks`, `harus berisi 0 sampai ${TRACKS_MAX}`);
  else tracks = r.tracks.map((t, i) => text(ctx, `${at}.tracks[${i}]`, t, { max: 300 }));
  return {
    type: r.type,
    title: text(ctx, `${at}.title`, r.title, { max: 150 }),
    link: isOutside(r.link) ? r.link : ctx.fail(`${at}.link`, 'harus tautan https'),
    note: text(ctx, `${at}.note`, r.note, { max: 300, nullable: true }),
    cover: r.cover === null || (typeof r.cover === 'string' && IMAGE.test(r.cover)) ? r.cover : ctx.fail(`${at}.cover`, 'nama berkas gambar tidak sah'),
    tracks,
  };
}

/** @param {boolean} [draft] draf boleh berisi paragraf kosong */
export function block(ctx, r, at, draft = false) {
  switch (r.type) {
    case 'p': case 'h2': case 'quote': return { type: r.type, text: runs(ctx, `${at}.text`, r.text, draft) };
    case 'ul': case 'ol':
      if (!Array.isArray(r.items) || !r.items.length || r.items.length > 500) return ctx.fail(`${at}.items`, 'harus berisi 1 sampai 500');
      return { type: r.type, items: r.items.map((x, i) => runs(ctx, `${at}.items[${i}]`, x, draft)) };
    case 'image': case 'gif': return picture(ctx, at, r);
    case 'playlist': return playlist(ctx, at, r);
    default: return ctx.fail(`${at}.type`, 'jenis blok tidak dikenal');
  }
}

export const TITLES_MAX = 50;
/** Judul yang dibahas di sebuah tulisan. */
export function titles(ctx, where, v) {
  const out = list(ctx, where, v, { max: TITLES_MAX }, (r, at) => ({
    titleId: titleId(ctx, `${at}.titleId`, r.titleId),
    title: text(ctx, `${at}.title`, r.title, { max: 600 }),
    link: link(ctx, `${at}.link`, r.link),
    cover: cover(ctx, `${at}.cover`, r.cover),
  }));
  unique(ctx, where, out, 'titleId');
  return out;
}

/** Sampul tulisan: gambar sendiri, sampul dari sumber yang dikenal, atau null. */
export function postCover(ctx, where, v) {
  if (v === null) return null;
  if (!isObject(v)) return ctx.fail(where, 'harus objek atau null');
  return {
    src: typeof v.src === 'string' && (IMAGE.test(v.src) || RE.cover.test(v.src)) ? v.src : ctx.fail(`${where}.src`, 'harus nama berkas gambar atau alamat sampul dari sumber yang dikenal'),
    alt: text(ctx, `${where}.alt`, v.alt, { max: 300, empty: true }),
  };
}

/** @param {string} file jalan berkas; namanya harus sama dengan slug di dalamnya */
export function parsePost(file, json) {
  const { ctx, raw } = parseFile(file, json, 'blog-post', 1);
  const post = {
    id: id(ctx, 'id', raw.id),
    slug: slug(ctx, 'slug', raw.slug),
    title: text(ctx, 'title', raw.title, { max: 150 }),
    subtitle: text(ctx, 'subtitle', raw.subtitle, { max: 300, nullable: true }),
    cover: postCover(ctx, 'cover', raw.cover),
    titles: titles(ctx, 'titles', raw.titles),
    spoiler: bool(ctx, 'spoiler', raw.spoiler),
    body: list(ctx, 'body', raw.body, { min: 1, max: 2000 }, (r, at) => block(ctx, r, at)),
    publishedAt: stamp(ctx, 'publishedAt', raw.publishedAt),
    updatedAt: stamp(ctx, 'updatedAt', raw.updatedAt),
  };
  if (post.slug && file !== `${DIR}/${post.slug}.json`) ctx.fail('slug', 'harus sama dengan nama berkas');
  return ctx.done(post);
}

/** Nama berkas gambar yang dipakai satu tulisan (tanpa sampul dari AniList/TMDB). */
export function mediaOf(post) {
  const names = post.body.flatMap(b => (b.type === 'image' ? [b.src] : b.type === 'gif' ? [b.src, b.still] : b.type === 'playlist' && b.cover ? [b.cover] : []));
  if (post.cover && IMAGE.test(post.cover.src)) names.push(post.cover.src);
  return [...new Set(names)];
}

/** Tautan dalam blog yang dipakai satu tulisan. */
export function internalLinks(post) {
  const all = post.body.flatMap(b => b.text || b.items?.flat() || []);
  return [...new Set(all.map(r => r.href).filter(h => h && INTERNAL.test(h)))];
}
