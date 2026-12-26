// Layar menulis: judul, subjudul, isi, dan judul yang dibahas. Tersimpan otomatis di perangkat.
import { isEmptyDraft, newDraft } from '../shared/data/draft.js';
import { isHref, mediaOf, TITLES_MAX } from '../shared/data/post.js';
import { blobOf, prepare } from './images.js';
import { askPersist, deleteDraft, getDraft, getMedia, saveDraft } from './storage.js';
import { alertSheet, button, confirmSheet, h, pickFile, sheet } from './dom.js';
import { createEditor } from './editor.js';
import { saveExport } from './list.js';
import { findReviews, publishedIndex, searchAnilist } from './titles.js';

const SAVE_AFTER = 600;
const STILL = 'image/jpeg,image/png,image/webp';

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

/**
 * Keterangan sebuah gambar. Selesai dengan { alt, caption }, "delete", "above", atau null.
 * @param {{ url: string, alt: string, caption?: string|null, placed?: boolean }} picture tanpa `caption` untuk sampul
 */
function describe({ url, alt, caption, placed }) {
  return sheet(placed ? 'Ubah gambar' : 'Pasang gambar', close => {
    const what = h('input', { type: 'text', maxlength: 300, autocomplete: 'off', value: alt });
    const under = caption !== undefined && h('input', { type: 'text', maxlength: 300, autocomplete: 'off', value: caption ?? '' });
    return [
      h('img.preview', { src: url, alt: '' }),
      h('form', { onsubmit(e) { e.preventDefault(); close({ alt: what.value.trim(), caption: under ? under.value.trim() || null : undefined }); } },
        h('label', null, 'Teks alternatif', what),
        h('p.small', null, 'Apa yang terlihat di gambar, untuk pembaca yang tidak bisa melihatnya.'),
        under && h('label', null, 'Keterangan (opsional)', under),
        h('div.two', null, h('button.btn.pri', { type: 'submit' }, placed ? 'Simpan' : 'Pasang'), button('Batal', () => close()))),
      placed && h('div.two', null, button('Tulis di atasnya', () => close('above')), button('Hapus gambar', () => close('delete'))),
    ];
  });
}

