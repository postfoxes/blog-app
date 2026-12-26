// Layar Tampilan: nama, perkenalan, warna, mode, dan sematan blog, serta mode app Kelola di perangkat ini.
import { MODES, PINS_MAX, THEMES } from '../shared/data/site.js';
import { getGitHub, getMode, getTheme, putSent, setMode, setTheme } from './storage.js';
import { alertSheet, bar, busySheet, button, choice, confirmSheet, h, sheet } from './dom.js';
import { ConflictError } from './publish.js';
import { connection, tell } from './session.js';
import { loadLook, lookKey, saveLook } from './settings.js';
import { publishedIndex } from './titles.js';

const THEME_NAME = { kuning: 'Kuning', langit: 'Langit', jambu: 'Jambu', daun: 'Daun' };
const MODE_NAME = { auto: 'Ikuti perangkat', terang: 'Terang', gelap: 'Gelap' };
const TYPE_NAME = { post: 'Tulisan', review: 'Review', list: 'List' };
const modes = MODES.map(m => [m, MODE_NAME[m]]);

/** Memakai mode yang dipilih di perangkat ini untuk app Kelola. */
export function applyMode() {
  const mode = getMode();
  if (mode === 'auto') delete document.documentElement.dataset.mode; else document.documentElement.dataset.mode = mode;
}

/** Tombol app Kelola memakai warna blog. @param {string} [theme] tanpa ini, warna terakhir yang diketahui */
export function applyTheme(theme = getTheme()) {
  document.documentElement.dataset.warna = THEMES.includes(theme) ? theme : THEMES[0];
}
export function keepTheme(theme) { setTheme(theme); applyTheme(); }

/** @returns {Promise<{ type: string, id: string }|null>} */
const pickPin = items => sheet('Tambah sematan', close => {
  const results = h('div.results');
  const draw = q => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const found = items.filter(x => words.every(w => x.title.toLowerCase().includes(w))).slice(0, 20);
    results.replaceChildren(...found.map(x => h('button.opt', { type: 'button', onclick: () => close({ type: x.type, id: x.id }) },
      h('span', null, h('b', null, x.title), h('span.small', null, TYPE_NAME[x.type])))), found.length ? '' : h('p.small', null, 'Tidak ditemukan.'));
  };
  draw('');
  return [
    h('input', { type: 'search', 'aria-label': 'Cari judul', placeholder: 'Cari judul', autocomplete: 'off', oninput: e => draw(e.target.value) }),
    results, button('Batal', () => close()),
  ];
});

