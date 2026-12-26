// Menjalankan tests/browser/ di Edge atau Chrome tanpa jendela, dengan profil sementara yang kosong.
// Pemakaian: node scripts/test-browser.mjs [jalan ke browser]
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { render } from '../src/build/build.mjs';
import { siteServer } from './dev-server.mjs';

const TIMEOUT = 45_000;
const browser = process.argv[2] || [
  ...[process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean)
    .flatMap(dir => [join(dir, 'Microsoft/Edge/Application/msedge.exe'), join(dir, 'Google/Chrome/Application/chrome.exe')]),
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(existsSync);

if (!browser) {
  console.error('Edge atau Chrome tidak ditemukan.');
  process.exit(1);
}

const gifDir = 'contoh/blog/media';
const [gif] = (await readdir(gifDir, { recursive: true })).filter(f => f.endsWith('.gif'));
const pages = {
  '/uji/gambar.html': ['text/html', await readFile('tests/browser/gambar.html')],
  '/uji/gambar.js': ['text/javascript', await readFile('tests/browser/gambar.js')],
  '/uji/contoh.gif': ['image/gif', await readFile(join(gifDir, gif))],
};

let finish;
const finished = new Promise(done => { finish = done; });
const server = siteServer(await render('contoh'));
const [site] = server.listeners('request');
server.removeAllListeners('request');
server.on('request', (req, res) => {
  if (req.method === 'POST' && req.url === '/uji/hasil') {
    let body = '';
    req.on('data', d => { body += d; }).on('end', () => { res.end(); finish(JSON.parse(body)); });
  } else if (pages[req.url]) res.writeHead(200, { 'Content-Type': pages[req.url][0] }).end(pages[req.url][1]);
  else site(req, res);
});
await new Promise(done => { server.listen(0, '127.0.0.1', done); });

const profile = await mkdtemp(join(tmpdir(), 'blog-app-uji-'));
const child = spawn(browser, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
  `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/uji/gambar.html`,
], { stdio: 'ignore' });
const timer = setTimeout(() => finish(null), TIMEOUT);
child.on('error', () => finish(null));
const results = await finished;
clearTimeout(timer);

const closed = new Promise(done => { child.on('close', done); });
if (child.exitCode === null && child.kill()) await closed;
server.closeAllConnections();
server.close();
// Browser bisa masih memegang berkasnya sebentar. Sisa profil kosong di folder sementara tidak berbahaya.
await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});

if (!results) console.error('GAGAL: browser tidak memberi hasil.');
for (const r of results || []) console.log(`${r.ok ? 'LULUS' : 'GAGAL'}: ${r.name}${r.ok ? '' : ` (${r.why})`}`);
process.exitCode = results?.length && results.every(r => r.ok) ? 0 : 1;
