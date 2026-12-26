// Cadangan draf di repo privat, dan penyamaan draf antar perangkat. Tidak ada draf yang ditimpa: bila dua perangkat
// mengubah draf yang sama, keduanya disimpan.
//
// Isi repo: draf/<id>/draf.json dan gambarnya di folder yang sama; dihapus/<id> menandai draf yang sengaja dihapus.
// Tanda itu membedakan draf yang dihapus dari repo yang kosong atau dibuat ulang, yang tidak boleh menghapus apa pun.
import { DataError } from '../shared/data/check.js';
import { backupJson, parseBackup, sameDraft } from '../shared/data/draft.js';
import { mediaProblem } from '../shared/data/media.js';
import { mediaOf } from '../shared/data/post.js';

const FILE = /^draf\/([0-9A-Za-z-]{1,64})\/draf\.json$/;
const GONE = /^dihapus\/([0-9A-Za-z-]{1,64})$/;
const dirOf = id => `draf/${id}/`;
const fileOf = id => `${dirOf(id)}draf.json`;
const goneOf = id => `dihapus/${id}`;

/**
 * Yang harus dilakukan untuk satu draf.
 * @param {{ rev: number }|undefined} local draf di perangkat ini
 * @param {{ sha: string, rev: number, deleted?: boolean }|undefined} entry keadaan saat terakhir disamakan
 * @param {string|undefined} remote id isi draf di cadangan
 * @param {boolean} gone ada tanda dihapus di cadangan
 * @returns {'none'|'upload'|'download'|'both'|'delete-remote'|'delete-local'|'forget'}
 */
export function decide(local, entry, remote, gone) {
  if (!local) {
    if (!entry?.deleted) return remote ? 'download' : 'none';
    if (!remote) return 'forget';
    // Diubah di perangkat lain setelah terakhir disamakan: perubahan menang atas penghapusan.
    return remote === entry.sha ? 'delete-remote' : 'download';
  }
  const changed = !entry || !!entry.deleted || entry.rev !== local.rev;
  if (!remote) return gone && !changed ? 'delete-local' : 'upload';
  if (remote === entry?.sha) return changed ? 'upload' : 'none';
  return changed ? 'both' : 'download';
}

/** Draf dari cadangan beserta gambarnya, sudah diperiksa. @throws {DataError} */
async function readRemote(state, id) {
  const { draft } = parseBackup(new TextDecoder().decode(await state.read(fileOf(id))));
  if (draft.id !== id) throw new DataError([`${fileOf(id)}: id tidak cocok`]);
  const media = new Map();
  for (const name of mediaOf(draft)) {
    const path = dirOf(id) + name;
    const bytes = state.files.has(path) ? await state.read(path) : null;
    const why = bytes ? await mediaProblem(name, bytes) : 'gambar tidak ada';
    if (why) throw new DataError([`${path}: ${why}`]);
    media.set(name, bytes);
  }
  return { draft, media };
}

/** Berkas yang berubah untuk mencadangkan satu draf. @throws {DataError} */
function uploadChanges(state, draft, media) {
  const json = backupJson(draft);
  parseBackup(json);
  const dir = dirOf(draft.id);
  const names = mediaOf(draft);
  const changes = new Map();
  for (const name of names) {
    if (state.files.has(dir + name)) continue;
    if (!media.has(name)) throw new DataError([`${name}: gambarnya tidak ada di perangkat ini`]);
    changes.set(dir + name, media.get(name));
  }
  for (const path of state.files.keys()) if (path.startsWith(dir) && path !== fileOf(draft.id) && !names.includes(path.slice(dir.length))) changes.set(path, null);
  changes.set(fileOf(draft.id), json);
  if (state.files.has(goneOf(draft.id))) changes.set(goneOf(draft.id), null);
  return changes;
}

/**
 * Menyamakan draf di perangkat ini dengan cadangan.
 * @param {{ client: object, who: object }} env client untuk repo cadangan
 * @param {{ read: () => Promise<{ drafts: object[], entries: object[] }>, media: (names: string[]) => Promise<Map<string, Uint8Array>>, apply: (steps: object[]) => Promise<object[]> }} store
 * @param {{ held?: () => string|null, newId?: () => string }} [options] `held`: draf yang sedang dibuka di editor; hanya boleh dikirim
 * @returns {Promise<{ sent: number, received: number, removed: number, copied: string[], problems: string[] }>}
 */
export async function syncDrafts({ client, who }, store, { held = () => null, newId = () => crypto.randomUUID() } = {}) {
  let todo;
  await client.commit(who, 'Cadangkan draf', async state => {
    // Dihitung ulang dari awal bila cadangan berubah di tengah jalan.
    todo = { state, steps: [], uploads: [], sent: 0, problems: [] };
    const { drafts, entries } = await store.read();
    const locals = new Map(drafts.map(d => [d.id, d]));
    const known = new Map(entries.map(e => [e.id, e]));
    const remotes = new Map([...state.files].flatMap(([path, sha]) => { const m = path.match(FILE); return m ? [[m[1], sha]] : []; }));
    const gone = new Set([...state.files.keys()].flatMap(path => path.match(GONE)?.[1] ?? []));
    const changes = new Map();
    for (const id of new Set([...locals.keys(), ...known.keys(), ...remotes.keys()])) {
      const local = locals.get(id);
      const remote = remotes.get(id);
      const what = decide(local, known.get(id), remote, gone.has(id));
      if (what === 'none' || (held() === id && what !== 'upload')) continue;
      const expect = local?.rev ?? 0;
      try {
        if (what === 'forget') todo.steps.push({ type: 'forget', id, expect });
        else if (what === 'delete-local') todo.steps.push({ type: 'delete', id, expect });
        else if (what === 'delete-remote') {
          for (const path of state.files.keys()) if (path.startsWith(dirOf(id))) changes.set(path, null);
          changes.set(goneOf(id), 'dihapus\n');
          todo.steps.push({ type: 'forget', id, expect });
          todo.sent++;
        } else if (what === 'upload') {
          for (const [path, content] of uploadChanges(state, local, await store.media(mediaOf(local)))) changes.set(path, content);
          todo.uploads.push({ id, rev: local.rev });
          todo.sent++;
        } else {
          const got = await readRemote(state, id);
          if (what === 'both' && sameDraft(local, got.draft)) todo.steps.push({ type: 'link', id, sha: remote, rev: local.rev });
          else todo.steps.push({ type: 'put', id, sha: remote, expect, ...got, copyId: what === 'both' ? newId() : null });
        }
      } catch (e) {
        // Satu draf yang rusak tidak menghalangi draf lain, dan tidak ditimpa.
        if (!(e instanceof DataError)) throw e;
        todo.problems.push(`${local?.title.trim() || 'Tanpa judul'}: ${e.problems[0]}`);
      }
    }
    return changes;
  });
  const { state, steps, uploads, sent, problems } = todo;
  const links = uploads.map(({ id, rev }) => ({ type: 'link', id, sha: state.written.get(fileOf(id)), rev }));
  const done = await store.apply([...links, ...steps].filter(s => s.type === 'link' || held() !== s.id));
  const count = type => done.filter(s => s.type === type).length;
  return { sent, received: count('put'), removed: count('delete'), copied: done.filter(s => s.copyId).map(s => s.draft.title.trim() || 'Tanpa judul'), problems };
}
