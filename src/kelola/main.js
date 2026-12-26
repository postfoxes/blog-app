// Titik masuk app Kelola. Layar dipilih dari bagian alamat setelah "#".
import { connectScreen } from './connect.js';
import { h } from './dom.js';
import { listScreen } from './list.js';
import { writeScreen } from './write.js';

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
    leave = id ? await writeScreen(app, id, route === 'ubah') : hash === '#koneksi' ? await connectScreen(app) : await listScreen(app);
  } catch (e) {
    app.replaceChildren(h('main.w.acol', null, h('h1.wide', null, 'Kelola tidak bisa dibuka'),
      h('p', null, `Penyimpanan browser tidak tersedia: ${e?.message || e}. Mode penyamaran di beberapa browser menutup penyimpanan ini.`)));
  }
}
const go = () => { queue = queue.then(show); };

// Papan ketik HP menutupi bagian bawah layar di beberapa browser. Tinggi layar yang terlihat dipakai supaya tombol format tidak tertutup.
const view = window.visualViewport;
const fit = () => document.documentElement.style.setProperty('--seen', `${view.height}px`);
if (view) { view.addEventListener('resize', fit); fit(); }

window.addEventListener('hashchange', go);
go();