/** Isian tampilan blog. @returns {{ dom: Node, dirty: () => boolean }} */
function blogForm(before, index) {
  const look = structuredClone(before);
  const items = [['post', index.posts], ['review', index.reviews], ['list', index.lists]].flatMap(([type, all]) => all.map(x => ({ type, id: x.id, title: x.title })));
  const go = button('Terbitkan tampilan', save, 'pri');
  const sample = h('div.sample');
  const refresh = () => {
    go.disabled = lookKey(look) === lookKey(before);
    sample.dataset.warna = look.theme;
    if (look.mode === 'auto') delete sample.dataset.mode; else sample.dataset.mode = look.mode;
    sample.replaceChildren(
      h('div.field', null, h('b.wide', null, look.title.trim() || 'Nama blog'), look.intro.trim() && h('p', null, look.intro.trim())),
      h('div.paper', null, h('b.lit', null, 'Judul tulisan'), h('p.small', null, look.author.trim() ? `Ditulis oleh ${look.author.trim()}.` : 'Isi blog')));
  };
  const input = (key, label, tag, max, rows) => {
    const box = h(tag, { maxlength: max, rows, autocomplete: 'off', oninput: () => { look[key] = box.value; refresh(); } });
    box.value = look[key];
    return h('label', null, label, box);
  };

  const pins = h('div');
  function drawPins() {
    pins.replaceChildren(h('h2', null, 'Disematkan ', h('span.small', null, `${look.pinned.length} dari ${PINS_MAX}`)),
      h('p.small', null, 'Tampil paling depan di kelompoknya di halaman depan.'),
      h('ul.items.pins', null, ...look.pinned.map(p => {
        const x = items.find(i => i.type === p.type && i.id === p.id);
        return h('li', null, h('div', null, h('h3', null, x?.title || 'Isinya sudah tidak ada di blog'), h(`p.small${x ? '' : '.bad'}`, null, TYPE_NAME[p.type])),
          h('div.act', null, button('Lepas', () => { look.pinned = look.pinned.filter(q => q !== p); drawPins(); refresh(); })));
      })),
      look.pinned.length < PINS_MAX && items.length > 0 ? h('div.act', null, button('Tambah sematan', async () => {
        const pin = await pickPin(items.filter(x => !look.pinned.some(p => p.type === x.type && p.id === x.id)));
        if (pin) { look.pinned = [...look.pinned, pin]; drawPins(); refresh(); }
      })) : '');
  }

  async function save() {
    for (const k of ['title', 'author', 'intro']) look[k] = look[k].trim();
    if (!look.title) { await alertSheet('Belum bisa disimpan', 'Nama blog tidak boleh kosong.'); return; }
    let force = false;
    for (;;) {
      const busy = busySheet('Menyimpan ke blog…');
      try {
        const commit = await saveLook(await connection(), before, look, force);
        putSent({ id: 'tampilan', action: 'site', title: 'Tampilan blog', look: lookKey(look), commit, at: Date.now() });
        Object.assign(before, look);
        keepTheme(look.theme);
        busy.close();
        window.location.hash = '';
        return;
      } catch (e) {
        busy.close();
        if (!(e instanceof ConflictError)) { await alertSheet('Tampilan belum terbit', tell(e)); return; }
        if (!await confirmSheet('Tampilan sudah berubah', 'Tampilan blog diubah dari perangkat lain sejak layar ini dibuka. Kalau dilanjutkan, perubahan itu diganti dengan isian ini.', 'Ganti')) return;
        force = true;
      }
    }
  }

  drawPins();
  refresh();
  return {
    dirty: () => lookKey(look) !== lookKey(before),
    dom: h('div.form', null,
      input('title', 'Nama blog', 'input', 60), input('author', 'Nama penulis (boleh kosong)', 'input', 40), input('intro', 'Perkenalan', 'textarea', 500, 4),
      choice('Warna', THEMES.map(t => [t, THEME_NAME[t], h('i', { 'data-warna': t })]), look.theme, v => { look.theme = v; applyTheme(v); refresh(); }),
      choice('Mode untuk pembaca', modes, look.mode, v => { look.mode = v; refresh(); }),
      h('div', { 'aria-label': 'Contoh tampilan', role: 'group' }, sample),
      pins, h('div.act', null, go)),
  };
}

export async function lookScreen(app) {
  const blog = h('section', null, h('p', { role: 'status' }, 'Mengambil tampilan dari GitHub…'));
  app.replaceChildren(h('div', null, bar('tampilan'), h('main.w.acol', null, h('h1.wide', null, 'Tampilan'),
    h('section.card', null, h('h2', null, 'App Kelola di perangkat ini'), choice('Mode', modes, getMode(), v => { setMode(v); applyMode(); })),
    h('h2', null, 'Blog'), blog)));
  document.title = 'Tampilan · Kelola blog';

  let form = null;
  if (!getGitHub()) blog.replaceChildren(h('p', null, 'Hubungkan GitHub untuk mengubah tampilan blog.'), h('div.act', null, h('a.btn.pri', { href: '#koneksi' }, 'Buka Koneksi')));
  else {
    try {
      const [look, index] = await Promise.all([connection().then(env => loadLook(env.client)), publishedIndex(true)]);
      keepTheme(look.theme);
      form = blogForm(look, index);
      blog.replaceChildren(form.dom);
    } catch (e) { blog.replaceChildren(h('p.bad', { role: 'alert' }, tell(e))); }
  }
  const onLeave = e => { if (form?.dirty()) e.preventDefault(); };
  window.addEventListener('beforeunload', onLeave);
  return async () => {
    if (form?.dirty() && !await confirmSheet('Buang perubahan tampilan?', 'Perubahan di layar ini belum diterbitkan.', 'Buang')) return false;
    window.removeEventListener('beforeunload', onLeave);
    applyTheme();
    return true;
  };
}
