// Layar menulis: judul, subjudul, isi, dan judul yang dibahas. Tersimpan otomatis di perangkat.
import { isEmptyDraft, newDraft } from '../shared/data/draft.js';
import { isHref, TITLES_MAX } from '../shared/data/post.js';
import { askPersist, deleteDraft, getDraft, saveDraft } from './storage.js';
import { alertSheet, button, confirmSheet, h, sheet } from './dom.js';
import { createEditor } from './editor.js';
import { saveExport } from './list.js';
import { findReviews, publishedIndex, searchAnilist } from './titles.js';

const SAVE_AFTER = 600;

/** Kotak teks satu paragraf yang tingginya mengikuti isi. */
function field(cls, label, value, max, onInput, onEnter) {
  const fit = () => { box.style.height = 'auto'; box.style.height = `${box.scrollHeight}px`; };
  const box = h(`textarea.${cls}`, {
    rows: 1, placeholder: label, 'aria-label': label, maxlength: max,
    oninput() { if (/\n/.test(box.value)) box.value = box.value.replace(/\s*\n\s*/g, ' '); fit(); onInput(); },
    onkeydown(e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onEnter(); } },
  });
  box.value = value;
  return { box, fit };
}

/** Mencari judul. Selesai dengan { titleId, title, link, cover, href } atau null. */
function pickTitle() {
  return sheet('Film atau anime', close => {
    const results = h('div.results', { 'aria-live': 'polite' });
    let ask = null;
    const option = (t, note, href) => h('button.opt', {
      type: 'button', onclick: () => close({ titleId: t.titleId, title: t.title, link: t.link, cover: t.cover, href }),
    }, h('span.th', null, t.cover && h('img', { src: t.cover, alt: '' })), h('span', null, h('b', null, t.title), h('span.small', null, note)));
    const search = async () => {
      const q = input.value.trim();
      ask?.abort();
      if (!q) { results.replaceChildren(); return; }
      ask = new AbortController();
      const { signal } = ask;
      const reviews = findReviews((await publishedIndex()).reviews, q);
      if (signal.aborted) return;
      const mine = reviews.map(r => option(r, 'Review di blog ini', `r/${r.slug}/`));
      results.replaceChildren(...mine, h('p.small', null, 'Mencari di AniList…'));
      try {
        const known = new Set(reviews.map(r => r.titleId));
        const found = (await searchAnilist(q, signal)).filter(t => !known.has(t.titleId));
        results.replaceChildren(...mine, ...found.map(t => option(t, t.note || 'AniList', t.link)));
        if (!mine.length && !found.length) results.replaceChildren(h('p.small', null, 'Tidak ditemukan. Coba judul lain.'));
      } catch (e) {
        if (e.name !== 'AbortError') results.replaceChildren(...mine, h('p.small', null, e.message));
      }
    };
    const input = h('input', { type: 'search', 'aria-label': 'Judul', placeholder: 'Judul', autocomplete: 'off', maxlength: 100 });
    return [
      h('form.find', { onsubmit: e => { e.preventDefault(); search(); } }, input, h('button.btn.pri', { type: 'submit' }, 'Cari')),
      results,
      button('Batal', () => close()),
    ];
  });
}

/** Memasang tautan biasa. Selesai dengan { href, text }, { href: null } untuk melepas, atau null. */
function pickLink({ text, href }) {
  return sheet('Tautan', close => {
    const url = h('input', { type: 'text', inputmode: 'url', 'aria-label': 'Alamat', placeholder: 'https://…', autocomplete: 'off', value: href });
    const words = h('input', { type: 'text', 'aria-label': 'Teks tautan', placeholder: 'Teks tautan', maxlength: 300 });
    const wrong = h('p.wrong', { role: 'alert' });
    return [
      h('form', { onsubmit(e) {
        e.preventDefault();
        let v = url.value.trim();
        if (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(v)) v = `https://${v}`;
        if (!isHref(v)) { wrong.textContent = 'Alamat harus diawali https://.'; return; }
        close({ href: v, text: words.value.trim() });
      } }, url, !text && words, wrong, h('div.two', null, h('button.btn.pri', { type: 'submit' }, 'Pasang'), button('Batal', () => close()))),
      href && button('Lepas tautan', () => close({ href: null })),
    ];
  });
}

