// Gambar tulisan. Jenis ditentukan dari isi berkas, bukan dari namanya.
export const DIR = 'blog/media';
export const IMAGE_MAX = 5 * 1024 * 1024;
export const GIF_MAX = 8 * 1024 * 1024;

const ascii = (b, from, to) => String.fromCharCode(...b.subarray(from, to));

/** @param {Uint8Array} b @returns {'gif'|'png'|'jpg'|'webp'|null} */
export function mediaType(b) {
  if (/^GIF8[79]a$/.test(ascii(b, 0, 6))) return 'gif';
  if (ascii(b, 0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'webp';
  return null;
}

/** Nama berkas dari isinya: 32 karakter pertama SHA-256. */
export async function mediaName(bytes, type) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return `${Array.from(hash.subarray(0, 16), x => x.toString(16).padStart(2, '0')).join('')}.${type}`;
}

/** @returns {Promise<string|null>} alasan penolakan, atau null bila gambar sah */
export async function mediaProblem(name, bytes) {
  const type = mediaType(bytes);
  if (!type || !name.endsWith(`.${type}`)) return 'isi berkas bukan gambar seperti yang disebut namanya';
  if (bytes.length > (type === 'gif' ? GIF_MAX : IMAGE_MAX)) return `lebih besar dari ${type === 'gif' ? 8 : 5} MB`;
  if (await mediaName(bytes, type) !== name) return 'nama berkas tidak cocok dengan isinya';
  return null;
}
