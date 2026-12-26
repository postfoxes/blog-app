// render(): seluruh situs di memori. writeSite(): menuliskannya ke folder, tanpa pernah menghapus folder.
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from '../shared/data/load.js';
import { esc } from '../shared/escape.js';
import { diskSource } from './disk.mjs';
import { page } from './page.mjs';
import { reviewPage, reviewPath } from './review.mjs';

const SRC = resolve(fileURLToPath(new URL('../', import.meta.url)));
export const MARKER = '.blog-dist.json';

// Sementara: daftar judul supaya halaman lain bisa dibuka. Bentuk aslinya dibuat di langkah 5.
function homePage({ site, reviews }, base) {
  const items = reviews.map(r => `<li><a href="${reviewPath(r)}">${esc(r.title)}</a></li>`).join('\n');
  return page({
    site, base, path: '', title: site.title, description: site.intro,
    body: `<header class="field hello"><div class="w">
<h1 class="wide">${esc(site.title)}</h1>
<p>${esc(site.intro)}</p>
</div></header>
<main class="w">
${items ? `<ul class="plainlist">\n${items}\n</ul>` : '<p>Belum ada tulisan.</p>'}
</main>`,
  });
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
  await addFolder(files, join(SRC, 'public'), '');
  await addFolder(files, join(SRC, 'kelola'), 'kelola/');
  await addFolder(files, join(SRC, 'shared'), 'shared/');
  files.set('index.html', homePage(data, base));
  for (const r of data.reviews) files.set(`${reviewPath(r)}index.html`, reviewPage(r, { ...data, base }));
  return files;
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
