/* CareGrid storage: everything is saved on the device first (works with no network), then synced later.
   - One IndexedDB database. All records are also kept in memory (a field worker's grids are a few thousand records).
   - Every change gets updatedAt, by (who), rev (+1), and goes into the OUTBOX. The outbox is the audit trail
     and the queue the sync layer uploads (js/sync.js). Nothing is ever hard-deleted: deleted = true.
   - In Node tests a memory backend is used. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.CG = root.CG || {}; root.CG.store = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const COLLECTIONS = ['staff', 'grids', 'envs', 'buildings', 'houses', 'families', 'people', 'places', 'facilities', 'events', 'visits', 'tasks', 'decisions', 'responses', 'formdefs', 'govdata', 'links', 'stores', 'stockmoves', 'placetypes', 'animals', 'purchases', 'pantry', 'meals', 'requests', 'reports', 'orders', 'catalog', 'shopinfo', 'shopgrade', 'credit', 'joins', 'reminders', 'rewards', 'config', 'consults', 'messages', 'opd', 'labs', 'facreports', 'nursing', 'otlist', 'faccheck', 'layers'];
  const VER = 1;

  function idbBackend(DB) {
    let dbp;
    const open = () => dbp || (dbp = new Promise((ok, bad) => {
      const r = root.indexedDB.open(DB, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('records')) d.createObjectStore('records', {keyPath: 'id'});
        if (!d.objectStoreNames.contains('outbox')) d.createObjectStore('outbox', {keyPath: 'seq', autoIncrement: true});
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
      };
      r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
    }));
    const tx = async (stores, mode, fn) => {
      const d = await open();
      return new Promise((ok, bad) => { const t = d.transaction(stores, mode); const out = fn(t); t.oncomplete = () => ok(out && typeof IDBRequest !== 'undefined' && out instanceof IDBRequest ? out.result : out); t.onerror = () => bad(t.error); });
    };
    return {
      all: (store) => tx([store], 'readonly', (t) => t.objectStore(store).getAll()),
      put: (rec, change) => tx(['records', 'outbox'], 'readwrite', (t) => { t.objectStore('records').put(rec); if (change) t.objectStore('outbox').add(change); }),
      putMany: (recs) => tx(['records'], 'readwrite', (t) => { const s = t.objectStore('records'); recs.forEach((r) => s.put(r)); }),
      markSent: (seqs, at) => tx(['outbox'], 'readwrite', (t) => { const s = t.objectStore('outbox'); seqs.forEach((q) => { const g = s.get(q); g.onsuccess = () => { if (g.result) { g.result.sentAt = at; s.put(g.result); } }; }); }),
      getMeta: (k) => tx(['meta'], 'readonly', (t) => t.objectStore('meta').get(k)),
      setMeta: (k, v) => tx(['meta'], 'readwrite', (t) => t.objectStore('meta').put(v, k)),
      delMany: (ids) => tx(['records'], 'readwrite', (t) => { const s = t.objectStore('records'); ids.forEach((id) => s.delete(id)); }),
      clear: () => tx(['records', 'outbox', 'meta'], 'readwrite', (t) => { ['records', 'outbox', 'meta'].forEach((s) => t.objectStore(s).clear()); })
    };
  }
  function memoryBackend() {
    const recs = new Map(), outbox = [], meta = new Map();
    let seq = 0;
    return {
      all: async (s) => (s === 'records' ? [...recs.values()] : outbox.slice()),
      put: async (rec, change) => { recs.set(rec.id, JSON.parse(JSON.stringify(rec))); if (change) outbox.push(Object.assign({seq: ++seq}, change)); },
      putMany: async (list) => list.forEach((r) => recs.set(r.id, r)),
      delMany: async (ids) => ids.forEach((id) => recs.delete(id)),
      markSent: async (seqs, at) => outbox.forEach((c) => { if (seqs.includes(c.seq)) c.sentAt = at; }),
      getMeta: async (k) => meta.get(k), setMeta: async (k, v) => { meta.set(k, v); },
      clear: async () => { recs.clear(); outbox.length = 0; meta.clear(); }
    };
  }

  /** Make a store. opts.backend: 'idb' | 'memory'; opts.device: id of this phone; opts.user: () => current staff name. */
  function create(opts) {
    const o = Object.assign({backend: root.indexedDB ? 'idb' : 'memory', user: () => ''}, opts);
    const be = o.backend === 'idb' ? idbBackend(o.name || 'caregrid') : memoryBackend();
    const mem = Object.fromEntries(COLLECTIONS.map((c) => [c, new Map()]));
    const listeners = new Set();
    let device = o.device || '';

    async function load() {
      for (const c of COLLECTIONS) mem[c].clear();
      for (const r of await be.all('records')) if (mem[r.col]) mem[r.col].set(r.id, r);
      device = device || (await be.getMeta('device')) || ('d' + Math.random().toString(36).slice(2, 10));
      await be.setMeta('device', device);
    }
    const now = () => new Date().toISOString();
    const uid = (p) => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

    /** Live (not deleted) records of a collection, optionally filtered. */
    function list(col, filter) {
      const out = [];
      for (const r of mem[col].values()) if (!r.deleted && (!filter || Object.entries(filter).every(([k, v]) => r[k] === v))) out.push(r);
      return out;
    }
    const get = (col, id) => { const r = mem[col] && mem[col].get(id); return r && !r.deleted ? r : null; };

    /** Save (create or update). Returns the saved record. */
    async function save(col, rec) {
      if (!mem[col]) throw new Error('Unknown collection ' + col);
      const old = rec.id ? mem[col].get(rec.id) : null;
      const r = Object.assign({}, old || {}, rec, {
        id: rec.id || uid(col.slice(0, 2)), col, rev: ((old && old.rev) || 0) + 1, updatedAt: now(), by: o.user() || '', device,
        createdAt: (old && old.createdAt) || now()
      });
      mem[col].set(r.id, r);
      const changed = old ? Object.keys(r).filter((k) => !['rev', 'updatedAt', 'by', 'device'].includes(k) && JSON.stringify(r[k]) !== JSON.stringify(old[k])) : ['*'];
      await be.put(r, {col, id: r.id, rev: r.rev, at: r.updatedAt, by: r.by, device, op: old ? 'update' : 'create', fields: changed, record: r});
      listeners.forEach((f) => f(col, r));
      return r;
    }
    const remove = (col, id) => save(col, {id, deleted: true});
    /** Apply records from the server: newer rev (then newer time) wins. Returns how many changed. */
    async function merge(records) {
      const take = [];
      for (const r of records) {
        if (!mem[r.col]) continue;
        const cur = mem[r.col].get(r.id);
        if (!cur || r.rev > cur.rev || (r.rev === cur.rev && r.updatedAt > cur.updatedAt)) { mem[r.col].set(r.id, r); take.push(r); }
      }
      if (take.length) await be.putMany(take);
      return take.length;
    }
    /** Any record by id, whatever its collection. */
    function find(id) { for (const c of COLLECTIONS) { const r = mem[c].get(id); if (r) return r; } return null; }
    /** Drop records from this phone only (not a delete: nothing is sent). For data outside this phone's grids. */
    async function forget(ids) { ids = ids.filter((id) => find(id)); for (const id of ids) { const r = find(id); mem[r.col].delete(id); } if (ids.length) await be.delMany(ids); return ids.length; }
    async function pending() { return (await be.all('outbox')).filter((c) => !c.sentAt); }
    async function outbox() { return be.all('outbox'); }
    /** Everything, for backup and export. */
    function dump() {
      const out = {app: 'caregrid', version: 1, exportedAt: now(), device};
      for (const c of COLLECTIONS) out[c] = [...mem[c].values()];
      return out;
    }
    async function restore(d) {
      if (!d || d.app !== 'caregrid') throw Object.assign(new Error('This is not a CareGrid backup.'), {code: 'bad_backup'});
      const all = COLLECTIONS.flatMap((c) => (d[c] || []).map((r) => Object.assign({}, r, {col: c})));
      return merge(all);
    }
    return {COLLECTIONS, load, list, get, find, forget, save, remove, merge, pending, outbox, dump, restore,
      markSent: (seqs) => be.markSent(seqs, now()), getMeta: be.getMeta, setMeta: be.setMeta, clear: async () => { await be.clear(); await load(); },
      on: (f) => { listeners.add(f); return () => listeners.delete(f); }, get device() { return device; }};
  }
  return {create, COLLECTIONS};
});
