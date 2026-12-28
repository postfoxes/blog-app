// Sumber data dari folder. Hanya berkas biasa yang benar-benar berada di dalam folder itu yang dibaca:
// symlink di repo data bisa menunjuk ke berkas lain di mesin yang membuat halaman.
import { readdir, readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';

const TOP = ['blog', 'cinescope', 'sampul'];

export function diskSource(dir) {
  const real = async path => {
    const root = await realpath(dir);
    const full = join(root, ...path.split('/'));
    if (await realpath(full) !== full) throw new Error(`${path}: tautan (symlink) tidak diizinkan`);
    return full;
  };
  const walk = async (path, out) => {
    for (const e of await readdir(await real(path), { withFileTypes: true })) {
      const child = `${path}/${e.name}`;
      if (e.isDirectory()) await walk(child, out);
      else if (e.isFile()) out.push(child);
      else throw new Error(`${child}: tautan (symlink) tidak diizinkan`);
    }
    return out;
  };
  return {
    async list() {
      const names = await readdir(dir);
      const out = [];
      for (const top of TOP) if (names.includes(top)) await walk(top, out);
      return out;
    },
    read: async path => readFile(await real(path)),
  };
}
