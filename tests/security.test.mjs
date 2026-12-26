import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFile, checkRepo } from '../scripts/check-security.mjs';

test('repo ini bersih', async () => assert.deepEqual(await checkRepo(), []));

// Potongan disambung supaya berkas tes ini sendiri tidak terbaca sebagai token.
const token = ['github', 'pat', 'A'.repeat(30)].join('_');
const CASES = {
  innerHTML: ['src/kelola/a.js', 'x.innerHTML = y;'],
  'kunci Cinescope': ['src/kelola/storage.js', "localStorage.getItem('cs.githubToken')"],
  'mengosongkan penyimpanan': ['src/kelola/storage.js', 'localStorage.clear()'],
  'mendaftar database': ['src/kelola/storage.js', 'indexedDB.databases()'],
  'penyimpanan di luar storage.js': ['src/kelola/a.js', "indexedDB.open('blogkelola')"],
  'modul dari situs lain': ['src/kelola/a.js', "import x from 'https://cdn.example/x.js';"],
  'skrip dari situs lain': ['src/kelola/index.html', '<script src="https://cdn.example/x.js"></script>'],
  'huruf dari situs lain': ['src/public/style.css', 'src: url("https://fonts.example/a.woff2")'],
  'token di dokumen': ['docs/a.md', `token: ${token}`],
  'skrip di halaman publik': ['dist/index.html', `<meta http-equiv="Content-Security-Policy" content="default-src 'none';"><script src="a.js"></script>`],
  'halaman publik tanpa CSP': ['dist/r/a/index.html', '<p>a</p>'],
};
for (const [name, [file, content]] of Object.entries(CASES)) {
  test(`ditolak: ${name}`, () => assert.equal(checkFile(file, content).length, 1));
}

test('laporan token tidak memuat tokennya', () => {
  const [found] = checkFile('.env', `T=${token}`);
  assert.ok(found && !found.includes(token));
});

test('penyimpanan sendiri di storage.js boleh', () => {
  assert.deepEqual(checkFile('src/kelola/storage.js', "indexedDB.open('blogkelola'); localStorage.getItem('bk.repo');"), []);
});
