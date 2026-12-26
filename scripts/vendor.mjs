// Mengambil pustaka editor dari npm, memeriksa checksum-nya, lalu menulis modul siap pakai ke src/kelola/vendor/.
// Dijalankan hanya saat menaikkan versi: node scripts/vendor.mjs
// Browser tidak mengenal impor seperti 'prosemirror-model', jadi impor itu diganti jalan relatif. Isi lain tidak diubah.
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';

const OUT = new URL('../src/kelola/vendor/', import.meta.url);
const PACKAGES = [
  ['orderedmap', '2.1.1', 'TvAWxi0nDe1j/rtMcWcIj94+Ffe6n7zhow33h40SKxmsmozs6dz/e+EajymfoFcHd7sxNn8yHM8839uixMOV6g=='],
  ['prosemirror-commands', '1.7.3', '0qasJJL5b8qa12ofih8FNsEHHGND83CxKHTYqnkyBB0jZXyeoZCnknJW/TjSs9Tv3l5aHWTnCaPeYI8BdpCIJQ=='],
  ['prosemirror-history', '1.5.3', 'eVxyydMxDLDud1kfuLjv6TgNeu0gsjoSSZC88gRlZezUblmfhOjPPBI2Xe26619EwlO/0vdeeyio7DQTXj8GrA=='],
  ['prosemirror-inputrules', '1.7.0', '8osbijqTD9BtFWbtWbrJ47zvwwiC4/+Y993VzCKRYjPw3jK+CixvRlFu7UgT6mExqPnu12WOh+IF9l6921vqhA=='],
  ['prosemirror-keymap', '1.2.3', '4HucRlpiLd1IPQQXNqeo81BGtkY8Ai5smHhKW9jjPKRc2wQIxksg7Hl1tTI2IfT2B/LgX6bfYvXxEpJl7aKYKw=='],
  ['prosemirror-model', '1.26.0', 'nCbqZZj862Szny6XpxDHRObBxENtGAX598t0bOecSJA0HznoeQ3fDRJAWZ2HYzdydexnnYgJBVBk9h9qLPCz1Q=='],
  ['prosemirror-schema-list', '1.6.1', 'QiL/QjgCWr+3Mhukm48E5d3XCC8lVEIanixGkXbWKUyxCUGy4ntVffFapmMwQ4vxhZw+8i7117W2N6FSyqyWfA=='],
  ['prosemirror-state', '1.4.4', '6jiYHH2CIGbCfnxdHbXZ12gySFY/fz/ulZE333G6bPqIZ4F+TXo9ifiR86nAHpWnfoNjOb3o5ESi7J8Uz1jXHw=='],
  ['prosemirror-transform', '1.13.1', '51Zo6e7ZdZw6VQh1TS3HMHgEbUWmEDm8bXsytl8ZEIGy2yffhHHd6ztB6RP43KXMC+jWCXuZFqOJurty2A8eFw=='],
  ['prosemirror-view', '1.45.0', 'QjM9xIIls7k/76hKTsXowdUw+YiJLWhSkcjrDIJw6EQre/8zpF1Ni3iRBRqP56nI0QemZNlAECucdqtmeglQ1A=='],
  ['rope-sequence', '1.3.4', 'UT5EDe2cu2E/6O4igUr5PSFs23nvvukicWHx6GnOPlHAiiYbzNuCRQCuiUdHJQcqKalLKlrYJnjY0ySGsXNQXQ=='],
  ['w3c-keyname', '2.2.8', 'dpojBhNsCNN7T82Tm7k26A6G9ML3NkhDsnw9n/eoxSRlVBB4CEtIQ/KTCLI2Fwf3ataSXRhYFkQi3SlnFwPvPQ=='],
];

/** Berkas biasa di dalam arsip tar. */
function untar(tar) {
  const files = new Map();
  for (let at = 0; at + 512 <= tar.length && tar[at];) {
    const field = (from, to) => tar.toString('utf8', at + from, at + to).replace(/\0.*$/s, '');
    const size = parseInt(field(124, 136), 8);
    if (['0', ''].includes(field(156, 157))) files.set(field(0, 100), tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

const known = new Set(PACKAGES.map(p => p[0]));
const manifest = {};
const licenses = [];
await mkdir(OUT, { recursive: true });
await Promise.all(PACKAGES.map(async ([name, version, sha512]) => {
  const res = await fetch(`https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const tgz = Buffer.from(await res.arrayBuffer());
  if (createHash('sha512').update(tgz).digest('base64') !== sha512) throw new Error(`${name}: checksum tidak cocok`);
  const files = untar(gunzipSync(tgz));
  const pkg = JSON.parse(files.get('package/package.json'));
  const entry = (pkg.exports?.import ?? pkg.module).replace(/^\.\//, '');
  const code = files.get(`package/${entry}`).toString('utf8').replaceAll('\r\n', '\n')
    .replace(/^((?:import|export)\b[^'"]*?\bfrom\s*)(['"])([^'"]+)\2/gm, (all, head, q, dep) => {
      if (!known.has(dep)) throw new Error(`${name}: impor tidak dikenal ${dep}`);
      return `${head}'./${dep}.js'`;
    });
  await writeFile(new URL(`${name}.js`, OUT), code);
  if (name === 'prosemirror-view') await writeFile(new URL('prosemirror.css', OUT), files.get('package/style/prosemirror.css').toString('utf8').replaceAll('\r\n', '\n'));
  manifest[`${name}.js`] = { version, sha256: createHash('sha256').update(code).digest('hex') };
  licenses.push(`${name} ${version}\n\n${files.get('package/LICENSE').toString('utf8').trim()}\n`);
}));
await writeFile(new URL('manifest.json', OUT), `${JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 1)}\n`);
await writeFile(new URL('LICENSE.txt', OUT), licenses.sort().join(`\n${'-'.repeat(60)}\n\n`));
console.log(`Ditulis: ${PACKAGES.length} modul.`);
