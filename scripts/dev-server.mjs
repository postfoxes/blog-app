// Server lokal tanpa dependensi. Menyajikan situs dari memori di /blog/, seperti di GitHub Pages.
// Pemakaian: node scripts/dev-server.mjs [port] [folder data]
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from '../src/build/build.mjs';

const BASE = '/blog/';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
};

/** @param {Map<string, string | Buffer>} files */
export function siteServer(files) {
  return createServer((req, res) => {
    const go = to => res.writeHead(302, { Location: to }).end();
    let path = null;
    try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { /* alamat rusak: 404 */ }
    if (path === '/' || path === '/blog') return go(BASE);
    const name = path?.startsWith(BASE) ? path.slice(BASE.length) : null;
    if (name && files.has(`${name}/index.html`)) return go(`${encodeURI(path)}/`);
    const file = name === '' || name?.endsWith('/') ? `${name}index.html` : name;
    if (!files.has(file)) return res.writeHead(404, { 'Content-Type': TYPES['.html'] }).end(files.get('404.html') ?? 'Tidak ditemukan');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }).end(files.get(file));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [port = '5180', data = 'contoh'] = process.argv.slice(2);
  const server = siteServer(await render(data, `http://127.0.0.1:${port}${BASE}`));
  server.on('error', e => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} sedang dipakai program lain.` : e.message);
    process.exitCode = 1;
  });
  server.listen(Number(port), '127.0.0.1', () => console.log(`Server lokal: http://127.0.0.1:${port}${BASE} (Ctrl+C untuk berhenti)`));
}
