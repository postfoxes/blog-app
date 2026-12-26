// render(): seluruh situs di memori. writeSite(): menuliskannya ke folder, tanpa pernah menghapus folder.
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from '../shared/data/load.js';
import { diskSource } from './disk.mjs';
import { archivePage, homePage, notFoundPage } from './home.mjs';
import { listPage, listPath } from './list.mjs';
import { SECTIONS } from './page.mjs';
import { postPage, postPath } from './post.mjs';
import { reviewPage, reviewPath } from './review.mjs';

const SRC = resolve(fileURLToPath(new URL('../', import.meta.url)));
export const MARKER = '.blog-dist.json';

/** Yang dipakai bersama oleh beberapa halaman: review per judul, jalan semua halaman yang ada, dan jenis yang sudah berisi. */
function context(data, base) {
  const reviewOf = new Map();
  for (const r of data.reviews) if (!reviewOf.has(r.titleId)) reviewOf.set(r.titleId, r);   // terbaru lebih dulu
  const paths = new Set([...data.posts.map(postPath), ...data.reviews.map(reviewPath), ...data.lists.map(listPath)]);
  return { site: data.site, base, reviewOf, paths, sections: SECTIONS.filter(s => data[s.key].length) };
}

async function addFolder(files, from, prefix) {
  for (const e of await readdir(from, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const full = join(e.parentPath, e.name);
    files.set(prefix + relative(from, full).replaceAll('\\', '/'), await readFile(full));
  }
}

/** @param {Awaited<ReturnType<typeof loadData>>} data @param {string|null} base alamat situs @returns {Promise<Map<string, string | Buffer>>} jalan berkas ke isinya */
export async function renderSite(data, base = null) {
  const files = new Map();
  const ctx = context(data, base);
  await addFolder(files, join(SRC, 'public'), '');
  await addFolder(files, join(SRC, 'kelola'), 'kelola/');
  await addFolder(files, join(SRC, 'shared'), 'shared/');
  files.set('index.html', homePage(data, ctx));
  for (const { dir } of ctx.sections) files.set(`${dir}/index.html`, archivePage(dir, data, ctx));
  for (const r of data.reviews) files.set(`${reviewPath(r)}index.html`, reviewPage(r, ctx));
  for (const p of data.posts) files.set(`${postPath(p)}index.html`, postPage(p, ctx));
  for (const l of data.lists) files.set(`${listPath(l)}index.html`, listPage(l, ctx));
  for (const [name, bytes] of data.media) files.set(`media/${name}`, bytes);
  files.set('kelola/isi.json', publishedIndex(data));
  if (base) files.set('404.html', notFoundPage(ctx));
  return files;
}

/** Daftar isi yang sudah terbit, dipakai app Kelola untuk menautkan review. Semuanya sudah publik. */
function publishedIndex({ posts, reviews, lists }) {
  const pick = (all, keys) => all.map(x => Object.fromEntries(keys.map(k => [k, x[k]])));
  return `${JSON.stringify({
    format: 'blog-index', version: 1,
    posts: pick(posts, ['id', 'slug', 'title', 'cover', 'publishedAt', 'updatedAt']),
    reviews: pick(reviews, ['id', 'slug', 'title', 'titleId', 'cover', 'link']),
    lists: pick(lists, ['id', 'slug', 'title']),
  })}\n`;
}

/** Isi build.json: commit data dan commit kode yang sedang tayang. App Kelola membacanya untuk tahu kapan terbitan tampil. */
export function buildInfo(commit, app) {
  const sha = v => (/^[0-9a-f]{40}$/.test(v ?? '') ? v : null);
  return `${JSON.stringify({ format: 'blog-build', version: 1, commit: sha(commit), app: sha(app) })}\n`;
}

/** Alamat situs harus lengkap dan diakhiri garis miring, atau tidak diberikan. */
export function checkBase(base) {
  if (base === undefined || base === null) return null;
  if (!/^https?:\/\/[a-z0-9.:-]+\/(?:[A-Za-z0-9._-]+\/)*$/.test(base)) throw new Error('Alamat situs harus lengkap dan diakhiri "/".');
  return base;
}

export async function render(dataDir, base) {
  return renderSite(await loadData(diskSource(dataDir)), checkBase(base));
}

async function previousFiles(out) {
  const names = await readdir(out).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
  if (!names.length) return [];
  if (!names.includes(MARKER)) throw new Error(`Folder ${out} berisi berkas lain. Pilih folder kosong.`);
  return JSON.parse(await readFile(join(out, MARKER), 'utf8')).files;
}

/** Berkas hasil sebelumnya yang sudah tidak dipakai. Jalan yang keluar dari folder hasil diabaikan. */
export const staleFiles = (before, files) => before.filter(f => typeof f === 'string' && !files.has(f)
  && !/^[\\/]|:|(^|[\\/])\.\.([\\/]|$)/.test(f));

export async function writeSite(files, outDir) {
  const out = resolve(outDir);
  const before = await previousFiles(out);
  await mkdir(out, { recursive: true });
  // Catat gabungan daftar lama dan baru dulu, supaya proses yang terputus tetap bisa dirapikan nanti.
  const mark = list => writeFile(join(out, MARKER), JSON.stringify({ files: list }));
  await mark([...new Set([...before, ...files.keys()])]);
  for (const [name, content] of files) {
    await mkdir(dirname(join(out, name)), { recursive: true });
    await writeFile(join(out, name), content);
  }
  for (const f of staleFiles(before, files)) await unlink(join(out, f)).catch(() => {});
  await mark([...files.keys()]);
  return out;
}
