// Membuang catatan di dalam GIF tanpa menyentuh gambar dan gerakannya.
const BROKEN = 'GIF rusak atau tidak utuh.';
// Hanya dua penanda ini yang mengatur pengulangan gerakan.
const LOOP = /^(NETSCAPE2\.0|ANIMEXTS1\.0)$/;

/**
 * Menyalin bagian yang dikenal: ukuran, palet, bingkai, waktu, dan pengulangan. Komentar, data XMP, dan apa pun
 * setelah penutup GIF tidak ikut.
 * @param {Uint8Array} b @returns {Uint8Array} @throws {Error}
 */
export function cleanGif(b) {
  const parts = [];
  let at = 0;
  let frames = 0;
  const need = n => { if (at + n > b.length) throw new Error(BROKEN); };
  const skip = n => { need(n); at += n; };
  const palette = flags => { if (flags & 0x80) skip(3 * 2 ** ((flags & 7) + 1)); };
  const blocks = () => { for (;;) { need(1); const n = b[at++]; if (!n) return; skip(n); } };

  need(13);
  const flags = b[10];
  at = 13;
  palette(flags);
  parts.push(b.subarray(0, at));

  for (;;) {
    // Sebagian GIF lama tidak punya penutup. Penutupnya ditambahkan di bawah.
    if (at === b.length || b[at] === 0x3b) break;
    const from = at;
    if (b[at] === 0x2c) {
      need(10);
      const local = b[at + 9];
      at += 10;
      palette(local);
      skip(1);
      blocks();
      frames++;
      parts.push(b.subarray(from, at));
    } else if (b[at] === 0x21) {
      need(3);
      const label = b[at + 1];
      const loop = label === 0xff && b[at + 2] === 11 && LOOP.test(String.fromCharCode(...b.subarray(at + 3, at + 14)));
      at += 2;
      blocks();
      if (label === 0xf9 || loop) parts.push(b.subarray(from, at));
    } else throw new Error(BROKEN);
  }
  if (!frames) throw new Error(BROKEN);
  parts.push(Uint8Array.of(0x3b));

  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
}
