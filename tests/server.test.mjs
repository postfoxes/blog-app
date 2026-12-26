import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from '../src/build/build.mjs';
import { siteServer } from '../scripts/dev-server.mjs';

test('server lokal menyajikan situs di /blog/', async t => {
  const server = siteServer(await render('contoh'));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = path => fetch(`http://127.0.0.1:${server.address().port}${path}`, { redirect: 'manual' });

  for (const [path, type] of [['/blog/', 'text/html'], ['/blog/kelola/', 'text/html'], ['/blog/kelola/main.js', 'text/javascript'], ['/blog/style.css', 'text/css'], ['/blog/fonts/archivo-latin-var.woff2', 'font/woff2']]) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    assert.ok(r.headers.get('content-type').startsWith(type), path);
  }
  assert.equal((await get('/')).headers.get('location'), '/blog/');
  assert.equal((await get('/blog/kelola')).headers.get('location'), '/blog/kelola/');
  for (const path of ['/lain', '/blog/tidak-ada', '/blog/..%2fpackage.json', '/blog/%']) assert.equal((await get(path)).status, 404, path);
});
