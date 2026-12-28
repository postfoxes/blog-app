// Pemeriksa dasar. Setiap fungsi mengembalikan nilai yang sudah bersih, atau mencatat masalah di `ctx`.
// Pesan menyebut letak dan alasan, tidak pernah isi datanya.

export class DataError extends Error {
  /** @param {string[]} problems */
  constructor(problems) {
    super(`${problems.length} masalah pada data`);
    this.name = 'DataError';
    this.problems = problems;
  }
}

/** Pengumpul masalah untuk satu berkas. */
export class Ctx {
  constructor(file) { this.file = file; this.problems = []; }
  fail(where, why) { this.problems.push(`${this.file}${where ? ` ${where}` : ''}: ${why}`); return null; }
  done(value) {
    if (this.problems.length) throw new DataError(this.problems);
    return value;
  }
}

const MANUAL = [/^manual:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, null];
const VOLUME = '(?::v[1-9]\\d{0,3})?';
/** Yang boleh dikirim tiap app: jenis judul, bentuk titleId (dengan jenisnya), serta alamat sampul dan tautan. */
export const CINESCOPE = {
  kinds: ['anime', 'film', 'series'],
  ids: [[/^anilist:[1-9]\d{0,8}$/, 'anime'], [/^tmdb-movie:[1-9]\d{0,8}$/, 'film'], [/^tmdb-tv:[1-9]\d{0,8}:\d{1,3}$/, 'series'], MANUAL],
  cover: /^https:\/\/(?:s4\.anilist\.co|image\.tmdb\.org)\/[^\s"'<>\\]{1,500}$/,
  link: /^https:\/\/(?:anilist\.co|www\.themoviedb\.org)\/[^\s"'<>\\]{1,200}$/,
};
export const SAMPUL = {
  kinds: ['book', 'manga', 'comic', 'album'],
  ids: [
    [new RegExp(`^anilist-manga:[1-9]\\d{0,11}${VOLUME}$`), 'manga'], [/^ol-book:OL[1-9]\d{0,11}W$/, 'book'],
    [new RegExp(`^ol-comic:OL[1-9]\\d{0,11}W${VOLUME}$`), 'comic'], [/^itunes:[1-9]\d{0,11}$/, 'album'], MANUAL,
  ],
  cover: /^https:\/\/(?:s4\.anilist\.co|covers\.openlibrary\.org|is\d-ssl\.mzstatic\.com)\/[^\s"'<>\\]{1,500}$/,
  link: /^https:\/\/(?:anilist\.co|openlibrary\.org|music\.apple\.com)\/[^\s"'<>\\]{1,200}$/,
};
/** Tulisan boleh membahas judul dari app mana pun. */
const ANY = { ids: [...CINESCOPE.ids, ...SAMPUL.ids] };

const either = (a, b) => new RegExp(`${a.source}|${b.source}`);
export const RE = {
  id: /^[A-Za-z0-9-]{1,64}$/,
  slug: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  cover: either(CINESCOPE.cover, SAMPUL.cover),
  link: either(CINESCOPE.link, SAMPUL.link),
};

export const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);

/** JSON menjadi objek dengan format dan versi yang dikenal, atau gagal seketika. `oldest`: versi lama yang masih dibaca. */
export function parseFile(file, json, format, version, oldest = version) {
  const ctx = new Ctx(file);
  let raw = null;
  try { raw = JSON.parse(json); } catch { ctx.fail('', 'bukan JSON yang utuh'); }
  if (!ctx.problems.length) {
    if (!isObject(raw) || raw.format !== format) ctx.fail('format', `harus "${format}"`);
    else if (!Number.isInteger(raw.version) || raw.version > version || raw.version < oldest) ctx.fail('version', Number.isInteger(raw.version) && raw.version > version ? 'lebih baru dari yang dikenal app ini' : `harus ${version}`);
  }
  ctx.done();
  return { ctx, raw };
}

/** Teks tanpa karakter kendali (selain baris baru dan tab). */
export function text(ctx, where, v, { max, empty = false, nullable = false }) {
  if (v === null && nullable) return null;
  if (typeof v !== 'string') return ctx.fail(where, 'harus teks');
  if (v.length > max) return ctx.fail(where, `lebih dari ${max} karakter`);
  const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
  if (!s && !empty) return ctx.fail(where, 'tidak boleh kosong');
  return s;
}

export function pattern(ctx, where, v, re, why, nullable = false) {
  if (v === null && nullable) return null;
  return typeof v === 'string' && re.test(v) ? v : ctx.fail(where, why);
}

export const id = (ctx, where, v) => pattern(ctx, where, v, RE.id, 'id tidak sah');
export const cover = (ctx, where, v, re = RE.cover) => pattern(ctx, where, v, re, 'harus alamat sampul dari sumber yang dikenal, atau null', true);
export const link = (ctx, where, v, re = RE.link) => pattern(ctx, where, v, re, 'harus alamat sumber yang dikenal, atau null', true);
export function slug(ctx, where, v) {
  return typeof v === 'string' && v.length <= 80 && RE.slug.test(v) ? v : ctx.fail(where, 'slug tidak sah');
}

export function bool(ctx, where, v) { return typeof v === 'boolean' ? v : ctx.fail(where, 'harus true atau false'); }

export function int(ctx, where, v, min, max, nullable = false) {
  if (v === null && nullable) return null;
  return Number.isInteger(v) && v >= min && v <= max ? v : ctx.fail(where, `harus bilangan bulat ${min} sampai ${max}${nullable ? ' atau null' : ''}`);
}

export function oneOf(ctx, where, v, allowed, nullable = false) {
  if (v === null && nullable) return null;
  return allowed.includes(v) ? v : ctx.fail(where, `harus salah satu dari: ${allowed.join(', ')}${nullable ? ', null' : ''}`);
}

/** Tanggal kalender yang benar-benar ada. */
export function day(ctx, where, v) {
  const ok = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
  return ok ? v : ctx.fail(where, 'harus tanggal YYYY-MM-DD');
}

/** Waktu ISO 8601 dengan zona, dikembalikan dalam UTC supaya bisa diurutkan sebagai teks. */
export function stamp(ctx, where, v) {
  const ok = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/.test(v) && !Number.isNaN(Date.parse(v));
  return ok ? new Date(v).toISOString() : ctx.fail(where, 'harus waktu ISO 8601');
}

export function titleId(ctx, where, v, app = ANY) {
  return typeof v === 'string' && app.ids.some(([re]) => re.test(v)) ? v : ctx.fail(where, 'titleId tidak sah');
}
/** Judul yang dikirim sebuah app: titleId, jenisnya, dan data yang tampil. */
export function work(ctx, where, r, app) {
  const out = {
    titleId: titleId(ctx, `${where}.titleId`, r.titleId, app),
    kind: oneOf(ctx, `${where}.kind`, r.kind, app.kinds),
    title: text(ctx, `${where}.title`, r.title, { max: 600 }),
    sub: text(ctx, `${where}.sub`, r.sub, { max: 500, nullable: true }),
    meta: text(ctx, `${where}.meta`, r.meta, { max: 200, empty: true }),
    cover: cover(ctx, `${where}.cover`, r.cover, app.cover),
    link: link(ctx, `${where}.link`, r.link, app.link),
  };
  const expected = out.titleId && app.ids.find(([re]) => re.test(out.titleId))[1];
  if (expected && out.kind && expected !== out.kind) ctx.fail(`${where}.kind`, 'tidak cocok dengan titleId');
  return out;
}

/** Daftar objek. `each(objek, letak)` dipanggil untuk tiap isi. */
export function list(ctx, where, v, { min = 0, max }, each) {
  if (!Array.isArray(v)) { ctx.fail(where, 'harus daftar'); return []; }
  if (v.length < min || v.length > max) { ctx.fail(where, `harus berisi ${min} sampai ${max}`); return []; }
  return v.map((x, i) => (isObject(x) ? each(x, `${where}[${i}]`) : ctx.fail(`${where}[${i}]`, 'harus objek')));
}

export function unique(ctx, where, items, key) {
  const seen = new Set();
  for (const x of items) {
    const k = x?.[key];
    if (k == null) continue;
    if (seen.has(k)) { ctx.fail(where, `ada ${key} ganda`); return; }
    seen.add(k);
  }
}
