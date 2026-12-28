// Mengolah gambar pilihan pengguna di perangkat. Yang keluar dari sini selalu siap terbit.
import { GIF_MAX, IMAGE_MAX, mediaName, mediaType } from '../shared/data/media.js';
import { cleanGif } from '../shared/data/gif.js';

const SIDE_MAX = 1600;
const FILE_MAX = 40 * 1024 * 1024;
const MIME = { gif: 'image/gif', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

export const blobOf = (name, bytes) => new Blob([bytes], { type: MIME[name.split('.').pop()] });

async function decode(bytes, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type: MIME[type] }));
  const img = new Image();
  try {
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error();
    return img;
  } catch {
    throw new Error('Gambar tidak bisa dibuka. Berkasnya mungkin rusak.');
  } finally {
    // Gambar yang sudah dibuka tidak memerlukan alamatnya lagi.
    URL.revokeObjectURL(url);
  }
}

function draw(img, side, white) {
  const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const c = canvas.getContext('2d');
  if (white) { c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); }
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const encode = (canvas, mime, quality) => new Promise((done, fail) => {
  canvas.toBlob(async blob => {
    if (!blob) { fail(new Error('Gambar tidak bisa disimpan. Coba gambar yang lebih kecil.')); return; }
    done(new Uint8Array(await blob.arrayBuffer()));
  }, mime, quality);
});

/** Digambar ulang, sehingga data lokasi, kamera, dan data lain di berkas asli tidak ikut. */
async function still(img, source, side) {
  const canvas = draw(img, side);
  let bytes = await encode(canvas, MIME.webp, .82);
  // Safari tidak bisa menulis WebP dan mengembalikan PNG, yang besar untuk foto.
  if (mediaType(bytes) !== 'webp' && (source === 'jpg' || bytes.length > IMAGE_MAX / 3)) bytes = await encode(draw(img, side, true), MIME.jpg, .85);
  const type = mediaType(bytes);
  if (!type || bytes.length > IMAGE_MAX) throw new Error('Gambar tidak bisa disimpan. Coba gambar yang lebih kecil.');
  return { name: await mediaName(bytes, type), bytes, width: canvas.width, height: canvas.height };
}

/**
 * Jenis berkas dibaca dari isinya, bukan dari namanya.
 * @param {Blob} file @param {number} [side] sisi terpanjang hasilnya
 * @returns {Promise<{ picture: { type: 'image'|'gif', src: string, still?: string, width: number, height: number }, files: [string, Uint8Array][] }>}
 * @throws {Error} dengan pesan untuk pengguna
 */
export async function prepare(file, side = SIDE_MAX) {
  if (file.size > FILE_MAX) throw new Error('Berkas lebih besar dari 40 MB.');
  let bytes = new Uint8Array(await file.arrayBuffer());
  const type = mediaType(bytes);
  if (!type) throw new Error('Berkas itu bukan JPEG, PNG, WebP, atau GIF.');
  if (type === 'gif') {
    bytes = cleanGif(bytes);
    if (bytes.length > GIF_MAX) throw new Error('GIF lebih besar dari 8 MB. Perkecil dulu, atau potong durasinya.');
  }
  const img = await decode(bytes, type);
  const frame = await still(img, type, side);
  if (type !== 'gif') return { picture: { type: 'image', src: frame.name, width: frame.width, height: frame.height }, files: [[frame.name, frame.bytes]] };
  if (Math.max(img.naturalWidth, img.naturalHeight) > 8000) throw new Error('Ukuran GIF terlalu besar.');
  const name = await mediaName(bytes, 'gif');
  return {
    picture: { type: 'gif', src: name, still: frame.name, width: img.naturalWidth, height: img.naturalHeight },
    files: [[name, bytes], [frame.name, frame.bytes]],
  };
}
