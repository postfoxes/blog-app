// GitHub tiruan di memori: cukup untuk Git Data API yang dipakai app Kelola. Dipakai tes Node dan pengecekan di browser.
const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** @param {Map<string, Uint8Array>} files isi awal repo */
export function fakeGitHub(files, { write = true, isPrivate = false, repo = 'postfoxes/blog' } = {}) {
  const blobs = new Map();
  const trees = new Map();
  const commits = new Map();
  const ids = new Map();
  let n = 0;
  const id = () => String(++n).padStart(40, '0');
  // Seperti git: isi yang sama selalu punya id yang sama.
  const blob = bytes => { const key = b64(bytes); if (!ids.has(key)) { ids.set(key, id()); blobs.set(ids.get(key), key); } return ids.get(key); };
  const add = (map, v) => { const k = id(); map.set(k, v); return k; };
  const first = add(trees, new Map([...files].map(([p, b]) => [p, blob(b)])));
  const hub = {
    head: add(commits, { tree: first, parents: [], message: 'awal' }),
    calls: [], beforePatch: null, isPrivate,
    files: () => new Map([...trees.get(commits.get(hub.head).tree)].map(([p, sha]) => [p, raw(blobs.get(sha))])),
    log: () => { const out = []; for (let c = hub.head; c; [c] = commits.get(c).parents) out.push(commits.get(c)); return out; },
    /** Commit dari penulis lain, misalnya Cinescope. */
    push(path, bytes) {
      const tree = new Map(trees.get(commits.get(hub.head).tree)).set(path, blob(bytes));
      hub.head = add(commits, { tree: add(trees, tree), parents: [hub.head], message: 'lain' });
    },
    async fetch(url, { method = 'GET', headers = {}, body } = {}) {
      const path = String(url).replace('https://api.github.com', '');
      hub.calls.push({ method, path, auth: headers.Authorization });
      const json = (status, v) => ({ ok: status < 300, status, json: async () => v });
      const data = body && JSON.parse(body);
      if (headers.Authorization === 'Bearer salah') return json(401, {});
      if (path === '/user') return json(200, { id: 42, login: 'penulis', email: 'asli@example.com' });
      const root = `/repos/${repo}`;
      if (path !== root && !path.startsWith(`${root}/`)) return json(404, {});
      const at = path.slice(root.length);
      if (at === '') return json(200, { private: hub.isPrivate });
      if (method !== 'GET' && !write) return json(403, {});
      if (at === '/git/ref/heads/main') return json(200, { object: { sha: hub.head } });
      if (method === 'GET' && at.startsWith('/git/commits/')) return json(200, { tree: { sha: commits.get(at.slice(13)).tree } });
      if (method === 'GET' && at.startsWith('/git/trees/')) return json(200, { truncated: false, tree: [...trees.get(at.slice(11).split('?')[0])].map(([p, sha]) => ({ path: p, sha, type: 'blob' })) });
      if (method === 'GET' && at.startsWith('/git/blobs/')) return json(200, { content: blobs.get(at.slice(11)).replace(/(.{60})/g, '$1\n') });
      if (at === '/git/blobs') return json(201, { sha: blob(raw(data.content)) });
      if (at === '/git/trees') {
        const tree = new Map(trees.get(data.base_tree));
        for (const e of data.tree) { if (e.sha === null) { if (!tree.delete(e.path)) return json(422, {}); } else tree.set(e.path, e.sha); }
        return json(201, { sha: add(trees, tree) });
      }
      if (at === '/git/commits') return json(201, { sha: add(commits, data) });
      if (method === 'PATCH') {
        const hook = hub.beforePatch;
        hub.beforePatch = null;
        hook?.();
        if (data.force !== false || commits.get(data.sha).parents[0] !== hub.head) return json(422, {});
        hub.head = data.sha;
        return json(200, {});
      }
      return json(404, {});
    },
  };
  return hub;
}
