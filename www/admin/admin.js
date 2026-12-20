/* CareGrid NAS admin page: health of the server, phones (one token each), join requests, local AI, backups, logs.
   Talks only to /api/admin/* on this server with the admin token. */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const AG = {health: 'Health team', municipal: 'Municipal / panchayat sanitation', vet: 'Veterinary department', water: 'Water supply'};
  let token = sessionStorage.getItem('cg_admin') || '', tab = 'status';
  const toast = (m) => { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500); };
  async function api(p, opt) {
    const r = await fetch('/api/admin' + p, Object.assign({}, opt, {headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + token}}));
    if (r.status === 401) { sessionStorage.removeItem('cg_admin'); token = ''; show(); throw new Error('Wrong admin token'); }
    if (/gzip/.test(r.headers.get('Content-Type') || '')) return r.blob();
    const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j;
  }
  const post = (p, b) => api(p, {method: 'POST', body: JSON.stringify(b || {})});
  async function download(p, name) { const b = await api(p); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  const when = (t) => (t ? new Date(t).toLocaleString() : 'never');

  function show() {
    $('#login').hidden = !!token; $('#app').hidden = !token; $('#out').hidden = !token;
    if (token) draw();
  }
  $('#go').addEventListener('click', async () => {
    token = $('#tok').value.trim();
    try { await api('/status'); sessionStorage.setItem('cg_admin', token); $('#err').textContent = ''; show(); } catch (e) { $('#err').textContent = e.message; }
  });
  $('#tok').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#go').click(); });
  $('#out').addEventListener('click', () => { sessionStorage.removeItem('cg_admin'); token = ''; show(); });
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; draw(); }));

  async function draw() {
    $$('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
    const P = $('#pane');
    try { P.innerHTML = '<p class="sub">Loading…</p>'; P.innerHTML = await ({status, phones, joins, env, ai, backup, logs}[tab])(); bind(tab); } catch (e) { P.innerHTML = `<div class="card"><p class="pill red">${esc(e.message)}</p></div>`; }
  }

  async function status() {
    const s = await api('/status');
    const low = s.disk && s.disk.freeGB < 5;
    return `<div class="card"><h2>Server</h2><div class="stats">
      <div class="stat"><b>${s.sync ? 'ON' : 'OFF'}</b><span>sync (SYNC_TOKEN)</span></div><div class="stat"><b>${s.records}</b><span>records</span></div>
      <div class="stat"><b>${s.dataMB} MB</b><span>data folder</span></div><div class="stat${low ? ' warn' : ''}"><b>${s.disk ? s.disk.freeGB + ' GB' : '?'}</b><span>free disk${s.disk ? ' of ' + s.disk.totalGB + ' GB' : ''}</span></div>
      <div class="stat"><b>${s.uptimeH} h</b><span>running since ${esc(when(s.started))}</span></div><div class="stat"><b>${s.memoryMB} MB</b><span>memory · Node ${esc(s.node)} · v${esc(s.version)}</span></div>
      <div class="stat"><b>${s.devices.total}</b><span>phones with own token (${s.devices.family} family, ${s.devices.shop} shop, ${s.devices.agency} department, ${s.devices.clinic || 0} doctor / ANM)</span></div>
      <div class="stat${s.joinsPending ? ' warn' : ''}"><b>${s.joinsPending}</b><span>join requests waiting</span></div>
      <div class="stat${s.aiTodo ? ' warn' : ''}"><b>${s.aiTodo}</b><span>photos waiting for the AI</span></div>
      <div class="stat"><b>${s.snapshots.length}</b><span>snapshots (latest ${esc(s.snapshots[0] ? s.snapshots[0].name.slice(8, 24) : 'none')})</span></div></div>
      ${low ? '<p class="pill red">Less than 5 GB free: clear space on the NAS.</p>' : ''}${s.limitedTokens ? `<p class="sub">${s.limitedTokens} old shared shop/family token(s) still set (LIMITED_TOKENS). Move those phones to their own tokens, then remove them.</p>` : ''}</div>
      <div class="card"><h2>Records by kind</h2><p class="sub">${Object.entries(s.byCollection).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(k)} <b>${n}</b>`).join(' · ') || 'none yet'}</p></div>`;
  }

  async function phones() {
    const {devices} = await api('/devices');
    return `<div class="card"><h2>Add a phone</h2><p class="sub">Team phones (staff, volunteers) use the team token. Families, shops and departments each get their own token: if a phone is lost, revoke just that one. They can also ask to join from the app; a volunteer approves.</p>
      <div class="row"><select id="dmode"><option value="family">Family</option><option value="shop">Shop</option><option value="agency">Department</option><option value="clinic">Doctor / ANM (facility)</option><option value="team">Field staff (own grids only)</option></select>
      <input id="dname" placeholder="Name (who has this phone)" class="grow"><input id="dcode" placeholder="Family card (CG:F:…), shop (CG:L:…), facility code, or grid codes (NU-G01, NU-G02)" class="grow">
      <select id="dag" hidden>${Object.entries(AG).filter(([k]) => k !== 'health').map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select><button class="btn" id="dadd" type="button">Make token</button></div><div id="dnew"></div></div>
      <div class="card"><h2>Phones (${devices.filter((d) => !d.revoked).length} active)</h2><table><tr><th>Name</th><th>Use</th><th>Last sync</th><th></th></tr>
      ${devices.slice().reverse().map((d) => `<tr><td>${esc(d.name)}<br><small class="sub">${esc(d.id)} · made ${esc(when(d.created))}</small></td><td>${esc(d.mode)}${d.agency ? ' · ' + esc(AG[d.agency]) : ''}${d.familyId ? '<br><small>family …' + esc(d.familyId.slice(-6)) + '</small>' : ''}${d.shopId ? '<br><small>shop …' + esc(d.shopId.slice(-6)) + '</small>' : ''}${d.facilityId ? '<br><small>facility …' + esc(d.facilityId.slice(-6)) + '</small>' : ''}${d.mode === 'team' ? '<br><small>grids ' + esc((d.grids || ['all']).join(', ')) + '</small>' : ''}</td><td>${esc(when(d.lastSeen))}<br><small>${d.syncs} syncs</small></td><td>${d.revoked ? '<span class="pill red">revoked</span>' : `<button class="btn small danger" data-revoke="${d.id}">Revoke</button>`}</td></tr>`).join('') || '<tr><td colspan="4" class="sub">None yet.</td></tr>'}</table></div>`;
  }
  async function joins() {
    const {joins: js} = await api('/joins');
    const pend = js.filter((j) => j.status === 'pending');
    const row = (j) => `<div class="item"><span class="grow"><b>${esc(j.mode === 'shop' ? '🏪 ' + (j.shop && j.shop.name) : j.mode === 'agency' ? '🏛 ' + (AG[j.agency] || '') : j.mode === 'clinic' ? '🩺 ' + (j.facilityName || 'Facility') : '🏠 Family')} · ${esc(j.name)} · ${esc(j.phone)}</b>
      <small>${esc(j.requestedOn)}${j.familyId ? ' · card …' + esc(j.familyId.slice(-6)) : ''}${j.post ? ' · ' + esc(j.post) : ''}${j.shop ? ' · ' + esc([j.shop.owner, j.shop.landmark, j.shop.upi, j.shop.fssai && 'FSSAI ' + j.shop.fssai].filter(Boolean).join(' · ')) : ''}${j.note ? ' · ' + esc(j.note) : ''}</small>
      <small>${j.status === 'pending' ? 'Waiting' : esc(j.status) + (j.issued ? ' · token issued' : '') + (j.reason ? ' · ' + esc(j.reason) : '')}</small></span>
      ${j.status === 'pending' ? `<span class="end">${!['shop', 'clinic'].includes(j.mode) ? `<button class="btn small" data-join="${j.id}" data-st="approved">Approve</button> ` : '<small class="sub">Volunteer checks the shop in the app</small> '}<button class="btn small ghost" data-join="${j.id}" data-st="rejected">Reject</button></span>` : ''}</div>`;
    return `<div class="card"><h2>Waiting (${pend.length})</h2><p class="sub">Families: the local volunteer usually approves in the app (they know the family). Departments: approve here after checking with the department. Shops: a volunteer visits, checks the shop and approves in the app.</p><div class="list">${pend.map(row).join('') || '<p class="sub">Nothing waiting.</p>'}</div></div>
      <div class="card"><h2>Earlier</h2><div class="list">${js.filter((j) => j.status !== 'pending').slice(0, 40).map(row).join('') || '<p class="sub">None.</p>'}</div></div>`;
  }
  async function env() {
    const [{staff}, e] = await Promise.all([api('/staff'), api('/env')]), s = e.settings, today = new Date().toISOString().slice(0, 10);
    const ok = (x) => x.envEntry && (!x.envUntil || today <= x.envUntil);
    const asked = staff.filter((x) => x.envRequest && x.envRequest.on && !ok(x));
    const row = (x) => `<tr><td><b>${esc(x.name)}</b><br><small class="sub">${esc(x.role || '')}</small></td>
      <td>${ok(x) ? '<span class="pill ok">allowed</span>' + (x.envUntil ? ' until ' + esc(x.envUntil) : '') + (x.envNote ? '<br><small class="sub">' + esc(x.envNote) + '</small>' : '') : x.envRequest && x.envRequest.on ? '<span class="pill warn">asked ' + esc(x.envRequest.on) + '</span><br><small class="sub">' + esc(x.envRequest.note || '') + '</small>' : '<small class="sub">not allowed</small>'}</td>
      <td>${ok(x) ? `<button class="btn small ghost" data-envoff="${esc(x.id)}">Remove</button>` : `<input type="date" data-until="${esc(x.id)}" title="Until (optional)"> <button class="btn small" data-envon="${esc(x.id)}">Allow</button>`}</td></tr>`;
    return `<div class="card"><h2>Who may enter environmental measurements</h2>
      <p class="sub">Noise, PM2.5 / PM10 and heat readings are entered only by the environment team, or by a volunteer or field staff member you allow when they ask. Give an end date for a volunteer helping for one round. Phones cannot give themselves this permission.</p>
      ${asked.length ? `<p class="pill warn">${asked.length} request(s) waiting</p>` : ''}
      <table><tr><th>Person</th><th>Status</th><th></th></tr>${staff.sort((a, b) => (b.envRequest ? 1 : 0) - (a.envRequest ? 1 : 0) || String(a.name).localeCompare(b.name)).map(row).join('') || '<tr><td colspan="3" class="sub">No staff records on the server yet: they arrive with the first team sync.</td></tr>'}</table></div>
      <div class="card"><h2>Public data feeds</h2><p class="sub">Readings from these sources are added to every grid that has a centre, marked as model or station values (not field measurements). Only this page can turn them on.</p>
      <label class="opt"><input type="checkbox" id="eom" ${s.openmeteo ? 'checked' : ''}> <span><b>Open-Meteo</b>: temperature, humidity (heat index), PM2.5, PM10 for each grid centre. Free, no key; modelled values.</span></label>
      <h3>CPCB stations (data.gov.in)</h3><p class="sub">Register free on data.gov.in, copy your API key and paste it here. The key stays on this server only. Then list stations for your city and pick the nearest.</p>
      <div class="row"><label class="grow">API key ${s.cpcbKeySet ? '<small class="sub">(saved; type a new one to change)</small>' : ''}<input id="ekey" type="password" autocomplete="off" placeholder="${s.cpcbKeySet ? '••••••••' : 'data.gov.in API key'}"></label><label class="grow">City<input id="ecity" value="${esc(s.cpcbCity)}" placeholder="e.g. Vijayawada"></label></div>
      <div class="row"><label class="grow">Station<input id="estation" value="${esc(s.cpcbStation)}" list="estations" placeholder="List stations, then choose"></label><datalist id="estations"></datalist><button class="btn small ghost" id="elist" type="button">List stations</button></div>
      <div class="row"><label class="opt"><input type="checkbox" id="eauto" ${s.auto ? 'checked' : ''}> Fetch every day at</label><input id="ehour" type="number" min="0" max="23" value="${s.hour}" style="width:5em"><span class="sub">:00</span></div>
      <div class="row"><button class="btn" id="esave" type="button">Save</button><button class="btn ghost" id="erun" type="button" ${e.running ? 'disabled' : ''}>Fetch now</button></div>
      <p class="sub">Last fetch: ${e.last ? esc(when(e.last.at)) + ` · ${e.last.openmeteo} Open-Meteo, ${e.last.cpcb} CPCB reading(s)` + (e.last.errors.length ? '<br><span class="pill red">' + esc(e.last.errors.slice(0, 3).join(' · ')) + '</span>' : '') : 'never'}</p>
      <p class="sub">Later: OpenAQ (needs a key) and the environment team's drone survey uploads.</p></div>`;
  }
  async function ai() {
    const a = await api('/ai'), s = a.settings;
    return `<div class="card"><h2>Local AI (Ollama)</h2>
      <p class="sub">The AI looks at meal photos (food groups), photos of bills and bought food (items and prices) and families' problem photos (what is in them), and only suggests: people decide. Photos never leave your network.
      Run Ollama on a PC or laptop with 16 GB RAM (a GPU makes it fast); most NAS boxes are too slow for vision models.</p>
      <div class="stats"><div class="stat${a.reachable ? '' : ' warn'}"><b>${a.reachable ? 'Reachable' : 'Not reachable'}</b><span>${esc(s.url)}${a.error ? ' · ' + esc(a.error) : ''}</span></div>
      <div class="stat"><b>${esc(s.model)}</b><span>${a.reachable ? ((a.models || []).some((m) => m.name === s.model || m.name === s.model + ':latest') ? 'downloaded' : 'NOT downloaded yet') : ''}</span></div>
      <div class="stat"><b>${a.running ? 'Running…' : a.last ? esc(when(a.last.at)) : 'never'}</b><span>last run${a.last ? ` · ${a.last.meals || 0} meals, ${a.last.reports || 0} reports, ${a.last.purchases || 0} bills${a.last.stopped ? ' · stopped: ' + esc(a.last.stopped) : ''}` : ''}</span></div>
      ${a.pull ? `<div class="stat"><b>${esc(a.pull.state)}</b><span>download of ${esc(a.pull.model)}${a.pull.error ? ': ' + esc(a.pull.error) : ''}</span></div>` : ''}</div>
      ${a.reachable && a.models ? `<p class="sub">Models on that machine: ${esc(a.models.map((m) => m.name + ' (' + m.sizeGB + ' GB)').join(', ') || 'none')}</p>` : ''}
      <div class="row"><label class="grow">Ollama address<input id="aurl" value="${esc(s.url)}" placeholder="http://192.168.1.20:11434"></label><label class="grow">Vision model<input id="amodel" value="${esc(s.model)}" list="models"></label>
      <datalist id="models"><option value="qwen2.5vl:7b"><option value="gemma3:12b"><option value="gemma3:4b"><option value="llava:7b"></datalist></div>
      <div class="row"><label class="opt"><input type="checkbox" id="aauto" ${s.auto ? 'checked' : ''}> Run every night at</label><input id="ahour" type="number" min="0" max="23" value="${s.hour}" style="width:5em"><span class="sub">:00</span></div>
      <div class="row"><button class="btn" id="asave" type="button">Save</button><button class="btn ghost" id="arun" type="button" ${a.running ? 'disabled' : ''}>Run now</button><button class="btn ghost" id="apull" type="button">Download the model</button><button class="btn ghost" id="aref" type="button">Refresh</button></div>
      <p class="sub">On the Ollama PC, let the NAS reach it: set OLLAMA_HOST=0.0.0.0 and allow port 11434 in the firewall for your local network only. qwen2.5vl:7b needs about 6 GB of download and 8-16 GB RAM.</p></div>`;
  }
  async function backup() {
    const s = await api('/status');
    return `<div class="card"><h2>Backups</h2><p class="sub">The server saves a compressed copy of all records every day and keeps ${s.snapshots.length ? 'the last ' + s.snapshots.length : 'up to 30'}. Also turn on the NAS's own snapshots, and copy a backup off the NAS every week (USB disk or another place).</p>
      <div class="row"><button class="btn" id="snap" type="button">Make a snapshot now</button><button class="btn ghost" id="exp" type="button">Download everything now</button></div>
      <table><tr><th>Snapshot</th><th>Size</th><th></th></tr>${s.snapshots.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.kB} kB</td><td><button class="btn small ghost" data-dl="${esc(x.name)}">Download</button></td></tr>`).join('') || '<tr><td colspan="3" class="sub">None yet.</td></tr>'}</table>
      <p class="sub">To restore: stop the server, put the unzipped file in place of data/records.jsonl, start again. Phones then send anything newer that they still hold.</p></div>`;
  }
  async function logs() { const {lines} = await api('/logs'); return `<div class="card"><div class="row sb"><h2>Logs</h2><button class="btn small ghost" id="lref" type="button">Refresh</button></div><pre>${esc(lines.join('\n')) || 'Nothing yet.'}</pre></div>`; }

  function bind(t) {
    const on = (id, fn) => { const e = $('#' + id); if (e) e.addEventListener('click', async () => { try { await fn(); } catch (err) { toast(err.message); } }); };
    if (t === 'phones') {
      const m = () => { $('#dag').hidden = $('#dmode').value !== 'agency'; $('#dcode').hidden = $('#dmode').value === 'agency'; };
      $('#dmode').addEventListener('change', m); m();
      on('dadd', async () => {
        const mode = $('#dmode').value, code = $('#dcode').value.trim();
        const r = await post('/devices', {mode, name: $('#dname').value.trim(), familyId: mode === 'family' ? code : null, shopId: mode === 'shop' ? code : null, agency: mode === 'agency' ? $('#dag').value : null, facilityId: mode === 'clinic' ? code : null, grids: mode === 'team' ? code : null});
        const msg = `<p class="pill ok">Token made. Enter it on the phone now (Settings → Sync → token, with this server's address). It is not shown again.</p><p><code>${esc(r.token)}</code></p>`;
        await draw(); $('#dnew').innerHTML = msg;
      });
      $$('[data-revoke]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('Revoke this phone? It will no longer sync.')) return; await post('/devices/' + b.dataset.revoke + '/revoke'); toast('Revoked.'); draw(); }));
    }
    if (t === 'joins') $$('[data-join]').forEach((b) => b.addEventListener('click', async () => {
      const reason = b.dataset.st === 'rejected' ? prompt('Reason (shown on their phone)', 'Could not confirm') : '';
      if (reason === null) return;
      try { await post('/joins/' + b.dataset.join, {status: b.dataset.st, reason}); toast(b.dataset.st === 'approved' ? 'Approved: the phone collects its token next time it checks.' : 'Rejected.'); draw(); } catch (e) { toast(e.message); }
    }));
    if (t === 'env') {
      $$('[data-envon]').forEach((b) => b.addEventListener('click', async () => { const until = ($('[data-until="' + b.dataset.envon + '"]') || {}).value || null; const note = prompt('Note (instrument, points, why)', '') || ''; try { await post('/staff/' + b.dataset.envon + '/env', {allow: true, until, note}); toast('Allowed. The phone gets it at its next sync.'); draw(); } catch (e) { toast(e.message); } }));
      $$('[data-envoff]').forEach((b) => b.addEventListener('click', async () => { try { await post('/staff/' + b.dataset.envoff + '/env', {allow: false}); toast('Removed.'); draw(); } catch (e) { toast(e.message); } }));
      const settingsNow = () => Object.assign({openmeteo: $('#eom').checked, cpcbCity: $('#ecity').value, cpcbStation: $('#estation').value, auto: $('#eauto').checked, hour: +$('#ehour').value}, $('#ekey').value.trim() ? {cpcbKey: $('#ekey').value.trim()} : {});
      on('esave', async () => { await post('/env', settingsNow()); toast('Saved.'); draw(); });
      on('elist', async () => { await post('/env', settingsNow()); const r = await api('/env/stations'); $('#estations').innerHTML = r.stations.map((x) => `<option value="${esc(x)}">`).join(''); toast(r.stations.length + ' station(s): choose one in the Station box.'); });
      on('erun', async () => { await post('/env', settingsNow()); await post('/env/run'); toast('Fetching. See Logs.'); setTimeout(draw, 4000); });
    }
    if (t === 'ai') {
      on('asave', async () => { await post('/ai', {url: $('#aurl').value.trim(), model: $('#amodel').value.trim(), auto: $('#aauto').checked, hour: +$('#ahour').value}); toast('Saved.'); draw(); });
      on('arun', async () => { await post('/ai/run'); toast('Started. See Logs.'); setTimeout(draw, 1500); });
      on('apull', async () => { await post('/ai', {url: $('#aurl').value.trim(), model: $('#amodel').value.trim()}); await post('/ai/pull', {model: $('#amodel').value.trim()}); toast('Download started on the Ollama machine. This can take a while.'); draw(); });
      on('aref', draw);
    }
    if (t === 'backup') {
      on('snap', async () => { await post('/snapshot'); toast('Snapshot saved.'); draw(); });
      on('exp', () => download('/export', 'caregrid-' + new Date().toISOString().slice(0, 10) + '.jsonl.gz'));
      $$('[data-dl]').forEach((b) => b.addEventListener('click', () => download('/snapshots/' + b.dataset.dl, b.dataset.dl).catch((e) => toast(e.message))));
    }
    if (t === 'logs') on('lref', draw);
  }
  show();
})();
