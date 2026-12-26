// Pemakaian: node src/build/cli.mjs [folder data] [folder hasil] [alamat situs]
import { render, writeSite } from './build.mjs';

const [data = 'contoh', out = 'dist', base] = process.argv.slice(2);
try {
  console.log(`Situs dibuat di ${await writeSite(await render(data, base), out)}`);
} catch (e) {
  console.error(`GAGAL membuat situs: ${e.message}`);
  for (const p of (e.problems || []).slice(0, 50)) console.error(`- ${p}`);
  process.exitCode = 1;
}
