// Tes unit hanya memuat sebagian modul; salah ketik di modul browser harus tetap ketahuan di sini.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const files = readdirSync('src', { recursive: true }).filter(f => /\.m?js$/.test(f)).map(f => join('src', f));

test('semua modul di src/ bisa dibaca', () => {
  assert.ok(files.length > 0);
  for (const f of files) {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(f), encoding: 'utf8' });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});

test('semua impor relatif menunjuk ke berkas yang ada', () => {
  for (const f of files) {
    for (const [, spec] of readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^']+)'/g)) {
      assert.ok(existsSync(join(dirname(f), spec)), `${f}: ${spec}`);
    }
  }
});
