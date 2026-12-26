// Pemeriksaan pola terlarang (docs/implementation/step-01-fondasi.md). Keluar dengan kode 1 bila ada temuan.
// Pemakaian: node scripts/check-security.mjs
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(fileURLToPath(new URL('../', import.meta.url)));
const SKIP = new Set(['.git', 'node_modules', '.claude']);
const TEXT = /\.(m?js|html|css|json|md|ps1|ya?ml|txt|svg)$|(^|\/)\.[^/]+$/;
const STORAGE_FILE = 'src/kelola/storage.js';
// Pustaka editor dari npm. Isinya dikunci dengan checksum di manifest.json dan diperiksa oleh tes.
const VENDOR = 'src/kelola/vendor/';

const HTML_SINKS = [
  /\.(inner|outer)HTML\b/, /insertAdjacentHTML/, /document\.write/, /createContextualFragment/, /\.srcdoc\b/,
  /\beval\s*\(/, /new\s+Function\s*\(/, /set(Timeout|Interval)\s*\(\s*['"`]/,
];
const OTHER_APP = [/['"`]cs\./, /(local|session)Storage\s*\.\s*clear\b/, /indexedDB\s*\.\s*databases\b/];
const STORAGE = [/\b(local|session)Storage\b/, /\bindexedDB\b/];
const EXTERNAL = [
  /<script\b[^>]*\bsrc\s*=\s*["']?(https?:)?\/\//i, /<link\b[^>]*\bstylesheet\b[^>]*(https?:)?\/\//i, /<iframe\b/i,
  /\b(from|import)\s*\(?\s*['"`](https?:)?\/\//, /@import\b/, /url\(\s*["']?(https?:)?\/\//i,
];
const TOKENS = [/github_pat_[A-Za-z0-9_]{20,}/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/];

/**
 * Periksa satu berkas. Isi baris token tidak pernah ikut di laporan.
 * @param {string} name jalan relatif dari akar repo, dengan garis miring biasa
 * @returns {string[]} "berkas:baris: alasan"
 */
export function checkFile(name, content) {
  const out = [];
  const inSrc = name.startsWith('src/');
  const inDist = name.startsWith('dist/');
  const code = /\.(m?js|html|css)$/.test(name) && !name.startsWith(VENDOR);
  content.split('\n').forEach((line, i) => {
    const add = why => out.push(`${name}:${i + 1}: ${why}`);
    if (TOKENS.some(re => re.test(line))) add('berisi token');
    if (!code) return;
    const bare = line.replace(/(^|\s)\/\/.*$/, '');   // komentar yang menjelaskan aturan boleh menyebutnya
    if (inSrc && HTML_SINKS.some(re => re.test(bare))) add('menyisipkan HTML atau menjalankan teks sebagai kode');
    if (inSrc && OTHER_APP.some(re => re.test(bare))) add('menyentuh penyimpanan app lain');
    if (inSrc && name !== STORAGE_FILE && STORAGE.some(re => re.test(bare))) add(`penyimpanan browser hanya boleh dipakai di ${STORAGE_FILE}`);
    if ((inSrc || inDist) && EXTERNAL.some(re => re.test(bare))) add('memuat kode atau gaya dari situs lain');
  });
  if (inDist && name.endsWith('.html') && !name.startsWith('dist/kelola/')) {
    if (/<script\b|<[^>]+\son[a-z]+\s*=|(href|src)\s*=\s*["']?javascript:/i.test(content)) out.push(`${name}: halaman publik berisi skrip`);
    if (!content.includes(`http-equiv="Content-Security-Policy" content="default-src 'none';`)) out.push(`${name}: CSP tidak ada`);
  }
  return out;
}

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p); else yield p;
  }
}

export async function checkRepo() {
  const out = [];
  for await (const file of walk(REPO)) {
    const name = relative(REPO, file).replaceAll('\\', '/');
    if (TEXT.test(name)) out.push(...checkFile(name, await readFile(file, 'utf8')));
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const found = await checkRepo();
  if (found.length) {
    console.error(`GAGAL: ${found.length} temuan\n${found.join('\n')}`);
    process.exitCode = 1;
  } else console.log('LULUS: tidak ada pola terlarang.');
}
