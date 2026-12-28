// Dijalankan di browser sungguhan oleh scripts/test-browser.mjs, karena mengolah gambar membutuhkan canvas dan IndexedDB.
const { versi } = await (await fetch('/blog/kelola/versi.json')).json();
const load = path => import(`/blog/kelola/v/${versi}/${path}`);
const { prepare } = await load('kelola/images.js');
const { addDrafts, applySync, cleanMedia, deleteDraft, getDraft, getMedia, readSync, saveDraft } = await load('kelola/storage.js');
const { mediaProblem } = await load('shared/data/media.js');
const { newDraft } = await load('shared/data/draft.js');
const { createEditor } = await load('kelola/editor.js');

const results = [];
const same = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} bukan ${JSON.stringify(b)}`); };
const ok = (v, why) => { if (!v) throw new Error(why); };
async function check(name, run) {
  try { await run(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, why: e.message }); }
}
const refused = async (file, why) => {
  let message = null;
  try { await prepare(file); } catch (e) { message = e.message; }
  ok(message && why.test(message), `seharusnya ditolak, tetapi: ${message}`);
};
const has = (bytes, word) => new TextDecoder('latin1').decode(bytes).includes(word);

function canvasFile(width, height, type, paint) {
  const c = Object.assign(document.createElement('canvas'), { width, height });
  paint(c.getContext('2d'));
  return new Promise(done => { c.toBlob(done, type, .9); });
}

/** JPEG dengan EXIF: arah kamera 6 (diputar 90 derajat) dan koordinat GPS. */
async function photo() {
  const jpeg = new Uint8Array(await (await canvasFile(2400, 1200, 'image/jpeg', c => {
    c.fillStyle = '#f00'; c.fillRect(0, 0, 1200, 1200); c.fillStyle = '#00f'; c.fillRect(1200, 0, 1200, 1200);
  })).arrayBuffer());
  const tiff = [
    0x4d, 0x4d, 0, 42, 0, 0, 0, 8,
    0, 2, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0x88, 0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 38, 0, 0, 0, 0,
    0, 1, 0, 1, 0, 2, 0, 0, 0, 2, 0x53, 0, 0, 0, 0, 0, 0, 0,
  ];
  const mark = [...new TextEncoder().encode('LOKASI-RAHASIA')];
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, ...mark];
  return new Blob([jpeg.subarray(0, 2), Uint8Array.of(0xff, 0xe1, 0, exif.length + 2, ...exif), jpeg.subarray(2)]);
}

const frames = async bytes => {
  const d = new ImageDecoder({ data: bytes, type: 'image/gif' });
  await d.tracks.ready;
  await d.completed;
  const t = d.tracks.selectedTrack;
  return [t.frameCount, String(t.repetitionCount)];
};
const gifBytes = new Uint8Array(await (await fetch('contoh.gif')).arrayBuffer());

await check('Data lokasi dan kamera hilang, arah foto benar', async () => {
  const file = await photo();
  ok(has(new Uint8Array(await file.arrayBuffer()), 'LOKASI-RAHASIA'), 'berkas uji tidak berisi EXIF');
  const { picture, files: [[name, bytes]] } = await prepare(file);
  for (const word of ['LOKASI-RAHASIA', 'Exif', 'EXIF', 'XMP ']) ok(!has(bytes, word), `masih ada ${word}`);
  same([picture.width, picture.height], [800, 1600]);
  same(await mediaProblem(name, bytes), null);
});

await check('Gambar kecil tidak dibesarkan, transparansi tetap', async () => {
  const { picture, files: [[, bytes]] } = await prepare(await canvasFile(60, 40, 'image/png', c => { c.fillStyle = '#0a0'; c.fillRect(0, 0, 30, 40); }));
  same([picture.type, picture.width, picture.height], ['image', 60, 40]);
  const c = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }).getContext('2d');
  c.drawImage(await createImageBitmap(new Blob([bytes])), 0, 0);
  same([c.getImageData(5, 5, 1, 1).data[3], c.getImageData(50, 5, 1, 1).data[3]], [255, 0]);
});

await check('GIF tetap bergerak dan catatannya hilang', async () => {
  const note = new TextEncoder().encode('LOKASI-RAHASIA');
  // Komentar disisipkan tepat sebelum penutup.
  const file = new Blob([gifBytes.subarray(0, -1), Uint8Array.of(0x21, 0xfe, note.length), note, Uint8Array.of(0, 0x3b), note]);
  const { picture, files } = await prepare(file);
  same(files.map(f => f[0]), [picture.src, picture.still]);
  ok(!has(files[0][1], 'LOKASI-RAHASIA'), 'catatan masih ada');
  const before = await frames(gifBytes);
  ok(before[0] > 1, 'GIF uji tidak bergerak');
  same(await frames(files[0][1]), before);
  for (const [name, bytes] of files) same(await mediaProblem(name, bytes), null);
});

await check('Berkas palsu, rusak, dan terlalu besar ditolak', async () => {
  await refused(new File(['<html><script>1</script>'], 'foto.png', { type: 'image/png' }), /bukan JPEG/);
  await refused(new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'a.svg', { type: 'image/svg+xml' }), /bukan JPEG/);
  await refused(new Blob([Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 1, 2, 3)]), /tidak bisa dibuka/);
  await refused(new Blob([gifBytes.subarray(0, gifBytes.length >> 1)]), /rusak/);
  const block = new Uint8Array(256).fill(1);
  block[0] = 255;
  const big = [...Array(33_500)].map(() => block);
  await refused(new Blob([gifBytes.subarray(0, 13), Uint8Array.of(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2), ...big, Uint8Array.of(0, 0x3b)]), /8 MB|rusak/);
});

await check('Gambar tersimpan bersama draf dan ikut hilang bila tak dipakai', async () => {
  const { picture, files } = await prepare(await canvasFile(50, 50, 'image/png', c => c.fillRect(0, 0, 50, 50)));
  const media = new Map(files);
  const draft = { ...newDraft('uji-1', '2026-12-26T00:00:00.000Z'), body: [{ ...picture, alt: '', caption: null }] };
  await saveDraft(draft, media);
  await addDrafts([{ ...draft, id: 'uji-2' }], media);
  await deleteDraft('uji-1');
  await cleanMedia();
  same((await getMedia([picture.src])).get(picture.src).length, files[0][1].length);
  same((await getDraft('uji-2')).body[0].src, picture.src);
  await deleteDraft('uji-2');
  await cleanMedia();
  same((await getMedia([picture.src])).size, 0);
});

await check('Hasil penyamaan draf diterapkan utuh, dan draf yang baru diubah tidak diganti', async () => {
  const draft = title => ({ ...newDraft('uji-3', '2026-12-26T00:00:00.000Z'), title });
  const { picture, files } = await prepare(await canvasFile(40, 40, 'image/png', c => c.fillRect(0, 0, 40, 40)));
  const put = { type: 'put', id: 'uji-3', sha: 'a', draft: { ...draft('Dari cadangan'), cover: { src: picture.src, alt: '' } }, media: new Map(files), copyId: null };
  await saveDraft(draft('Di sini'), new Map());
  same((await applySync([{ ...put, expect: 0 }])).length, 0);
  same((await getDraft('uji-3')).title, 'Di sini');
  same((await applySync([{ ...put, expect: 1, copyId: 'uji-4' }])).length, 1);
  same([(await getDraft('uji-3')).title, (await getDraft('uji-4')).title, (await getDraft('uji-4')).copy], ['Dari cadangan', 'Di sini', true]);
  same((await getMedia([picture.src])).size, 1);
  same((await readSync()).entries, [{ id: 'uji-3', sha: 'a', rev: 2 }]);
  await deleteDraft('uji-3');
  await deleteDraft('uji-4');
  same(await readSync(), { drafts: [], entries: [{ id: 'uji-3', sha: 'a', rev: 2, deleted: true }] });
  same((await applySync([{ type: 'forget', id: 'uji-3', expect: 0 }])).length, 1);
  same((await readSync()).entries.length, 0);
  await cleanMedia();
});

await check('Editor membuka gambar dan playlist tersimpan, dan tempelan hanya melepas gambar yang tidak dikenal', async () => {
  const { picture, files } = await prepare(await canvasFile(1200, 900, 'image/png', c => c.fillRect(0, 0, 1200, 900)), 480);
  same([picture.width, picture.height], [480, 360]);
  const url = URL.createObjectURL(new Blob([files[0][1]]));
  const list = { type: 'playlist', title: 'Malam', link: 'https://open.spotify.com/playlist/1', note: null, cover: picture.src, tracks: ['Lagu - Artis'] };
  const body = [{ type: 'p', text: [{ t: 'a' }] }, { type: 'image', src: picture.src, alt: '', caption: null, width: 480, height: 360 }, list, { type: 'p', text: [{ t: 'b' }] }];
  const open = (blocks, urlOf) => {
    const e = createEditor({ body: blocks, onChange() {}, urlOf, onPicture() {}, onPlaylist: (_, edit) => edit.change({ title: 'Baru' }) });
    document.body.append(e.dom);
    return e;
  };
  const one = open(body, () => url);
  same(one.body(), body);
  const data = new DataTransfer();
  const area = one.dom.querySelector('.ProseMirror');
  one.focus();
  area.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, cancelable: true }));
  area.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
  ok(data.getData('text/html').includes('data-playlist'), 'playlist tidak ikut tersalin');
  const two = open([], () => undefined);
  two.focus();
  two.dom.querySelector('.ProseMirror').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  same(two.body().filter(b => b.type !== 'p'), [{ ...list, cover: null }]);
  one.dom.querySelector('.pl button').click();
  same(one.body()[2], { ...list, title: 'Baru' });
  one.destroy();
  two.destroy();
});

await fetch('hasil', { method: 'POST', body: JSON.stringify(results) });
