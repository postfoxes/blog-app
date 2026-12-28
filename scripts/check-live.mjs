// Memeriksa repo data yang sedang tayang: isinya sah, dan tidak ada commit yang mencampur berkas dua app.
// Hanya membaca data publik, tanpa token. GitHub membatasi pembacaan seperti ini 60 kali per jam.
import { pathToFileURL } from 'node:url';
import { DataError } from '../src/shared/data/check.js';
import { loadData } from '../src/shared/data/load.js';

const REPO = 'postfoxes/blog';
const COMMITS = 10;
const OWNERS = { 'cinescope/': 'Cinescope', 'sampul/': 'Sampul', 'blog/': 'app blog' };
const EMAIL = /@users\.noreply\.github\.com$/;

/** Masalah pada satu commit: berkas milik dua app sekaligus, atau alamat email asli. @returns {string[]} */
export function commitProblems({ sha, commit, files = [] }) {
  const owners = new Set(files.map(f => Object.keys(OWNERS).find(p => f.filename.startsWith(p))).filter(Boolean));
  return [
    owners.size > 1 && `${sha.slice(0, 7)}: satu commit mengubah berkas ${[...owners].map(p => OWNERS[p]).join(' dan ')} sekaligus`,
    owners.size === 1 && !owners.has('blog/') && files.some(f => !f.filename.startsWith([...owners][0])) && `${sha.slice(0, 7)}: ${OWNERS[[...owners][0]]} mengubah berkas di luar foldernya`,
    // Alamatnya sendiri tidak ditampilkan. "GitHub" adalah penulis commit yang dibuat lewat situs GitHub.
    [commit.author, commit.committer].some(a => !EMAIL.test(a.email) && a.email !== 'noreply@github.com') && `${sha.slice(0, 7)}: memuat alamat email asli`,
  ].filter(Boolean);
}

async function get(url, binary) {
  const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`GitHub menjawab ${res.status}. Bila 403 atau 429, coba lagi sejam lagi.`);
  return binary ? new Uint8Array(await res.arrayBuffer()) : res.json();
}

async function main() {
  const api = `https://api.github.com/repos/${REPO}`;
  const list = await get(`${api}/commits?per_page=${COMMITS}`);
  const head = list[0].sha;
  const { tree } = await get(`${api}/git/trees/${head}?recursive=1`);
  const paths = tree.filter(e => e.type === 'blob' && /^(blog|cinescope|sampul)\//.test(e.path)).map(e => e.path);
  const raw = p => `https://raw.githubusercontent.com/${REPO}/${head}/${p.split('/').map(encodeURIComponent).join('/')}`;
  const [commits, data] = await Promise.all([
    Promise.all(list.map(c => get(`${api}/commits/${c.sha}`))),
    loadData({ list: async () => paths, read: p => get(raw(p), true) }),
  ]);
  console.log(`DITERIMA: ${data.reviews.length} review, ${data.lists.length} List, ${data.posts.length} tulisan, ${data.media.size} gambar.`);
  for (const c of [...commits].reverse()) console.log(`${c.commit.author.date}  ${c.commit.message.split('\n')[0]}`);
  const problems = commits.flatMap(commitProblems);
  for (const p of problems) console.error(`- ${p}`);
  console.log(problems.length ? `GAGAL: ${problems.length} masalah.` : `LULUS: ${commits.length} commit terakhir tidak saling menimpa.`);
  if (problems.length) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(e => {
    console.error(e instanceof DataError ? `DITOLAK:\n- ${e.problems.slice(0, 20).join('\n- ')}` : `GAGAL: ${e.message}`);
    process.exitCode = 1;
  });
}
