// Layar menulis: judul, subjudul, isi, dan judul yang dibahas. Tersimpan otomatis di perangkat.
import { isEmptyDraft, newDraft } from '../shared/data/draft.js';
import { isHref, isOutside, mediaOf, TITLES_MAX, TRACKS_MAX } from '../shared/data/post.js';
import { blobOf, prepare } from './images.js';
import { askPersist, deleteDraft, getDraft, getMedia, getTmdb, putSent, saveDraft } from './storage.js';
import { alertSheet, busySheet, button, confirmSheet, h, pickFile, sheet } from './dom.js';
import { createEditor } from './editor.js';
import { saveExport } from './list.js';
import { ConflictError, fetchPost, missing, publish, slugify } from './publish.js';
import { connection, needConnection, tell } from './session.js';
import { backupOn, hold, sync } from './sync.js';
import { findReviews, publishedIndex, searchAnilist, searchTmdb, tmdbSeasons } from './titles.js';

const SAVE_AFTER = 600;
const BACKUP_EVERY = 60_000;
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
      type: 'button', onclick: () => (t.showId ? seasons(t) : close({ titleId: t.titleId, title: t.title, link: t.link, cover: t.cover, href })),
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
      results.replaceChildren(...mine, h('p.small', null, 'Mencari…'));
      const known = new Set(reviews.map(r => r.titleId));
      const token = getTmdb();
      const sources = [['Anime', searchAnilist(q, signal)], ...(token ? [['Film dan series', searchTmdb(token, q, signal)]] : [])];
      const answers = await Promise.allSettled(sources.map(s => s[1]));
      if (signal.aborted) return;
      const found = answers.flatMap((a, i) => {
        if (a.status === 'rejected') return [h('p.small', null, a.reason.message)];
        const rows = a.value.filter(t => !known.has(t.titleId)).map(t => option(t, t.note || sources[i][0], t.link));
        return rows.length ? [h('h3', null, sources[i][0]), ...rows] : [];
      });
      results.replaceChildren(...mine, ...(mine.length || found.length ? found : [h('p.small', null, 'Tidak ditemukan. Coba judul lain.')]),
        token ? '' : h('p.small', null, 'Untuk mencari film dan series, pasang token TMDB di Koneksi.'));
    };
    /** Satu musim adalah satu judul, sama seperti di Cinescope. */
    async function seasons(show) {
      ask?.abort();
      ask = new AbortController();
      const { signal } = ask;
      results.replaceChildren(h('p.small', null, 'Mengambil daftar musim…'));
      try {
        const all = await tmdbSeasons(getTmdb(), show, signal);
        results.replaceChildren(h('h3', null, 'Pilih musim'), ...all.map(t => option(t, t.note || 'TMDB', t.link)), all.length ? '' : h('p.small', null, 'Series ini belum punya daftar musim di TMDB.'));
      } catch (e) {
        if (e.name !== 'AbortError') results.replaceChildren(h('p.small', null, e.message));
      }
    }
    const input = h('input', { type: 'search', 'aria-label': 'Judul', placeholder: 'Judul', autocomplete: 'off', maxlength: 100 });
    return [
      h('form.find', { onsubmit: e => { e.preventDefault(); search(); } }, input, h('button.btn.pri', { type: 'submit' }, 'Cari')),
      results,
      button('Batal', () => close()),
    ];
  });
}

/** Alamat yang diketik tanpa https:// dilengkapi. */
const address = v => { const s = v.trim(); return /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(s) ? `https://${s}` : s; };