export async function writeScreen(app, id) {
  const draft = await getDraft(id) || { ...newDraft(id, new Date().toISOString()), rev: 0 };
  let dirty = false;
  let timer = 0;
  let saving = Promise.resolve(true);
  let asked = draft.rev > 0;

  const status = h('span.small', { role: 'status' }, draft.rev ? 'Draf tersimpan' : 'Draf baru');
  const say = (text, bad) => { status.textContent = text; status.classList.toggle('bad', !!bad); };

  const collect = () => { draft.title = title.box.value; draft.subtitle = subtitle.box.value; draft.body = editor.body(); };

  /** Penyimpanan berjalan satu per satu. Selesai dengan false bila gagal. */
  function flush() {
    clearTimeout(timer);
    saving = saving.then(async () => {
      if (!dirty) return true;
      dirty = false;
      collect();
      if (!draft.rev && isEmptyDraft(draft)) return true;
      try {
        const saved = await saveDraft({ ...draft, updatedAt: new Date().toISOString() });
        Object.assign(draft, { id: saved.id, rev: saved.rev });
        if (saved.copied) {
          window.history.replaceState(null, '', `#tulis/${saved.id}`);
          alertSheet('Disimpan sebagai draf terpisah', 'Draf ini juga diubah atau dihapus di tab lain. Tulisan di layar ini disimpan sebagai draf baru, supaya tidak ada yang hilang.');
        }
        if (!dirty) say('Draf tersimpan');
        if (!asked) { asked = true; askPersist(); }
        return true;
      } catch (e) {
        dirty = true;
        say(`Belum tersimpan: ${e?.name === 'QuotaExceededError' ? 'ruang penyimpanan penuh' : e?.message || 'galat penyimpanan'}`, true);
        return false;
      }
    });
    return saving;
  }
  const changed = () => { dirty = true; say('Menyimpan…'); clearTimeout(timer); timer = setTimeout(flush, SAVE_AFTER); };

  const editor = createEditor({ body: draft.body, onChange: () => changed() });
  const subtitle = field('sub', 'Subjudul (opsional)', draft.subtitle, 300, changed, () => editor.focus());
  const title = field('title', 'Judul', draft.title, 150, changed, () => subtitle.box.focus());

  const about = h('section.about');
  const drawTitles = () => about.replaceChildren(...(draft.titles.length ? [
    h('h2', null, 'Dibahas di tulisan ini'),
    h('ul', null, ...draft.titles.map(t => h('li', null, h('div', null,
      h('span.th', null, t.cover && h('img', { src: t.cover, alt: '' })), h('span', null, t.title),
      button('Hapus', () => { draft.titles = draft.titles.filter(x => x !== t); drawTitles(); changed(); }))))),
  ] : []));
  drawTitles();

  async function insertTitle() {
    const t = await pickTitle();
    if (!t) return;
    const { href, ...work } = t;
    if (!draft.titles.some(x => x.titleId === work.titleId)) {
      if (draft.titles.length >= TITLES_MAX) { await alertSheet('Terlalu banyak judul', `Satu tulisan memuat paling banyak ${TITLES_MAX} judul.`); return; }
      draft.titles = [...draft.titles, work];
      drawTitles();
      changed();
    }
    if (href) editor.link(href, work.title);
  }
  async function insertLink() {
    const picked = await pickLink(editor.selected());
    if (picked) editor.link(picked.href, picked.text);
  }
  async function insert() {
    const option = (name, note, value, close) => h('button.opt', { type: 'button', onclick: () => close(value) }, h('span', null, h('b', null, name), h('span.small', null, note)));
    const what = await sheet('Sisipkan', close => [
      option('Film atau anime', 'Cari review di blog ini atau judul di AniList. Judulnya juga masuk daftar “Dibahas di tulisan ini”.', insertTitle, close),
      option('Tautan', 'Ke alamat mana pun yang diawali https://.', insertLink, close),
      button('Batal', () => close()),
    ]);
    await what?.();
  }

  async function options() {
    const action = await sheet('Pilihan draf', close => [
      h('label.chk', null, h('input', { type: 'checkbox', checked: draft.spoiler, onchange: e => { draft.spoiler = e.target.checked; changed(); } }), 'Berisi spoiler'),
      h('p.small', null, 'Isi tulisan spoiler tertutup sampai pembaca membukanya. Judul dan subjudul tetap terlihat.'),
      button('Ekspor draf ini', () => close('export')),
      button('Hapus draf', () => close('delete')),
      button('Tutup', () => close(), 'pri'),
    ]);
    if (action === 'export') { await flush(); collect(); saveExport([draft]); }
    if (action === 'delete' && await confirmSheet('Hapus draf ini?', 'Draf hilang dari perangkat ini dan tidak bisa dikembalikan.', 'Hapus')) {
      clearTimeout(timer);
      dirty = false;
      await saving;
      dirty = false;
      if (draft.rev) await deleteDraft(draft.id);
      window.location.hash = '';
    }
  }

  const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
  const onLeave = e => { flush(); if (dirty) e.preventDefault(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);
  window.addEventListener('beforeunload', onLeave);

  app.replaceChildren(h('div.ed', null,
    h('div.etop', null, h('a.btn', { href: '#' }, 'Kembali'), status, button('Pilihan', options)),
    h('main.ebody', null, h('div.w', null, h('div.ecol', null, title.box, subtitle.box, editor.dom, about))),
    h('div.tools', { role: 'toolbar', 'aria-label': 'Format' }, ...editor.toolbar,
      h('button.btn.pri', { type: 'button', onpointerdown: e => e.preventDefault(), onclick: insert }, '+ Sisipkan'))));
  const refit = () => { title.fit(); subtitle.fit(); };
  refit();
  window.addEventListener('resize', refit);
  document.fonts?.ready.then(refit);
  document.title = 'Menulis · Kelola blog';
  if (!draft.rev) title.box.focus();

  /** Dipanggil sebelum pindah layar. false berarti belum tersimpan, jadi layar ini harus tetap terbuka. */
  return async () => {
    if (!await flush() && !await confirmSheet('Perubahan belum tersimpan', 'Penyimpanan di perangkat ini gagal. Kalau keluar sekarang, perubahan terakhir hilang.', 'Tetap keluar')) return false;
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flush);
    window.removeEventListener('beforeunload', onLeave);
    window.removeEventListener('resize', refit);
    editor.destroy();
    return true;
  };
}
