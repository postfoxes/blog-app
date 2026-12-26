// Tulisan angka, tanggal, dan cuplikan untuk halaman publik.
import { esc } from '../shared/escape.js';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** 85 menjadi "8,5"; 100 menjadi "10,0". */
export const rating = n => `${Math.floor(n / 10)},${n % 10}`;

/** "2026-12-20" menjadi "20 Desember 2026". */
export function longDate(day) {
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Cuplikan satu baris, dipotong di batas kata. */
export function clip(text, max) {
  const s = text.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const word = s.slice(0, max).replace(/\s+\S*$/, '');
  // Tanpa spasi yang layak: potong di mana saja, asal tidak membelah satu karakter emoji.
  return `${(word.length > max / 2 ? word : cut.replace(/[\ud800-\udbff]$/, '')).replace(/[\s,.;:]+$/, '')}…`;
}

/** Teks biasa menjadi paragraf: baris kosong memisah paragraf, baris baru tunggal tetap baris baru. */
export const paragraphs = text => text.split(/\n[^\S\n]*(?:\n[^\S\n]*)+/).map(s => s.trim()).filter(Boolean)
  .map(s => `<p>${esc(s).replace(/\n/g, '<br>')}</p>`).join('\n');

/** Hari terbit menurut waktu Indonesia Barat, supaya hasilnya sama di komputer mana pun situs dibuat. */
export const localDay = stamp => new Date(Date.parse(stamp) + 7 * 3600_000).toISOString().slice(0, 10);

/** Tanggal terbit, ditambah tanggal pembaruan bila harinya berbeda. */
export function dates({ publishedAt, updatedAt }) {
  const [first, last] = [localDay(publishedAt), localDay(updatedAt)];
  return last > first ? `${longDate(first)} · Diperbarui ${longDate(last)}` : longDate(first);
}

/** Kelas ukuran judul lebar. Kata yang panjang ikut dihitung supaya tidak terpotong di kolom sempit. */
export function size(title) {
  const word = Math.max(...title.split(/[\s-]+/).map(w => w.length));
  return title.length > 70 || word > 12 ? ' xlong' : title.length > 32 || word > 8 ? ' long' : '';
}
