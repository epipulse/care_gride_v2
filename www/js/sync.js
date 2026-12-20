/* Sync: upload the outbox and download others' changes, when there is a network.
   The app works fully offline; sync is a separate, replaceable step. Adapters:
     none  - this device only (use backups)
     http  - a CareGrid sync server: server/server.js on a laptop, office PC, NAS or cloud VM.
             POST {url}/api/sync  {device, since, changes:[record...]}  ->  {cursor, records:[...]}
     (supabase / firebase adapters: see docs/DATABASE.md; same two calls, push and pull)
   Upload time: staff choose a daily time (default 17:00, after field work, on office Wi-Fi). The app also
   tries when it opens and when the network comes back, if the last upload is older than that time. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.CG = root.CG || {}; root.CG.sync = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  /** Is an upload due? cfg.uploadAt 'HH:MM'; last = ISO time of the last good sync. */
  function due(cfg, last, now) {
    now = now ? new Date(now) : new Date();
    if (!cfg || cfg.mode === 'none' || !cfg.url) return false;
    const [h, m] = String(cfg.uploadAt || '17:00').split(':').map(Number);
    const slot = new Date(now); slot.setHours(h || 0, m || 0, 0, 0);
    if (slot > now) slot.setDate(slot.getDate() - 1); // most recent upload slot
    return !last || new Date(last) < slot;
  }

  async function http(cfg, body) {
    const f = root.fetch;
    const r = await f(cfg.url.replace(/\/$/, '') + '/api/sync', {
      method: 'POST', headers: Object.assign({'Content-Type': 'application/json'}, cfg.token ? {Authorization: 'Bearer ' + cfg.token} : {}),
      body: JSON.stringify(body)
    });
    if (r.status === 401) throw Object.assign(new Error('The sync token is wrong.'), {code: 'auth'});
    if (!r.ok) throw new Error('Sync server answered ' + r.status);
    return r.json();
  }

  /** One sync round. Returns {sent, received}. cfg.only = collections this phone may send (family / shop / department phones); cfg.receive = collections it keeps from what the server sends back (the server already sends only that phone's own records). */
  async function run(store, cfg) {
    if (!cfg || cfg.mode !== 'http' || !cfg.url) throw Object.assign(new Error('Sync is not set up.'), {code: 'off'});
    const pend = await store.pending();
    // Send only the latest version of each record.
    const latest = new Map();
    for (const c of pend) if (!cfg.only || cfg.only.includes(c.record && c.record.col)) latest.set(c.id, c.record);
    const since = (await store.getMeta('cursor')) || 0;
    const res = await http(cfg, Object.assign({device: store.device, since, changes: [...latest.values()]}, Array.isArray(cfg.grids) ? {grids: cfg.grids} : {}));
    await store.markSent(pend.map((c) => c.seq));
    const got = (res.records || []).filter((r) => !cfg.only || (cfg.receive || []).includes(r.col));
    const received = got.length ? await store.merge(got) : 0;
    await store.setMeta('cursor', res.cursor || since);
    await store.setMeta('lastSync', new Date().toISOString());
    return {sent: latest.size, received};
  }
  return {due, run};
});
