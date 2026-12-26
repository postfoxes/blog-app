// Memeriksa satu folder data dan menampilkan hasilnya. Pemakaian: node scripts/check-data.mjs [folder data]
import { diskSource } from '../src/build/disk.mjs';
import { DataError } from '../src/shared/data/check.js';
import { loadData } from '../src/shared/data/load.js';

const dir = process.argv[2] || 'contoh';
try {
  const d = await loadData(diskSource(dir));
  for (const w of d.warnings) console.log(`Peringatan: ${w}`);
  console.log(`DITERIMA: ${d.reviews.length} review, ${d.lists.length} List, ${d.posts.length} tulisan, ${d.media.size} gambar.`);
  const gone = d.hidden.reviews.length + d.hidden.lists.length;
  if (gone) console.log(`Ditarik dari Kelola: ${gone}.`);
} catch (e) {
  const problems = e instanceof DataError ? e.problems : [e.message];
  console.error(`DITOLAK: ${problems.length} masalah`);
  for (const p of problems.slice(0, 50)) console.error(`- ${p}`);
  if (problems.length > 50) console.error(`- dan ${problems.length - 50} lainnya`);
  process.exitCode = 1;
}
