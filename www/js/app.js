/* CareGrid screens. Plain JS, no framework (Dawai Dost pattern): hash routes, one render function per screen.
   Data rules live in the tested modules (core, forms, surveillance, planner); this file only shows and saves.
   Routes:
     #/                       home: my grids
     #/grid/ID/TAB            plan | alerts | map | houses | places | env | about
     #/house/ID  #/person/ID  #/place/ID
     #/new/house?grid=ID  #/new/place?grid=ID&type=T  #/new/person?family=ID  #/new/case?person=ID
     #/edit/KIND/ID           grid | house | family | person | place | facility | staff | env
     #/facilities  #/staff  #/settings */
(async function () {
  'use strict';
  const {core: C, questions: Q, forms: F, vaccines: V, growth: G, surveillance: SV, planner: PL, exporter: EX, backup: BK, store: ST, sync: SY, platform: PF, demo: DEMO, geoimport: GI, assess: AS, govdata: GD, vector: VE} = window.CG;
  const FORM_VERSION = 'cg-2026.12.1';

  /* ---------- settings (this phone only) ---------- */
  const SKEY = 'cg-settings';
  const settings = Object.assign({staffId: '', training: false, sync: {mode: 'none', url: '', token: '', uploadAt: '17:00'}}, JSON.parse(localStorage.getItem(SKEY) || '{}'));
  const saveSettings = () => localStorage.setItem(SKEY, JSON.stringify(settings));
  const S = ST.create({backend: window.indexedDB ? 'idb' : 'memory', name: settings.training ? 'caregrid-training' : 'caregrid', user: () => (me() || {}).name || ''});
  await S.load();
  PF.persist();
  const me = () => S.get('staff', settings.staffId);

  /* ---------- small helpers ---------- */
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const view = $('#view');
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3500); }
  const go = (h) => { if (location.hash === h) route(); else location.hash = h; };
  const fmt = (d) => (d ? C.parseDate(d).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'}) : '');
  const sexAge = (p) => [p.sex, C.ageText(p.dob)].filter(Boolean).join(' · ');
  const crumbs = (list) => { $('#crumbs').innerHTML = '<a href="#/">Home</a>' + list.map(([t, h]) => (h ? `<span><a href="${h}">${esc(t)}</a></span>` : `<span>${esc(t)}</span>`)).join(''); };
  const icon = (type) => (Q.PLACE_TYPES[type] || Q.PLACE_TYPES.other).icon;
  const active = (list) => list.filter(F.isActive);

  /** A small dialog. fields: [{key, label, type:'select'|'text'|'number'|'date', options}] → values or null. */
  function ask(title, html, fields) {
    return new Promise((done) => {
      const d = $('#dlg'), f = $('#dlgbody');
      f.innerHTML = `<h2>${esc(title)}</h2>${html || ''}` + (fields || []).map((x) => `<div class="field"><label for="dq_${x.key}">${esc(x.label)}</label>${
        x.type === 'select' ? `<select id="dq_${x.key}">${x.options.map((o) => (Array.isArray(o) ? `<option value="${esc(o[0])}">${esc(o[1])}</option>` : `<option>${esc(o)}</option>`)).join('')}</select>`
          : `<input id="dq_${x.key}" type="${x.type || 'text'}" value="${esc(x.value || '')}">`}</div>`).join('') +
        `<div class="row"><button class="btn" value="ok">${fields ? 'Save' : 'OK'}</button><button class="btn ghost" value="cancel" formnovalidate>Cancel</button></div>`;
      for (const x of fields || []) if (x.value != null && x.type === 'select') $('#dq_' + x.key).value = x.value;
      d.onclose = () => {
        if (d.returnValue !== 'ok') return done(null);
        const out = {};
        for (const x of fields || []) out[x.key] = $('#dq_' + x.key).value;
        done(out);
      };
      d.returnValue = ''; d.showModal();
    });
  }

  /* ---------- data for one grid (plain bundle for the tested modules) ---------- */
  function bundle(gridId) {
    const grid = S.get('grids', gridId);
    const b = {grid, env: S.list('envs', {gridId})[0] || null, facilities: S.list('facilities')};
    for (const k of ['houses', 'places', 'events', 'visits', 'tasks']) b[k] = S.list(k, {gridId});
    b.responses = S.list('responses', {gridId});
    b.allPlaces = b.places;
    b.allPeople = S.list('people', {gridId});
    b.people = active(b.allPeople);
    return b;
  }
  const decisionsFor = (gridId) => Object.fromEntries(S.list('decisions', {gridId}).map((d) => [d.key, d]));
  function openAlerts(b) {
    const dec = decisionsFor(b.grid.id);
    // the vector module's per-site alerts (with houses in flight range) replace the simpler per-site ones
    return SV.suggest(b).filter((s) => !s.key.startsWith('breeding_')).concat(VE.suggest(b), AS.scoreActions(b)).filter((s) => !dec[s.key] || (dec[s.key].status === 'dismissed' && dec[s.key].until && dec[s.key].until < C.today()));
  }
  async function logVisit(gridId, kind, targetType, targetId, extra) {
    return S.save('visits', Object.assign({gridId, kind, targetType, targetId, date: C.today(), formVersion: FORM_VERSION}, extra || {}));
  }

  /* =====================================================================
     Form engine: vital questions first, "More details" folded, skip logic,
     prefills marked "check", ⓘ shows why the question is asked + references.
     ===================================================================== */
  function refList(refs) { return (refs || []).map((r) => `<li>${esc(Q.REFS[r] || r)}</li>`).join(''); }
  function fieldHtml(q, v, prefilled) {
    const id = 'f_' + q.key, val = v[q.key];
    const why = q.why ? `<button type="button" class="why" data-why="${q.key}" aria-label="Why we ask">i</button>` : '';
    const pre = prefilled.includes(q.key) ? '<span class="pill warn">check</span>' : '';
    let input = '';
    const opts = (list, multi) => `<div class="opts">${list.map((o) => {
      const on = multi ? (val || []).includes(o) : val === o;
      return `<label class="opt${o === 'none' ? ' none' : ''}"><input type="${multi ? 'checkbox' : 'radio'}" name="${id}" value="${esc(o)}"${on ? ' checked' : ''}>${esc(o === 'none' ? 'None' : o)}</label>`;
    }).join('')}</div>`;
    switch (q.type) {
      case 'select':
        input = q.options.length <= 6 ? opts(q.options) : `<select id="${id}"><option value=""></option>${q.options.map((o) => `<option${val === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
        break;
      case 'multi': input = opts(q.options, true); break;
      case 'sex': input = `<div class="opts">${[['F', 'Female'], ['M', 'Male']].map(([k, l]) => `<label class="opt"><input type="radio" name="${id}" value="${k}"${val === k ? ' checked' : ''}>${l}</label>`).join('')}</div>`; break;
      case 'conditions': input = opts(['none'].concat(C.CONDITIONS), true); break;
      case 'services': input = opts(C.SERVICES, true); break;
      case 'level': input = `<select id="${id}">${C.FACILITY_LEVELS.map((l) => `<option value="${l.id}"${val === l.id ? ' selected' : ''}>${esc(l.label)}</option>`).join('')}</select>`; break;
      case 'staff': input = `<select id="${id}"><option value=""></option>${S.list('staff').map((s) => `<option value="${s.id}"${val === s.id ? ' selected' : ''}>${esc(s.name)} (${esc(s.role || '')})</option>`).join('')}</select>`; break;
      case 'syndrome': input = `<select id="${id}"><option value=""></option>${C.SYNDROMES.map((s) => `<option value="${s.id}"${val === s.id ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select>`; break;
      case 'confirmed': input = `<select id="${id}"><option value="">Not tested / not known</option>${C.CONFIRMED.map((s) => `<option${val === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}<option${val === 'Tested negative' ? ' selected' : ''}>Tested negative</option></select>`; break;
      case 'facility': input = `<input id="${id}" list="faclist" value="${esc(val || '')}"><datalist id="faclist">${S.list('facilities').map((f) => `<option value="${esc(f.name)}">`).join('')}</datalist>`; break;
      case 'gps': {
        const g = val || {};
        input = `<div class="row"><button type="button" class="btn small ghost" data-gps="${q.key}">📍 Take GPS</button><span id="${id}_show" class="sub">${C.hasPoint(g) ?  `${(+g.lat).toFixed(6)}, ${(+g.lon).toFixed(6)}${g.acc ? ' ±' + g.acc + ' m' : ''}` : 'Not taken'}</span></div>
          <input type="hidden" id="${id}" value="${esc(C.hasPoint(g) ? JSON.stringify(g) : '')}">`;
        break;
      }
      case 'dob':
        input = `<div class="row"><input id="${id}" type="date" value="${esc(val || '')}" max="${C.today()}" style="flex:2"><span class="sub">or age</span>
          <input id="${id}_y" type="number" inputmode="numeric" placeholder="years" style="flex:1" min="0" max="120"><input id="${id}_m" type="number" inputmode="numeric" placeholder="months" style="flex:1" min="0" max="23"></div>`;
        break;
      case 'vaccines': input = '<div id="vaxbox"></div>'; break;
      case 'textarea': input = `<textarea id="${id}" rows="8">${esc(val || '')}</textarea>`; break;
      case 'growth': input = `<div class="row"><input id="g_w" type="number" step="0.1" inputmode="decimal" placeholder="Weight kg"><input id="g_h" type="number" step="0.1" inputmode="decimal" placeholder="Height cm"><input id="g_m" type="number" step="0.1" inputmode="decimal" placeholder="MUAC cm"></div>
        <div class="opts"><label class="opt"><input type="radio" name="g_pos" value="lying">Lying</label><label class="opt"><input type="radio" name="g_pos" value="standing">Standing</label></div><div id="g_z" class="zline" hidden></div>`; break;
      default: input = `<input id="${id}" type="${q.type === 'number' ? 'number' : q.type === 'tel' ? 'tel' : q.type === 'date' ? 'date' : 'text'}"${q.type === 'number' ? ' inputmode="decimal" min="0" step="any"' : ''} value="${esc(val == null ? '' : val)}">`;
    }
    return `<div class="field${pre ? ' prefilled' : ''}" data-key="${q.key}"><div class="lbl">${esc(q.label)}${q.required ? ' *' : ''} ${pre} ${why}</div>
      ${q.hint ? `<div class="hint">${esc(q.hint)}</div>` : ''}<div class="whytext" hidden>${esc(q.why)}${q.whenText ? ` <i>(Asked ${esc(q.whenText)}.)</i>` : ''}<ul>${refList(q.refs)}</ul></div>${input}<div class="err"></div></div>`;
  }
  function readField(q, el) {
    const id = 'f_' + q.key;
    switch (q.type) {
      case 'multi': case 'conditions': case 'services': return $$(`input[name="${id}"]:checked`, el).map((i) => i.value);
      case 'sex': { const c = $(`input[name="${id}"]:checked`, el); return c ? c.value : ''; }
      case 'select': { if (q.options.length <= 6) { const c = $(`input[name="${id}"]:checked`, el); return c ? c.value : ''; } return $('#' + id, el).value; }
      case 'gps': { const v = $('#' + id, el).value; return v ? JSON.parse(v) : null; }
      case 'vaccines': case 'growth': return undefined;
      case 'number': { const v = $('#' + id, el).value; return v === '' ? '' : +v; }
      default: return $('#' + id, el).value.trim();
    }
  }
  /** Render a form. opts: {title, list, values, prefilled, onSave(values), top, bottom, extraErrors(values)} */
  function form(opts) {
    const v = Object.assign({}, opts.values);
    const prefilled = opts.prefilled || [];
    const vital = opts.list.filter((q) => q.vital !== false && (q.vital || !opts.list.some((x) => x.vital)));
    const extra = opts.list.filter((q) => !vital.includes(q));
    view.innerHTML = `<div class="card"><h1>${esc(opts.title)}</h1>${opts.sub ? `<p class="sub">${esc(opts.sub)}</p>` : ''}
      <form class="q" novalidate>${opts.top || ''}${vital.map((q) => fieldHtml(q, v, prefilled)).join('')}
      ${extra.length ? `<details class="more"${opts.openMore ? ' open' : ''}><summary>More details (${extra.length})</summary>${extra.map((q) => fieldHtml(q, v, prefilled)).join('')}</details>` : ''}
      ${opts.bottom || ''}<div class="row"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" id="cancel">Cancel</button></div></form></div>`;
    const el = $('form.q', view);
    const values = () => { const out = Object.assign({}, v); for (const q of opts.list) { const x = readField(q, el); if (x !== undefined) out[q.key] = x; } return out; };
    const refresh = () => {
      const cur = values();
      for (const q of opts.list) { const w = $(`.field[data-key="${q.key}"]`, el); if (w) w.hidden = !F.visible(q, cur); }
      if (opts.onChange) opts.onChange(cur, el);
    };
    el.addEventListener('click', async (e) => {
      const w = e.target.closest('[data-why]');
      if (w) { const t = $('.whytext', w.closest('.field')); t.hidden = !t.hidden; return; }
      const g = e.target.closest('[data-gps]');
      if (g) await takeGps(g.dataset.gps, el);
    });
    el.addEventListener('change', (e) => {
      // "None" is exclusive in tick lists (CRHA rule)
      if (e.target.type === 'checkbox' && e.target.name) {
        const boxes = $$(`input[name="${e.target.name}"]`, el);
        if (e.target.value === 'none' && e.target.checked) boxes.forEach((b) => { if (b !== e.target) b.checked = false; });
        else if (e.target.checked) boxes.forEach((b) => { if (b.value === 'none') b.checked = false; });
      }
      const f = e.target.closest('.field'); if (f) { f.classList.remove('prefilled'); const p = $('.pill.warn', f); if (p) p.remove(); }
      refresh();
    });
    el.addEventListener('input', (e) => { if (e.target.id === 'f_dob_y' || e.target.id === 'f_dob_m') { $('#f_dob', el).value = F.dobFromAge($('#f_dob_y', el).value, $('#f_dob_m', el).value); refresh(); } else if (opts.onChange) opts.onChange(values(), el); });
    $('#cancel', el).addEventListener('click', () => history.back());
    el.addEventListener('submit', async (e) => {
      e.preventDefault();
      const cur = values();
      $$('.err', el).forEach((x) => { x.textContent = ''; });
      const err = Object.assign(F.validate(opts.list, cur, opts.taken), opts.extraErrors ? opts.extraErrors(cur) : {});
      const keys = Object.keys(err);
      for (const k of keys) { const f = $(`.field[data-key="${k}"] .err`, el); if (f) f.textContent = err[k]; }
      if (keys.length) { const first = $(`.field[data-key="${keys[0]}"]`, el); if (first) { const d = first.closest('details'); if (d) d.open = true; first.scrollIntoView({block: 'center'}); } toast('Please check the marked answers.'); return; }
      const btn = $('button[type=submit]', el); btn.disabled = true;
      try { await opts.onSave(cur, el); } catch (x) { toast(x.message || String(x)); btn.disabled = false; }
    });
    refresh();
    if (opts.autoGps && !C.hasPoint(v.gps)) takeGps('gps', el, true);
    return el;
  }
  async function takeGps(key, el, quiet) {
    const show = $('#f_' + key + '_show', el), inp = $('#f_' + key, el);
    if (!show) return;
    show.textContent = 'Getting location…';
    try {
      const p = await PF.gps();
      inp.value = JSON.stringify(p);
      show.innerHTML = `${p.lat}, ${p.lon} ±${p.acc} m` + (p.acc > 20 ? ' <span class="pill warn">weak: retake outside</span>' : ' <span class="pill ok">good</span>');
    } catch (e) { show.textContent = quiet ? 'Not taken (tap to try)' : e.message; }
  }
  const gpsToPoint = (g) => (C.hasPoint(g) ? {lat: g.lat, lon: g.lon, gpsAcc: g.acc || null} : {});
  const pointToGps = (o) => (C.hasPoint(o) ? {lat: o.lat, lon: o.lon, acc: o.gpsAcc} : null);

  /* =====================================================================
     Screens
     ===================================================================== */
  async function home() {
    crumbs([]);
    const staff = S.list('staff');
    if (!me()) {
      view.innerHTML = `<div class="card"><h1>Welcome to CareGrid</h1><p class="sub">Choose who is using this phone. Each person sees their own grids and visit plan.</p>
        ${staff.length ? `<div class="list">${staff.map((s) => `<button class="item" data-me="${s.id}"><span class="ic">👤</span><span><b>${esc(s.name)}</b><small>${esc(s.role || '')}</small></span></button>`).join('')}</div>` : ''}
        <a class="btn" href="#/edit/staff/new">Add myself</a>
        ${settings.training ? '<button class="btn ghost" id="demo">Load the demo grid (made-up data)</button>' : '<p class="sub">To practise first, turn on Training mode in <a href="#/settings">Settings</a>.</p>'}</div>`;
      $$('[data-me]').forEach((b) => b.addEventListener('click', () => { settings.staffId = b.dataset.me; saveSettings(); route(); }));
      if ($('#demo')) $('#demo').addEventListener('click', loadDemo);
      return;
    }
    const grids = S.list('grids');
    const mine = grids.filter((g) => g.staffId === settings.staffId), others = grids.filter((g) => g.staffId !== settings.staffId);
    const card = (g) => {
      const b = bundle(g.id);
      const al = openAlerts(b), urgent = al.filter((a) => a.level === 'urgent').length;
      const due = PL.plan(b, C.today(), 0).length;
      const st = S.get('staff', g.staffId);
      return `<a class="card" href="#/grid/${g.id}/plan" style="text-decoration:none;color:inherit"><div class="row sb"><h2>${esc(g.code)}</h2>${urgent ? `<span class="badge">${urgent} urgent</span>` : '<span class="pill ok">no urgent alerts</span>'}</div>
        <p class="sub">${esc(g.name || g.village)} · ${b.houses.length}/${g.targetHouseholds || '?'} houses · ${b.people.length} people</p>
        <p class="sub">Staff: ${esc(st ? st.name : '-')} · Volunteer: ${esc(g.volunteerName || '-')}</p><p><b>${due}</b> visits due today · <b>${al.length}</b> suggested actions</p></a>`;
    };
    const last = await S.getMeta('lastSync'), pend = (await S.pending()).length;
    view.innerHTML = `<div class="row sb"><h1>My grids</h1><a class="btn small" href="#/edit/grid/new">+ New grid</a></div>
      ${mine.length ? `<div class="grid2">${mine.map(card).join('')}</div>` : '<div class="card empty">No grids assigned to you yet. Add one, or ask your supervisor to assign you.</div>'}
      ${others.length ? `<details class="card"><summary><b>Other grids (${others.length})</b></summary><div class="grid2">${others.map(card).join('')}</div></details>` : ''}
      <div class="card"><div class="row"><a class="btn ghost" href="#/facilities">🏥 Health facilities</a><a class="btn ghost" href="#/staff">👥 Staff & volunteers</a><a class="btn ghost" href="#/forms">📋 Forms & screening</a><a class="btn ghost" href="#/govdata">🏛 Government data</a><a class="btn ghost" href="#/settings">⚙ Settings, backup, export</a></div>
      <p class="sub">Signed in as <b>${esc(me().name)}</b> (${esc(me().role || '')}) · <a href="#" id="switch">switch</a> · ${pend} change(s) waiting to upload · last sync: ${last ? new Date(last).toLocaleString('en-IN') : 'never'}</p></div>`;
    $('#switch').addEventListener('click', (e) => { e.preventDefault(); settings.staffId = ''; saveSettings(); route(); });
  }

  async function loadDemo() {
    if (!settings.training) return toast('Turn on Training mode first.');
    const r = await DEMO.load(S);
    settings.staffId = r.staff.id; saveSettings();
    toast('Demo grid loaded. All names are made up.');
    go('#/grid/' + r.grid.id + '/plan');
  }

  /* ---------- Grid ---------- */
  const TABS = [['plan', 'Visit plan'], ['alerts', 'Alerts & actions'], ['map', 'Map'], ['houses', 'Houses'], ['places', 'Places'], ['scores', 'Scores & screening'], ['env', 'Environment'], ['about', 'Summary']];
  function gridScreen(id, tab) {
    const b = bundle(id);
    if (!b.grid) return notFound();
    tab = tab || 'plan';
    crumbs([[b.grid.code, '']]);
    const al = openAlerts(b);
    view.innerHTML = `<div class="row sb"><div><h1>${esc(b.grid.code)} <span class="sub">${esc(b.grid.name || '')}</span></h1><p class="sub">${esc(b.grid.village || '')} · ward ${esc(b.grid.ward || '-')} · volunteer ${esc(b.grid.volunteerName || '-')}</p></div></div>
      <nav class="tabs">${TABS.map(([k, l]) => `<a class="tab" href="#/grid/${id}/${k}"${k === tab ? ' aria-current="page"' : ''}>${l}${k === 'alerts' && al.length ? ` <span class="badge">${al.length}</span>` : ''}</a>`).join('')}</nav><div id="tab"></div>`;
    const t = $('#tab');
    ({plan: tabPlan, alerts: tabAlerts, map: tabMap, houses: tabHouses, places: tabPlaces, scores: tabScores, env: tabEnv, about: tabAbout}[tab] || tabPlan)(t, b, al);
  }

  function tabPlan(t, b) {
    let horizon = +(sessionStorage.getItem('cg-h') || 0), start = null;
    const draw = () => {
      const items = PL.plan(b, C.today(), horizon);
      const stops = PL.stops(items, start || b.grid.centre);
      const label = (it) => {
        const p = it.targetType === 'person' ? S.get('people', it.targetId) : null;
        const href = it.targetType === 'person' ? '#/person/' + it.targetId : it.targetType === 'house' ? '#/house/' + it.targetId : it.targetType === 'place' ? '#/place/' + it.targetId : it.targetType === 'event' ? '#/person/' + ((S.get('events', it.targetId) || {}).personId || '') : '';
        return `<div class="item p${it.priority}"><span class="ic">${{anc: '🤰', pnc: '👶', imm: '💉', growth: '📏', ncd: '💊', referral: '🏥', place: icon((S.get('places', it.targetId) || {}).type), house: '🏠', task: '✅'}[it.kind]}</span>
          <span class="grow">${href ? `<a href="${href}"><b>${esc(it.title)}</b></a>` : `<b>${esc(it.title)}</b>`}<small>${esc(PL.KINDS[it.kind])} · ${esc(it.detail || '')}${p ? '' : ''}</small></span>
          <span class="end">${it.overdue ? '<span class="pill red">overdue</span>' : `<span class="pill">${it.due === C.today() ? 'today' : fmt(it.due)}</span>`}${it.kind === 'task' ? `<br><button class="btn small ghost" data-done="${it.targetId}">Done</button>` : ''}</span></div>`;
      };
      t.innerHTML = `<div class="card"><div class="row sb"><h2>${items.length} visits ${horizon ? 'in the next ' + horizon + ' days' : 'due today'}</h2>
        <div class="seg"><button class="tab" data-h="0"${!horizon ? ' aria-current="page"' : ''}>Today</button><button class="tab" data-h="7"${horizon === 7 ? ' aria-current="page"' : ''}>7 days</button><button class="tab" data-h="30"${horizon === 30 ? ' aria-current="page"' : ''}>30 days</button></div></div>
        <div class="row"><button class="btn small ghost" id="fromme">📍 Order from where I am</button><span class="sub">${stops.length} stops · walk about ${C.distanceText(C.routeLength(stops)) || '-'}, nearest first. Red = do first.</span></div></div>
        ${stops.length ? stops.map((s, i) => `<div class="card"><div class="row sb"><b>Stop ${i + 1}${s.key.startsWith('h') || S.get('houses', s.key) ? ': House ' + esc((S.get('houses', s.key) || {}).houseNo || '') : ''}</b><span class="sub">${Number.isFinite(s.leg) ? C.distanceText(s.leg) + ' from last' : 'no GPS'}</span></div><div class="list">${s.items.map(label).join('')}</div></div>`).join('')
          : '<div class="card empty">Nothing due. Well done!</div>'}`;
      $$('[data-h]', t).forEach((x) => x.addEventListener('click', () => { horizon = +x.dataset.h; sessionStorage.setItem('cg-h', horizon); draw(); }));
      $('#fromme', t).addEventListener('click', async () => { try { start = await PF.gps(); draw(); toast('Ordered from your location.'); } catch (e) { toast(e.message); } });
      $$('[data-done]', t).forEach((x) => x.addEventListener('click', async () => {
        const task = S.get('tasks', x.dataset.done);
        await S.save('tasks', {id: task.id, status: 'done', doneAt: C.today()});
        await logVisit(b.grid.id, 'task', 'task', task.id);
        b.tasks = S.list('tasks', {gridId: b.grid.id}); toast('Marked done.'); draw();
      }));
    };
    draw();
  }

  function tabAlerts(t, b, al) {
    const dec = decisionsFor(b.grid.id);
    const tasks = b.tasks.filter((x) => x.status === 'open');
    const alertHtml = (s) => `<div class="alert ${s.level}"><div class="row sb"><b>${esc(s.title)}</b><span class="pill ${s.level === 'urgent' ? 'red' : s.level === 'high' ? 'warn' : ''}">${s.level} · by ${fmt(s.due)}</span></div>
      <div class="sub"><b>Why:</b> ${esc(s.why)}</div><ul>${s.actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      <details class="refs"><summary>References</summary><ul>${refList(s.refs)}</ul></details>
      <div class="row"><button class="btn small" data-accept="${esc(s.key)}">Plan it</button><button class="btn small ghost" data-dismiss="${esc(s.key)}">Not now</button></div></div>`;
    t.innerHTML = `<div class="card"><h2>Suggested actions (${al.length})</h2><p class="sub">Worked out from this grid's cases, larval surveys, places, vaccines and growth. Each one says why. "Plan it" adds it to the visit plan; a supervisor can review it.</p>
      ${al.length ? al.map(alertHtml).join('') : '<p class="empty">No suggested actions now.</p>'}</div>
      <div class="card"><div class="row sb"><h2>Planned actions (${tasks.length})</h2><button class="btn small ghost" id="addtask">+ Add a task</button></div>
      <div class="list">${tasks.map((x) => `<div class="item"><span class="ic">✅</span><span class="grow"><b>${esc(x.title)}</b><small>Due ${fmt(x.due)} · ${esc(x.level || '')} · planned by ${esc(x.by || '')}</small><small>${esc(x.detail || '')}</small></span><span class="end"><button class="btn small ghost" data-done="${x.id}">Done</button></span></div>`).join('') || '<p class="empty">None.</p>'}</div></div>
      <details class="card"><summary><b>Decisions log (${Object.keys(dec).length})</b></summary><div class="list">${Object.values(dec).map((d) => `<div class="item"><span class="grow"><b>${esc(d.title)}</b><small>${esc(d.status)} on ${fmt(d.date)} by ${esc(d.by)}${d.reason ? ' · ' + esc(d.reason) : ''}</small></span></div>`).join('')}</div></details>`;
    const find = (k) => al.find((s) => s.key === k);
    $$('[data-accept]', t).forEach((x) => x.addEventListener('click', async () => {
      const s = find(x.dataset.accept);
      const task = await S.save('tasks', {gridId: b.grid.id, title: s.title, detail: s.actions.join(' · '), why: s.why, due: s.due, level: s.level, status: 'open', source: s.key, targets: s.targets});
      await S.save('decisions', {gridId: b.grid.id, key: s.key, title: s.title, status: 'planned', taskId: task.id, date: C.today(), by: me().name});
      toast('Added to the visit plan.'); route();
    }));
    $$('[data-dismiss]', t).forEach((x) => x.addEventListener('click', async () => {
      const s = find(x.dataset.dismiss);
      const r = await ask('Not now', `<p class="sub">${esc(s.title)}</p>`, [{key: 'reason', label: 'Reason', type: 'select', options: ['Already done', 'Not relevant here', 'No resources now', 'Wrong data (will correct)']}, {key: 'days', label: 'Show again after (days)', type: 'number', value: '14'}]);
      if (!r) return;
      await S.save('decisions', {gridId: b.grid.id, key: s.key, title: s.title, status: 'dismissed', reason: r.reason, until: C.addDays(C.today(), +r.days || 14), date: C.today(), by: me().name});
      route();
    }));
    $$('[data-done]', t).forEach((x) => x.addEventListener('click', async () => { await S.save('tasks', {id: x.dataset.done, status: 'done', doneAt: C.today()}); route(); }));
    $('#addtask', t).addEventListener('click', async () => {
      const r = await ask('Add a task', '', [{key: 'title', label: 'What to do'}, {key: 'due', label: 'By', type: 'date', value: C.addDays(C.today(), 7)}, {key: 'level', label: 'Priority', type: 'select', options: ['routine', 'high', 'urgent']}]);
      if (r && r.title) { await S.save('tasks', {gridId: b.grid.id, title: r.title, due: r.due, level: r.level, status: 'open', source: 'manual'}); route(); }
    });
  }

  let map;
  function tabMap(t, b) {
    const bld = S.list('buildings', {gridId: b.grid.id});
    const linked = bld.filter((x) => x.houseId).length;
    t.innerHTML = `<div class="card"><div class="row sb"><span class="sub">Buildings: <b>${linked}</b> of <b>${bld.length}</b> footprints enumerated${bld.length ? ' (' + Math.round((linked / bld.length) * 100) + '%)' : ''}. Tap an orange footprint to register the house there.</span>
      <label class="btn small ghost">Import building footprints<input type="file" id="bimp" accept=".csv,.geojson,.json" hidden></label></div><div id="map"></div><div class="legend"><span><i style="background:#22744A"></i>House visited (90 d)</span><span><i style="background:#9AA5AD"></i>Not visited</span><span><i style="background:#B42318"></i>Larvae / case</span><span><i style="background:#1F5F9E;border-radius:2px"></i>Facility</span><span><i style="background:transparent;border:2px solid #E07A10;border-radius:2px"></i>Building not enumerated</span><span>Places: icon colour, red ring = needs action</span></div>
      <p class="sub">The background map needs internet; points always show. Tap a point to open it.</p></div>`;
    if (!window.L) { $('#map', t).outerHTML = '<p class="empty">Map library not loaded.</p>'; return; }
    if (map) { map.remove(); map = null; }
    const centre = b.grid.centre || C.centre(b.houses) || {lat: 16.36, lon: 80.55};
    map = L.map($('#map', t), {preferCanvas: true}).setView([centre.lat, centre.lon], 17);
    const bases = {
      'Streets (OpenStreetMap)': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap contributors'}),
      'Satellite (Esri World Imagery)': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics'})
    };
    if (settings.tiles) bases['Custom (' + settings.tilesName + ')'] = L.tileLayer(settings.tiles, {maxZoom: 20, attribution: settings.tilesName || 'Custom'});
    const baseName = localStorage.getItem('cg-base') || 'Streets (OpenStreetMap)';
    (bases[baseName] || bases['Streets (OpenStreetMap)']).addTo(map);
    map.on('baselayerchange', (e) => localStorage.setItem('cg-base', e.name));
    const bLayer = L.layerGroup().addTo(map);
    for (const x of bld) {
      const style = {color: x.houseId ? '#22744A' : '#E07A10', weight: 2, fillOpacity: x.houseId ? 0.25 : 0.1};
      const shape = x.ring ? L.polygon(x.ring, style) : L.circleMarker([x.lat, x.lon], Object.assign({radius: 5}, style));
      const h = x.houseId && S.get('houses', x.houseId);
      shape.bindPopup(h ? `<b>House ${esc(h.houseNo)}</b><br><a href="#/house/${h.id}">Open</a>` : `Building ${x.areaM2 ? '~' + GI.sqft(x.areaM2) + ' sq ft' : ''}<br><a href="#/new/house?grid=${b.grid.id}&b=${x.id}">Register house here</a><br><a href="#" data-notahouse="${x.id}">Not a house (shed, shop…)</a>`).addTo(bLayer);
    }
    map.on('popupopen', (e) => { const n = e.popup.getElement().querySelector('[data-notahouse]'); if (n) n.addEventListener('click', async (ev) => { ev.preventDefault(); await S.save('buildings', {id: n.dataset.notahouse, deleted: true, note: 'not a house'}); toast('Removed from the list.'); route(); }); });
    $('#bimp', t).addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try {
        const text = await file.text();
        const all = /\.(geo)?json$/i.test(file.name) ? GI.parseGeoJSON(JSON.parse(text)) : GI.parseOpenBuildings(text);
        const keep = GI.nearGrid(all, centre, 600, 0.7, 15);
        const known = new Set(bld.map((x) => x.lat + ',' + x.lon));
        let n = 0;
        for (const x of keep) if (!known.has(x.lat + ',' + x.lon)) { await S.save('buildings', Object.assign({gridId: b.grid.id, source: file.name}, x)); n++; }
        toast(`Imported ${n} buildings within 600 m (from ${all.length} in the file).`); route();
      } catch (x) { toast(x.message); }
    });
    const pts = [];
    const visited = new Set(b.visits.filter((v) => v.targetType === 'house' && C.daysBetween(v.date, C.today()) < 90).map((v) => v.targetId));
    const caseHouses = new Set(b.events.filter((e) => C.daysBetween(e.onset, C.today()) < 14).map((e) => e.houseId));
    for (const h of b.houses.filter(C.hasPoint)) {
      const red = caseHouses.has(h.id) || +h.containersPositive > 0;
      L.circleMarker([h.lat, h.lon], {radius: 8, color: '#fff', weight: 2, fillOpacity: .95, fillColor: red ? '#B42318' : visited.has(h.id) ? '#22744A' : '#9AA5AD'})
        .bindPopup(`<b>House ${esc(h.houseNo)}</b><br>${caseHouses.has(h.id) ? 'Recent case<br>' : ''}${+h.containersPositive > 0 ? 'Larvae found<br>' : ''}<a href="#/house/${h.id}">Open</a>`).addTo(map);
      pts.push([h.lat, h.lon]);
    }
    for (const p of b.places.filter(C.hasPoint)) {
      const T = Q.PLACE_TYPES[p.type] || Q.PLACE_TYPES.other, risky = C.placeRisky(p);
      L.marker([p.lat, p.lon], {icon: L.divIcon({className: '', html: `<div style="font-size:20px;line-height:28px;width:30px;height:30px;text-align:center;border-radius:50%;background:#fff;border:3px solid ${risky ? '#B42318' : T.colour}">${T.icon}</div>`, iconSize: [30, 30]})})
        .bindPopup(`<b>${esc(p.name || T.label)}</b><br>${esc(T.label)}${risky ? '<br><b style="color:#B42318">Needs action</b>' : ''}<br><a href="#/place/${p.id}">Open</a>`).addTo(map);
      pts.push([p.lat, p.lon]);
    }
    for (const f of b.facilities.filter(C.hasPoint)) {
      L.marker([f.lat, f.lon], {icon: L.divIcon({className: '', html: '<div style="font-size:18px;width:28px;height:28px;text-align:center;border-radius:6px;background:#1F5F9E;color:#fff;line-height:28px">✚</div>', iconSize: [28, 28]})})
        .bindPopup(`<b>${esc(f.name)}</b><br>${esc(C.levelOf(f.level).label)}<br>${esc(C.distanceText(C.distance(centre, f)))} from grid centre`).addTo(map);
    }
    // ---- extra layers: mosquito risk heat map, flight ranges, measurements, house risk, water access ----
    const over = {'Building footprints': bLayer};
    const rs = VE.riskSurface(b, {centre});
    const heat = L.layerGroup();
    for (const c of rs.cells) {
      const v = c.value / (rs.max || 1);
      const top = Object.entries(c.species).sort((a, x) => x[1] - a[1])[0][0];
      L.rectangle([[c.lat - rs.dLat / 2, c.lon - rs.dLon / 2], [c.lat + rs.dLat / 2, c.lon + rs.dLon / 2]], {stroke: false, fillColor: v > 0.66 ? '#B42318' : v > 0.33 ? '#E07A10' : '#F2C94C', fillOpacity: 0.15 + v * 0.4})
        .bindPopup('Mosquito risk ' + c.value + '<br>Mainly ' + esc(VE.SPECIES[top].label) + ': ' + esc(VE.SPECIES[top].diseases.join(', '))).addTo(heat);
    }
    over['Mosquito risk heat map'] = heat;
    const ranges = L.layerGroup();
    for (const x of VE.sources(b.places)) {
      const sp = VE.SPECIES[x.species];
      L.circle([x.place.lat, x.place.lon], {radius: sp.typical, color: sp.colour, weight: 2, fillOpacity: 0.06}).bindPopup('<b>' + esc(sp.label) + '</b><br>Spreads ' + esc(sp.diseases.join(', ')) + '<br>Typical flight ' + sp.typical + ' m (dashed: rare max ' + sp.max + ' m)').addTo(ranges);
      L.circle([x.place.lat, x.place.lon], {radius: sp.max, color: sp.colour, weight: 1, dashArray: '6 6', fill: false}).addTo(ranges);
    }
    over['Mosquito flight ranges'] = ranges;
    const lastAt = {};
    for (const r of b.responses.filter((x) => x.formId === 'env_measure' && C.hasPoint(x) && C.daysBetween(x.date, C.today()) <= 90)) { const k = r.values.point || r.id; if (!lastAt[k] || lastAt[k].at < r.at) lastAt[k] = r; }
    for (const [layer, name, unit] of [['noise', 'Noise', ' dB(A)'], ['pm25', 'PM2.5', ' µg/m³'], ['heat', 'Heat index', ' °C']]) {
      const g = L.layerGroup();
      for (const r of Object.values(lastAt)) { const l = r.result.layers[layer]; if (!l) continue; L.circleMarker([r.lat, r.lon], {radius: 13, color: '#fff', weight: 2, fillColor: LEVEL_COL[l.level], fillOpacity: 0.9}).bindTooltip(String(l.value), {permanent: true, direction: 'center', className: 'mlabel'}).bindPopup('<b>' + esc(r.values.point) + '</b><br>' + name + ' ' + l.value + unit + (l.limit ? ' (limit ' + l.limit + ')' : '') + (l.category ? '<br>' + esc(l.category) : '') + '<br>' + fmt(r.date)).addTo(g); }
      over[name + ' readings'] = g;
    }
    const hr = L.layerGroup();
    for (const x of AS.gridScore(b).houses) { const h = S.get('houses', x.id); if (!h || !C.hasPoint(h) || x.score == null) continue; L.circleMarker([h.lat, h.lon], {radius: 10, color: '#fff', weight: 2, fillOpacity: 0.95, fillColor: x.band === 'high' ? '#B42318' : x.band === 'moderate' ? '#E07A10' : '#22744A'}).bindPopup('House ' + esc(h.houseNo) + ': risk ' + x.score + '/100').addTo(hr); }
    over['House risk score'] = hr;
    const wa = L.layerGroup();
    for (const h of b.houses.filter(C.hasPoint)) { if (!h.water) continue; const far = +h.waterTime > 30, piped = h.water === 'Piped into house'; L.circleMarker([h.lat, h.lon], {radius: 8, color: '#fff', weight: 2, fillOpacity: 0.95, fillColor: piped ? '#1F5F9E' : far ? '#B42318' : '#7FB3D5'}).bindPopup('House ' + esc(h.houseNo) + '<br>' + esc(h.water) + (h.waterTime ? '<br>' + h.waterTime + ' min round trip' : '') + (h.waterDistance ? ', ' + h.waterDistance + ' m' : '')).addTo(wa); }
    over['Drinking-water access'] = wa;
    L.control.layers(bases, over, {collapsed: true}).addTo(map);
    if (pts.length > 1) map.fitBounds(pts, {padding: [30, 30], maxZoom: 18});
  }
  /** Breeding site: mosquito, diseases, flight range and houses in range. */
  function vectorInfo(p) {
    const sp = VE.speciesOf(p) || VE.guessFromSite((p.fields || {}).site);
    if (!sp) return '';
    const S2 = VE.SPECIES[sp], houses = S.list('houses', {gridId: p.gridId}).filter(C.hasPoint);
    const inRange = C.hasPoint(p) ? houses.filter((h) => C.distance(h, p) <= S2.typical) : [];
    return `<div class="card"><h2>🦟 ${esc(S2.label)}${VE.speciesOf(p) ? '' : ' <span class="pill">likely, from the site type</span>'}</h2>
      <dl class="kv"><dt>Spreads</dt><dd>${esc(S2.diseases.join(', '))}</dd><dt>Breeds in</dt><dd>${esc(S2.habitat)}</dd><dt>Bites</dt><dd>${esc(S2.bites)}</dd><dt>Flight range</dt><dd>usually within ${S2.typical} m, rarely up to ${S2.max} m</dd><dt>Houses within ${S2.typical} m</dt><dd>${inRange.length ? inRange.map((h) => `<a href="#/house/${h.id}">${esc(h.houseNo)}</a>`).join(', ') : '-'}</dd><dt>Control</dt><dd>${esc(S2.control)}</dd></dl>
      <p class="sub">Risk weight now: ${VE.siteWeight(p)} (0 = no active larvae or closed; actions lower it until the recheck).</p></div>`;
  }

  function tabHouses(t, b) {
    const fam = S.list('families', {gridId: b.grid.id});
    const draw = (q) => {
      q = (q || '').toLowerCase();
      const rows = b.houses.slice().sort((a, c) => a.houseNo - c.houseNo).filter((h) => !q || String(h.houseNo) === q || fam.some((f) => f.houseId === h.id && (f.head || '').toLowerCase().includes(q)) || b.allPeople.some((p) => p.houseId === h.id && ((p.name || '').toLowerCase().includes(q) || (p.hdssId || '').toLowerCase().includes(q))));
      const lastV = (id) => b.visits.filter((v) => v.targetId === id && v.kind === 'house').map((v) => v.date).sort().slice(-1)[0];
      $('#hl', t).innerHTML = rows.map((h) => {
        const ppl = b.people.filter((p) => p.houseId === h.id), fs = fam.filter((f) => f.houseId === h.id);
        const lv = lastV(h.id);
        return `<a class="item" href="#/house/${h.id}"><span class="ic">🏠</span><span class="grow"><b>House ${esc(h.houseNo)} · ${esc(fs.map((f) => f.head).join(', ') || 'no family yet')}</b><small>${fs.length} famil${fs.length === 1 ? 'y' : 'ies'} · ${ppl.length} people · ${esc(h.houseType || '')}</small></span>
          <span class="end">${+h.containersPositive > 0 ? '<span class="pill red">larvae</span> ' : ''}${lv ? `<small>${fmt(lv)}</small>` : '<span class="pill warn">not visited</span>'}</span></a>`;
      }).join('') || '<p class="empty">No houses match.</p>';
    };
    t.innerHTML = `<div class="card"><div class="row"><input id="hq" type="search" placeholder="Search house no., name or HDSS ID" class="grow"><a class="btn" href="#/new/house?grid=${b.grid.id}">+ House</a></div>
      <p class="sub">${b.houses.length} of ${b.grid.targetHouseholds || '?'} planned houses mapped.</p><div class="list" id="hl"></div></div>`;
    $('#hq', t).addEventListener('input', (e) => draw(e.target.value));
    draw('');
  }

  function tabPlaces(t, b) {
    const by = {};
    for (const p of b.places) (by[p.type] = by[p.type] || []).push(p);
    t.innerHTML = `<div class="card"><h2>Add a place</h2><div class="row">${['school', 'anganwadi', 'food', 'water'].map((k) => `<a class="btn small ghost" href="#/govdata?target=places:${k}&grid=${b.grid.id}">⬆ Import ${esc(Q.PLACE_TYPES[k].label.toLowerCase())}s from file</a>`).join('')}</div><div class="opts">${Object.entries(Q.PLACE_TYPES).map(([k, v]) => `<a class="opt" href="#/new/place?grid=${b.grid.id}&type=${k}" style="text-decoration:none;color:inherit">${v.icon} ${esc(v.label)}</a>`).join('')}</div></div>
      ${Object.entries(by).map(([k, list]) => `<div class="card"><h2>${icon(k)} ${esc(Q.PLACE_TYPES[k].label)} (${list.length})</h2><div class="list">${list.map((p) => `<a class="item" href="#/place/${p.id}"><span class="grow"><b>${esc(p.name || Q.PLACE_TYPES[k].label)}</b><small>${esc(Object.values(p.fields || {}).flat().join(' · '))}</small></span><span class="end">${p.status === 'closed' ? '<span class="pill">closed</span>' : C.placeRisky(p) ? '<span class="pill red">action</span>' : '<span class="pill ok">ok</span>'}<br><small>${fmt(p.inspected)}</small></span></a>`).join('')}</div></div>`).join('') || '<div class="card empty">No places mapped yet.</div>'}`;
  }

  function tabEnv(t, b) {
    const e = b.env || {};
    const roll = AS.envFromHouses(b);
    t.innerHTML = `<div class="card"><div class="row sb"><h2>Grid environment profile</h2><a class="btn small" href="#/edit/env/${b.grid.id}">${b.env ? 'Update' : 'Fill now'}</a></div>
      <p class="sub">${b.env ? 'Last updated ' + fmt(e.updated) + ' by ' + esc(e.by || '') : 'Not filled yet.'} Fill once a year and after the monsoon, walking the grid with the volunteer.</p>
      <dl class="kv">${Q.ENV.map((q) => `<dt>${esc(q.label)}</dt><dd>${esc(e[q.key] == null || e[q.key] === '' ? '-' : e[q.key])}${roll.values[q.key] != null && String(roll.values[q.key]) !== String(e[q.key]) ? ` <span class="pill warn">houses say ${esc(roll.values[q.key])}</span>` : ''}</dd>`).join('')}</dl></div>
      <div class="card"><div class="row sb"><h2>From house visits (updates itself)</h2>${roll.n ? `<a class="btn small ghost" href="#/edit/env/${b.grid.id}?fromHouses=1">Update the profile with these</a>` : ''}</div>
      <p class="sub">Worked out from ${roll.n} house records and their checklists, so the grid picture stays current between walk-throughs.</p>
      <div class="stats">${roll.stats.map(([l, v, u]) => `<div class="stat"><b>${esc(v)}${esc(u || '')}</b><span>${esc(l)}</span></div>`).join('')}</div></div>`;
  }

  function tabAbout(t, b) {
    const i = SV.indicators(b);
    const st = S.get('staff', b.grid.staffId);
    const stat = (v, l, cls) => `<div class="stat ${cls || ''}"><b>${v == null ? '-' : v}</b><span>${l}</span></div>`;
    const near = C.FACILITY_LEVELS.map((l) => { const f = C.within(b.grid.centre || C.centre(b.houses), b.facilities.filter((x) => x.level === l.id), Infinity)[0]; return f ? `<div class="item"><span class="ic">✚</span><span class="grow"><b>${esc(f.name)}</b><small>${esc(l.label)}</small></span><span class="end">${C.distanceText(f.d)}</span></div>` : ''; }).join('');
    t.innerHTML = `<div class="card"><h2>Grid summary</h2><div class="stats">
      ${stat(i.houses, 'houses')}${stat(i.people, 'people')}${stat(i.coveragePct == null ? null : i.coveragePct + '%', 'houses visited (90 d)', i.coveragePct < 80 ? 'warn' : '')}
      ${stat(i.pregnant, 'pregnant')}${stat(i.under5, 'under 5')}${stat(i.ncd, 'NCD / TB follow-up')}
      ${stat(i.fullyImmunisedPct == null ? null : i.fullyImmunisedPct + '%', 'fully immunised 12-23 m', i.fullyImmunisedPct < 90 ? 'warn' : '')}${stat(i.zeroDose, 'zero-dose children', i.zeroDose ? 'red' : '')}
      ${stat(i.sam, 'SAM', i.sam ? 'red' : '')}${stat(i.mam, 'MAM', i.mam ? 'warn' : '')}
      ${stat(i.fever7, 'fevers (7 d)', i.fever7 >= 3 ? 'red' : '')}${stat(i.diarrhoea7, 'diarrhoea (7 d)', i.diarrhoea7 >= 3 ? 'red' : '')}
      ${stat(i.ento.HI == null ? null : i.ento.HI + '%', 'House Index', i.ento.HI >= 5 ? 'red' : '')}${stat(i.ento.BI, 'Breteau Index', i.ento.BI >= 20 ? 'red' : '')}${stat(i.ento.CI == null ? null : i.ento.CI + '%', 'Container Index')}
      ${stat(i.riskyPlaces, 'places needing action', i.riskyPlaces ? 'warn' : '')}</div>
      <p class="sub">${(() => { const bl = S.list('buildings', {gridId: b.grid.id}); return bl.length ? 'Building footprints enumerated: ' + bl.filter((x) => x.houseId).length + ' of ' + bl.length + '. ' : ''; })()}Aedes indices use container checks from ${i.ento.houses} houses in the last 30 days.</p></div>
      <div class="card"><div class="row sb"><h2>Grid details</h2><a class="btn small ghost" href="#/edit/grid/${b.grid.id}">Edit</a></div>
      <dl class="kv"><dt>Field staff</dt><dd>${esc(st ? st.name : '-')}</dd><dt>Volunteer</dt><dd>${esc(b.grid.volunteerName || '-')} ${esc(b.grid.volunteerPhone || '')}</dd><dt>Village</dt><dd>${esc(b.grid.village)} (${esc(b.grid.villageCode)}), ward ${esc(b.grid.ward || '-')}</dd><dt>Centre</dt><dd>${b.grid.centre ? esc(b.grid.centre.lat + ', ' + b.grid.centre.lon) : '-'}</dd></dl></div>
      <div class="card"><h2>Nearest facility at each level</h2><div class="list">${near || '<p class="empty">Add facilities with GPS to see distances.</p>'}</div></div>
      <div class="card"><h2>Export this grid</h2><div class="row"><button class="btn small ghost" id="xgeo">Map (GeoJSON)</button><button class="btn small ghost" id="xcsv">Houses CSV</button><button class="btn small ghost" id="xpeople">People CSV</button></div></div>`;
    $('#xgeo', t).addEventListener('click', () => PF.saveFile(b.grid.code + '-map.geojson', JSON.stringify(EX.geojson(b)), 'application/geo+json'));
    $('#xcsv', t).addEventListener('click', () => PF.saveFile(b.grid.code + '-houses.csv', EX.csv(b.houses), 'text/csv'));
    $('#xpeople', t).addEventListener('click', () => PF.saveFile(b.grid.code + '-people.csv', EX.csv(b.allPeople), 'text/csv'));
  }

  /* =====================================================================
     Assessments: form library, form runner, results, scores, screening, government data
     ===================================================================== */
  const lib = () => AS.library(S.list('formdefs').filter((d) => d.status !== 'archived'));
  const plain = (o) => JSON.parse(JSON.stringify(o));
  const bandPill = (b, txt) => `<span class="pill ${b === 'high' ? 'red' : b === 'moderate' ? 'warn' : b === 'low' ? 'ok' : ''}">${esc(txt || (b === 'unknown' ? 'not assessed' : b + ' risk'))}</span>`;
  const LEVEL_COL = {green: '#22744A', yellow: '#C9A227', amber: '#E07A10', red: '#B42318'};
  const scoreLine = (r) => `<b>${esc(r.label || (r.score + ' / ' + r.max))}</b> ${bandPill(r.band)}${(r.items || []).length ? '<br><small>' + esc(r.items.join(' · ')) + '</small>' : ''}`;
  function targetInfo(tType, tId) {
    if (tType === 'person') { const p = S.get('people', tId); if (!p) return null; return {rec: p, gridId: p.gridId, name: p.name, back: '#/person/' + tId, ctx: Object.assign(AS.personCtx(p), {pregnant: SV.isPregnant(p), conditions: (p.conditions || []).filter((c) => c !== 'none')})}; }
    if (tType === 'house') { const h = S.get('houses', tId); if (!h) return null; const cr = F.crowding(h, active(S.list('people', {houseId: tId})).length); return {rec: h, gridId: h.gridId, name: 'House ' + h.houseNo, back: '#/house/' + tId, ctx: {overcrowded: cr.overcrowded, farWater: +h.waterTime > 30}}; }
    if (tType === 'place') { const p = S.get('places', tId); if (!p) return null; return {rec: p, gridId: p.gridId, name: p.name || 'Place', back: '#/place/' + tId, ctx: {}}; }
    if (tType === 'grid') { const g = S.get('grids', tId); if (!g) return null; return {rec: g, gridId: g.id, name: g.code, back: '#/grid/' + tId + '/scores', ctx: {}}; }
    return null;
  }
  /** Card listing the forms suggested for a target, plus its latest results. */
  function formsCard(tType, rec, ctx) {
    const resp = S.list('responses', {targetId: rec.id}).filter((r) => r.formId !== 'screening');
    const sug = AS.suggest(lib(), tType, rec, ctx, resp);
    if (!sug.length) return '';
    return `<div class="card"><h2>📋 Checklists and assessments</h2><div class="list">${sug.map((s) => `<div class="item"><span class="ic">${s.icon}</span><span class="grow"><b>${esc(s.title)}</b><small>${esc(s.reason)}</small>${s.last ? `<small><a href="#/response/${s.last.id}">Last result (${fmt(s.last.date)})</a>: ${bandPill(s.last.result.band, s.last.result.label || s.last.result.band)}</small>` : ''}</span>
      <span class="end"><a class="btn small${s.isDue ? '' : ' ghost'}" href="#/assess/${s.formId}/${tType}/${rec.id}">${s.last ? 'Repeat' : 'Start'}</a></span></div>`).join('')}</div></div>`;
  }
  function screeningCard(p) {
    if (!F.isActive(p)) return '';
    const g = S.get('grids', p.gridId), resp = S.list('responses', {targetId: p.id});
    const due = AS.screeningsDue(p, resp, g);
    if (!due.length) return '';
    return `<div class="card"><div class="row sb"><h2>🩺 Screening</h2><button class="btn small" id="scr">Record a screening</button></div><table class="vtable">${due.map((d) => `<tr><td><b>${esc(d.test.label)}</b><br><small>${esc(d.test.tool)}</small></td><td>${d.last ? fmt(d.last.date) + ': ' + bandPill(d.last.result.band, d.last.values.result + (d.last.values.value ? ' (' + d.last.values.value + ')' : '')) : '<span class="sub">never</span>'}</td><td>${d.isDue ? '<span class="pill warn">due</span>' : '<span class="pill ok">done</span>'}</td></tr>`).join('')}</table></div>`;
  }
  async function recordScreening(p) {
    const due = AS.screeningsDue(p, S.list('responses', {targetId: p.id}), S.get('grids', p.gridId));
    const r = await ask('Record a screening for ' + p.name, '<p class="sub">Abnormal results create a referral follow-up in the visit plan.</p>', [
      {key: 'test', label: 'Test', type: 'select', options: due.map((d) => [d.test.id, d.test.label + (d.isDue ? ' (due)' : '')])},
      {key: 'result', label: 'Result', type: 'select', options: AS.SCREEN_RESULTS},
      {key: 'value', label: 'Reading (e.g. 150/96, RBS 210, Hb 9.8)', type: 'text'},
      {key: 'referredTo', label: 'Referred to (if abnormal)', type: 'text'}]);
    if (!r) return;
    const t = AS.SCREENINGS.find((x) => x.id === r.test);
    const bad = /^Abnormal/.test(r.result);
    await S.save('responses', {formId: 'screening', formTitle: 'Screening: ' + t.label, targetType: 'person', targetId: p.id, gridId: p.gridId, date: C.today(), at: new Date().toISOString(), personName: p.name, values: r,
      result: {band: bad ? 'high' : 'low', label: t.label + ': ' + r.result, items: [r.value].filter(Boolean), actions: []}, formVersion: FORM_VERSION});
    if (r.result === 'Abnormal: referred') await S.save('tasks', {gridId: p.gridId, title: `Referral follow-up: ${p.name} (${t.label}${r.value ? ' ' + r.value : ''})`, detail: 'Check they reached ' + (r.referredTo || 'the facility') + ', were confirmed and started treatment.', due: C.addDays(C.today(), 7), level: 'high', status: 'open', source: 'screening', targets: [{type: 'person', id: p.id}]});
    await logVisit(p.gridId, 'screening', 'person', p.id, {test: r.test});
    toast(bad ? 'Saved. Follow-up added to the visit plan.' : 'Saved.'); route();
  }

  function assessScreen(formId, tType, tId) {
    const f = AS.findForm(lib(), formId), t = targetInfo(tType, tId);
    if (!f || !t) return notFound();
    const g = S.get('grids', t.gridId);
    crumbs([[g.code, '#/grid/' + g.id + '/scores'], [t.name, t.back], [f.title, '']]);
    const prev = formId === 'env_measure' ? null : AS.latest(S.list('responses', {targetId: tId}), formId, tId);
    const qs = f.questions(t.ctx);
    const values = Object.assign({}, prev ? prev.values : {}, tType === 'person' ? {dob: t.rec.dob, sex: t.rec.sex} : {});
    if (formId === 'env_measure') {
      const lastM = S.list('responses', {gridId: g.id}).filter((r) => r.formId === 'env_measure').sort((a, b) => (a.at < b.at ? 1 : -1))[0];
      if (lastM) { values.device = lastM.values.device; values.zone = lastM.values.zone; }
    }
    const prefilled = prev ? Object.keys(prev.values).filter((k) => qs.some((q) => q.key === k)) : [];
    const ctxNow = () => Object.assign({when: new Date().toISOString()}, t.ctx);
    form({title: f.icon + ' ' + f.title, sub: f.why + (prev ? ' Answers marked "check" are from ' + fmt(prev.date) + ': change only what is different.' : ''), values, list: qs, prefilled, autoGps: qs.some((q) => q.type === 'gps'),
      top: formId === 'env_measure' ? `<details class="whytext" style="display:block"><summary>How to measure</summary><p>${esc(AS.PROTOCOL.points)}</p><p><b>Noise:</b> ${esc(AS.PROTOCOL.noise)}</p><p><b>PM2.5:</b> ${esc(AS.PROTOCOL.pm)}</p><p><b>Heat:</b> ${esc(AS.PROTOCOL.heat)}</p></details>` : '',
      bottom: '<div id="live" class="zline"></div>',
      onChange: (v, el) => { try { $('#live', el).innerHTML = 'Score now: ' + scoreLine(f.score(v, ctxNow())); } catch (e) { /* incomplete */ } },
      onSave: async (v) => {
        const vals = Object.fromEntries(qs.filter((q) => v[q.key] !== undefined && F.visible(q, v)).map((q) => [q.key, v[q.key]]));
        const at = new Date().toISOString();
        const result = plain(f.score(vals, Object.assign({}, t.ctx, {when: at})));
        const pt = vals.gps && C.hasPoint(vals.gps) ? {lat: vals.gps.lat, lon: vals.gps.lon} : {};
        const r = await S.save('responses', Object.assign({formId, formTitle: f.title, targetType: tType, targetId: tId, gridId: t.gridId, date: C.today(), at, values: vals, result, personName: tType === 'person' ? t.rec.name : '', formVersion: FORM_VERSION}, pt));
        await logVisit(t.gridId, 'assess', tType, tId, {formId});
        toast('Saved: ' + (result.label || result.band + ' risk')); go('#/response/' + r.id);
      }});
  }

  function responseScreen(id) {
    const r = S.get('responses', id);
    if (!r) return notFound();
    const f = AS.findForm(lib(), r.formId), t = targetInfo(r.targetType, r.targetId), g = S.get('grids', r.gridId);
    crumbs([[g.code, '#/grid/' + g.id + '/scores'], [t ? t.name : '?', t ? t.back : ''], [r.formTitle, '']]);
    const qs = f ? f.questions(t ? t.ctx : {}) : [];
    const lbl = (k) => (qs.find((q) => q.key === k) || {label: k}).label;
    const acts = r.result.actions || [];
    view.innerHTML = `<div class="card"><h1>${esc(r.formTitle)}</h1><p class="sub">${esc(t ? t.name : '')} · ${fmt(r.date)} · by ${esc(r.by || '')}</p>
      <p>${scoreLine(r.result)}</p>
      ${acts.length ? `<h2>What to do</h2><ul>${acts.map((a) => `<li>${esc(a.text)}</li>`).join('')}</ul><details class="refs"><summary>References</summary><ul>${refList([...new Set([].concat(...acts.map((a) => a.refs || [])))])}</ul></details>
      <div class="row"><button class="btn" id="plan">Plan these actions</button></div>` : '<p class="sub">No action needed from this assessment.</p>'}
      <div class="row">${r.formId !== 'screening' ? `<a class="btn ghost" href="#/assess/${r.formId}/${r.targetType}/${r.targetId}">Repeat</a>` : ''}${t ? `<a class="btn ghost" href="${t.back}">Back</a>` : ''}</div></div>
      <details class="card"><summary><b>Answers</b></summary><dl class="kv">${Object.entries(r.values).map(([k, v]) => `<dt>${esc(lbl(k))}</dt><dd>${esc(Array.isArray(v) ? v.map((x) => (x === 'none' ? 'None' : x)).join(', ') : v && typeof v === 'object' ? (v.lat ? (+v.lat).toFixed(5) + ', ' + (+v.lon).toFixed(5) : JSON.stringify(v)) : v)}</dd>`).join('')}</dl></details>`;
    const p = $('#plan');
    if (p) p.addEventListener('click', async () => {
      await S.save('tasks', {gridId: r.gridId, title: r.formTitle + ': ' + (t ? t.name : ''), detail: acts.map((a) => a.text).join(' · '), why: (r.result.items || []).join('; '), due: C.addDays(C.today(), r.result.band === 'high' ? 7 : 30), level: r.result.band === 'high' ? 'high' : 'routine', status: 'open', source: 'resp_' + r.id, targets: [{type: r.targetType, id: r.targetId}]});
      await S.save('decisions', {gridId: r.gridId, key: 'resp_' + r.id, title: r.formTitle, status: 'planned', date: C.today(), by: me().name});
      toast('Added to the visit plan.'); go('#/grid/' + r.gridId + '/plan');
    });
  }

  function tabScores(t, b) {
    const gs = AS.gridScore(b);
    const sp = AS.screeningPlan(b.people, b.responses, b.grid);
    const schools = AS.schoolPlan(b.grid.centre || C.centre(b.houses), b.places, b.responses);
    const meas = b.responses.filter((r) => r.formId === 'env_measure').sort((a, c) => (a.at < c.at ? 1 : -1));
    const lvl = (l) => (l ? `<span class="pill" style="background:${LEVEL_COL[l.level]};color:#fff">${esc(l.value)}</span>` : '-');
    const recent = (id, days) => b.responses.filter((r) => r.formId === id && C.daysBetween(r.date, C.today()) <= days);
    const avg = (xs) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null);
    const latestBy = (list) => Object.values(list.reduce((m, r) => { if (!m[r.targetId] || m[r.targetId].date < r.date) m[r.targetId] = r; return m; }, {}));
    const dietL = latestBy(recent('diet24', 365)), hhL = latestBy(recent('household_diet', 365)), persL = latestBy(recent('personal', 365));
    const stat = (v, l, cls) => `<div class="stat ${cls || ''}"><b>${v == null ? '-' : v}</b><span>${l}</span></div>`;
    const every = AS.measureInterval(new Date().getMonth() + 1);
    const lastMeas = meas[0];
    const unassessed = gs.houses.filter((h) => h.score == null).length;
    const met = dietL.filter((r) => r.result.score >= 5).length;
    const g2 = AS.suggest(lib(), 'grid', b.grid, {}, b.responses.filter((r) => r.targetId === b.grid.id)).filter((s) => s.formId !== 'env_measure');
    t.innerHTML = `<div class="card"><div class="row sb"><h2>Grid risk profile</h2>${bandPill(gs.tier, gs.tier + ' priority grid')}</div>
      <div class="stats">${gs.parts.map((p) => stat(p.value == null ? null : p.value + p.unit, p.name, gs.flagged.includes(p) ? 'red' : '')).join('')}</div>
      <p class="sub">Red = beyond the action level. ${gs.assessed} houses have a score; ${gs.noChecklist} still need the house environment checklist.</p></div>
      <div class="card"><div class="row sb"><h2>📟 Environment measurements</h2><a class="btn small" href="#/assess/env_measure/grid/${b.grid.id}">+ Measurement</a></div>
      <p class="sub">This month: measure every <b>${every === 1 ? 'day (heat season)' : every === 7 ? 'week (winter / burning season)' : 'month'}</b> at the fixed points. ${lastMeas ? 'Last: ' + fmt(lastMeas.date) + (C.daysBetween(lastMeas.date, C.today()) >= every ? ' <span class="pill warn">due</span>' : ' <span class="pill ok">done</span>') : '<span class="pill warn">none yet</span>'} · See them as layers on the Map tab.</p>
      ${meas.length ? `<table class="vtable"><tr><th>When</th><th>Point</th><th>Noise dB(A)</th><th>PM2.5</th><th>Heat index °C</th></tr>${meas.slice(0, 12).map((r) => `<tr><td><a href="#/response/${r.id}">${fmt(r.date)} ${esc((r.at || '').slice(11, 16))}</a></td><td>${esc(r.values.point)}</td><td>${lvl(r.result.layers.noise)}</td><td>${lvl(r.result.layers.pm25)}</td><td>${lvl(r.result.layers.heat)}</td></tr>`).join('')}</table>` : ''}
      <details><summary>Measuring protocol</summary><p class="sub">${esc(AS.PROTOCOL.points)}</p><p class="sub"><b>Noise:</b> ${esc(AS.PROTOCOL.noise)}</p><p class="sub"><b>PM2.5:</b> ${esc(AS.PROTOCOL.pm)}</p><p class="sub"><b>Heat:</b> ${esc(AS.PROTOCOL.heat)}</p></details></div>
      <div class="card"><h2>🩺 Community screening plan</h2><p class="sub">Low-cost screenings for this grid's people: who is eligible, how many are covered, and whether a camp is worth it. Costs are rough consumables per person.</p>
      <table class="vtable"><tr><th>Screening</th><th>Eligible</th><th>Covered</th><th>Abnormal</th><th>Plan</th><th></th></tr>${sp.map((s) => `<tr><td><b>${esc(s.label)}</b><br><small>${esc(s.who)} · every ${s.interval ? Math.round(s.interval / 30.4) + ' months' : 'once'} · ${esc(s.by)}</small></td><td>${s.eligible}</td><td>${s.coverage}%</td><td>${s.positive ? `<span class="pill red">${s.positive}</span>` : 0}</td><td><small>${esc(s.mode)}${s.totalCost ? ' · about ₹' + s.totalCost : ''}</small></td><td>${s.due.length ? `<button class="btn small ghost" data-camp="${s.id}">Plan</button>` : ''}</td></tr>`).join('')}</table></div>
      <div class="card"><h2>🏫 Schools and Anganwadis within 2 km</h2><div class="list">${schools.map((s) => `<div class="item"><span class="ic">${icon(s.place.type)}</span><span class="grow"><b>${esc(s.place.name || '')}</b><small>${C.distanceText(s.distance)} · ${s.last ? 'last RBSK screening ' + fmt(s.last.values.date || s.last.date) : 'no screening recorded'}</small></span><span class="end">${s.isDue ? '<span class="pill warn">due</span> ' : ''}<a class="btn small ghost" href="#/assess/school_screen/place/${s.place.id}">Record</a></span></div>`).join('') || '<p class="empty">Map schools and Anganwadis in Places to plan screening.</p>'}</div></div>
      <div class="card"><h2>🍛 Diet and habits (last 12 months)</h2><div class="stats">
        ${stat(avg(dietL.map((r) => r.result.score)), 'mean dietary diversity score (' + dietL.length + ' people)')}
        ${stat(dietL.length ? Math.round((met / dietL.length) * 100) + '%' : null, 'met minimum dietary diversity (5+ groups)', dietL.length && met / dietL.length < 0.5 ? 'warn' : '')}
        ${stat(avg(hhL.map((r) => r.result.score)), 'mean household dietary diversity (HDDS, of 12)')}
        ${stat(avg(hhL.map((r) => (r.result.perPerson || {}).oil).filter((x) => x != null)), 'oil, g per person a day')}
        ${stat(avg(hhL.map((r) => (r.result.perPerson || {}).salt).filter((x) => x != null)), 'salt, g per person a day (WHO < 5)')}
        ${stat(persL.length ? Math.round((persL.filter((r) => /tobacco/i.test((r.result.items || []).join())).length / persL.length) * 100) + '%' : null, 'tobacco users (' + persL.length + ' asked)')}
        ${stat(persL.filter((r) => /AUDIT-C/.test((r.result.items || []).join())).length, 'hazardous drinking (AUDIT-C)')}
        ${stat(persL.filter((r) => /PHQ-2/.test((r.result.items || []).join())).length, 'possible depression (PHQ-2)')}</div></div>
      <div class="card"><h2>🏠 House risk scores</h2><p class="sub">0-100 from the environment checklist, behaviour checklist, larvae, crowding, water and fuel / toilet. Parts not yet assessed are left out.</p>
      <div class="list">${gs.houses.slice().sort((a, c) => (c.score ?? -1) - (a.score ?? -1)).map((h) => `<a class="item" href="#/house/${h.id}"><span class="ic">🏠</span><span class="grow"><b>House ${esc(h.houseNo)}</b></span><span class="end">${h.score == null ? bandPill('unknown') : bandPill(h.band, h.score + ' / 100')}</span></a>`).join('')}</div></div>
      ${g2.length ? `<div class="card"><h2>Grid forms</h2><div class="list">${g2.map((s) => `<a class="item" href="#/assess/${s.formId}/grid/${b.grid.id}"><span class="ic">${s.icon}</span><span class="grow"><b>${esc(s.title)}</b><small>${esc(s.reason)}</small></span></a>`).join('')}</div></div>` : ''}`;
    $$('[data-camp]', t).forEach((x) => x.addEventListener('click', async () => {
      const s = sp.find((y) => y.id === x.dataset.camp);
      const r = await ask('Plan: ' + s.label, `<p class="sub">${s.due.length} people due. ${esc(s.mode)}.</p>`, [{key: 'date', label: 'Date', type: 'date', value: C.addDays(C.today(), 7)}, {key: 'where', label: 'Where', type: 'text', value: s.due.length >= 15 ? 'Anganwadi centre' : 'House visits'}]);
      if (!r) return;
      await S.save('tasks', {gridId: b.grid.id, title: `${s.label} screening: ${s.due.length} people (${r.where})`, detail: `${s.tool}. Done by ${s.by}. Due: ${s.due.slice(0, 40).map((id) => (S.get('people', id) || {}).name).join(', ')}`, due: r.date, level: s.priority === 1 ? 'high' : 'routine', status: 'open', source: 'screen_' + s.id, targets: s.due.map((id) => ({type: 'person', id}))});
      toast('Added to the visit plan.'); route();
    }));
  }

  function formsScreen() {
    crumbs([['Forms and screening', '']]);
    const L = lib();
    const defs = S.list('formdefs');
    const tgt = {house: 'each house', person: 'each person', grid: 'each grid', place: 'school / Anganwadi'};
    view.innerHTML = `<div class="card"><div class="row sb"><h1>Forms</h1><a class="btn" href="#/formdef/new">+ New form</a></div>
      <p class="sub">The app suggests each form where it applies (by age, sex, pregnancy, place type) and when it is due again. High-risk results are rechecked within 3 months.</p>
      <div class="list">${L.map((f) => `<div class="item"><span class="ic">${f.icon}</span><span class="grow"><b>${esc(f.title)}</b><small>For ${esc(tgt[f.target])} · every ${Math.round(f.interval / 30.4)} months${f.custom ? ' · custom' : ''}</small><small>${esc(f.why)}</small></span>${f.custom ? `<span class="end"><a class="btn small ghost" href="#/formdef/${f.id.replace('custom_', '')}">Edit</a></span>` : ''}</div>`).join('')}</div>
      ${defs.filter((d) => d.status === 'archived').length ? `<p class="sub">${defs.filter((d) => d.status === 'archived').length} archived custom form(s).</p>` : ''}</div>
      <div class="card"><h2>🩺 Low-cost community screening</h2><p class="sub">Chosen because the condition is common or serious, a volunteer / ASHA / ANM can do the test cheaply, and treatment is free in the public system (Wilson-Jungner principles). Costs are rough consumables per person; check local prices.</p>
      <table class="vtable"><tr><th>Screening</th><th>Who</th><th>How often</th><th>Tool</th><th>₹ / person</th></tr>${AS.SCREENINGS.map((s) => `<tr><td><b>${esc(s.label)}</b> ${s.priority === 1 ? '<span class="pill red">high value</span>' : ''}<br><small>${esc(s.why)}</small></td><td>${esc(s.who)}</td><td>${s.interval ? (s.interval >= 365 ? Math.round(s.interval / 365) + ' y' : Math.round(s.interval / 30.4) + ' m') : 'once'}</td><td><small>${esc(s.tool)}</small></td><td>${s.cost || '~0'}</td></tr>`).join('')}</table>
      <details class="refs"><summary>References</summary><ul>${refList(['wilson1968'].concat(...AS.SCREENINGS.map((s) => s.refs)).filter((v, i, a) => a.indexOf(v) === i))}</ul></details></div>`;
  }
  function formdefScreen(id) {
    const isNew = id === 'new';
    const d = isNew ? {target: 'house', interval: 365, lines: 'Mosquito coil or repellent used daily | yesno | Yes, No* | Personal protection\nMain worry in this house | select | None, Water*, Waste*, Drain*, Dogs*'} : S.get('formdefs', id);
    if (!d) return notFound();
    crumbs([['Forms', '#/forms'], [isNew ? 'New form' : d.title, '']]);
    form({title: isNew ? 'New custom form' : 'Edit ' + d.title, sub: 'One question per line: Question | type | options | why. Types: yesno, select, multi, number, text, date. Put * after an option that means risk: the score counts those.', values: d,
      list: [{key: 'title', label: 'Form name', type: 'text', required: true, vital: true},
        {key: 'target', label: 'Filled for', type: 'select', options: ['house', 'person', 'grid', 'place'], required: true, vital: true},
        {key: 'interval', label: 'Repeat every (days)', type: 'number', vital: true},
        {key: 'why', label: 'Why this form (shown to the field staff)', type: 'text', vital: true},
        {key: 'lines', label: 'Questions', type: 'textarea', required: true, vital: true},
        {key: 'status', label: 'Status', type: 'select', options: ['active', 'archived']}],
      bottom: '<div id="live" class="zline"></div>',
      onChange: (v, el) => { try { const f = AS.parseCustom(Object.assign({id: 'p'}, v)); $('#live', el).textContent = '✓ ' + f.questions().length + ' questions, ' + f.questions().filter((q) => q.risky.length).length + ' scored.'; } catch (e) { $('#live', el).textContent = '⚠ ' + e.message; } },
      extraErrors: (v) => { try { AS.parseCustom(Object.assign({id: 'p'}, v)); return {}; } catch (e) { return {lines: e.message}; } },
      onSave: async (v) => { await S.save('formdefs', Object.assign({id: isNew ? undefined : id, by: me().name, status: v.status || 'active'}, v)); toast('Form saved. It now appears where it applies.'); go('#/forms'); }});
  }

  function govScreen() {
    crumbs([['Government data', '']]);
    const acc = {open: ['ok', 'download'], portal: ['', 'view / search online'], request: ['warn', 'on request']};
    const grids = S.list('grids');
    const pre = GD.TARGETS[q('target')] ? q('target') : 'facilities';
    const radiusFor = (k) => (k === 'facilities' ? 5000 : k === 'reference' ? 0 : 2000);
    const gtVal = () => ($('input[name="gt"]:checked') || {}).value || 'facilities';
    const sets = S.list('govdata').reduce((m, r) => { m[r.dataset] = (m[r.dataset] || 0) + 1; return m; }, {});
    view.innerHTML = `<div class="card"><h1>Government and open data</h1><p class="sub">Download (or request) the file, then import it here. Nothing is fetched automatically. Every imported record keeps its source and date; imported places are marked "needs visit" until the team checks them on the ground.</p>
      <div class="list">${GD.SOURCES.map((s) => `<div class="item"><span class="grow"><b>${esc(s.name)}</b> <span class="pill ${acc[s.access][0]}">${acc[s.access][1]}</span><small>${esc(s.what)}</small><small>${esc(s.how)}</small><small><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a> · imports as: ${esc((GD.TARGETS[s.mapsTo] || {}).label || s.mapsTo)}</small></span>${s.access === 'request' ? `<span class="end"><button class="btn small ghost" data-letter="${s.id}">Request letter</button></span>` : ''}</div>`).join('')}</div></div>
      <div class="card"><h2>Import a CSV</h2>
      <div class="field"><div class="lbl">1. What is in the file</div><div class="opts">${Object.entries(GD.TARGETS).map(([k, v]) => `<label class="opt"><input type="radio" name="gt" value="${k}"${k === pre ? ' checked' : ''}>${esc(v.label)}</label>`).join('')}</div>
        <div class="hint">Building footprints (Google Open Buildings) are imported on each grid's Map tab. Census and LGD tables go in as reference tables.</div></div>
      <div class="field"><label>2. Grid (for places and reference tables)</label><select id="gg">${grids.map((g) => `<option value="${g.id}"${g.id === q('grid') ? ' selected' : ''}>${esc(g.code)}</option>`).join('')}</select></div>
      <div class="row"><div class="field grow"><label>Keep rows within (metres of the grid centre, 0 = keep all)</label><input id="gr" type="number" value="${radiusFor(pre)}"></div><div class="field grow"><label>Source name</label><input id="gs" placeholder="e.g. NIN list Guntur, Nov 2026"></div></div>
      <div class="row"><label class="btn">3. Choose CSV file<input type="file" id="gf" accept=".csv,.txt" hidden></label><button class="btn ghost" id="gtpl">Blank template</button></div>
      <div id="gprev"></div></div>
      ${Object.keys(sets).length ? `<div class="card"><h2>Reference tables</h2><div class="list">${Object.entries(sets).map(([k, n]) => `<div class="item"><span class="grow"><b>${esc(k)}</b><small>${n} rows</small></span><span class="end"><button class="btn small ghost" data-xset="${esc(k)}">CSV</button></span></div>`).join('')}</div></div>` : ''}`;
    $$('[data-letter]').forEach((x) => x.addEventListener('click', () => {
      const s = GD.SOURCES.find((y) => y.id === x.dataset.letter);
      const villages = grids.map((g) => g.village).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ') || '[villages]';
      const txt = `To\nThe concerned officer (${s.name})\n\nSubject: Request for ${s.what.toLowerCase()} for community health surveillance\n\nSir / Madam,\nWe run a community health and environmental surveillance programme (CareGrid) in ${villages}. To plan home visits, screening and referrals, we request the ${s.what.toLowerCase()} for these villages, preferably as a CSV / Excel file with names, codes and GPS coordinates where available. Personal details of beneficiaries are not required. The data will be used only for public-health purposes and stored securely.\n\nYours faithfully,\n${me().name}\n${me().role || ''}`;
      ask('Request letter', `<textarea rows="14" style="width:100%">${esc(txt)}</textarea><p class="sub">Copy, edit and send on letterhead.</p>`, []);
    }));
    $$('[data-xset]').forEach((x) => x.addEventListener('click', () => PF.saveFile('govdata-' + x.dataset.xset.replace(/\W+/g, '_') + '.csv', EX.csv(S.list('govdata').filter((r) => r.dataset === x.dataset.xset).map((r) => Object.assign({lat: r.lat, lon: r.lon}, r.row))), 'text/csv')));
    $('#gtpl').addEventListener('click', () => PF.saveFile(gtVal().replace(':', '-') + '-template.csv', GD.template(gtVal()), 'text/csv'));
    $$('input[name="gt"]').forEach((x) => x.addEventListener('change', () => { $('#gr').value = radiusFor(gtVal()); $('#gprev').innerHTML = ''; $('#gf').value = ''; }));
    $('#gf').addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      let parsed;
      try { parsed = GD.parse(await file.text()); } catch (x) { return toast(x.message); }
      const target = gtVal(), tg = GD.TARGETS[target];
      let map = GD.guessColumns(parsed.head, target);
      const draw = () => {
        const g = S.get('grids', $('#gg').value) || {};
        let res;
        try { res = GD.toRecords(parsed, {target, map, source: $('#gs').value || file.name, centre: g.centre, radius: +$('#gr').value || 0, gridId: g.id, existing: target === 'facilities' ? S.list('facilities') : S.list('places', {gridId: g.id})}); } catch (x) { res = {error: x.message}; }
        $('#gprev').innerHTML = `<h2>Columns</h2><p class="sub">${parsed.rows.length} rows. Check which column fills each field.</p>${Object.keys(tg.cols).map((f) => `<div class="row"><span style="flex:1">${esc(f)}${tg.need.includes(f) ? ' *' : ''}</span><select data-col="${f}" style="flex:2"><option value="">(none)</option>${parsed.head.map((h) => `<option${map[f] === h ? ' selected' : ''}>${esc(h)}</option>`).join('')}</select></div>`).join('')}
          ${res.error ? `<p class="err">${esc(res.error)}</p>` : `<p><b>${res.records.length}</b> to import · ${res.duplicates} already there · ${res.skipped.length} skipped${res.skipped.length ? ' (' + esc([...new Set(res.skipped.map((s) => s.reason))].join('; ')) + ')' : ''}</p>
          <table class="vtable">${res.records.slice(0, 5).map((r) => `<tr><td>${esc(r.rec.name)}</td><td>${esc(r.rec.level ? C.levelOf(r.rec.level).label : r.rec.type || '')}</td><td>${r.rec.lat ? 'GPS' : '<span class="pill warn">no GPS</span>'}</td></tr>`).join('')}</table>
          <button class="btn" id="gdo"${res.records.length ? '' : ' disabled'}>Import ${res.records.length}</button>`}`;
        $$('[data-col]').forEach((s) => s.addEventListener('change', () => { map = Object.assign({}, map, {[s.dataset.col]: s.value || undefined}); draw(); }));
        const d = $('#gdo');
        if (d) d.addEventListener('click', async () => { d.disabled = true; for (const r of res.records) await S.save(r.col, r.rec); toast('Imported ' + res.records.length + '.'); govScreen(); });
      };
      draw();
      ['#gg', '#gr', '#gs'].forEach((s) => $(s).addEventListener('change', draw));
    });
  }

  /* ---------- House → families → people ---------- */
  function houseScreen(id) {
    const h = S.get('houses', id);
    if (!h) return notFound();
    const g = S.get('grids', h.gridId);
    crumbs([[g.code, '#/grid/' + g.id + '/houses'], ['House ' + h.houseNo, '']]);
    const fams = S.list('families', {houseId: id});
    const ppl = S.list('people', {houseId: id});
    const living = active(ppl);
    const crowd = F.crowding(h, living.length);
    const lastV = S.list('visits', {targetId: id}).map((v) => v.date).sort().slice(-1)[0];
    const flags = (p) => {
      const f = [];
      if (!F.isActive(p)) f.push(`<span class="pill">${p.status === 'died' ? 'died' : 'left'} ${fmt(p.exit && p.exit.date)}</span>`);
      else {
        if (SV.isPregnant(p)) f.push('<span class="pill warn">pregnant</span>');
        if (p.dob && C.ageDays(p.dob) < 7 * 365 && V.toGive(p).some((v) => v.state !== 'upcoming')) f.push('<span class="pill red">vaccine due</span>');
        if (p.dob && V.zeroDose(p)) f.push('<span class="pill red">zero-dose</span>');
        const g2 = SV.lastGrowth(p); if (g2 && g2.flags[0]) f.push(`<span class="pill ${g2.flags[0].level === 'red' ? 'red' : 'warn'}">${g2.flags[0].code}</span>`);
        (p.conditions || []).filter((c) => c !== 'none').forEach((c) => f.push(`<span class="pill">${esc(c)}</span>`));
      }
      return f.join(' ');
    };
    view.innerHTML = `<div class="card"><div class="row sb"><div><h1>House ${esc(h.houseNo)}</h1><p class="sub">${esc(g.code)} · ${living.length} people · ${esc(h.houseType || '')} · ${lastV ? 'last visit ' + fmt(lastV) : 'not visited yet'}</p></div>
      <div class="row"><button class="btn" id="nochange">✓ Revisit: no change</button><a class="btn ghost" href="#/edit/house/${id}">Edit house</a></div></div>
      <div class="row">${crowd.overcrowded ? `<span class="pill red">Overcrowded: ${crowd.perRoom ?? '-'} per room, ${crowd.sqftPer ?? '-'} sq ft per person</span>` : crowd.perRoom ? `<span class="pill ok">${crowd.perRoom} per room</span>` : ''}
        ${+h.containersPositive > 0 ? `<span class="pill red">Larvae in ${h.containersPositive} of ${h.containersWet} containers (${fmt(h.entoDate)})</span>` : h.entoDate ? `<span class="pill ok">No larvae (${fmt(h.entoDate)})</span>` : ''}
        ${h.water ? `<span class="pill">${esc(h.water)}</span>` : ''}${h.toilet ? `<span class="pill${h.toilet === 'Open defecation' ? ' red' : ''}">${esc(h.toilet)}</span>` : ''}${h.fuel ? `<span class="pill${/Wood|Coal|Kerosene/.test(h.fuel) ? ' warn' : ''}">${esc(h.fuel)}</span>` : ''}</div>
      ${(() => { const r = AS.houseRisk(h, {responses: S.list('responses', {targetId: id}), crowding: crowd}); return r.score == null ? '' : `<p>House risk score: ${bandPill(r.band, r.score + ' / 100' + (r.complete ? '' : ' (partly assessed)'))}</p>`; })()}
      <div class="row"><button class="btn small ghost" id="ento">🦟 Container check</button><a class="btn small ghost" href="#/new/case?house=${id}">🤒 Report illness</a><a class="btn small ghost" href="#/new/family?house=${id}">+ Family</a></div></div>
      ${formsCard('house', h, {overcrowded: crowd.overcrowded, farWater: +h.waterTime > 30})}
      ${fams.map((f) => {
        const members = ppl.filter((p) => p.familyId === f.id).sort((a, c) => (F.isActive(c) - F.isActive(a)) || a.personNo - c.personNo);
        return `<div class="card fam"><div class="row sb"><div><h2>Family of ${esc(f.head)}</h2><p class="sub">${esc(f.rationCard || '')} · PM-JAY ${esc(f.pmjay || '-')} · consent ${esc(f.consent || '-')}</p></div>
          <div class="row"><a class="btn small" href="#/new/person?family=${f.id}">+ Person</a><a class="btn small ghost" href="#/edit/family/${f.id}">Edit</a><button class="btn small ghost" data-movefam="${f.id}">Move family</button></div></div>
          <div class="list">${members.map((p) => `<a class="item${F.isActive(p) ? '' : ' left'}" href="#/person/${p.id}"><span class="ic">${p.sex === 'F' ? '👩' : '👨'}</span><span class="grow"><b>${esc(p.name)}</b><small>${esc(p.relation || '')} · ${esc(sexAge(p))} · ${esc(p.hdssId || '')}</small><small>${flags(p)}</small></span></a>`).join('') || '<p class="empty">No members yet.</p>'}</div></div>`;
      }).join('') || `<div class="card empty">No family recorded. <a href="#/new/family?house=${id}">Add the family living here</a>.</div>`}`;
    $('#nochange').addEventListener('click', async () => { await logVisit(h.gridId, 'house', 'house', id, {note: 'No change'}); toast('Visit saved: no change.'); route(); });
    $('#ento').addEventListener('click', async () => {
      const r = await ask('Container check', '<p class="sub">Count wet containers in and around the house (drums, tanks, coolers, pots, tyres). Empty them after checking.</p>', [{key: 'wet', label: 'Wet containers checked', type: 'number', value: '0'}, {key: 'pos', label: 'With larvae', type: 'number', value: '0'}]);
      if (!r) return;
      if (+r.pos > +r.wet) return toast('Containers with larvae cannot be more than those checked.');
      await S.save('houses', {id, containersWet: +r.wet, containersPositive: +r.pos, entoDate: C.today()});
      await logVisit(h.gridId, 'house', 'house', id, {ento: {wet: +r.wet, positive: +r.pos}});
      toast(+r.pos ? 'Saved. Larvae found: show the family how to empty and cover containers.' : 'Saved. No larvae.'); route();
    });
    $$('[data-movefam]').forEach((x) => x.addEventListener('click', () => moveFamily(x.dataset.movefam)));
  }

  /** Pick a house in my grids (for moves). */
  async function pickHouse(title, currentGridId) {
    const grids = S.list('grids');
    const opts = [];
    for (const g of grids.sort((a, b) => (a.id === currentGridId ? -1 : b.id === currentGridId ? 1 : 0))) for (const h of S.list('houses', {gridId: g.id}).sort((a, b) => a.houseNo - b.houseNo)) opts.push([h.id, `${g.code} · House ${h.houseNo} · ${S.list('families', {houseId: h.id}).map((f) => f.head).join(', ')}`]);
    const r = await ask(title, '', [{key: 'house', label: 'Move to house', type: 'select', options: opts}, {key: 'reason', label: 'Reason', type: 'select', options: ['Shifted house', 'Marriage', 'Family split', 'Wrong house recorded', 'Other']}]);
    return r && Object.assign(r, {h: S.get('houses', r.house)});
  }
  async function moveFamily(fid) {
    const f = S.get('families', fid);
    const r = await pickHouse('Move the family of ' + f.head, f.gridId);
    if (!r || r.h.id === f.houseId) return;
    for (const p of S.list('people', {familyId: fid})) await S.save('people', F.movePerson(p, {houseId: r.h.id, familyId: fid, gridId: r.h.gridId}, r.reason));
    await S.save('families', {id: fid, houseId: r.h.id, gridId: r.h.gridId, history: (f.history || []).concat({date: C.today(), type: 'move', fromHouse: f.houseId, toHouse: r.h.id, reason: r.reason})});
    toast('Family moved. HDSS IDs stay the same.'); go('#/house/' + r.h.id);
  }

  function personScreen(id) {
    const p = S.get('people', id);
    if (!p) return notFound();
    const h = S.get('houses', p.houseId), g = S.get('grids', p.gridId), fam = S.get('families', p.familyId);
    crumbs([[g.code, '#/grid/' + g.id + '/houses'], ['House ' + (h ? h.houseNo : '?'), '#/house/' + p.houseId], [p.name, '']]);
    const age = C.ageDays(p.dob);
    const vs = p.dob && age < 7 * 365.25 ? V.status(p) : [];
    const gr = (p.growth || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    const ev = S.list('events', {personId: id}).sort((a, b) => (a.onset < b.onset ? 1 : -1));
    const vis = S.list('visits', {targetId: id}).sort((a, b) => (a.date < b.date ? 1 : -1));
    const preg = SV.isPregnant(p);
    const conds = (p.conditions || []).filter((c) => C.FOLLOW_CONDITIONS.includes(c));
    const pnc = p.delivered && C.daysBetween(p.delivered, C.today()) <= 45;
    view.innerHTML = `<div class="card"><div class="row sb"><div><h1>${esc(p.name)}</h1><p class="sub">${esc(p.relation || '')} in family of ${esc(fam ? fam.head : '-')} · ${esc(sexAge(p))}${p.dob ? ' · born ' + fmt(p.dob) : ''}</p></div><a class="btn small ghost" href="#/edit/person/${id}">Edit</a></div>
      <div class="hdss">${esc(p.hdssId || 'No HDSS ID')}</div>
      ${!F.isActive(p) ? `<div class="alert"><b>${p.status === 'died' ? 'Died' : 'Left'} on ${fmt(p.exit.date)}</b><span>${esc(p.exit.reason)}</span></div>` : ''}
      <div class="row">${F.isActive(p) ? `<button class="btn small ghost" id="mv">↔ Move to another family / house</button><button class="btn small ghost" id="split">New family from this person</button><button class="btn small ghost" id="exit">Left / died</button>` : '<button class="btn small" id="back">Came back / rejoin</button>'}
        <a class="btn small ghost" href="#/new/case?person=${id}">🤒 Report illness</a></div></div>
      ${preg ? `<div class="card"><h2>🤰 Pregnancy</h2><p>${Math.floor(C.daysBetween(p.lmp, C.today()) / 7)} weeks · EDD ${fmt(C.addDays(p.lmp, 280))}</p><p class="sub">ANC visits: ${vis.filter((v) => v.kind === 'anc').map((v) => fmt(v.date)).join(', ') || 'none recorded'}</p><button class="btn small" data-visit="anc">ANC contact done today</button></div>` : ''}
      ${pnc ? `<div class="card"><h2>👶 Newborn & postnatal care</h2><p>Delivered ${fmt(p.delivered)} (day ${C.daysBetween(p.delivered, C.today())})</p><p class="sub">Visits: ${vis.filter((v) => v.kind === 'pnc').map((v) => fmt(v.date)).join(', ') || 'none'}</p><button class="btn small" data-visit="pnc">Home visit done today</button></div>` : ''}
      ${conds.length ? `<div class="card"><h2>💊 Follow-up: ${esc(conds.join(', '))}</h2><p class="sub">Last: ${fmt((vis.find((v) => v.kind === 'ncd') || {}).date) || 'never'}</p><button class="btn small" data-visit="ncd">Follow-up done today (drugs, BP / sugar checked)</button></div>` : ''}
      ${vs.length ? `<div class="card"><div class="row sb"><h2>💉 Vaccines</h2><button class="btn small ghost" id="card">Card seen: all up to date</button></div><table class="vtable">${vs.map((v) => `<tr><td>${esc(v.label)}</td><td class="${v.state}">${v.state === 'given' ? '✓ ' + fmt(v.givenOn) : (v.state === 'missed' ? 'past age limit: catch-up as advised by MO' : esc(v.state) + ' · ' + fmt(v.due))}</td><td>${['due', 'overdue', 'upcoming'].includes(v.state) ? `<button class="btn small ghost" data-vax="${v.id}">Given today</button>` : ''}</td></tr>`).join('')}</table></div>` : ''}
      ${p.dob && age < 1826 ? `<div class="card"><h2>📏 Growth</h2><div class="row"><input id="w" type="number" step="0.1" inputmode="decimal" placeholder="Weight kg"><input id="ht" type="number" step="0.1" inputmode="decimal" placeholder="${G.position(age) === 'lying' ? 'Length (lying) cm' : 'Height (standing) cm'}"><input id="mu" type="number" step="0.1" inputmode="decimal" placeholder="MUAC cm"${age < 183 ? ' hidden' : ''}></div><div id="z" class="zline">Measure ${G.position(age) === 'lying' ? 'lying down (under 2 years)' : 'standing (2 years and over)'}.</div><button class="btn small" id="savegrowth">Save measurement</button>
        <table class="vtable">${gr.map((m) => { const a = G.assess({ageDays: C.ageDays(p.dob, m.date), sex: p.sex, weightKg: m.weightKg, heightCm: m.heightCm, measured: m.measured, muacCm: m.muacCm}); return `<tr><td>${fmt(m.date)}</td><td>${m.weightKg || '-'} kg · ${m.heightCm || '-'} cm${m.muacCm ? ' · MUAC ' + m.muacCm : ''}</td><td>WAZ ${a.waz ?? '-'} · HAZ ${a.haz ?? '-'} · WHZ ${a.whz ?? '-'}</td><td>${a.flags.map((f) => `<span class="pill ${f.level === 'red' ? 'red' : 'warn'}">${f.code}</span>`).join(' ')}</td></tr>`; }).join('')}</table></div>` : ''}
      ${F.isActive(p) ? screeningCard(p) + formsCard('person', p, Object.assign(AS.personCtx(p), {pregnant: preg, conditions: conds})) : ''}
      <div class="card"><h2>Illness reports</h2><div class="list">${ev.map((e) => `<a class="item" href="#/edit/event/${e.id}"><span class="ic">🤒</span><span class="grow"><b>${esc(C.syndrome(e.syndrome).label)}</b><small>Onset ${fmt(e.onset)}${e.lab ? ' · ' + esc(e.lab) : ''}${e.referredTo ? ' · referred to ' + esc(e.referredTo) : ''} · ${esc(e.outcome || 'outcome not recorded')}</small></span></a>`).join('') || '<p class="empty">None.</p>'}</div></div>
      ${(p.history || []).length ? `<details class="card"><summary><b>History (${p.history.length})</b></summary><div class="list">${p.history.map((x) => `<div class="item"><span class="grow"><b>${fmt(x.date)}: ${esc(x.type)}</b><small>${esc(x.reason || '')}${x.toHouse ? ' → house ' + esc((S.get('houses', x.toHouse) || {}).houseNo || '?') : ''}</small></span></div>`).join('')}</div></details>` : ''}`;
    const on = (sel, f) => { const el = $(sel); if (el) el.addEventListener('click', f); };
    $$('[data-visit]').forEach((b) => b.addEventListener('click', async () => { await logVisit(p.gridId, b.dataset.visit, 'person', id); toast('Visit saved.'); route(); }));
    $$('[data-vax]').forEach((b) => b.addEventListener('click', async () => { await S.save('people', {id, vaccines: Object.assign({}, p.vaccines, {[b.dataset.vax]: C.today()})}); await logVisit(p.gridId, 'imm', 'person', id, {vaccine: b.dataset.vax}); toast('Vaccine recorded.'); route(); }));
    on('#card', async () => { await S.save('people', {id, vaccines: F.vaccinesUpToDate(p), vaccinesApprox: true}); toast('Marked up to date (dates = due dates, approximate).'); route(); });
    const zl = () => {
      const a = G.assess({ageDays: age, sex: p.sex, weightKg: +$('#w').value || null, heightCm: +$('#ht').value || null, measured: G.position(age), muacCm: +($('#mu') || {}).value || null});
      $('#z').innerHTML = `WAZ <b>${a.waz ?? '-'}</b> · HAZ <b>${a.haz ?? '-'}</b> · WHZ <b>${a.whz ?? '-'}</b> ` + a.flags.map((f) => `<span class="pill ${f.level === 'red' ? 'red' : 'warn'}">${esc(f.text)}</span>`).join(' ');
    };
    ['#w', '#ht', '#mu'].forEach((s) => { const el = $(s); if (el) el.addEventListener('input', zl); });
    on('#savegrowth', async () => {
      const w = +$('#w').value, ht = +$('#ht').value, mu = +($('#mu') || {}).value;
      if (!w && !ht && !mu) return toast('Enter at least one measurement.');
      if ((w && (w < 0.5 || w > 40)) || (ht && (ht < 35 || ht > 130)) || (mu && (mu < 6 || mu > 25))) return toast('A value looks impossible. Check the units (kg, cm).');
      const a = G.assess({ageDays: age, sex: p.sex, weightKg: w, heightCm: ht, measured: G.position(age)});
      if ([a.waz, a.haz, a.whz].some((z) => z != null && Math.abs(z) > 5)) { const ok = await ask('Check this measurement', '<p>The z-score is beyond ±5, which is very unlikely. Measure again before saving.</p>', []); if (!ok) return; }
      await S.save('people', {id, growth: (p.growth || []).concat({date: C.today(), weightKg: w || null, heightCm: ht || null, muacCm: mu || null, measured: G.position(age)})});
      await logVisit(p.gridId, 'growth', 'person', id); toast('Measurement saved.'); route();
    });
    on('#mv', async () => {
      const r = await pickHouse('Move ' + p.name, p.gridId);
      if (!r) return;
      const fams = S.list('families', {houseId: r.h.id});
      const r2 = await ask('Which family in house ' + r.h.houseNo + '?', '', [{key: 'fam', label: 'Family', type: 'select', options: fams.map((f) => [f.id, 'Family of ' + f.head]).concat([['new', '+ Start a new family here']])}, {key: 'relation', label: 'Relation to the head', type: 'select', options: Object.keys(Q.RELATIONS), value: p.relation}]);
      if (!r2) return;
      let famId = r2.fam;
      if (famId === 'new') famId = (await S.save('families', {gridId: r.h.gridId, houseId: r.h.id, head: p.name, phone: p.phone || '', consent: (fam || {}).consent || ''})).id;
      await S.save('people', F.movePerson(p, {houseId: r.h.id, familyId: famId, gridId: r.h.gridId, relation: r2.relation}, r.reason));
      toast('Moved. HDSS ID kept: ' + (p.hdssId || '')); go('#/house/' + r.h.id);
    });
    on('#split', async () => {
      const r = await ask('Start a new family with ' + p.name + ' as head?', '<p class="sub">Use when a son or daughter sets up their own kitchen / ration card in the same house. Pick who moves with them on the next screen.</p>', []);
      if (!r) return;
      const nf = await S.save('families', {gridId: p.gridId, houseId: p.houseId, head: p.name, phone: p.phone || (fam || {}).phone || '', consent: (fam || {}).consent || ''});
      await S.save('people', F.movePerson(p, {houseId: p.houseId, familyId: nf.id, relation: 'Head'}, 'Family split'));
      const others = active(S.list('people', {familyId: p.familyId})).filter((x) => x.id !== id);
      if (others.length) {
        const pick = await ask('Who else moves to the new family?', `<div class="opts">${others.map((o) => `<label class="opt"><input type="checkbox" value="${o.id}" class="mvp">${esc(o.name)} (${esc(o.relation || '')})</label>`).join('')}</div>`, []);
        if (pick !== null) for (const box of $$('.mvp:checked')) { const o = S.get('people', box.value); await S.save('people', F.movePerson(o, {houseId: o.houseId, familyId: nf.id, relation: ''}, 'Family split')); }
      }
      toast('New family created.'); go('#/edit/family/' + nf.id);
    });
    on('#exit', async () => {
      const r = await ask(p.name + ' is no longer here', '<p class="sub">The record is kept (never deleted), but leaves visit plans and counts.</p>', [{key: 'reason', label: 'Why', type: 'select', options: F.EXIT_REASONS}, {key: 'date', label: 'Date', type: 'date', value: C.today()}]);
      if (!r) return;
      await S.save('people', F.exitPerson(p, r.reason, r.date));
      if (r.reason === 'Died') await S.save('events', {gridId: p.gridId, houseId: p.houseId, personId: id, syndrome: 'death', onset: r.date, date: C.today(), outcome: 'Died', notes: 'Recorded at exit'});
      toast('Saved.'); go('#/house/' + p.houseId);
    });
    on('#scr', () => recordScreening(p));
    on('#back', async () => { await S.save('people', F.returnPerson(p, null)); toast('Welcome back. Record is active again.'); route(); });
  }

  function placeScreen(id) {
    const p = S.get('places', id);
    if (!p) return notFound();
    const T = Q.PLACE_TYPES[p.type] || Q.PLACE_TYPES.other, g = S.get('grids', p.gridId);
    crumbs([[g.code, '#/grid/' + g.id + '/places'], [p.name || T.label, '']]);
    const vis = S.list('visits', {targetId: id}).sort((a, b) => (a.date < b.date ? 1 : -1));
    view.innerHTML = `<div class="card"><div class="row sb"><div><h1>${T.icon} ${esc(p.name || T.label)}</h1><p class="sub">${esc(T.label)} · last checked ${fmt(p.inspected) || 'never'} · ${p.status === 'closed' ? 'closed' : 'open'}</p></div>
      <div class="row"><a class="btn" href="#/edit/place/${id}">Inspect now</a>${p.status !== 'closed' ? '<button class="btn ghost" id="close">Close (fixed / gone)</button>' : ''}</div></div>
      ${C.placeRisky(p) ? '<div class="alert high"><b>Needs action</b></div>' : '<span class="pill ok">No problem found</span>'}
      <dl class="kv">${T.fields.map((f) => `<dt>${esc(f.label)}</dt><dd>${esc([].concat((p.fields || {})[f.key] || '-').join(', '))}</dd>`).join('')}<dt>Problems</dt><dd>${esc((p.checks || []).map((c) => (c === 'none' ? 'None' : c)).join(', ') || '-')}</dd></dl>
      <p class="sub"><b>Why this matters:</b> ${esc(T.why)}</p></div>
      ${p.type === 'breeding' ? vectorInfo(p) : ''}
      ${formsCard('place', p, {})}
      <div class="card"><div class="row sb"><h2>Inspections and actions</h2><button class="btn small ghost" id="act">+ Record an action</button></div><div class="list">${vis.map((v) => `<div class="item"><span class="grow"><b>${fmt(v.date)}</b>${v.fields && v.fields.larvae ? ` <span class="pill ${v.fields.larvae === 'No larvae' ? 'ok' : 'red'}">${esc(v.fields.larvae)}${v.fields.positive ? ' · ' + esc(v.fields.positive) + '/' + esc(v.fields.wet || '?') : ''}</span>` : ''}<small>${esc([].concat((v.fields || {}).action || [], v.intervention ? [v.intervention] : []).join(', '))}</small><small>${esc(v.by || '')} ${esc(v.note || '')}</small></span></div>`).join('') || '<p class="empty">None yet.</p>'}</div></div>`;
    const ab = $('#act');
    if (ab) ab.addEventListener('click', async () => {
      const r = await ask('Action at ' + (p.name || T.label), '<p class="sub">For work done without a full inspection (e.g. the panchayat cleaned the drain, fish released).</p>', [{key: 'what', label: 'What was done', type: 'select', options: (T.fields.find((f) => f.key === 'action') || {options: ['Cleaned', 'Repaired', 'Reported', 'Other']}).options}, {key: 'note', label: 'Details (who, quantity)', type: 'text'}, {key: 'date', label: 'Date', type: 'date', value: C.today()}]);
      if (!r) return;
      await S.save('visits', {gridId: p.gridId, kind: 'place', targetType: 'place', targetId: id, date: r.date || C.today(), intervention: r.what, note: r.note, formVersion: FORM_VERSION});
      toast('Action recorded. Recheck is planned.'); route();
    });
    const c = $('#close');
    if (c) c.addEventListener('click', async () => { await S.save('places', {id, status: 'closed', closedOn: C.today()}); await logVisit(p.gridId, 'place', 'place', id, {note: 'Closed'}); toast('Closed.'); route(); });
  }

  /* ---------- Forms for each kind ---------- */
  function q(param) { return new URLSearchParams(location.hash.split('?')[1] || '').get(param); }
  function editScreen(kind, id) {
    const isNew = id === 'new' || !id;
    if (kind === 'staff') {
      const s = isNew ? {} : S.get('staff', id);
      crumbs([['Staff', '#/staff'], [isNew ? 'New' : s.name, '']]);
      return form({title: isNew ? 'Add staff / volunteer' : 'Edit ' + s.name, values: s, list: [
        {key: 'name', label: 'Name', type: 'text', required: true, vital: true},
        {key: 'role', label: 'Role', type: 'select', options: ['Field staff', 'Volunteer', 'Supervisor', 'Admin'], required: true, vital: true},
        {key: 'phone', label: 'Phone', type: 'tel', vital: true}],
      onSave: async (v) => { const r = await S.save('staff', Object.assign({id: isNew ? undefined : id}, v)); if (!settings.staffId) { settings.staffId = r.id; saveSettings(); } toast('Saved.'); go(isNew && !S.list('grids').length ? '#/' : '#/staff'); }});
    }
    if (kind === 'grid') {
      const g = isNew ? {staffId: settings.staffId} : S.get('grids', id);
      crumbs(isNew ? [['New grid', '']] : [[g.code, '#/grid/' + id + '/about'], ['Edit', '']]);
      return form({title: isNew ? 'New grid' : 'Edit grid ' + g.code, sub: 'A grid is about 50-100 houses: one field staff member and one volunteer look after it.', values: Object.assign({}, g, {centre: g.centre && {lat: g.centre.lat, lon: g.centre.lon}}),
        list: Q.GRID.map((x) => Object.assign({}, x, {vital: true})).concat([{key: 'name', label: 'Short description', type: 'text', why: 'e.g. "Ward 4 east, behind the school"', refs: ['who_gis']}]),
        extraErrors: (v) => (S.list('grids').some((x) => x.code === v.code && x.id !== id) ? {code: 'This code is already used'} : {}),
        onSave: async (v) => { v.villageCode = String(v.villageCode || '').toUpperCase().slice(0, 2); v.centre = C.hasPoint(v.centre) ? {lat: v.centre.lat, lon: v.centre.lon} : g.centre || null; const r = await S.save('grids', Object.assign({id: isNew ? undefined : id, formVersion: FORM_VERSION}, v)); toast('Grid saved.'); go('#/grid/' + r.id + '/' + (isNew ? 'env' : 'about')); }});
    }
    if (kind === 'env') {
      const g = S.get('grids', id), e0 = S.list('envs', {gridId: id})[0] || {};
      const roll = q('fromHouses') ? AS.envFromHouses(bundle(id)).values : {};
      const e = Object.assign({}, e0, roll);
      crumbs([[g.code, '#/grid/' + id + '/env'], ['Environment', '']]);
      return form({title: 'Environment of ' + g.code, sub: 'Walk the grid with the volunteer. Counts can be approximate.' + (q('fromHouses') ? ' Answers marked "check" come from the house records.' : ''), values: e, prefilled: Object.keys(roll), list: Q.ENV.map((x) => Object.assign({}, x, {vital: true})),
        onSave: async (v) => { await S.save('envs', Object.assign({id: e0.id, gridId: id, updated: C.today(), formVersion: FORM_VERSION}, v)); toast('Environment saved.'); go('#/grid/' + id + '/env'); }});
    }
    if (kind === 'house') {
      const gridId = isNew ? q('grid') : S.get('houses', id).gridId;
      const g = S.get('grids', gridId), houses = S.list('houses', {gridId});
      const pre = isNew ? F.newHouse(houses) : {values: S.get('houses', id), copied: []};
      const bd = isNew && q('b') ? S.get('buildings', q('b')) : null;
      if (bd) { pre.values = Object.assign({}, pre.values, {lat: bd.lat, lon: bd.lon, gpsSource: 'building footprint'}); if (bd.areaM2) { pre.values.areaSqft = GI.sqft(bd.areaM2); pre.copied.push('areaSqft'); } pre.copied.push('gps'); }
      const values = Object.assign({}, pre.values, {gps: pointToGps(pre.values)});
      crumbs([[g.code, '#/grid/' + gridId + '/houses'], [isNew ? 'New house' : 'House ' + values.houseNo, '']]);
      return form({title: isNew ? 'New house' : 'House ' + values.houseNo, sub: isNew && pre.copied.length ? 'Answers marked "check" were copied from the last house in this grid. Change them if different.' : '', values, list: Q.HOUSE, prefilled: pre.copied, autoGps: isNew && !bd,
        taken: {houseNoTaken: houses.filter((h) => h.id !== id).map((h) => +h.houseNo)},
        onSave: async (v) => {
          const warn = GI.gpsWarnings(v.gps, g.centre || C.centre(houses), houses.filter((x) => x.id !== id));
          if (warn.length && !(await ask('Check the location', '<ul>' + warn.map((w) => '<li>' + esc(w) + '</li>').join('') + '</ul><p>Save anyway?</p>', []))) return;
          const rec = Object.assign({}, v, gpsToPoint(v.gps), {gridId, formVersion: FORM_VERSION}); delete rec.gps;
          if (bd) rec.buildingId = bd.id;
          if (v.containersWet !== '' && v.containersWet != null) rec.entoDate = C.today();
          const r = await S.save('houses', Object.assign({id: isNew ? undefined : id}, rec));
          if (bd) await S.save('buildings', {id: bd.id, houseId: r.id});
          await logVisit(gridId, 'house', 'house', r.id, rec.entoDate ? {ento: {wet: +v.containersWet || 0, positive: +v.containersPositive || 0}} : {});
          toast('House saved.'); go(isNew ? '#/new/family?house=' + r.id : '#/house/' + r.id);
        }});
    }
    if (kind === 'family') {
      const f = isNew ? {houseId: q('house')} : S.get('families', id);
      const h = S.get('houses', f.houseId), g = S.get('grids', h.gridId);
      crumbs([[g.code, '#/grid/' + g.id + '/houses'], ['House ' + h.houseNo, '#/house/' + h.id], [isNew ? 'New family' : 'Family of ' + f.head, '']]);
      return form({title: isNew ? 'Family in house ' + h.houseNo : 'Family of ' + f.head, sub: 'One family = one kitchen / ration card. A house can have more than one.', values: f, list: Q.FAMILY,
        onSave: async (v) => { const r = await S.save('families', Object.assign({id: isNew ? undefined : id, houseId: h.id, gridId: h.gridId, formVersion: FORM_VERSION}, v)); toast('Family saved.'); go(isNew && v.consent === 'Yes' ? '#/new/person?family=' + r.id : '#/house/' + h.id); }});
    }
    if (kind === 'person') {
      const fam = S.get('families', isNew ? q('family') : S.get('people', id).familyId);
      const h = S.get('houses', fam.houseId), g = S.get('grids', h.gridId);
      const inHouse = S.list('people', {houseId: h.id});
      const values = isNew ? F.newPerson(inHouse, fam) : Object.assign({}, S.get('people', id));
      const prefilled = isNew ? Object.keys(values).filter((k) => ['name', 'phone'].includes(k)) : [];
      crumbs([[g.code, '#/grid/' + g.id + '/houses'], ['House ' + h.houseNo, '#/house/' + h.id], [isNew ? 'New person' : values.name, '']]);
      if (fam.consent === 'No') { view.innerHTML = '<div class="card"><h1>No consent</h1><p>This family did not agree to keep health records. Only the house environment is recorded.</p><a class="btn ghost" href="#/house/' + h.id + '">Back</a></div>'; return; }
      return form({title: isNew ? 'Person in family of ' + fam.head : 'Edit ' + values.name, values, prefilled, list: Q.PERSON.filter((x) => !['vaccines', 'growth'].includes(x.type)),
        top: `<div class="hdss" id="hd">${esc(values.hdssId || C.hdssDisplay({village: g.villageCode, ward: g.ward, house: h.houseNo, person: values.personNo, sex: values.sex}))}</div>`,
        taken: {personNoTaken: inHouse.filter((p) => p.id !== id).map((p) => +p.personNo)},
        onChange: (v, el) => {
          // sex from relation, then live HDSS number (CRHA pattern)
          const s = F.sexFromRelation(v.relation);
          if (s && !v.sex) { const r = $(`input[name="f_sex"][value="${s}"]`, el); if (r) { r.checked = true; v.sex = s; } }
          if (!values.hdssId) $('#hd', el).textContent = C.hdssDisplay({village: g.villageCode, ward: g.ward, house: h.houseNo, person: v.personNo, sex: v.sex});
        },
        onSave: async (v) => {
          if (isNew) {
            const dup = S.list('people', {gridId: g.id}).find((p) => (p.name || '').trim().toLowerCase() === v.name.trim().toLowerCase() && p.sex === v.sex && (!v.dob || !p.dob || Math.abs(C.daysBetween(p.dob, v.dob)) < 730));
            if (dup && !(await ask('Possible duplicate', `<p><b>${esc(dup.name)}</b> (${esc(sexAge(dup))}) is already in house ${esc((S.get('houses', dup.houseId) || {}).houseNo)}. If it is the same person, cancel and use "Move" on their record instead.</p>`, []))) return;
          }
          if (v.pregnant !== 'Yes') v.lmp = '';
          const hdssId = values.hdssId || C.hdss({village: g.villageCode, ward: g.ward, house: h.houseNo, person: v.personNo, sex: v.sex});
          const r = await S.save('people', Object.assign({id: isNew ? undefined : id, houseId: h.id, familyId: fam.id, gridId: g.id, status: values.status || 'active', hdssId, formVersion: FORM_VERSION}, v));
          toast('Saved ' + v.name + '.');
          const again = isNew ? await ask('Add another person in this family?', '', []) : null;
          go(again ? '#/new/person?family=' + fam.id + '&t=' + Date.now() : '#/person/' + r.id);
        }});
    }
    if (kind === 'place') {
      const p = isNew ? {type: q('type'), gridId: q('grid'), status: 'open'} : S.get('places', id);
      const T = Q.PLACE_TYPES[p.type] || Q.PLACE_TYPES.other, g = S.get('grids', p.gridId);
      crumbs([[g.code, '#/grid/' + g.id + '/places'], [isNew ? 'New ' + T.label : p.name || T.label, '']]);
      const list = [{key: 'name', label: 'Name / landmark', type: 'text', vital: true, why: 'So anyone can find it again.', refs: ['who_gis']}, {key: 'gps', label: 'Location (GPS)', type: 'gps', vital: true, why: 'Places on the map show clusters next to cases.', refs: ['who_gis']}]
        .concat(T.fields.map((f) => Object.assign({}, f, {key: 'fx_' + f.key, vital: true})))
        .concat(T.checks.length ? [{key: 'checks', label: 'Problems seen (tick only what is wrong)', type: 'multi', options: ['none'].concat(T.checks), vital: true, required: true, why: T.why, refs: T.refs}] : [])
        .concat([{key: 'note', label: 'Note', type: 'text', why: 'Anything the next visitor should know.', refs: ['who_gis']}]);
      const values = Object.assign({name: p.name, gps: pointToGps(p), checks: p.checks || []}, Object.fromEntries(Object.entries(p.fields || {}).map(([k, v]) => ['fx_' + k, v])));
      return form({title: (isNew ? 'New: ' : 'Inspect: ') + T.icon + ' ' + (p.name || T.label), sub: T.why, values, list, autoGps: isNew,
        extraErrors: (v) => (T.checks.length ? (C.checkTicks(v.checks) ? {checks: C.checkTicks(v.checks)} : {}) : {}),
        onSave: async (v) => {
          const fields = {};
          for (const f of T.fields) fields[f.key] = v['fx_' + f.key];
          const r = await S.save('places', Object.assign({id: isNew ? undefined : id, gridId: p.gridId, type: p.type, name: v.name, fields, checks: v.checks || [], status: 'open', inspected: C.today(), formVersion: FORM_VERSION}, gpsToPoint(v.gps)));
          await logVisit(p.gridId, 'place', 'place', r.id, {note: v.note || '', fields, checks: v.checks || []});
          toast(C.placeRisky(r) ? 'Saved. This place needs action: see Alerts.' : 'Saved.'); go('#/grid/' + p.gridId + '/places');
        }});
    }
    if (kind === 'facility') {
      const f = isNew ? {level: 'phc', services: []} : S.get('facilities', id);
      crumbs([['Facilities', '#/facilities'], [isNew ? 'New' : f.name, '']]);
      return form({title: isNew ? 'Add a health facility' : f.name, values: Object.assign({}, f, {gps: pointToGps(f)}),
        list: [{key: 'name', label: 'Name', type: 'text', required: true, vital: true, why: 'As written on the board.', refs: ['iphs2022']}].concat(Q.FACILITY.map((x) => Object.assign({}, x, {vital: true})))
          .concat([{key: 'phone', label: 'Phone', type: 'tel', why: 'To call before referring.', refs: ['iphs2022']}, {key: 'hours', label: 'Timings', type: 'text', why: 'So patients are not sent when it is closed.', refs: ['iphs2022']}]),
        onSave: async (v) => { const rec = Object.assign({}, v, gpsToPoint(v.gps)); delete rec.gps; await S.save('facilities', Object.assign({id: isNew ? undefined : id}, rec)); toast('Saved.'); go('#/facilities'); }});
    }
    if (kind === 'case' || kind === 'event') {
      const e = isNew ? {} : S.get('events', id);
      const person = S.get('people', isNew ? q('person') : e.personId);
      const houseId = person ? person.houseId : isNew ? q('house') : e.houseId;
      const h = S.get('houses', houseId), g = S.get('grids', h.gridId);
      const members = active(S.list('people', {houseId}));
      crumbs([[g.code, '#/grid/' + g.id + '/alerts'], ['House ' + h.houseNo, '#/house/' + h.id], ['Illness', '']]);
      return form({title: 'Illness report', sub: 'Case definitions follow IDSP. Report every case, even if it seems minor.', values: Object.assign({personId: person ? person.id : '', onset: C.today()}, e),
        list: [{key: 'personId', label: 'Who is ill', type: 'select', options: members.map((m) => m.id), vital: true, required: true, why: 'Links the case to the person and house for clusters and follow-up.', refs: ['idsp']}].concat(Q.CASE.map((x) => Object.assign({}, x, {vital: true}))),
        onChange: (v, el) => { const s = $('#f_personId', el); if (s && !s.dataset.named) { s.dataset.named = 1; [...s.options].forEach((o) => { const m = S.get('people', o.value); if (m) o.textContent = m.name + ' (' + sexAge(m) + ')'; }); } },
        onSave: async (v) => {
          const r = await S.save('events', Object.assign({id: isNew ? undefined : id, gridId: g.id, houseId, date: e.date || C.today(), formVersion: FORM_VERSION}, v));
          if (v.referredTo && v.referredTo !== e.referredTo) await logVisit(g.id, 'referral', 'event', r.id, {note: 'Referred'});
          const s = C.syndrome(v.syndrome);
          toast(s.notify ? s.label + ': tell the MO today (see Alerts).' : 'Saved.');
          go('#/grid/' + g.id + '/alerts');
        }});
    }
    notFound();
  }

  /* ---------- Lists and settings ---------- */
  function facilitiesScreen() {
    crumbs([['Health facilities', '']]);
    const list = S.list('facilities').sort((a, b) => C.levelOf(a.level).rank - C.levelOf(b.level).rank);
    view.innerHTML = `<div class="card"><div class="row sb"><h1>Health facilities</h1><div class="row"><a class="btn ghost" href="#/govdata?target=facilities">⬆ Import from file</a><a class="btn" href="#/edit/facility/new">+ Facility</a></div></div><p class="sub">Shared by all grids. Services decide where the app suggests referring.</p>
      <div class="list">${list.map((f) => `<a class="item" href="#/edit/facility/${f.id}"><span class="ic">✚</span><span class="grow"><b>${esc(f.name)}</b><small>${esc(C.levelOf(f.level).label)}</small><small>${esc((f.services || []).join(', '))}</small></span>${C.hasPoint(f) ? '' : '<span class="pill warn">no GPS</span>'}</a>`).join('') || '<p class="empty">None yet.</p>'}</div></div>`;
  }
  function staffScreen() {
    crumbs([['Staff & volunteers', '']]);
    const grids = S.list('grids');
    view.innerHTML = `<div class="card"><div class="row sb"><h1>Staff & volunteers</h1><a class="btn" href="#/edit/staff/new">+ Person</a></div>
      <div class="list">${S.list('staff').map((s) => { const g = grids.filter((x) => x.staffId === s.id); return `<a class="item" href="#/edit/staff/${s.id}"><span class="ic">👤</span><span class="grow"><b>${esc(s.name)}</b><small>${esc(s.role || '')} · ${g.length} grid(s): ${esc(g.map((x) => x.code).join(', '))}</small></span></a>`; }).join('')}</div></div>
      <div class="card"><h2>Grid volunteers</h2><div class="list">${grids.map((g) => `<a class="item" href="#/edit/grid/${g.id}"><span class="grow"><b>${esc(g.code)}: ${esc(g.volunteerName || 'no volunteer yet')}</b><small>${esc(g.volunteerPhone || '')}</small></span></a>`).join('')}</div></div>`;
  }

  async function settingsScreen() {
    crumbs([['Settings', '']]);
    const s = settings.sync, last = await S.getMeta('lastSync'), pend = (await S.pending()).length;
    const cols = S.COLLECTIONS;
    view.innerHTML = `<div class="card"><h1>Settings</h1>
      <h2>Training mode</h2><p class="sub">Practise with made-up data in a separate database that never syncs.</p>
      <div class="row"><button class="btn ${settings.training ? 'danger' : 'ghost'}" id="train">${settings.training ? 'Leave training mode' : 'Turn on training mode'}</button>${settings.training ? '<button class="btn ghost" id="demo">Load demo grid</button>' : ''}</div></div>
      <div class="card"><h2>Sync</h2><p class="sub">Everything is saved on this phone first. Upload sends it to your team's CareGrid server (laptop, office PC, NAS or cloud). ${pend} change(s) waiting · last sync ${last ? new Date(last).toLocaleString('en-IN') : 'never'}.</p>
      ${settings.training ? '<p class="pill warn">Sync is off in training mode.</p>' : `<div class="field"><label>Server address</label><input id="surl" type="url" placeholder="http://192.168.1.10:8790" value="${esc(s.url)}"></div>
      <div class="field"><label>Sync token</label><input id="stok" type="password" value="${esc(s.token)}"></div>
      <div class="field"><label>Daily upload time</label><input id="sat" type="time" value="${esc(s.uploadAt)}"><div class="hint">Recommended 17:00, after field work, on office Wi-Fi. The app also uploads when it opens if the last upload missed this time.</div></div>
      <div class="row"><button class="btn" id="ssave">Save and sync now</button></div>`}</div>
      <div class="card"><h2>Map background</h2><p class="sub">Streets (OpenStreetMap) and satellite (Esri) are built in. To use another licensed tile service (e.g. Google Map Tiles API with your key, or Bhuvan), paste its XYZ address with {z}/{x}/{y}.</p>
      <div class="row"><input id="tname" placeholder="Name" value="${esc(settings.tilesName || '')}" style="flex:1"><input id="turl" placeholder="https://…/{z}/{x}/{y}.png" value="${esc(settings.tiles || '')}" style="flex:3"><button class="btn small ghost" id="tsave">Save</button></div></div>
      <div class="card"><h2>Backup (locked with a recovery code)</h2><p class="sub">Keep a backup file in Google Drive or on a PC. Only the recovery code opens it. Write the code down and keep it safe.</p>
      <div class="row"><button class="btn" id="bk">Save backup file</button><label class="btn ghost">Restore from file<input type="file" id="rs" accept=".txt,.cgb" hidden></label></div></div>
      <div class="card"><h2>Export</h2><div class="row"><select id="xc">${cols.map((c) => `<option>${c}</option>`).join('')}</select><button class="btn small ghost" id="xcsv">CSV</button><button class="btn small ghost" id="xgeo">All grids map (GeoJSON)</button><button class="btn small ghost" id="xtrain">AI training table (grid-weeks)</button><button class="btn small ghost" id="xjson">Everything (JSON)</button></div>
      <p class="sub">GeoJSON and the training table leave out names and phone numbers.</p></div>
      <div class="card"><h2>About</h2><p class="sub">CareGrid ${FORM_VERSION} · device ${esc(S.device)} · Every question has a reason and a reference: tap ⓘ on any form, or see docs/QUESTIONS.md.</p></div>`;
    $('#train').addEventListener('click', () => { settings.training = !settings.training; settings.staffId = ''; saveSettings(); location.hash = '#/'; location.reload(); });
    if ($('#demo')) $('#demo').addEventListener('click', loadDemo);
    if ($('#ssave')) $('#ssave').addEventListener('click', async () => {
      Object.assign(settings.sync, {mode: $('#surl').value ? 'http' : 'none', url: $('#surl').value.trim(), token: $('#stok').value.trim(), uploadAt: $('#sat').value || '17:00'}); saveSettings();
      await doSync(true); settingsScreen();
    });
    $('#tsave').addEventListener('click', () => { settings.tiles = $('#turl').value.trim(); settings.tilesName = $('#tname').value.trim() || 'Custom'; saveSettings(); toast('Saved. See the Map tab layers button.'); });
    $('#bk').addEventListener('click', async () => {
      let code = localStorage.getItem('cg-code');
      if (!code) { code = BK.makeCode(); localStorage.setItem('cg-code', code); }
      await ask('Your recovery code', `<p class="hdss">${code}</p><p>Write this down. Without it the backup cannot be opened, by anyone.</p>`, []);
      PF.saveFile('caregrid-backup-' + C.today() + '.txt', await BK.lock(S.dump(), code));
    });
    $('#rs').addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const text = await file.text();
      const r = await ask('Recovery code', '', [{key: 'code', label: 'Type the recovery code of this backup', value: localStorage.getItem('cg-code') || ''}]);
      if (!r) return;
      try { const n = await S.restore(await BK.unlock(text, r.code)); toast(n + ' records restored.'); } catch (x) { toast(x.code === 'wrong_code' ? 'That code does not open this backup.' : x.message); }
    });
    $('#xcsv').addEventListener('click', () => { const c = $('#xc').value; PF.saveFile('caregrid-' + c + '-' + C.today() + '.csv', EX.csv(S.list(c)), 'text/csv'); });
    $('#xjson').addEventListener('click', () => PF.saveFile('caregrid-all-' + C.today() + '.json', JSON.stringify(S.dump()), 'application/json'));
    $('#xgeo').addEventListener('click', () => PF.saveFile('caregrid-map-' + C.today() + '.geojson', JSON.stringify(EX.geojson({houses: S.list('houses'), places: S.list('places'), facilities: S.list('facilities'), events: S.list('events')})), 'application/geo+json'));
    $('#xtrain').addEventListener('click', () => {
      const all = Object.fromEntries(cols.map((c) => [c, S.list(c)]));
      const first = all.events.map((e) => e.onset).concat(all.visits.map((v) => v.date)).sort()[0] || C.addDays(C.today(), -90);
      PF.saveFile('caregrid-training-' + C.today() + '.csv', EX.csv(EX.trainingRows(all.grids, all, first, C.today())), 'text/csv');
    });
  }

  async function doSync(loud) {
    if (settings.training) { if (loud) toast('No sync in training mode.'); return; }
    if (settings.sync.mode !== 'http') { if (loud) go('#/settings'); return; }
    $('#syncbtn').textContent = 'Syncing…';
    try { const r = await SY.run(S, settings.sync); toast(`Synced: ${r.sent} sent, ${r.received} received.`); } catch (e) { if (loud) toast('Sync failed: ' + e.message + ' Data is safe on this phone.'); }
    $('#syncbtn').textContent = 'Sync';
  }
  async function autoSync() { if (navigator.onLine !== false && SY.due(settings.sync, await S.getMeta('lastSync'))) doSync(false); }

  function notFound() { view.innerHTML = '<div class="card empty">Not found. <a href="#/">Go home</a></div>'; }

  /* ---------- router ---------- */
  async function route() {
    if (map && !location.hash.includes('/map')) { map.remove(); map = null; }
    const [path] = location.hash.replace(/^#/, '').split('?');
    const p = path.split('/').filter(Boolean);
    $('#who').textContent = me() ? me().name : 'Field app';
    $('#trainflag').hidden = !settings.training;
    window.scrollTo(0, 0);
    if (!p.length) return home();
    if (!me() && p[0] !== 'edit' && p[0] !== 'settings') return home();
    switch (p[0]) {
      case 'grid': return gridScreen(p[1], p[2]);
      case 'house': return houseScreen(p[1]);
      case 'person': return personScreen(p[1]);
      case 'place': return placeScreen(p[1]);
      case 'new': return editScreen(p[1], 'new');
      case 'edit': return editScreen(p[1], p[2]);
      case 'assess': return assessScreen(p[1], p[2], p[3]);
      case 'response': return responseScreen(p[1]);
      case 'forms': return formsScreen();
      case 'formdef': return formdefScreen(p[1]);
      case 'govdata': return govScreen();
      case 'facilities': return facilitiesScreen();
      case 'staff': return staffScreen();
      case 'settings': return settingsScreen();
      default: return notFound();
    }
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('online', autoSync);
  $('#syncbtn').addEventListener('click', () => doSync(true));
  route();
  autoSync();
})();
