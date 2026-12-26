// Layar Koneksi: token GitHub dan TMDB. Token yang sudah dipasang tidak pernah ditampilkan lagi.
import { github, isToken, REPO } from './github.js';
import { getGitHub, getTmdb, setGitHub, setTmdb } from './storage.js';
import { bar, button, confirmSheet, h } from './dom.js';
import { tell } from './session.js';
import { checkTmdb, isTmdbToken } from './titles.js';

const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

/** Isian token. `save(token)` memeriksa lalu menyimpannya, atau melempar galat. */
function tokenForm(label, save) {
  const input = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': label, placeholder: label });
  const wrong = h('p.wrong', { role: 'alert' });
  const go = h('button.btn.pri', { type: 'submit' }, 'Hubungkan');
  return h('form', { async onsubmit(e) {
    e.preventDefault();
    wrong.textContent = '';
    go.disabled = true;
    go.textContent = 'Memeriksa…';
    try { await save(input.value.trim()); } catch (x) { wrong.textContent = x.message; }
    go.disabled = false;
    go.textContent = 'Hubungkan';
  } }, input, wrong, go);
}

export async function connectScreen(app) {
  const gitHub = h('section.card');
  const tmdb = h('section.card');

  function drawGitHub() {
    const saved = getGitHub();
    gitHub.replaceChildren(h('h2', null, 'GitHub'), ...(saved ? [
      h('p', null, 'Terhubung ke ', h('b', null, REPO), ` sebagai ${saved.login}. Token hanya disimpan di perangkat ini dan tidak ikut dalam ekspor draf.`),
      h('div.act', null, button('Putuskan', async () => {
        if (!await confirmSheet('Putuskan GitHub?', 'Token dihapus dari perangkat ini. Draf dan isi blog tidak berubah. Untuk mencabut tokennya, hapus juga di pengaturan GitHub.', 'Putuskan')) return;
        setGitHub(null);
        drawGitHub();
      })),
    ] : [
      h('p', null, 'Diperlukan untuk menerbitkan, mengubah, dan menarik tulisan. Buat ', out('https://github.com/settings/personal-access-tokens/new', 'token fine-grained'), ' dengan pengaturan ini:'),
      h('ul', null,
        h('li', null, 'Expiration: 90 hari atau kurang'),
        h('li', null, 'Repository access: Only select repositories, lalu pilih ', h('b', null, REPO), ' saja'),
        h('li', null, 'Permissions: Contents, Read and write')),
      tokenForm('Token GitHub', async token => {
        if (!isToken(token)) throw new Error('Token harus diawali github_pat_. Token classic (ghp_) ditolak karena berlaku untuk semua repo.');
        let who;
        try { who = await github(token).check(); } catch (e) { throw new Error(tell(e)); }
        setGitHub({ token, ...who });
        drawGitHub();
      }),
    ]));
  }

  function drawTmdb() {
    tmdb.replaceChildren(h('h2', null, 'TMDB (opsional)'), ...(getTmdb() ? [
      h('p', null, 'Pencarian film dan series aktif. Token hanya disimpan di perangkat ini.'),
      h('div.act', null, button('Putuskan', () => { setTmdb(null); drawTmdb(); })),
    ] : [
      h('p', null, 'Untuk mencari film dan series. Anime bisa dicari tanpa ini. Salin ', h('b', null, 'API Read Access Token'), ' dari ', out('https://www.themoviedb.org/settings/api', 'pengaturan API TMDB'), '.'),
      tokenForm('Token TMDB', async token => {
        if (!isTmdbToken(token)) throw new Error('Itu bukan API Read Access Token. Pilih teks yang panjang dan diawali eyJ, bukan API Key.');
        await checkTmdb(token);
        setTmdb(token);
        drawTmdb();
      }),
    ]), h('p.small', null, 'This product uses the TMDB API but is not endorsed or certified by TMDB.'));
  }

  drawGitHub();
  drawTmdb();
  app.replaceChildren(h('div', null, bar('koneksi'), h('main.w.acol', null, h('h1.wide', null, 'Koneksi'), gitHub, tmdb)));
  document.title = 'Koneksi · Kelola blog';
  return () => true;
}
