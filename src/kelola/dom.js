// Pembuat elemen. Teks selalu masuk sebagai teks, tidak pernah sebagai HTML.

/**
 * @param {string} spec "tag.kelas.kelas"
 * @param {object|null} [props] atribut; fungsi pada kunci "on…" menjadi pendengar kejadian
 * @param {...(Node|string|null|false|undefined)} kids
 */
export function h(spec, props, ...kids) {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag);
  if (classes.length) node.className = classes.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids.filter(x => x || x === 0));
  return node;
}

export const button = (label, onclick, cls = '') => h(`button.btn${cls && `.${cls}`}`, { type: 'button', onclick }, label);

/**
 * Lembar dialog. `build(close)` mengembalikan isinya. Selesai dengan nilai yang diberikan ke `close`, atau null bila dibatalkan.
 * `firm`: ketukan di luar lembar tidak menutupnya, untuk isian yang panjang.
 * @returns {Promise<any>}
 */
export function sheet(title, build, firm = false) {
  return new Promise(done => {
    let value = null;
    const dialog = h('dialog.sheet', { 'aria-label': title });
    const close = v => { value = v ?? null; dialog.close(); };
    dialog.append(h('h2', null, title), ...[build(close)].flat().filter(Boolean));
    dialog.addEventListener('click', e => { if (e.target === dialog && !firm) close(); });
    dialog.addEventListener('close', () => { dialog.remove(); done(value); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export const confirmSheet = (title, text, yes, warn) => sheet(title, close => [
  h('p', null, text), warn && h('p.warn', null, warn), h('div.two', null, button(yes, () => close(true), 'pri'), button('Batal', () => close())),
]);

export const alertSheet = (title, text) => sheet(title, close => [h('p', null, text), button('Tutup', () => close(), 'pri')]);

/** Lembar yang tidak bisa ditutup pengguna, selama pekerjaan yang tidak boleh diganggu. */
export function busySheet(text) {
  const line = h('p', { role: 'status' }, text);
  const dialog = h('dialog.sheet', { 'aria-label': text, oncancel: e => e.preventDefault(), onkeydown: e => { if (e.key === 'Escape') e.preventDefault(); } }, line);
  document.body.append(dialog);
  dialog.showModal();
  return { say: t => { line.textContent = t; }, close: () => dialog.remove() };
}

/** Pilihan satu dari beberapa. `items`: [nilai, nama, isi tambahan]. */
export function choice(label, items, value, onpick) {
  const buttons = items.map(([v, name, extra]) => h('button', {
    type: 'button', 'aria-pressed': String(v === value),
    onclick: () => { buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(items[i][0] === v))); onpick(v); },
  }, extra, name));
  return h('fieldset', null, h('legend', null, label), h('div.sw', null, ...buttons));
}

/** Bilah atas dengan menu Kelola. */
export function bar(current) {
  const item = (id, href, label) => h('a', { href, 'aria-current': id === current && 'page' }, label);
  return h('div.abar', null, h('a.wide', { href: '#' }, 'Kelola'),
    h('nav', { 'aria-label': 'Menu' }, item('isi', '#', 'Isi'), item('tampilan', '#tampilan', 'Tampilan'), item('koneksi', '#koneksi', 'Koneksi'), h('a', { href: '../' }, 'Blog')));
}

/** Membuka pemilih berkas. Selesai dengan null bila dibatalkan. */
export const pickFile = accept => new Promise(done => {
  const input = h('input', { type: 'file', accept, hidden: true, onchange: () => end(input.files[0]), oncancel: () => end() });
  const end = file => { input.remove(); done(file ?? null); };
  // Safari hanya memberi tahu hasilnya bila elemennya ada di halaman.
  document.body.append(input);
  input.click();
});

export function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const STEPS = [[60, 'second'], [3600, 'minute'], [86_400, 'hour'], [86_400 * 7, 'day']];
/** "5 menit yang lalu", atau tanggal bila sudah lebih dari seminggu. */
export function ago(stamp, now = Date.now()) {
  const s = Math.max(0, (now - Date.parse(stamp)) / 1000);
  if (s < 60) return 'baru saja';
  const i = STEPS.findIndex(([max]) => s < max);
  if (i < 0) return new Date(stamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  return new Intl.RelativeTimeFormat('id', { numeric: 'auto' }).format(-Math.floor(s / STEPS[i - 1][0]), STEPS[i][1]);
}