/** Memasang tautan biasa. Selesai dengan { href, text }, { href: null } untuk melepas, atau null. */
function pickLink({ text, href }) {
  return sheet('Tautan', close => {
    const url = h('input', { type: 'text', inputmode: 'url', 'aria-label': 'Alamat', placeholder: 'https://…', autocomplete: 'off', value: href });
    const words = h('input', { type: 'text', 'aria-label': 'Teks tautan', placeholder: 'Teks tautan', maxlength: 300 });
    const wrong = h('p.wrong', { role: 'alert' });
    return [
      h('form', { onsubmit(e) {
        e.preventDefault();
        const v = address(url.value);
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

/** Satu lagu per baris. Nomor di depan dibuang hanya bila semua baris bernomor. */
function readTracks(value) {
  const lines = value.split('\n').map(s => s.trim()).filter(Boolean);
  const number = /^\d{1,3}[.)]\s+/;
  return lines.every(s => number.test(s)) ? lines.map(s => s.replace(number, '')) : lines;
}

/**
 * Isian kartu playlist. Selesai dengan isinya, "delete", "above", atau null.
 * @param {object|null} old @param {(name: string) => string} urlOf @param {() => Promise<string|null>} chooseImage
 */
function describePlaylist(old, urlOf, chooseImage) {
  return sheet(old ? 'Ubah playlist' : 'Pasang playlist', close => {
    let cover = old?.cover ?? null;
    const input = (value, max, more) => h('input', { type: 'text', autocomplete: 'off', maxlength: max, value, ...more });
    const url = input(old?.link, 2000, { inputmode: 'url', placeholder: 'https://…' });
    const name = input(old?.title, 150);
    const note = input(old?.note, 300);
    const songs = h('textarea', { rows: 6, placeholder: 'Judul lagu - Artis - 3:51' });
    songs.value = old?.tracks.join('\n') ?? '';
    const wrong = h('p.wrong', { role: 'alert' });
    const picture = h('div.plcov');
    const drawPicture = () => picture.replaceChildren(...[
      cover && h('img', { src: urlOf(cover), alt: '' }),
      button(cover ? 'Ganti gambar' : 'Pilih gambar', async () => { const c = await chooseImage(); if (c) { cover = c; drawPicture(); } }),
      cover && button('Hapus gambar', () => { cover = null; drawPicture(); }),
    ].filter(Boolean));
    drawPicture();
    const save = e => {
      e.preventDefault();
      const link = address(url.value);
      const title = name.value.trim();
      const tracks = readTracks(songs.value);
      const why = !isOutside(link) ? 'Tautan harus diawali https://.'
        : !title ? 'Isi nama playlist.'
          : tracks.length > TRACKS_MAX ? `Paling banyak ${TRACKS_MAX} lagu. Sekarang ada ${tracks.length}.`
            : tracks.some(t => t.length > 300) ? 'Ada baris lagu yang lebih dari 300 karakter. Tulis satu lagu per baris.' : '';
      wrong.textContent = why;
      if (!why) close({ title, link, note: note.value.trim() || null, cover, tracks });
    };
    return [
      h('form', { onsubmit: save },
        h('label', null, 'Tautan playlist', url),
        h('label', null, 'Nama playlist', name),
        h('label', null, 'Keterangan (opsional)', note),
        h('div', { role: 'group', 'aria-label': 'Gambar playlist' }, h('p', null, h('b', null, 'Gambar (opsional)')), picture),
        h('label', null, 'Daftar lagu (opsional)', songs),
        h('p.small', null, 'Satu lagu per baris: judul, artis, lalu durasi. Artis dan durasi boleh tidak ditulis. Nomornya ditambahkan otomatis.'),
        wrong,
        h('div.two', null, h('button.btn.pri', { type: 'submit' }, old ? 'Simpan' : 'Pasang'), button('Batal', () => close()))),
      old && h('div.two', null, button('Tulis di atasnya', () => close('above')), button('Hapus playlist', () => close('delete'))),
    ];
  }, true);
}

/** Tulisan terbit yang belum punya draf perubahan, diambil dari GitHub. */
async function openPublished(app, id) {
  const say = (...kids) => app.replaceChildren(h('main.w.acol', null, ...kids));
  say(h('p', { role: 'status' }, 'Mengambil tulisan dari GitHub…'));
  let why = 'Tulisan ini sudah tidak ada di blog.';
  try {
    const found = await fetchPost(await connection(), id);
    if (found) return found;
  } catch (e) { why = tell(e); }
  say(h('h1.wide', null, 'Tulisan tidak bisa dibuka'), h('p', null, why), h('div.act', null, h('a.btn', { href: '#' }, 'Kembali'), h('a.btn', { href: '#koneksi' }, 'Koneksi')));
  return null;
}

/** @param {boolean} published id ini milik tulisan yang sudah terbit */
export async function writeScreen(app, id, published) {
  hold(id);
  const saved = await getDraft(id);
  const fetched = !saved && published ? await openPublished(app, id) : null;
  if (!saved && published && !fetched) { hold(null); return () => true; }
  const draft = saved || fetched?.draft || { ...newDraft(id, new Date().toISOString()), rev: 0 };
  draft.cover ??= null;
  // Editor memegang semua gambarnya selama terbuka, sehingga Urungkan dan simpan ulang selalu punya isinya.
  const media = fetched?.media || await getMedia(mediaOf(draft));
  const urls = new Map();
  const urlOf = name => {
    if (!urls.has(name) && media.has(name)) urls.set(name, URL.createObjectURL(blobOf(name, media.get(name))));
    return urls.get(name);
  };
  let dirty = false;
  let timer = 0;
  let saving = Promise.resolve(true);
  let asked = draft.rev > 0;

  const status = h('span.small', { role: 'status' }, draft.rev ? 'Draf tersimpan' : fetched ? 'Belum diubah' : 'Draf baru');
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
        hold(saved.id);
        if (saved.copied) {
          draft.base = null;
          window.history.replaceState(null, '', `#tulis/${saved.id}`);
          alertSheet('Disimpan sebagai draf terpisah', 'Draf ini juga diubah atau dihapus di tab atau perangkat lain. Tulisan di layar ini disimpan sebagai draf baru, supaya tidak ada yang hilang.');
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

  const editor = createEditor({ body: draft.body, onChange: () => changed(), urlOf, onPicture: editPicture, onPlaylist: editPlaylist });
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
  async function choose(accept, side) {
    const file = await pickFile(accept);
    if (!file) return null;
    const before = status.textContent;
    say('Mengolah gambar…');
    try {
      const { picture, files } = await prepare(file, side);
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

  /** Gambar diam untuk sampul. null bila dibatalkan atau ditolak. */
  async function chooseStill(side) {
    const picture = await choose(STILL, side);
    if (picture?.type !== 'gif') return picture;
    await alertSheet('Gambar tidak dipasang', 'GIF hanya bisa dipasang di tengah tulisan. Pilih JPEG, PNG, atau WebP untuk sampul.');
    return null;
  }
  const chooseSquare = async () => (await chooseStill(480))?.src ?? null;
  async function insertPlaylist() {
    const made = await describePlaylist(null, urlOf, chooseSquare);
    if (made) editor.playlist(made);
  }
  async function editPlaylist(attrs, edit) {
    const done = await describePlaylist(attrs, urlOf, chooseSquare);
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
      const picture = await chooseStill();
      if (!picture) return;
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
      option('Playlist', 'Kartu dengan tautan ke Spotify, YouTube Music, Apple Music, atau layanan lain. Daftar lagunya bisa ikut ditulis.', insertPlaylist, close),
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
      button(draft.base ? 'Buang perubahan' : 'Hapus draf', () => close('delete')),
      button('Tutup', () => close(), 'pri'),
    ]);
    if (action === 'export') { await flush(); collect(); await saveExport([draft], media); }
    if (action === 'delete' && await confirmSheet(...(draft.base
      ? ['Buang perubahan ini?', 'Perubahan hilang dari perangkat ini. Versi yang sudah terbit tetap ada di blog.', 'Buang']
      : ['Hapus draf ini?', backupOn() ? 'Draf hilang dari perangkat ini, dari cadangan, dan dari perangkat lain.' : 'Draf hilang dari perangkat ini dan tidak bisa dikembalikan.', 'Hapus']))) {
      clearTimeout(timer);
      dirty = false;
      await saving;
      dirty = false;
      if (draft.rev) await deleteDraft(draft.id);
      window.location.hash = '';
    }
  }

  /** Lembar sebelum terbit. Selesai dengan true bila disetujui. */
  function askPublish() {
    const names = mediaOf(draft);
    const gifs = names.filter(n => n.endsWith('.gif')).length;
    const images = draft.body.filter(b => b.type === 'image' || (b.type === 'playlist' && b.cover)).length + (draft.cover && media.has(draft.cover.src) ? 1 : 0);
    const silent = draft.body.filter(b => 'alt' in b && !b.alt).length;
    const parts = [images && `${images} gambar`, gifs && `${gifs} GIF`].filter(Boolean).join(' dan ');
    return sheet(draft.base ? 'Terbitkan perubahan?' : 'Terbitkan tulisan ini?', close => [
      h('p', null, 'Alamatnya ', h('b.url', null, `/blog/t/${draft.base?.slug || slugify(draft.title)}/`), draft.base ? ', sama seperti sebelumnya.' : ' dan tidak berubah setelah terbit.'),
      parts && h('p', null, `${parts} ikut menjadi publik.${silent ? ` ${silent} di antaranya belum punya teks alternatif.` : ''}`),
      h('label.chk', null, h('input', { type: 'checkbox', checked: draft.spoiler, onchange: e => { draft.spoiler = e.target.checked; changed(); } }), 'Berisi spoiler'),
      h('p.warn', null, 'Setelah terbit, tulisan dan gambarnya masih bisa ditemukan di riwayat repo publik walaupun ditarik atau diubah.'),
      h('div.two', null, button('Terbitkan', () => close(true), 'pri'), button('Batal', () => close())),
    ]);
  }

  async function send() {
    collect();
    const lack = missing(draft);
    if (lack) { await alertSheet('Belum bisa terbit', lack); return; }
    if (!await flush() || !await needConnection() || !await askPublish()) return;
    let accepted = null;
    for (;;) {
      // Selama mengirim, editor tertutup lembar ini, jadi tidak ada ketikan yang tertinggal.
      const busy = busySheet('Menghubungi GitHub…');
      try {
        await flush();
        const env = await connection((done, total) => busy.say(done === total ? 'Menyimpan ke blog…' : `Mengirim berkas ${done + 1} dari ${total}…`));
        const sent = await publish(env, draft, media, accepted);
        putSent({ id: draft.id, action: 'publish', title: draft.title.trim(), at: Date.now(), ...sent });
        if (draft.rev) await deleteDraft(draft.id);
        busy.close();
        window.location.hash = '';
        return;
      } catch (e) {
        busy.close();
        if (!(e instanceof ConflictError)) { await alertSheet('Belum terbit', `${tell(e)} Draf tetap ada di perangkat ini.`); return; }
        if (!await confirmSheet('Versi di blog sudah berubah', 'Tulisan ini pernah diterbitkan dari perangkat atau draf lain, dan isinya berbeda dari dasar draf ini. Kalau dilanjutkan, versi di blog diganti dengan draf ini.', 'Ganti versi di blog')) return;
        accepted = e.sha;
      }
    }
  }

  // Selama menulis, draf yang berubah dicadangkan berkala. Kegagalannya terlihat di daftar draf.
  let backedUp = draft.rev;
  const backUp = () => { if (backupOn() && draft.rev !== backedUp) { backedUp = draft.rev; sync(); } };
  const backing = setInterval(backUp, BACKUP_EVERY);
  const onHide = () => { if (document.visibilityState === 'hidden') flush().then(backUp); };
  const onLeave = e => { flush(); if (dirty) e.preventDefault(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);
  window.addEventListener('beforeunload', onLeave);

  app.replaceChildren(h('div.ed', null,
    h('div.etop', null, h('a.btn', { href: '#' }, 'Kembali'), status, h('div.right', null, h('button.btn.dots', { type: 'button', 'aria-label': 'Pilihan draf', title: 'Pilihan draf', onclick: options }, '⋯'), button('Terbitkan', send, 'pri'))),
    h('main.ebody', null, h('div.w', null, h('div.ecol', null, coverBox, title.box, subtitle.box, editor.dom, about))),
    h('div.tools', { role: 'toolbar', 'aria-label': 'Format' }, ...editor.toolbar,
      h('button.btn.pri', { type: 'button', onpointerdown: e => e.preventDefault(), onclick: insert }, '+ Sisipkan'))));
  const refit = () => { title.fit(); subtitle.fit(); };
  refit();
  window.addEventListener('resize', refit);
  document.fonts?.ready.then(refit);
  document.title = 'Menulis · Kelola blog';
  if (!draft.rev && !fetched) title.box.focus();

  /** Dipanggil sebelum pindah layar. false berarti belum tersimpan, jadi layar ini harus tetap terbuka. */
  return async () => {
    if (!await flush() && !await confirmSheet('Perubahan belum tersimpan', 'Penyimpanan di perangkat ini gagal. Kalau keluar sekarang, perubahan terakhir hilang.', 'Tetap keluar')) return false;
    clearInterval(backing);
    hold(null);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flush);
    window.removeEventListener('beforeunload', onLeave);
    window.removeEventListener('resize', refit);
    editor.destroy();
    for (const url of urls.values()) URL.revokeObjectURL(url);
    return true;
  };
}
