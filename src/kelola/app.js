// App Kelola, dimuat oleh main.js. Layar dipilih dari bagian alamat setelah "#".
import { connectScreen } from './connect.js';
import { h } from './dom.js';
import { listScreen } from './list.js';
import { applyMode, applyTheme, lookScreen } from './look.js';
import { writeScreen } from './write.js';

applyMode();
applyTheme();
const app = document.getElementById('app');
let leave = async () => true;
let shown = null;
let queue = Promise.resolve();

async function show() {
  const hash = window.location.hash;
  if (hash === shown) return;
  if (!await leave()) { window.history.replaceState(null, '', shown); return; }
  leave = async () => true;
  shown = hash;
  try {
    const [, route, id] = hash.match(/^#(tulis|ubah)\/([0-9A-Za-z-]{1,64})$/) || [];
    leave = id ? await writeScreen(app, id, route === 'ubah')
      : hash === '#koneksi' ? await connectScreen(app)
        : hash === '#tampilan' ? await lookScreen(app) : await listScreen(app);
  } catch (e) {
    app.replaceChildren(h('main.w.acol', null, h('h1.wide', null, 'Kelola tidak bisa dibuka'),
      h('p', null, `Penyimpanan browser tidak tersedia: ${e?.message || e}. Mode penyamaran di beberapa browser menutup penyimpanan ini.`)));
  }
}
const go = () => { queue = queue.then(show); };

// Tab yang lama terbuka berpindah ke versi baru saat daftar isi dibuka atau dilihat lagi. Di sana tidak ada isian yang bisa hilang.
const CHECK_EVERY = 60_000;
const { versi } = document.documentElement.dataset;
let checked = Date.now();
async function update() {
  const idle = () => shown === '' && window.location.hash === '' && !document.querySelector('dialog') && document.visibilityState === 'visible';
  if (!idle() || Date.now() - checked < CHECK_EVERY) return;
  checked = Date.now();
  try {
    const now = await (await fetch(`versi.json?t=${checked}`, { cache: 'no-store' })).json();
    if (/^[0-9a-f]{16}$/.test(now.versi) && now.versi !== versi && idle()) window.location.reload();
  } catch { /* sedang luring */ }
}
document.addEventListener('visibilitychange', update);

// Papan ketik HP menutupi bagian bawah layar di beberapa browser. Tinggi layar yang terlihat dipakai supaya tombol format tidak tertutup.
const view = window.visualViewport;
const fit = () => document.documentElement.style.setProperty('--seen', `${view.height}px`);
if (view) { view.addEventListener('resize', fit); fit(); }

window.addEventListener('hashchange', () => { go(); queue.then(update); });
go();