export async function writeScreen(app, id) {
  const draft = await getDraft(id) || { ...newDraft(id, new Date().toISOString()), rev: 0 };
  draft.cover ??= null;
  // Editor memegang semua gambarnya selama terbuka, sehingga Urungkan dan simpan ulang selalu punya isinya.
  const media = await getMedia(mediaOf(draft));
  const urls = new Map();
  const urlOf = name => {
    if (!urls.has(name) && media.has(name)) urls.set(name, URL.createObjectURL(blobOf(name, media.get(name))));
    return urls.get(name);
  };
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
        const saved = await saveDraft({ ...draft, updatedAt: new Date().toISOString() }, media);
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

  const editor = createEditor({ body: draft.body, onChange: () => changed(), urlOf, onPicture: editPicture });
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

  /** Memilih dan mengolah satu berkas. null bila dibatalkan atau ditolak. */
  async function choose(accept) {
    const file = await pickFile(accept);
    if (!file) return null;
    const before = status.textContent;
    say('Mengolah gambar…');
    try {
      const { picture, files } = await prepare(file);
      for (const [name, bytes] of files) media.set(name, bytes);
      return picture;
    } catch (e) {
      await alertSheet('Gambar tidak dipasang', e.message);
      return null;
    } finally {
      if (status.textContent === 'Mengolah gambar…') say(before);
    }
  }
  async function insertPicture(accept) {
    const picture = await choose(accept);
    const words = picture && await describe({ url: urlOf(picture.src), alt: '', caption: null });
    if (words) editor.picture({ ...picture, ...words });
  }
  async function editPicture(attrs, edit) {
    const done = await describe({ url: urlOf(attrs.src), alt: attrs.alt, caption: attrs.caption, placed: true });
    if (done === 'delete') edit.remove();
    else if (done === 'above') edit.above();
    else if (done) edit.change(done);
  }

  const coverBox = h('div.ecov');
  const setCover = cover => { draft.cover = cover; drawCover(); changed(); };
  function drawCover() {
    const { cover } = draft;
    const url = cover && (urlOf(cover.src) || cover.src);
    coverBox.classList.toggle('poster', !!cover && !media.has(cover.src));
    coverBox.replaceChildren(...(cover
      ? [h('img', { src: url, alt: cover.alt }), h('div', null, h('button.btn.on', { type: 'button', onclick: chooseCover }, 'Ganti sampul'), h('button.btn.on', { type: 'button', onclick: () => setCover(null) }, 'Hapus'))]
      : [button('Tambah sampul', chooseCover)]));
  }
  async function chooseCover() {
    const how = await sheet('Sampul tulisan', close => [
      h('button.opt', { type: 'button', onclick: () => close('own') }, h('span', null, h('b', null, 'Gambar sendiri'), h('span.small', null, 'Dari galeri atau berkas. Tampil mendatar, bagian tepinya bisa terpotong.'))),
      ...draft.titles.filter(t => t.cover).map(t => h('button.opt', { type: 'button', onclick: () => close(t) },
        h('span.th', null, h('img', { src: t.cover, alt: '' })), h('span', null, h('b', null, `Poster ${t.title}`), h('span.small', null, 'Dari judul yang dibahas')))),
      h('button.opt', { type: 'button', onclick: () => close('find') }, h('span', null, h('b', null, 'Cari poster'), h('span.small', null, 'Dari review di blog ini atau AniList.'))),
      button('Batal', () => close()),
    ]);
    if (how === 'own') {
      const picture = await choose(STILL);
      if (!picture) return;
      if (picture.type === 'gif') { await alertSheet('Gambar tidak dipasang', 'GIF hanya bisa dipasang di tengah tulisan. Pilih JPEG, PNG, atau WebP untuk sampul.'); return; }
      const words = await describe({ url: urlOf(picture.src), alt: '' });
      if (words) setCover({ src: picture.src, alt: words.alt });
      return;
    }
    const t = how === 'find' ? await pickTitle() : how;
    if (t?.cover) setCover({ src: t.cover, alt: `Poster ${t.title}`.slice(0, 300) });
    else if (t) await alertSheet('Sampul tidak dipasang', 'Judul itu tidak punya poster.');
  }
  drawCover();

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
      option('Gambar', 'Dari galeri atau berkas. Diperkecil otomatis, data lokasi dihapus.', () => insertPicture(STILL), close),
      option('GIF', 'Berkas GIF, maksimal 8 MB. Tetap bergerak di blog.', () => insertPicture('image/gif'), close),
      option('Film atau anime', 'Cari review di blog ini atau judul di AniList. Judulnya juga masuk daftar “Dibahas di tulisan ini”.', insertTitle, close),
      option('Tautan', 'Ke alamat mana pun yang diawali https://.', insertLink, close),
      button('Batal', () => close()),
    ]);
    await what?.();
  }

  async function options() {
    const action = await sheet('Pilihan draf', close => [
      h('label.chk', null, h('input', { type: 'checkbox', checked: draft.spoiler, onchange: e => { draft.spoiler = e.target.checked; changed(); } }), 'Berisi spoiler'),
      h('p.small', null, 'Isi tulisan spoiler tertutup sampai pembaca membukanya. Judul, subjudul, dan sampul tetap terlihat.'),
      button('Ekspor draf ini', () => close('export')),
      button('Hapus draf', () => close('delete')),
      button('Tutup', () => close(), 'pri'),
    ]);
    if (action === 'export') { await flush(); collect(); await saveExport([draft], media); }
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
    h('main.ebody', null, h('div.w', null, h('div.ecol', null, coverBox, title.box, subtitle.box, editor.dom, about))),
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
    for (const url of urls.values()) URL.revokeObjectURL(url);
    return true;
  };
}
