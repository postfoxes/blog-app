// Pemakaian: node src/build/cli.mjs [folder data] [folder hasil] [alamat situs]
import { buildInfo, render, writeSite } from './build.mjs';

const [data = 'contoh', out = 'dist', base] = process.argv.slice(2);
try {
  const files = await render(data, base);
  files.set('build.json', buildInfo(process.env.BLOG_COMMIT, process.env.BLOG_APP_COMMIT));
  console.log(`Situs dibuat di ${await writeSite(files, out)}`);
} catch (e) {
  console.error(`GAGAL membuat situs: ${e.message}`);
  for (const p of (e.problems || []).slice(0, 50)) console.error(`- ${p}`);
  process.exitCode = 1;
}
