/* CareGrid screens. Plain JS, no framework (Dawai Dost pattern): hash routes, one render function per screen.
   Data rules live in the tested modules (core, forms, surveillance, planner); this file only shows and saves.
   Routes:
     #/                       home: my grids
     #/grid/ID/TAB            plan | alerts | map | houses | places | env | about
     #/house/ID  #/person/ID  #/place/ID
     #/new/house?grid=ID  #/new/place?grid=ID&type=T  #/new/person?family=ID  #/new/case?person=ID
     #/edit/KIND/ID           grid | house | family | person | place | facility | staff | env
     #/facilities  #/staff  #/settings
     #/food/FAMILY  #/buy?family=&shop=  #/pantry/FAMILY  #/meal/FAMILY   (shop / family phones: only buy, pantry, meal, settings) */
(async function () {
  'use strict';
  const {core: C, questions: Q, forms: F, vaccines: V, growth: G, surveillance: SV, planner: PL, exporter: EX, backup: BK, store: ST, sync: SY, platform: PF, demo: DEMO, geoimport: GI, assess: AS, govdata: GD, vector: VE, work: WK, programs: PG, links: LK, ids: ID, respond: RS, stock: SK, logistics: LGX, records: RC, sitetypes: STY, animals: AN, bites: BT, food: FD, community: CM, engage: EN, clinic: CL, pin: PN, boundary: BD, envaccess: EA} = window.CG;
  const FORM_VERSION = 'cg-2026.12.1';

  /* ---------- settings (this phone only) ---------- */
  const SKEY = 'cg-settings';
  const settings = Object.assign({staffId: '', training: false, sync: {mode: 'none', url: '', token: '', uploadAt: '17:00'}}, JSON.parse(localStorage.getItem(SKEY) || '{}'));
  const saveSettings = () => localStorage.setItem(SKEY, JSON.stringify(settings));
  const S = ST.create({backend: window.indexedDB ? 'idb' : 'memory', name: settings.training ? 'caregrid-training' : 'caregrid', user: () => (me() || {}).name || ''});
  await S.load();
  PF.persist();
  const me = () => S.get('staff', settings.staffId);
  /* PIN lock for team phones: who is unlocked lives only in memory (a reload or 10 minutes away locks the phone). */
  let unlocked = null, lastActive = Date.now();
  const PINFAIL = 'cg-pinfail';
  ['pointerdown', 'keydown'].forEach((e) => addEventListener(e, () => { lastActive = Date.now(); }, {passive: true}));
  const lockIfIdle = () => { if (unlocked && useMode() === 'team' && PN.idle(lastActive, Date.now())) { unlocked = null; route(); } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') lockIfIdle(); });
  setInterval(lockIfIdle, 60000);
  const lockNow = () => { unlocked = null; route(); };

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
    b.allPeople = S.list('people', {gridId}).filter((p) => p.status !== 'merged');
    b.links = S.list('links', {gridId});
    b.moves = S.list('stockmoves', {gridId});
    b.animals = S.list('animals', {gridId});
    b.people = active(b.allPeople);
    return b;
  }
  const decisionsFor = (gridId) => Object.fromEntries(S.list('decisions', {gridId}).map((d) => [d.key, d]));
  function openAlerts(b) {
    const dec = decisionsFor(b.grid.id);
    // the vector module's per-site alerts (with houses in flight range) replace the simpler per-site ones
    return SV.suggest(b).filter((s) => !s.key.startsWith('breeding_')).concat(VE.suggest(b), AS.scoreActions(b), WK.suggest(b), PG.suggest(b), AN.suggest(b), BT.suggest(b), (() => { const d = gridFoodData(b); return FD.suggest(b, d.fams, d.purchases, C.today(), d.checks, d.meals); })()).filter((s, i, all) => !all.some((x) => x.replaces === s.key)).filter((s) => !dec[s.key] || (dec[s.key].status === 'dismissed' && dec[s.key].until && dec[s.key].until < C.today())).sort(BT.byUrgency);
  }
  async function logVisit(gridId, kind, targetType, targetId, extra) {
    return S.save('visits', Object.assign({gridId, kind, targetType, targetId, date: C.today(), formVersion: FORM_VERSION}, settingOf(), extra || {}));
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
    if (useMode() !== 'team') return useHome();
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
    const ibn = inboxCount();
    view.innerHTML = `${ibn ? `<a class="card alert high" href="#/inbox" style="text-decoration:none;color:inherit"><b>📥 ${ibn} new from families, shops, departments and doctors</b><small>Service requests, problem reports, doctors' replies, gifts, fixes to confirm and phones asking to join.</small></a>` : '<p class="sub"><a href="#/inbox">📥 Inbox</a> (empty)</p>'}<div class="row sb"><h1>My grids</h1><a class="btn small" href="#/edit/grid/new">+ New grid</a></div>
      ${remindersTodayCard()}
      ${mine.length ? `<div class="grid2">${mine.map(card).join('')}</div>` : '<div class="card empty">No grids assigned to you yet. Add one, or ask your supervisor to assign you.</div>'}
      ${others.length ? `<details class="card"><summary><b>Other grids (${others.length})</b></summary><div class="grid2">${others.map(card).join('')}</div></details>` : ''}
      <div class="card"><div class="row"><a class="btn ghost" href="#/facreports">🏥 Facility reports</a><a class="btn ghost" href="#/points">🏅 Points and gifts</a><a class="btn ghost" href="#/reminders">⏰ My reminders</a><a class="btn ghost" href="#/facilities">🏥 Health facilities</a><a class="btn ghost" href="#/staff">👥 Staff & volunteers</a><a class="btn ghost" href="#/forms">📋 Forms & screening</a><a class="btn ghost" href="#/govdata">🏛 Government data</a><a class="btn ghost" href="#/scan">📷 Scan a card</a><a class="btn ghost" href="#/stock">📦 Medicines & supplies</a><a class="btn ghost" href="#/plan">🗓 Manager plan</a><a class="btn ghost" href="#/sitetypes">🧩 Site types</a><a class="btn ghost" href="#/settings">⚙ Settings, backup, export</a></div>
      <p class="sub">Signed in as <b>${esc(me().name)}</b> (${esc(me().role || '')}) · <a href="#" id="switch">switch</a> · <a href="#" id="lock">🔒 lock</a> · <a href="#/pin">change PIN</a> · ${pend} change(s) waiting to upload · last sync: ${last ? new Date(last).toLocaleString('en-IN') : 'never'}</p></div>`;
    $('#switch').addEventListener('click', (e) => { e.preventDefault(); settings.staffId = ''; unlocked = null; saveSettings(); route(); });
    $('#lock').addEventListener('click', (e) => { e.preventDefault(); lockNow(); });
    bindTicks();
  }

  /** Team phone: enter your PIN (or set it the first time). */
  function lockScreen() {
    const s = me();
    crumbs([]);
    $('#who').textContent = 'Locked';
    const fails = JSON.parse(localStorage.getItem(PINFAIL) || '{}'), wait = PN.waitMs(fails, Date.now());
    const field = (id, label) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" style="font-size:1.6rem;letter-spacing:.4em;max-width:10em"></div>`;
    const first = !s.pinHash;
    view.innerHTML = `<div class="card"><h1>🔒 ${esc(s.name)}</h1><p class="sub">${esc(s.role || '')}${settings.training ? ' · training' : ''}</p>
      ${first ? `<p>Set your own PIN (4 to 6 digits). You will use it on any team phone; every record you save carries your name.</p>${field('p1', 'New PIN')}${field('p2', 'Same PIN again')}`
        : wait ? `<p class="pill red">Too many wrong PINs. Try again in ${Math.ceil(wait / 60000)} minute(s).</p>` : field('p1', 'PIN')}
      <div class="row">${wait && !first ? '' : `<button class="btn" id="pgo" type="button">${first ? 'Set PIN' : 'Unlock'}</button>`}<button class="btn ghost" id="pnot" type="button">Not ${esc(s.name.split(' ')[0])}?</button></div>
      <p class="sub">${first ? 'Do this yourself; do not let someone else choose it.' : 'Forgot it? Ask your supervisor to reset it (Staff & volunteers), then set a new one.'}</p></div>`;
    $('#pnot').addEventListener('click', () => { settings.staffId = ''; saveSettings(); route(); });
    if (!$('#pgo')) return;
    const go1 = async () => {
      const a = $('#p1').value;
      if (first) {
        const w = PN.weak(a); if (w) return toast(w);
        if (a !== $('#p2').value) return toast('The two PINs are different.');
        await S.save('staff', Object.assign({id: s.id}, await PN.make(a)));
        unlocked = s.id; lastActive = Date.now(); toast('PIN set.'); doSync(false); return route();
      }
      if (await PN.check(S.get('staff', s.id), a)) { localStorage.removeItem(PINFAIL); unlocked = s.id; lastActive = Date.now(); return route(); }
      const f = PN.fail(fails, Date.now()); localStorage.setItem(PINFAIL, JSON.stringify(f));
      toast(f.until > Date.now() ? 'Wrong PIN. Locked for a while.' : 'Wrong PIN (' + (PN.MAX_TRIES - (f.fails % PN.MAX_TRIES)) + ' tries left).'); lockScreen();
    };
    $('#pgo').addEventListener('click', go1);
    $$('#p1,#p2').forEach((x) => x.addEventListener('keydown', (e) => { if (e.key === 'Enter') go1(); }));
    setTimeout(() => $('#p1') && $('#p1').focus(), 50);
  }
  /** Change my own PIN. */
  function pinScreen() {
    const s = me();
    crumbs([['Home', '#/'], ['Change PIN', '']]);
    const f = (id, l) => `<div class="field"><label for="${id}">${l}</label><input id="${id}" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div>`;
    view.innerHTML = `<div class="card"><h1>Change my PIN</h1>${f('c0', 'Current PIN')}${f('c1', 'New PIN')}${f('c2', 'New PIN again')}<button class="btn" id="csave" type="button">Save</button></div>`;
    $('#csave').addEventListener('click', async () => {
      if (!(await PN.check(s, $('#c0').value))) return toast('The current PIN is wrong.');
      const w = PN.weak($('#c1').value); if (w) return toast(w);
      if ($('#c1').value !== $('#c2').value) return toast('The two new PINs are different.');
      await S.save('staff', Object.assign({id: s.id}, await PN.make($('#c1').value))); toast('PIN changed (other team phones get it at their next sync).'); doSync(false); go('#/');
    });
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
    const inc = RS.incidents(b);
    const now = al.filter((s) => s.now), rest = al.filter((s) => !s.now);
    t.innerHTML = `${now.length ? `<div class="card"><div class="row sb"><h2>🚑 Emergency (${now.length})</h2><a class="btn danger" href="tel:108">📞 108</a></div>${now.map(alertHtml).join('')}</div>` : ''}${inc.length ? `<div class="card"><h2>🚨 Field responses (${inc.filter((i) => i.status !== 'verified').length} open)</h2><p class="sub">Started by a breeding site with larvae or a case. The steps tick themselves from what the team records (house visits, inspections, tests, supplies used). A response is verified when the site is negative on recheck or no new case appears in 14 days.</p>${incidentsHtml(inc)}</div>` : ''}<div class="card"><h2>Suggested actions (${rest.length})</h2><p class="sub">Worked out from this grid's cases, larval surveys, places, vaccines and growth. Each one says why. "Plan it" adds it to the visit plan; a supervisor can review it.</p>
      ${rest.length ? rest.map(alertHtml).join('') : '<p class="empty">No suggested actions now.</p>'}</div>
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
  /** Grid boundaries, roads, water bodies and building outlines on the grid map, and the tools to make them. */
  function mapBoundaryTools(t, b, centre, over) {
    const g = b.grid, grids = S.list('grids').filter((x) => !x.deleted), lay = S.get('layers', 'ly_' + g.id);
    const bl = L.layerGroup().addTo(map);
    for (const x of grids.filter((x) => x.boundary)) L.polygon(x.boundary, x.id === g.id ? {color: '#1F5F9E', weight: 3, fill: false} : {color: '#64748b', weight: 2, dashArray: '6 6', fill: false}).bindTooltip(x.code, {sticky: true}).addTo(bl);
    over['Grid boundaries'] = bl;
    if (lay) {
      const roads = L.layerGroup().addTo(map), water = L.layerGroup().addTo(map);
      for (const r of lay.roads || []) L.polyline(r.line, {color: r.rank <= 2 ? '#b45309' : '#78716c', weight: [0, 5, 4, 3, 2, 1.5][r.rank] || 2, opacity: 0.8}).bindTooltip(r.name || r.kind).addTo(roads);
      for (const w of lay.water || []) (w.ring ? L.polygon(w.ring, {color: '#0369a1', weight: 1, fillColor: '#38bdf8', fillOpacity: 0.45}) : L.polyline(w.line, {color: '#0284c7', weight: 3})).bindTooltip(w.name || w.kind).addTo(water);
      over['Roads (OpenStreetMap)'] = roads; over['Water bodies (OpenStreetMap)'] = water;
    }
    const bld = S.list('buildings', {gridId: g.id}).filter((x) => !x.deleted);
    const out = g.boundary ? b.houses.filter((h) => C.hasPoint(h) && !BD.inside(h, g.boundary)) : [];
    const noOutline = b.houses.filter((h) => !bld.some((x) => x.houseId === h.id)).length;
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<h2>🗺 Grid boundary and layers</h2>
      <p class="sub">${g.boundary ? `Boundary: ${g.boundary.length} corners · ${(BD.area(g.boundary) / 1e4).toFixed(2)} ha · ${C.distanceText(BD.perimeter(g.boundary))} round${g.boundaryBy ? ' · by ' + esc(g.boundaryBy) + ' ' + fmt(String(g.boundaryAt || '').slice(0, 10)) : ''}${out.length ? ` · <b style="color:#B42318">${out.length} house(s) outside it</b>` : ''}` : 'No boundary yet: reports and places go to the nearest grid centre. Draw one so every house and report falls in exactly one grid.'}</p>
      <p class="sub">${lay ? `Roads ${(lay.roads || []).length} · water bodies ${(lay.water || []).length} (OpenStreetMap, ${fmt(String(lay.fetchedAt).slice(0, 10))})` : 'No roads / water layer yet.'} · building outlines ${bld.length} · houses without an outline ${noOutline}</p>
      <div class="row" id="bdtools"><button class="btn small" id="bddraw" type="button">✏ ${g.boundary ? 'Redraw' : 'Draw'} boundary</button><button class="btn small ghost" id="bdwalk" type="button">🚶 Walk the boundary (GPS)</button>
        <label class="btn small ghost">⬆ Boundary from GeoJSON<input type="file" id="bdimp" accept=".geojson,.json" hidden></label><button class="btn small ghost" id="bdosm" type="button">🛣 Roads, water and buildings (OpenStreetMap)</button><button class="btn small ghost" id="bdmatch" type="button">🏠 Match houses to outlines</button>${g.boundary ? '<button class="btn small ghost" id="bdgeo" type="button">⬇ Boundary GeoJSON</button>' : ''}</div>
      <div id="bdbar" hidden class="alert"><b id="bdmsg"></b><div class="row"><button class="btn small ghost" id="bdgps" type="button">📍 Add my position</button><button class="btn small ghost" id="bdundo" type="button">↶ Undo</button><button class="btn small" id="bdok" type="button">✓ Finish</button><button class="btn small ghost" id="bdno" type="button">Cancel</button></div></div>`;
    t.querySelector('#map').closest('.card').after(card);
    const saveBoundary = async (ring) => {
      if (BD.selfCrossing(ring)) return toast('The lines cross each other: draw the corners in order round the grid.');
      const clash = grids.filter((x) => x.id !== g.id && BD.overlaps(ring, x.boundary));
      const outside = b.houses.filter((h) => C.hasPoint(h) && !BD.inside(h, ring));
      const msgs = [clash.length && 'It overlaps grid ' + clash.map((x) => x.code).join(', ') + '. Grids should not overlap: adjust one of them.', outside.length && outside.length + ' house(s) of this grid are outside it (they stay in this grid; check them).'].filter(Boolean);
      if (msgs.length && !(await ask('Check the boundary', '<ul>' + msgs.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul><p>Save anyway?</p>', []))) return;
      await S.save('grids', {id: g.id, boundary: ring, boundaryAreaM2: Math.round(BD.area(ring)), boundaryBy: (me() || {}).name || '', boundaryAt: new Date().toISOString(), centre: g.centre || BD.centroid(ring)});
      toast('Boundary saved.'); doSync(false); route();
    };
    /** Tap corners on the map (or add GPS points while walking); returns the ring to done(). */
    const drawRing = (msg, done, startGps) => {
      const pts = [], line = L.polygon([], {color: '#B42318', weight: 3, dashArray: '4 4'}).addTo(map), dots = L.layerGroup().addTo(map);
      $('#bdbar', card).hidden = false; $('#bdtools', card).hidden = true;
      const redraw = () => { line.setLatLngs(pts); dots.clearLayers(); pts.forEach((p) => L.circleMarker(p, {radius: 5, color: '#B42318'}).addTo(dots)); $('#bdmsg', card).textContent = msg + ' · ' + pts.length + ' corner(s)' + (pts.length >= 3 ? ' · ' + (BD.area(pts) / 1e4).toFixed(2) + ' ha' : ''); };
      const add = (e) => { pts.push([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]); redraw(); };
      map.on('click', add);
      const end = () => { map.off('click', add); map.removeLayer(line); map.removeLayer(dots); $('#bdbar', card).hidden = true; $('#bdtools', card).hidden = false; };
      $('#bdundo', card).onclick = () => { pts.pop(); redraw(); };
      $('#bdgps', card).onclick = async () => { try { const p = await PF.gps(); if (p.acc > 25) toast('GPS ±' + Math.round(p.acc) + ' m: wait in the open for a better fix.'); pts.push([+p.lat.toFixed(6), +p.lon.toFixed(6)]); redraw(); map.panTo([p.lat, p.lon]); } catch (e) { toast(e.message); } };
      $('#bdno', card).onclick = end;
      $('#bdok', card).onclick = () => { if (pts.length < 3) return toast('At least 3 corners.'); const r = pts.slice(); end(); done(r); };
      if (startGps) $('#bdgps', card).click();
      redraw(); card.scrollIntoView({block: 'nearest'});
    };
    $('#bddraw', card).onclick = () => drawRing('Tap each corner of the grid in order (roads, lanes and canals make good edges)', saveBoundary);
    $('#bdwalk', card).onclick = () => drawRing('Walk round the grid; at each corner tap "Add my position"', saveBoundary, true);
    if ($('#bdgeo', card)) $('#bdgeo', card).onclick = () => PF.saveFile(g.code + '-boundary.geojson', JSON.stringify({type: 'FeatureCollection', features: [BD.toGeoJSON(g)]}), 'application/geo+json');
    $('#bdimp', card).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const polys = BD.fromGeoJSON(JSON.parse(await f.text()));
        if (!polys.length) return toast('No polygons in that file.');
        if (polys.length === 1 && !BD.matchGrid(polys[0].props, grids)) return saveBoundary(polys[0].ring);
        let n = 0;
        for (const p of polys) { const m = BD.matchGrid(p.props, grids); if (m) { await S.save('grids', {id: m.id, boundary: p.ring, boundaryAreaM2: Math.round(BD.area(p.ring)), boundaryBy: (me() || {}).name || '', boundaryAt: new Date().toISOString(), centre: m.centre || BD.centroid(p.ring)}); n++; } }
        toast(n + ' grid boundaries set (matched by the code in the file).'); doSync(false); route();
      } catch (x) { toast(x.message); }
    };
    $('#bdosm', card).onclick = async () => {
      const box = BD.bbox(g.boundary, centre, g.boundary ? 100 : 600);
      if (!(await ask('Get roads, water and buildings', '<p class="sub">Downloads OpenStreetMap data (© OpenStreetMap contributors, ODbL) for this grid\'s area from the Overpass service. Only the map area is sent, nothing about people. Kept on the phone and synced, so it works offline. It can take up to a minute.</p>'))) return;
      toast('Downloading…');
      try {
        const o = BD.parseOverpass(await BD.overpass(BD.overpassQuery(box), fetch.bind(window), 3000));
        const keep = (x) => !g.boundary || (x.ring ? BD.inside(BD.centroid(x.ring), g.boundary) || x.ring.some(([lat, lon]) => BD.inside({lat, lon}, g.boundary)) : x.line.some(([lat, lon]) => BD.inside({lat, lon}, g.boundary)));
        await S.save('layers', {id: 'ly_' + g.id, gridId: g.id, roads: o.roads.filter(keep).slice(0, 1500), water: o.water.filter(keep).slice(0, 500), fetchedAt: new Date().toISOString(), source: 'OpenStreetMap contributors (ODbL)'});
        let nb = 0;
        const known = new Set(bld.map((x) => x.osmId).filter(Boolean));
        for (const x of o.buildings) {
          const c = BD.centroid(x.ring);
          if (known.has(x.osmId) || !(g.boundary ? BD.inside(c, g.boundary) : C.distance(c, centre) <= 600) || bld.some((y) => y.ring && BD.inside(c, y.ring))) continue;
          await S.save('buildings', {gridId: g.id, lat: c.lat, lon: c.lon, ring: x.ring, areaM2: Math.round(BD.area(x.ring) * 10) / 10, osmId: x.osmId, source: 'OpenStreetMap'}); nb++;
        }
        toast(`Roads ${o.roads.filter(keep).length}, water ${o.water.filter(keep).length}, new building outlines ${nb}.`); doSync(false); route();
      } catch (x) { toast(x.message); }
    };
    $('#bdmatch', card).onclick = async () => {
      const m = BD.matchHouses(b.houses, bld, 10);
      for (const x of m) { await S.save('buildings', {id: x.buildingId, houseId: x.houseId}); await S.save('houses', {id: x.houseId, buildingId: x.buildingId}); }
      toast(m.length ? m.length + ' house(s) matched to their building outline.' : 'No new matches (a house must stand inside an outline, or within 10 m of one).'); route();
    };
    const oh = q('outline') && S.get('houses', q('outline'));
    if (oh) drawRing('Tap the corners of house ' + oh.houseNo + "'s building", async (ring) => {
      if (BD.area(ring) > 2000 && !(await ask('Check the outline', '<p>This outline is ' + GI.sqft(BD.area(ring)) + ' sq ft (' + Math.round(BD.area(ring)) + ' m²): bigger than one house usually is. Zoom in and draw only this building\'s roof edge.</p><p>Save anyway?</p>'))) return;
      const c = BD.centroid(ring), old = bld.find((x) => x.houseId === oh.id);
      if (old) await S.save('buildings', {id: old.id, houseId: null});
      const nb = await S.save('buildings', {gridId: g.id, lat: c.lat, lon: c.lon, ring, areaM2: Math.round(BD.area(ring) * 10) / 10, houseId: oh.id, source: 'drawn', drawnBy: (me() || {}).name || ''});
      await S.save('houses', {id: oh.id, buildingId: nb.id}); toast('Outline saved: ' + GI.sqft(BD.area(ring)) + ' sq ft.'); go('#/house/' + oh.id);
    });
    if (oh && C.hasPoint(oh)) map.setView([oh.lat, oh.lon], 19);
  }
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
        const keep = b.grid.boundary ? GI.nearGrid(all, centre, 5000, 0.7, 15).filter((x) => BD.inside(x, b.grid.boundary)) : GI.nearGrid(all, centre, 600, 0.7, 15);
        const known = new Set(bld.map((x) => x.lat + ',' + x.lon));
        let n = 0;
        for (const x of keep) if (!known.has(x.lat + ',' + x.lon)) { await S.save('buildings', Object.assign({gridId: b.grid.id, source: file.name}, x)); n++; }
        toast(`Imported ${n} buildings ${b.grid.boundary ? 'inside the grid boundary' : 'within 600 m'} (from ${all.length} in the file).`); route();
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
    const bs = L.layerGroup(), BICON = {dogbite: '🐕', snakebite: '🐍', scorpion: '🦂', wildanimal: '🐗', insect: '🐝'};
    for (const h of b.houses.filter(C.hasPoint)) {
      const xs = b.events.filter((e) => e.houseId === h.id && BICON[e.syndrome] && C.daysBetween(e.onset || e.date, C.today()) <= 365);
      if (xs.length) L.marker([h.lat, h.lon], {icon: L.divIcon({className: '', html: `<div style="font-size:20px;line-height:28px;width:30px;height:30px;text-align:center;border-radius:50%;background:#fff;border:3px solid #B42318">${BICON[xs[0].syndrome]}</div>`, iconSize: [30, 30]})})
        .bindPopup(`<b>House ${esc(h.houseNo)}</b><br>${xs.map((e) => esc(C.syndrome(e.syndrome).label) + ', ' + fmt(e.onset || e.date)).join('<br>')}<br><a href="#/house/${h.id}">Open</a>`).addTo(bs);
    }
    over['Bites and stings (1 year)'] = bs;
    mapBoundaryTools(t, b, centre, over);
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
    const waiting = S.list('people').filter((p) => p.unlocated && p.status !== 'merged' && (p.gridId === b.grid.id || (p.area && b.grid.village && LK.nameSim(p.area, b.grid.village) >= 0.8)));
    t.innerHTML = `${waiting.length ? `<div class="card"><h2>👀 Met elsewhere, house not known (${waiting.length})</h2><p class="sub">Met at a school, workplace, Anganwadi or camp. Ask for them on house visits; matches show on each house page.</p><div class="list">${waiting.map((p) => `<a class="item" href="#/person/${p.id}"><span class="grow"><b>${esc(p.name)} · ${esc(sexAge(p))}</b><small>met at ${esc(p.metAt || '?')}${p.metOn ? ' on ' + fmt(p.metOn) : ''}${p.parentName ? ' · parent / spouse ' + esc(p.parentName) : ''}${p.area ? ' · ' + esc(p.area) : ''}</small></span></a>`).join('')}</div></div>` : ''}<div class="card"><div class="row"><input id="hq" type="search" placeholder="Search house no., name or HDSS ID" class="grow"><a class="btn" href="#/new/house?grid=${b.grid.id}">+ House</a></div>
      <p class="sub">${b.houses.length} of ${b.grid.targetHouseholds || '?'} planned houses mapped.</p><div class="list" id="hl"></div></div>`;
    $('#hq', t).addEventListener('input', (e) => draw(e.target.value));
    draw('');
  }

  function tabPlaces(t, b) {
    const by = {};
    for (const p of b.places) (by[p.type] = by[p.type] || []).push(p);
    t.innerHTML = `<div class="card"><h2>Add a place</h2><div class="row">${['school', 'anganwadi', 'food', 'water'].map((k) => `<a class="btn small ghost" href="#/govdata?target=places:${k}&grid=${b.grid.id}">⬆ Import ${esc(Q.PLACE_TYPES[k].label.toLowerCase())}s from file</a>`).join('')}</div><div class="opts">${Object.entries(Q.PLACE_TYPES).map(([k, v]) => `<a class="opt" href="#/new/place?grid=${b.grid.id}&type=${k}" style="text-decoration:none;color:inherit">${v.icon} ${esc(v.label)}</a>`).join('')}</div></div>
      <p class="sub" style="margin:0 1rem">Need another kind of site (garbage bins, ration shops...)? <a href="#/sitetypes">🧩 Add a site type</a>.</p>
      ${siteDashboards(b)}
      ${Object.entries(by).map(([k, list]) => `<div class="card"><h2>${icon(k)} ${esc((Q.PLACE_TYPES[k] || Q.PLACE_TYPES.other).label)} (${list.length})</h2><div class="list">${list.map((p) => `<a class="item" href="#/place/${p.id}"><span class="grow"><b>${esc(p.name || (Q.PLACE_TYPES[k] || Q.PLACE_TYPES.other).label)}</b><small>${esc(Object.values(p.fields || {}).flat().join(' · '))}</small></span><span class="end">${p.status === 'closed' ? '<span class="pill">closed</span>' : C.placeRisky(p) ? '<span class="pill red">action</span>' : '<span class="pill ok">ok</span>'}<br><small>${fmt(p.inspected)}</small></span></a>`).join('')}</div></div>`).join('') || '<div class="card empty">No places mapped yet.</div>'}`;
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
    if (tType === 'person') { const p = S.get('people', tId); if (!p) return null; return {rec: p, gridId: p.gridId, name: p.name, back: '#/person/' + tId, ctx: Object.assign(AS.personCtx(p), {pregnant: SV.isPregnant(p), conditions: (p.conditions || []).filter((c) => c !== 'none'), vaccineGap: !!p.dob && V.toGive(p).some((x) => x.state === 'overdue' || x.state === 'missed')})}; }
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
    await S.save('responses', {...settingOf(), formId: 'screening', formTitle: 'Screening: ' + t.label, targetType: 'person', targetId: p.id, gridId: p.gridId, date: C.today(), at: new Date().toISOString(), personName: p.name, values: r,
      result: {band: bad ? 'high' : 'low', label: t.label + ': ' + r.result, items: [r.value].filter(Boolean), actions: []}, formVersion: FORM_VERSION});
    if (r.result === 'Abnormal: referred') await S.save('tasks', {gridId: p.gridId, title: `Referral follow-up: ${p.name} (${t.label}${r.value ? ' ' + r.value : ''})`, detail: 'Check they reached ' + (r.referredTo || 'the facility') + ', were confirmed and started treatment.', due: C.addDays(C.today(), 7), level: 'high', status: 'open', source: 'screening', targets: [{type: 'person', id: p.id}]});
    await logVisit(p.gridId, 'screening', 'person', p.id, {test: r.test});
    toast(bad ? 'Saved. Follow-up added to the visit plan.' : 'Saved.'); route();
  }

  /** Environmental measurements: only staff the admin authorised (environment team, or a volunteer on request). */
  const envAllowed = () => EA.canEnter(me(), C.today());
  const standalone = () => !settings.sync || settings.sync.mode === 'none';
  function envLocked(g) {
    const m = me() || {};
    const asked = m.envRequest && m.envRequest.on;
    view.innerHTML = `<div class="card"><h1>🔒 Environment measurements</h1>
      <p>Noise, air quality and heat readings are entered only by the environment team, or by a volunteer or field staff member the admin has authorised on request.${m.envUntil && m.envEntry ? ' Your permission ended on ' + fmt(m.envUntil) + '.' : ''}</p>
      <p class="sub">Readings from public data (Open-Meteo, CPCB stations) are added by the admin on the NAS admin page and appear here by themselves.</p>
      ${asked ? `<p class="pill warn">You asked on ${fmt(asked)}. The admin will decide.</p>` : `<div class="field"><label for="envwhy">Why you need it (instrument, which points)</label><input id="envwhy" placeholder="e.g. I have the sound meter for the school points"></div><button class="btn" id="envask" type="button">Ask the admin for access</button>`}
      <div class="row"><a class="btn ghost" href="#/grid/${g.id}/scores">Back</a></div></div>`;
    const b = $('#envask');
    if (b) b.addEventListener('click', async () => {
      if (!m.id) return toast('Choose who you are first (Settings).');
      await S.save('staff', {id: m.id, envRequest: {on: C.today(), note: $('#envwhy').value.trim().slice(0, 200)}});
      toast('Request sent with the next sync.'); doSync(false); route();
    });
  }

  function assessScreen(formId, tType, tId) {
    const f = AS.findForm(lib(), formId), t = targetInfo(tType, tId);
    if (!f || !t) return notFound();
    const g = S.get('grids', t.gridId);
    crumbs([[g.code, '#/grid/' + g.id + '/scores'], [t.name, t.back], [f.title, '']]);
    if (EA.ENV_FORMS.includes(formId) && !envAllowed()) return envLocked(g);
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
        const r = await S.save('responses', Object.assign(settingOf(), {formId, formTitle: f.title, targetType: tType, targetId: tId, gridId: t.gridId, date: C.today(), at, values: vals, result, personName: tType === 'person' ? t.rec.name : '', formVersion: FORM_VERSION}, EA.ENV_FORMS.includes(formId) ? {staffId: settings.staffId, source: 'field'} : {}, pt));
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
    view.innerHTML = `<div class="card"><h1>${esc(r.formTitle)}</h1><p class="sub">${esc(t ? t.name : '')} · ${fmt(r.date)} · by ${esc(r.by || '')}${r.setting ? ' · at ' + esc(r.setting) : ''}</p>
      <p>${scoreLine(r.result)}</p>
      ${acts.length ? `<h2>What to do</h2><ul>${acts.map((a) => `<li>${esc(a.text)}</li>`).join('')}</ul><details class="refs"><summary>References</summary><ul>${refList([...new Set([].concat(...acts.map((a) => a.refs || [])))])}</ul></details>
      <div class="row"><button class="btn" id="plan">Plan these actions</button></div>` : '<p class="sub">No action needed from this assessment.</p>'}
      ${(r.result.tests || []).length ? `<h2>Where to get the tests</h2><table class="vtable">${WK.testFacilities(r.result.tests, (t && (C.hasPoint(t.rec) ? t.rec : S.get('houses', t.rec.houseId))) || (g.centre || {}), S.list('facilities')).map((x) => `<tr><td>${esc(x.label)}</td><td>${x.facility ? esc(x.facility.name) + ' · ' + C.distanceText(x.distance) : `<span class="pill warn">no mapped facility with ${esc(x.service || 'this test')}</span>`}</td></tr>`).join('')}</table><p class="sub">Facilities offering a test are set in Health facilities → Services (Spirometry, Audiometry, X-ray, Lab, ESI).</p>` : ''}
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
      <div class="card"><div class="row sb"><h2>📟 Environment measurements</h2><a class="btn small${envAllowed() ? '' : ' ghost'}" href="#/assess/env_measure/grid/${b.grid.id}">${envAllowed() ? '+ Measurement' : '🔒 Environment team only'}</a></div>
      <p class="sub">This month: measure every <b>${every === 1 ? 'day (heat season)' : every === 7 ? 'week (winter / burning season)' : 'month'}</b> at the fixed points. ${lastMeas ? 'Last: ' + fmt(lastMeas.date) + (C.daysBetween(lastMeas.date, C.today()) >= every ? ' <span class="pill warn">due</span>' : ' <span class="pill ok">done</span>') : '<span class="pill warn">none yet</span>'} · See them as layers on the Map tab.</p>
      ${meas.length ? `<table class="vtable"><tr><th>When</th><th>Point</th><th>Noise dB(A)</th><th>PM2.5</th><th>Heat index °C</th></tr>${meas.slice(0, 12).map((r) => `<tr><td><a href="#/response/${r.id}">${fmt(r.date)} ${esc((r.at || '').slice(11, 16))}</a></td><td>${esc(r.values.point)}${r.source && r.source !== 'field' ? ' <span class="pill">' + (r.source === 'cpcb' ? 'CPCB station' : 'model') + '</span>' : ''}</td><td>${lvl(r.result.layers.noise)}</td><td>${lvl(r.result.layers.pm25)}</td><td>${lvl(r.result.layers.heat)}</td></tr>`).join('')}</table>` : ''}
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
      ${animalsScoreCard(b)}${foodScoreCard(b)}
      ${(() => { const w = WK.gridWork(b); return `<div class="card"><h2>🏭 Workplaces and occupational health</h2><div class="stats">
        ${stat(w.workplaces, 'workplaces mapped')}${stat(w.assessed, 'with OSH checklist')}${stat(w.highGap, 'with major gaps', w.highGap ? 'red' : '')}${stat(w.workersInWorkplaces, 'workers in them')}
        ${stat(w.peopleAsked, 'people with work history')}${stat(w.vgdfExposed, 'exposed to vapours, gases, dusts, fumes', w.vgdfExposed ? 'warn' : '')}${stat(w.withSymptoms, 'with respiratory symptoms', w.withSymptoms ? 'red' : '')}${stat(w.preplacement, 'pre-placement checks')}</div>
        ${w.byExposure.length ? '<p class="sub">Exposures: ' + w.byExposure.map((x) => esc(x.label.split(' (')[0]) + ' ' + x.n).join(' · ') + '</p>' : ''}
        <p class="sub">Map a workplace under Places → Workplace, then fill the OSH checklist and the industrial hygiene walk-through there. Fill "Work and exposure history" on each adult (choose "Pre-placement" before a new job).</p></div>`; })()}
      ${(() => { const c = PG.withReasons(PG.coverage(b.people), b.responses); return `<div class="card"><h2>💉 Vaccination coverage survey (children 12-23 months: ${c.children12to23})</h2><div class="stats">
        ${stat(c.BCG == null ? null : c.BCG + '%', 'BCG')}${stat(c.Penta1 == null ? null : c.Penta1 + '%', 'Penta-1')}${stat(c.Penta3 == null ? null : c.Penta3 + '%', 'Penta-3')}${stat(c.MR1 == null ? null : c.MR1 + '%', 'MR-1')}
        ${stat(c.fullyImmunised == null ? null : c.fullyImmunised + '%', 'fully immunised', c.fullyImmunised != null && c.fullyImmunised < 90 ? 'warn' : '')}${stat(c.dropoutPenta1to3 == null ? null : c.dropoutPenta1to3 + '%', 'drop-out Penta-1 to 3', c.dropoutPenta1to3 > 10 ? 'red' : '')}
        ${stat(c.MR2 == null ? null : c.MR2 + '%', 'MR-2 (24-35 m: ' + c.children24to35 + ')')}${stat(c.zeroDose, 'zero-dose children', c.zeroDose ? 'red' : '')}${stat(c.cardSeen == null ? null : c.cardSeen + '%', 'records from card (not recall)')}</div>
        ${c.asked ? '<p class="sub">Reasons for missed doses (' + c.asked + ' children): ' + Object.entries(c.reasonGroups).map(([k, n]) => k.toLowerCase() + ' ' + n).join(' · ') + '. Top: ' + c.reasons.slice(0, 3).map(([k, n]) => esc(k) + ' (' + n + ')').join(', ') + '</p>' : '<p class="sub">Ask "Reasons for missed vaccines" on the page of each child with a due or missed vaccine.</p>'}
        <p class="sub">Worked out from every child's vaccine record, like a coverage survey but for the whole grid (WHO coverage survey indicators).</p></div>`; })()}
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
    const ppl = S.list('people', {houseId: id}).filter((p) => p.status !== 'merged');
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
      <div class="row"><button class="btn" id="nochange">✓ Revisit: no change</button><a class="btn ghost" href="#/edit/house/${id}">Edit house</a><a class="btn ghost" href="#/cards?house=${id}">🪪 QR cards</a>${(() => { const ob = S.list('buildings').find((x) => x.houseId === id && !x.deleted); return ob ? `<a class="btn ghost" href="#/grid/${h.gridId}/map?outline=${id}">🏠 Outline ${ob.areaM2 ? GI.sqft(ob.areaM2) + ' sq ft' : ''} (redraw)</a>` : `<a class="btn ghost" href="#/grid/${h.gridId}/map?outline=${id}">✏ Draw building outline</a>`; })()}</div>${(() => { const d = STY.houseDistances(h, S.list('places', {gridId: h.gridId})); const k = Object.keys(d); return k.length ? '<p class="sub">Nearest: ' + k.map((x) => esc(Q.PLACE_TYPES[x].icon + ' ' + Q.PLACE_TYPES[x].label.split(' (')[0].split(' / ')[0]) + ' ' + C.distanceText(d[x]) + (d[x] > Q.PLACE_TYPES[x].nearMax ? ' <span class="pill warn">far</span>' : '')).join(' · ') + '</p>' : ''; })()}</div>
      <div class="row">${crowd.overcrowded ? `<span class="pill red">Overcrowded: ${crowd.perRoom ?? '-'} per room, ${crowd.sqftPer ?? '-'} sq ft per person</span>` : crowd.perRoom ? `<span class="pill ok">${crowd.perRoom} per room</span>` : ''}
        ${+h.containersPositive > 0 ? `<span class="pill red">Larvae in ${h.containersPositive} of ${h.containersWet} containers (${fmt(h.entoDate)})</span>` : h.entoDate ? `<span class="pill ok">No larvae (${fmt(h.entoDate)})</span>` : ''}
        ${h.water ? `<span class="pill">${esc(h.water)}</span>` : ''}${h.toilet ? `<span class="pill${h.toilet === 'Open defecation' ? ' red' : ''}">${esc(h.toilet)}</span>` : ''}${h.fuel ? `<span class="pill${/Wood|Coal|Kerosene/.test(h.fuel) ? ' warn' : ''}">${esc(h.fuel)}</span>` : ''}</div>
      ${(() => { const r = AS.houseRisk(h, {responses: S.list('responses', {targetId: id}), crowding: crowd}); return r.score == null ? '' : `<p>House risk score: ${bandPill(r.band, r.score + ' / 100' + (r.complete ? '' : ' (partly assessed)'))}</p>`; })()}
      <div class="row"><button class="btn small ghost" id="ento">🦟 Container check</button><a class="btn small ghost" href="#/new/case?house=${id}">🤒 Report illness</a><a class="btn small ghost" href="#/new/family?house=${id}">+ Family</a></div></div>
      ${formsCard('house', h, {overcrowded: crowd.overcrowded, farWater: +h.waterTime > 30})}
      ${metElsewhereCard(h, ppl)}
      ${animalsCard(h)}
      ${fams.map((f) => {
        const members = ppl.filter((p) => p.familyId === f.id).sort((a, c) => (F.isActive(c) - F.isActive(a)) || a.personNo - c.personNo);
        return `<div class="card fam"><div class="row sb"><div><h2>Family of ${esc(f.head)}</h2><p class="sub">${esc(f.rationCard || '')} · PM-JAY ${esc(f.pmjay || '-')} · consent ${esc(f.consent || '-')}</p>${famFoodLine(f)}</div>
          <div class="row"><a class="btn small" href="#/new/person?family=${f.id}">+ Person</a><a class="btn small ghost" href="#/food/${f.id}">🧺 Food</a><a class="btn small ghost" href="#/edit/family/${f.id}">Edit</a><button class="btn small ghost" data-movefam="${f.id}">Move family</button></div></div>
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
    bindAnimals(h);
    bindMetElsewhere(h, ppl);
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


  /* ---------- one person, many settings (home, work, school, Anganwadi) ---------- */
  let atPlace = null; // the place this screen was opened from (?at=), so forms record where they were done
  const settingOf = () => (atPlace ? {setting: atPlace.name || Q.PLACE_TYPES[atPlace.type].label, settingType: atPlace.type, placeId: atPlace.id} : {setting: 'Home visit'});
  const parentName = (p) => { const f = S.get('families', p.familyId); return f && f.head !== p.name ? f.head : ''; };
  const liveLinks = () => S.list('links').filter((l) => !l.deleted);
  function placesCard(p) {
    const ls = LK.placesOf(p.id, liveLinks());
    return `<div class="card"><div class="row sb"><h2>🔗 Also seen at</h2><button class="btn small ghost" id="addlink">+ Link to a workplace / school / Anganwadi</button></div>
      ${ls.length ? '<div class="list">' + ls.map((l) => { const pl = S.get('places', l.placeId) || {}; const open = LK.isOpen(l); return `<div class="item"><span class="ic">${icon(pl.type)}</span><span class="grow"><b><a href="#/place/${pl.id}">${esc(pl.name || '?')}</a> · ${esc(l.role)}</b><small>${l.idNo ? esc(l.idNo) + ' · ' : ''}since ${fmt(l.since)}${open ? '' : ' · ended ' + fmt(l.until)}</small></span>${open ? `<span class="end"><button class="btn small ghost" data-endlink="${l.id}">Ended</button></span>` : ''}</div>`; }).join('') + '</div>' : '<p class="sub">Not linked to any place. Link the person where they work, study or attend, so checks done there are counted here and not repeated.</p>'}
      ${(() => { const c = LK.settingsSeen(S.list('responses', {targetId: p.id}), S.list('visits', {targetId: p.id})); const k = Object.keys(c); return k.length > 1 || (k.length && k[0] !== 'Home visit') ? '<p class="sub">Checks done: ' + k.map((x) => esc(x) + ' ' + c[x]).join(' · ') + '</p>' : ''; })()}</div>`;
  }
  function dupCard(p) {
    if (p.status === 'merged') return `<div class="alert"><b>Merged</b><span>This record was merged into <a href="#/person/${p.mergedInto}">the main record</a>.</span></div>`;
    const m = LK.findMatches({id: p.id, name: p.name, sex: p.sex, dob: p.dob, phone: p.phone, parent: parentName(p), gridId: p.gridId}, S.list('people').filter((x) => x.id !== p.id), {parentOf: parentName, min: 70, limit: 3});
    if (!m.length) return '';
    return `<div class="card"><h2>👥 Possibly the same person</h2><p class="sub">Met in another place and entered again? Merge keeps one record (the one with a house), combines vaccines, growth and conditions, and moves all forms, visits and links to it.</p><div class="list">${m.map((x) => `<div class="item"><span class="grow"><b>${esc(x.person.name)} · ${esc(sexAge(x.person))}</b><small>${x.person.houseId ? 'House ' + esc((S.get('houses', x.person.houseId) || {}).houseNo || '?') + ' · ' + esc((S.get('grids', x.person.gridId) || {}).code || '') : 'House not known' + (x.person.metAt ? ' · met at ' + esc(x.person.metAt) : '')} · ${esc(x.why.join(', '))}</small></span><span class="end"><span class="pill ${x.score >= 85 ? 'red' : 'warn'}">${x.score}%</span> <button class="btn small" data-merge="${x.person.id}">Same person: merge</button></span></div>`).join('')}</div></div>`;
  }
  async function mergePeople(aId, bId) {
    const r = LK.merge(S.get('people', aId), S.get('people', bId));
    const data = {events: S.list('events'), visits: S.list('visits'), responses: S.list('responses'), links: S.list('links'), tasks: S.list('tasks')};
    await S.save('people', r.keep);
    await S.save('people', r.drop);
    for (const x of LK.relink(r.dropId, r.keepId, data)) await S.save(x.collection, x.patch);
    toast('Merged. One record now.'); go('#/person/' + r.keepId);
  }
  function bindPersonLinks(p) {
    const add = $('#addlink');
    if (add) add.addEventListener('click', async () => {
      const yrs = p.dob ? C.ageDays(p.dob) / 365.25 : 30, first = yrs < 6 ? ['anganwadi', 'school'] : yrs < 19 ? ['school', 'anganwadi', 'workplace'] : ['workplace', 'camp'];
      go('#/placefind?types=' + [...new Set(first.concat(Object.keys(LK.ROLES)))].filter((k) => Q.PLACE_TYPES[k]).join(',') + '&link=' + p.id + '&grid=' + p.gridId);
    });
    if (q('linkto') && S.get('places', q('linkto'))) linkRole(p, S.get('places', q('linkto')));
    $$('[data-endlink]').forEach((b) => b.addEventListener('click', async () => { await S.save('links', {id: b.dataset.endlink, until: C.today()}); toast('Link ended (history kept).'); route(); }));
    $$('[data-merge]').forEach((b) => b.addEventListener('click', async () => { if (confirm('Merge these two records into one? This cannot be split again automatically.')) await mergePeople(p.id, b.dataset.merge); }));
    if (atPlace) $$('a[href^="#/assess/"]').forEach((a) => { a.setAttribute('href', a.getAttribute('href') + '?at=' + atPlace.id); });
  }
  async function linkRole(p, pl) {
    const R = LK.ROLES[pl.type];
    if (!R) return;
    const r2 = await ask('Role of ' + p.name + ' at ' + (pl.name || ''), '', [{key: 'role', label: 'Role', type: 'select', options: R.roles}].concat(R.idLabel ? [{key: 'idNo', label: R.idLabel}] : []));
    if (!r2) return go('#/person/' + p.id);
    await S.save('links', LK.makeLink(p, pl, r2.role, {idNo: r2.idNo || ''}));
    toast('Linked to ' + (pl.name || 'the place') + '.'); go('#/person/' + p.id);
  }

  /* ---------- "is it one of these?": places already in the app, nearest first ---------- */
  let lastFix = null; // {lat, lon, at}
  function placeFindScreen() {
    const types = (q('types') || q('type') || '').split(',').filter((t) => Q.PLACE_TYPES[t]);
    const link = q('link') && S.get('people', q('link')), gridId = q('grid') || (link && link.gridId);
    const g = S.get('grids', gridId);
    const house = link && link.houseId && S.get('houses', link.houseId);
    let from = lastFix && Date.now() - lastFix.at < 5 * 60e3 ? {point: lastFix, label: 'your location'} : house && C.hasPoint(house) ? {point: house, label: 'the person\'s house'} : g && g.centre ? {point: g.centre, label: 'the grid centre'} : {point: null, label: ''};
    const label = types.length === 1 ? Q.PLACE_TYPES[types[0]].label.toLowerCase() : 'place';
    crumbs([[g ? g.code : 'Places', g ? '#/grid/' + g.id + '/places' : ''], [link ? 'Link ' + link.name : 'Add a ' + label, '']]);
    view.innerHTML = `<div class="card"><h1>${link ? '🔗 Where does ' + esc(link.name) + ' study / work?' : '📍 Is it one of these?'}</h1>
      <p class="sub">${link ? 'Schools, workplaces, Anganwadis and camps already in the app' : 'Places of this kind already in the app (mapped by your team or imported from government lists)'}, nearest first. Pick one so everyone uses the same record; add a new one only if it is not here.</p>
      <div class="row"><input id="pq" type="search" class="grow" placeholder="Type part of the name or code"><button class="btn ghost" id="pgps" type="button">📍 Use my location</button></div>
      <p class="sub" id="pfrom"></p>
      ${types.length > 1 ? `<div class="row" id="ptypes">${types.map((t) => `<label class="opt"><input type="checkbox" value="${t}" checked>${esc(Q.PLACE_TYPES[t].icon + ' ' + Q.PLACE_TYPES[t].label)}</label>`).join('')}</div>` : ''}
      <div class="list" id="pres"></div>
      <div class="row">${types.map((t) => `<a class="btn ghost" href="#/new/place?grid=${gridId || ''}&type=${t}&checked=1${link ? '&link=' + link.id : ''}">+ Not listed: add a new ${esc(Q.PLACE_TYPES[t].icon + ' ' + Q.PLACE_TYPES[t].label.toLowerCase())}</a>`).join('')}</div>
      ${types.some((t) => ['school', 'anganwadi'].includes(t)) && gridId ? `<p class="sub">Tip: import the full school (UDISE+) or Anganwadi list once from <a href="#/govdata?grid=${gridId}">⬆ Government data</a>, so volunteers pick instead of typing.</p>` : ''}</div>`;
    const draw = () => {
      const on = $('#ptypes') ? $$('#ptypes input').filter((x) => x.checked).map((x) => x.value) : types;
      const list = LK.nearbyPlaces(from.point, S.list('places'), {types: on, q: $('#pq').value, limit: 25});
      $('#pfrom').textContent = from.point ? 'Distances from ' + from.label + '.' : 'No location yet: tap Use my location, or type the name.';
      $('#pres').innerHTML = list.map((x) => { const T = Q.PLACE_TYPES[x.place.type] || Q.PLACE_TYPES.other; const pg = S.get('grids', x.place.gridId);
        return `<div class="item"><span class="ic">${T.icon}</span><span class="grow"><b>${esc(x.place.name || T.label)}</b><small>${esc(T.label)}${pg ? ' · ' + esc(pg.code) : ''}${(x.place.fields || {}).code ? ' · code ' + esc(x.place.fields.code) : ''}${x.place.source ? ' · imported' : ''}</small></span>
          <span class="end">${x.d != null ? `<span class="pill${x.likelySame ? ' ok' : ''}">${esc(C.distanceText(x.d))}${x.likelySame ? ' · probably here' : ''}</span> ` : ''}${link ? `<button class="btn small" data-pick="${x.place.id}">Pick</button>` : `<a class="btn small" href="#/place/${x.place.id}">This one</a>`}</span></div>`; }).join('') || '<p class="empty">None found. Add a new one below.</p>';
      $$('[data-pick]').forEach((b) => b.addEventListener('click', () => linkRole(link, S.get('places', b.dataset.pick))));
    };
    const locate = (loud) => {
      if (!navigator.geolocation) { if (loud) toast('No GPS on this device.'); return; }
      $('#pfrom').textContent = 'Finding your location…';
      navigator.geolocation.getCurrentPosition((pos) => {
        lastFix = {lat: pos.coords.latitude, lon: pos.coords.longitude, at: Date.now()};
        if (!document.body.contains($('#pres') || document.createElement('i'))) return;
        from = {point: lastFix, label: 'your location (±' + Math.round(pos.coords.accuracy) + ' m)'}; draw();
      }, () => { if (loud) toast('Location not available: using ' + (from.label || 'names only') + '.'); draw(); }, {enableHighAccuracy: true, timeout: 10000, maximumAge: 60000});
    };
    $('#pq').addEventListener('input', draw);
    if ($('#ptypes')) $('#ptypes').addEventListener('change', draw);
    $('#pgps').addEventListener('click', () => locate(true));
    draw();
    if (!link && !(lastFix && Date.now() - lastFix.at < 5 * 60e3)) locate(false);
  }

  /** Roster and linked facility for a workplace / school / Anganwadi. */
  function rosterCard(pl) {
    const R = LK.ROLES[pl.type];
    const rows = LK.roster(pl.id, liveLinks(), (id) => S.get('people', id));
    const byRole = {};
    for (const x of rows) byRole[x.link.role] = (byRole[x.link.role] || 0) + 1;
    return `<div class="card"><div class="row sb"><h2>👥 People here (${rows.length})</h2><div class="row"><button class="btn small" id="addppl">+ Add / find a person</button><a class="btn small ghost" href="#/scan?at=${pl.id}">📷 Scan card</a>${RC.REGISTERS[pl.type] ? `<a class="btn small ghost" href="#/register/${pl.id}">📄 Health register</a>` : ''}<a class="btn small ghost" href="#/cards?place=${pl.id}">🪪 Cards</a></div></div>
      <p class="sub">${Object.entries(byRole).map(([k, n]) => esc(k) + ' ' + n).join(' · ') || 'No one linked yet.'} Open a person from here to fill forms: they are saved on the person, marked as done here.</p>
      <div class="list">${rows.map(({link, person: x}) => { const due = AS.screeningsDue ? '' : ''; return `<a class="item" href="#/person/${x.id}?at=${pl.id}"><span class="ic">${x.sex === 'F' ? '👩' : '👨'}</span><span class="grow"><b>${esc(x.name)} · ${esc(sexAge(x))}</b><small>${esc(link.role)}${link.idNo ? ' · ' + esc(link.idNo) : ''} · ${x.houseId ? 'House ' + esc((S.get('houses', x.houseId) || {}).houseNo || '?') + ', ' + esc((S.get('grids', x.gridId) || {}).code || '') : '<span class="pill warn">house not known</span>'}</small></span></a>`; }).join('')}</div></div>`;
  }
  function facilityLinkCard(pl) {
    const R = LK.ROLES[pl.type];
    if (!R.service && !R.facilityWhy) return '';
    const fac = S.list('facilities');
    const linked = pl.facilityId && S.get('facilities', pl.facilityId);
    const sug = LK.suggestFacility(pl, fac);
    return `<div class="card"><div class="row sb"><h2>✚ Health facility for this place</h2><button class="btn small ghost" id="setfac">${linked ? 'Change' : 'Link a facility'}</button></div>
      ${linked ? `<p><b>${esc(linked.name)}</b> · ${esc(C.levelOf(linked.level).label)}${C.hasPoint(pl) && C.hasPoint(linked) ? ' · ' + C.distanceText(C.distance(pl, linked)) : ''}</p>` : sug ? `<p class="sub">Not linked. Nearest suitable: <b>${esc(sug.name)}</b>${sug.d != null ? ' (' + C.distanceText(sug.d) + ')' : ''}.</p>` : '<p class="sub">No facility mapped yet.</p>'}
      <p class="sub">${esc(R.facilityWhy)} Referrals and test locations for people here use this facility.</p></div>`;
  }
  function bindRoster(pl) {
    const b = $('#addppl');
    if (b) b.addEventListener('click', () => findPersonDialog(pl));
    const f = $('#setfac');
    if (f) f.addEventListener('click', async () => {
      const fac = S.list('facilities').map((x) => Object.assign({}, x, {d: C.hasPoint(pl) && C.hasPoint(x) ? C.distance(pl, x) : Infinity})).sort((a, c) => a.d - c.d);
      if (!fac.length) return toast('Add health facilities first.');
      const r = await ask('Health facility for ' + (pl.name || ''), '', [{key: 'f', label: 'Facility (nearest first)', type: 'select', options: fac.map((x) => [x.id, x.name + ' · ' + C.levelOf(x.level).label + (x.d < Infinity ? ' · ' + C.distanceText(x.d) : '')]), value: pl.facilityId}]);
      if (!r) return;
      await S.save('places', {id: pl.id, facilityId: r.f}); toast('Facility linked.'); route();
    });
  }
  function findPersonDialog(pl) {
    const R = LK.ROLES[pl.type];
    const d = $('#dlg'), body = $('#dlgbody');
    body.innerHTML = `<h2>Add a person at ${esc(pl.name || '')}</h2><p class="sub">Search first: the person may already be in the app from a house visit or another place.</p>
      <div class="field"><label for="fp_name">Name</label><input id="fp_name" autocomplete="off"></div>
      <div class="row"><div class="field grow"><label for="fp_age">Age (years)</label><input id="fp_age" type="number" inputmode="numeric"></div><div class="field grow"><label for="fp_sex">Sex</label><select id="fp_sex"><option value="">?</option><option value="F">Female</option><option value="M">Male</option></select></div></div>
      <div class="row"><div class="field grow"><label for="fp_phone">Phone</label><input id="fp_phone" type="tel"></div><div class="field grow"><label for="fp_parent">Father / mother / husband name</label><input id="fp_parent"></div></div>
      <div class="row"><div class="field grow"><label for="fp_area">Village / area where they live</label><input id="fp_area"></div><div class="field grow"><label for="fp_idkind">ID they carry (optional)</label><select id="fp_idkind"><option value="">None</option><option value="pen">School PEN / UDISE ID</option><option value="rchId">MCP / RCH ID</option><option value="abha">ABHA number</option><option value="eshram">e-Shram UAN</option><option value="esiNo">ESI number</option></select></div><div class="field grow"><label for="fp_idval">ID number</label><input id="fp_idval"></div></div>
      <div class="field"><label for="fp_role">Role here</label><select id="fp_role">${R.roles.map((x) => '<option>' + esc(x) + '</option>').join('')}</select></div>
      ${R.idLabel ? `<div class="field"><label for="fp_id">${esc(R.idLabel)}</label><input id="fp_id"></div>` : ''}
      <div id="fp_res" class="list"></div>
      <div class="row"><button class="btn ghost" type="button" id="fp_new">Not found: add as new (house not known yet)</button><button class="btn ghost" value="cancel" formnovalidate>Close</button></div>`;
    const val = (k) => ($('#fp_' + k) || {}).value || '';
    const all = S.list('people').filter((x) => x.status !== 'merged');
    const draw = () => {
      const idq = val('idkind') && val('idval').trim() ? {[val('idkind')]: val('idval').trim()} : {};
      if (val('name').trim().length < 3 && !idq[val('idkind')]) { $('#fp_res').innerHTML = ''; return; }
      const m = LK.findMatches(Object.assign({name: val('name'), age: val('age'), sex: val('sex'), phone: val('phone'), parent: val('parent'), gridId: pl.gridId}, idq), all, {parentOf: parentName, min: 45});
      const linked = new Set(LK.roster(pl.id, liveLinks(), (id) => S.get('people', id)).map((x) => x.person.id));
      $('#fp_res').innerHTML = m.map((x) => `<div class="item"><span class="grow"><b>${esc(x.person.name)} · ${esc(sexAge(x.person))}</b><small>${x.person.houseId ? 'House ' + esc((S.get('houses', x.person.houseId) || {}).houseNo || '?') + ' · ' + esc((S.get('grids', x.person.gridId) || {}).code || '') : 'house not known'} · ${esc(x.why.join(', '))}</small></span><span class="end"><span class="pill ${x.score >= 85 ? 'ok' : 'warn'}">${x.score}%</span> ${linked.has(x.person.id) ? '<span class="pill">already here</span>' : `<button class="btn small" type="button" data-pick="${x.person.id}">This is the person: link</button>`}</span></div>`).join('') || '<p class="sub">No match yet.</p>';
      $$('[data-pick]', body).forEach((bt) => bt.addEventListener('click', async () => { await S.save('links', LK.makeLink(S.get('people', bt.dataset.pick), pl, val('role'), {idNo: val('id')})); d.close(); toast('Linked to the existing record.'); route(); }));
    };
    ['name', 'age', 'sex', 'phone', 'parent', 'idval', 'idkind'].forEach((k) => $('#fp_' + k).addEventListener('input', draw));
    $('#fp_new').addEventListener('click', async () => {
      if (val('name').trim().length < 2) return toast('Enter the name.');
      const age = +val('age');
      const dob = val('age') !== '' ? C.addDays(C.today(), -Math.round(age * 365.25)) : '';
      const p = await S.save('people', Object.assign({name: val('name').trim(), sex: val('sex'), dob, dobApprox: !!dob, phone: val('phone'), gridId: pl.gridId, houseId: null, familyId: null, status: 'active', unlocated: true, metAt: pl.name || '', metAtId: pl.id, metOn: C.today(), parentName: val('parent'), area: val('area').trim(), formVersion: FORM_VERSION}, val('idkind') && val('idval').trim() ? {[val('idkind')]: val('idval').trim()} : {}));
      await S.save('links', LK.makeLink(p, pl, val('role'), {idNo: val('id')}));
      d.close(); toast('Added. Give a QR card now; the house visit will find them through the card, the ID, or the parent\'s name.'); go('#/person/' + p.id + '?at=' + pl.id);
    });
    d.onclose = null; d.returnValue = ''; d.showModal();
  }

  function personScreen(id) {
    const p = S.get('people', id);
    if (!p) return notFound();
    const h = S.get('houses', p.houseId), g = S.get('grids', p.gridId), fam = S.get('families', p.familyId);
    crumbs([[g.code, '#/grid/' + g.id + '/houses'], h ? ['House ' + h.houseNo, '#/house/' + p.houseId] : ['House not known yet', ''], [p.name, '']]);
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
      ${atPlace ? `<div class="alert"><b>Seen at ${esc(atPlace.name || '')}</b><span>Forms and screenings filled now are saved on this person and marked as done at ${esc(atPlace.name || 'this place')}. <a href="#/place/${atPlace.id}">Back to the place</a></span></div>` : ''}
      ${p.unlocated ? `<div class="alert"><b>House not known yet</b><span>Met at ${esc(p.metAt || 'a place')}${p.parentName ? ' · parent / spouse: ' + esc(p.parentName) : ''}. ${p.area ? ' · lives in ' + esc(p.area) : ''}. Every house page in the area lists people met elsewhere who may live there. Or at the house: ↔ Move to another family / house (gives the HDSS ID), or merge below if already there. A QR card given now makes this one scan.</span></div>` : ''}
      ${!F.isActive(p) ? `<div class="alert"><b>${p.status === 'died' ? 'Died' : 'Left'} on ${fmt(p.exit.date)}</b><span>${esc(p.exit.reason)}</span></div>` : ''}
      <div class="row">${F.isActive(p) ? `<button class="btn small ghost" id="mv">↔ Move to another family / house</button><button class="btn small ghost" id="split">New family from this person</button><button class="btn small ghost" id="exit">Left / died</button>` : '<button class="btn small" id="back">Came back / rejoin</button>'}
        <a class="btn small ghost" href="#/new/case?person=${id}">🤒 Report illness</a><a class="btn small ghost" href="#/record/${id}">📄 Health record</a><a class="btn small ghost" href="#/cards?person=${id}">🪪 QR card</a></div>${idLine(p)}</div>
      ${preg ? `<div class="card"><h2>🤰 Pregnancy</h2><p>${Math.floor(C.daysBetween(p.lmp, C.today()) / 7)} weeks · EDD ${fmt(C.addDays(p.lmp, 280))}</p><p class="sub">ANC visits: ${vis.filter((v) => v.kind === 'anc').map((v) => fmt(v.date)).join(', ') || 'none recorded'}</p><button class="btn small" data-visit="anc">ANC contact done today</button></div>` : ''}
      ${pnc ? `<div class="card"><h2>👶 Newborn & postnatal care</h2><p>Delivered ${fmt(p.delivered)} (day ${C.daysBetween(p.delivered, C.today())})</p><p class="sub">Visits: ${vis.filter((v) => v.kind === 'pnc').map((v) => fmt(v.date)).join(', ') || 'none'}</p><button class="btn small" data-visit="pnc">Home visit done today</button></div>` : ''}
      ${conds.length ? `<div class="card"><h2>💊 Follow-up: ${esc(conds.join(', '))}</h2><p class="sub">Last: ${fmt((vis.find((v) => v.kind === 'ncd') || {}).date) || 'never'}</p><button class="btn small" data-visit="ncd">Follow-up done today (drugs, BP / sugar checked)</button></div>` : ''}
      ${vs.length ? `<div class="card"><div class="row sb"><h2>💉 Vaccines</h2><button class="btn small ghost" id="card">Card seen: all up to date</button></div><table class="vtable">${vs.map((v) => `<tr><td>${esc(v.label)}</td><td class="${v.state}">${v.state === 'given' ? '✓ ' + fmt(v.givenOn) : (v.state === 'missed' ? 'past age limit: catch-up as advised by MO' : esc(v.state) + ' · ' + fmt(v.due))}</td><td>${['due', 'overdue', 'upcoming'].includes(v.state) ? `<button class="btn small ghost" data-vax="${v.id}">Given today</button>` : ''}</td></tr>`).join('')}</table></div>` : ''}
      ${p.dob && age < 1826 ? `<div class="card"><h2>📏 Growth</h2><div class="row"><input id="w" type="number" step="0.1" inputmode="decimal" placeholder="Weight kg"><input id="ht" type="number" step="0.1" inputmode="decimal" placeholder="${G.position(age) === 'lying' ? 'Length (lying) cm' : 'Height (standing) cm'}"><input id="mu" type="number" step="0.1" inputmode="decimal" placeholder="MUAC cm"${age < 183 ? ' hidden' : ''}></div><div id="z" class="zline">Measure ${G.position(age) === 'lying' ? 'lying down (under 2 years)' : 'standing (2 years and over)'}.</div><button class="btn small" id="savegrowth">Save measurement</button>
        <table class="vtable">${gr.map((m) => { const a = G.assess({ageDays: C.ageDays(p.dob, m.date), sex: p.sex, weightKg: m.weightKg, heightCm: m.heightCm, measured: m.measured, muacCm: m.muacCm}); return `<tr><td>${fmt(m.date)}</td><td>${m.weightKg || '-'} kg · ${m.heightCm || '-'} cm${m.muacCm ? ' · MUAC ' + m.muacCm : ''}</td><td>WAZ ${a.waz ?? '-'} · HAZ ${a.haz ?? '-'} · WHZ ${a.whz ?? '-'}</td><td>${a.flags.map((f) => `<span class="pill ${f.level === 'red' ? 'red' : 'warn'}">${f.code}</span>`).join(' ')}</td></tr>`; }).join('')}</table></div>` : ''}
      ${dupCard(p)}${incidentCard('person', id, p.gridId)}${placesCard(p)}${F.isActive(p) ? opdCard(p) + consultsCard(p) + medsCard(p) : ''}
      ${F.isActive(p) ? screeningCard(p) + formsCard('person', p, Object.assign(AS.personCtx(p), BT.flags(p.id, S.list('events'), S.list('responses', {targetId: p.id})), {pregnant: preg, conditions: conds, vaccineGap: !!p.dob && age < 5 * 365.25 && V.toGive(p).some((x) => x.state === 'overdue' || x.state === 'missed')})) : ''}
      <div class="card"><h2>Illness reports</h2><div class="list">${ev.map((e) => `<a class="item" href="#/edit/event/${e.id}"><span class="ic">🤒</span><span class="grow"><b>${esc(C.syndrome(e.syndrome).label)}</b><small>Onset ${fmt(e.onset)}${e.lab ? ' · ' + esc(e.lab) : ''}${e.referredTo ? ' · referred to ' + esc(e.referredTo) : ''} · ${esc(e.outcome || 'outcome not recorded')}</small></span></a>`).join('') || '<p class="empty">None.</p>'}</div></div>
      ${(p.history || []).length ? `<details class="card"><summary><b>History (${p.history.length})</b></summary><div class="list">${p.history.map((x) => `<div class="item"><span class="grow"><b>${fmt(x.date)}: ${esc(x.type)}</b><small>${esc(x.reason || '')}${x.toHouse ? ' → house ' + esc((S.get('houses', x.toHouse) || {}).houseNo || '?') : ''}</small></span></div>`).join('')}</div></details>` : ''}`;
    bindPersonLinks(p);
    if ($('#give')) $('#give').addEventListener('click', () => giveDialog({type: 'person', id}, p.gridId));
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
      if (p.unlocated) { const s2 = LK.settle(p, {house: r.h, family: S.get('families', famId), grid: S.get('grids', r.h.gridId), members: S.list('people', {houseId: r.h.id}), relation: r2.relation}); await S.save('people', s2); toast('Added to the family. HDSS ID: ' + (s2.hdssId || 'set the grid village code to make one')); return go('#/house/' + r.h.id); }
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
      ${LK.linkable(p.type) ? facilityLinkCard(p) + rosterCard(p) : ''}
      ${shopCard(p)}
      ${formsCard('place', p, {})}
      <div class="card"><div class="row sb"><h2>Inspections and actions</h2><button class="btn small ghost" id="act">+ Record an action</button><button class="btn small ghost" id="use">🧪 Supplies used here</button></div><div class="list">${vis.map((v) => `<div class="item"><span class="grow"><b>${fmt(v.date)}</b>${v.fields && v.fields.larvae ? ` <span class="pill ${v.fields.larvae === 'No larvae' ? 'ok' : 'red'}">${esc(v.fields.larvae)}${v.fields.positive ? ' · ' + esc(v.fields.positive) + '/' + esc(v.fields.wet || '?') : ''}</span>` : ''}<small>${esc([].concat((v.fields || {}).action || [], v.intervention ? [v.intervention] : []).join(', '))}</small><small>${esc(v.by || '')} ${esc(v.note || '')}</small></span></div>`).join('') || '<p class="empty">None yet.</p>'}</div></div>`;
    if (LK.linkable(p.type)) bindRoster(p);
    if ($('#use')) $('#use').addEventListener('click', () => giveDialog({type: 'place', id}, p.gridId, ['temephos', 'bti', 'bleach', 'chlorine_tab']));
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


  /* =====================================================================
     Identification (QR cards, scanning), field responses, medicines and supplies,
     health records and registers, manager plan.
     ===================================================================== */
  function qrSvg(text) { const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag(3, 2); }
  function idLine(p) {
    const ids = ID.ID_TYPES.filter((t) => p[t.key]).map((t) => { const w = ID.check(t.key, p[t.key]); return `<span class="pill ${w ? 'warn' : ''}" title="${esc(w)}">${esc(t.label.split(' (')[0])}: ${esc(p[t.key])}</span>`; });
    return ids.length ? `<p>${ids.join(' ')}</p>` : '';
  }
  function cardsScreen() {
    let people = [];
    if (q('person')) people = [S.get('people', q('person'))].filter(Boolean);
    else if (q('house')) people = S.list('people', {houseId: q('house')});
    else if (q('place')) people = LK.roster(q('place'), liveLinks(), (id) => S.get('people', id)).map((x) => x.person);
    else if (q('grid')) people = S.list('people', {gridId: q('grid')});
    if (q('new') === '1') people = people.filter((p) => !p.cardIssued);
    crumbs([['QR health cards', '']]);
    const cards = ID.cards(people, S.list('families'), S.list('houses'), S.list('grids'));
    view.innerHTML = `<div class="card noprint"><h1>🪪 QR health cards (${cards.length})</h1>
      <p class="sub">Print on A4 (plain paper, sticker sheet or card stock) on any printer; cut and laminate, or stick on the MCP card / school ID. The QR holds only a record code, no name or health data, so a lost card reveals nothing.</p>
      <div class="row"><button class="btn" id="pr">🖨 Print</button><button class="btn ghost" id="given">Mark these as given</button>${q('grid') ? `<a class="btn ghost" href="#/cards?grid=${esc(q('grid'))}&new=1">Only people without a card</a>` : ''}</div></div>
      <div class="qrsheet">${cards.map((c) => `<div class="qrcard ${c.kind}">${qrSvg(c.qr)}<div><b>${esc(c.title)}</b><small>${esc(c.sub)}</small>${c.lines.length ? `<small>${esc(c.lines.join(', '))}</small>` : ''}<small class="cg">CareGrid health card · show at every visit</small></div></div>`).join('') || '<p class="empty">No people.</p>'}</div>`;
    $('#pr').addEventListener('click', () => window.print());
    $('#given').addEventListener('click', async () => { for (const p of people) if (!p.cardIssued) await S.save('people', {id: p.id, cardIssued: C.today()}); toast('Marked ' + people.length + ' cards as given.'); });
  }
  let camStream = null;
  const stopCamera = () => { if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; } };
  function scanScreen() {
    const at = q('at');
    crumbs([['Scan a card', '']]);
    view.innerHTML = `<div class="card"><h1>📷 Scan a QR health card</h1><p class="sub">Point the camera at the card. Or type an HDSS ID, MCP / RCH ID, ABHA, PEN, e-Shram or ESI number.</p>
      <video id="cam" playsinline muted style="width:100%;max-width:420px;border-radius:12px;background:#000"></video><canvas id="cv" hidden></canvas>
      <div class="row"><input id="code" class="grow" placeholder="Type an ID number"><button class="btn" id="find">Find</button></div><div id="res" class="list"></div></div>`;
    const open = (text) => {
      const sc = ID.parseScan(text);
      if (sc.kind === 'place') return go('#/place/' + sc.id);
      const hits = ID.lookup(text, S.list('people'), S.list('families'));
      if (hits.length === 1) { stopCamera(); return go('#/person/' + hits[0].person.id + (at ? '?at=' + at : '')); }
      $('#res').innerHTML = hits.length ? hits.map((h) => `<a class="item" href="#/person/${h.person.id}${at ? '?at=' + at : ''}"><span class="grow"><b>${esc(h.person.name)} · ${esc(sexAge(h.person))}</b><small>found by ${esc(h.by)}</small></span></a>`).join('') : `<p class="sub">Not found on this phone. Sync first, or add the person${at ? ` from the <a href="#/place/${at}">place page</a>` : ''}.</p>`;
    };
    $('#find').addEventListener('click', () => open($('#code').value));
    const video = $('#cam'), cv = $('#cv');
    if (!navigator.mediaDevices || !window.jsQR) { video.hidden = true; return; }
    navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}}).then((s) => {
      camStream = s; video.srcObject = s; video.play();
      const ctx = cv.getContext('2d', {willReadFrequently: true});
      const tick = () => {
        if (!camStream || !document.body.contains(video)) return stopCamera();
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          cv.width = video.videoWidth; cv.height = video.videoHeight; ctx.drawImage(video, 0, 0);
          const r = window.jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
          if (r && r.data) { open(r.data); if (!camStream) return; }
        }
        requestAnimationFrame(tick);
      };
      tick();
    }).catch(() => { video.hidden = true; toast('Camera not available: type the ID instead.'); });
  }

  /* ---------- field responses (location-based) ---------- */
  const STATUS_PILL = {open: 'red', stalled: 'red', actioned: 'warn', verified: 'ok'};
  function incidentsHtml(list, compact) {
    if (!list.length) return '';
    return list.map((i) => `<div class="alert ${i.status === 'verified' ? '' : 'high'}"><div class="row sb"><b>${esc(i.title)}</b><span class="pill ${STATUS_PILL[i.status]}">${esc(i.status)} · since ${fmt(i.since)}</span></div>
      <div class="sub">${esc(i.why)} Ring: ${i.radius ? i.radius + ' m · ' : ''}${i.houses.length} houses, ${i.people.length} people${i.newCases ? ` · <b>${i.newCases} new case(s) in the ring</b>` : ''}</div>
      ${compact ? '' : `<ul class="steps">${i.steps.map((s) => `<li class="${s.done ? 'done' : ''}">${s.done ? '✓' : '○'} ${esc(s.text)}${s.progress != null && !s.done ? ` <span class="pill">${s.progress}%</span>` : ''}${s.note ? ` <small>(${esc(s.note)})</small>` : ''}</li>`).join('')}</ul>
      <p class="sub">Supplies: ${i.needs.map((n) => esc(SK.item(n.item).name.split(' (')[0]) + ' ' + n.qty).join(' · ')}</p>
      <div class="row"><a class="btn small ghost" href="#/${i.source.type === 'place' ? 'place/' + i.source.id : 'person/' + ((S.get('events', i.source.id) || {}).personId || '')}">Open source</a><a class="btn small ghost" href="#/grid/${(S.get('houses', i.houses[0]) || {}).gridId || ''}/map">Map</a></div>`}</div>`).join('');
  }
  function incidentCard(type, id, gridId) {
    if (!gridId) return '';
    const list = RS.forTarget(RS.incidents(bundle(gridId)), type, id);
    return list.length ? `<div class="card"><h2>🚨 In a field response area</h2>${incidentsHtml(list, true)}<p class="sub">Ask about fever / diarrhoea and check containers at this visit.</p></div>` : '';
  }

  /* ---------- medicines and supplies: giving and using ---------- */
  const stores = () => S.list('stores').sort((a, b) => SK.LEVELS.findIndex((l) => l.id === a.level) - SK.LEVELS.findIndex((l) => l.id === b.level) || a.name.localeCompare(b.name));
  const moves = () => S.list('stockmoves');
  async function chooseStore(title) {
    const list = stores();
    if (!list.length) { toast('Add a store or kit first (Medicines & supplies).'); return null; }
    if (settings.storeId && S.get('stores', settings.storeId)) return S.get('stores', settings.storeId);
    const r = await ask(title, '<p class="sub">Tip: set "My kit" in Medicines & supplies so this is not asked every time.</p>', [{key: 's', label: 'From which store / kit', type: 'select', options: list.map((s) => [s.id, s.name + ' · ' + SK.level(s.level).label])}]);
    return r ? S.get('stores', r.s) : null;
  }
  /** Give to a person (dispense) or use at a place (use). only: item ids to offer first. */
  async function giveDialog(target, gridId, only) {
    const st = await chooseStore(target.type === 'person' ? 'Give medicine / supplies' : 'Supplies used here');
    if (!st) return;
    const avail = SK.storeStatus(st, moves()).filter((r) => r.soh > 0).sort((a, b) => { const rank = (x) => (only && only.includes(x.itemId) ? 0 : target.type === 'person' ? (x.item.cat === 'Medicine' ? 1 : 2) : 1); return rank(a) - rank(b) || a.item.name.localeCompare(b.item.name); });
    if (!avail.length) return toast('Nothing in stock at ' + st.name + '.');
    const r = await ask((target.type === 'person' ? 'Give from ' : 'Use from ') + st.name, '', [
      {key: 'item', label: 'Item (in stock)', type: 'select', options: avail.map((x) => [x.itemId, x.item.name + ' · ' + x.soh + ' ' + x.item.unit + ' left'])},
      {key: 'qty', label: 'Quantity', type: 'number', value: '1'}, {key: 'reason', label: 'For (illness / programme / note)'}]);
    if (!r || !(+r.qty > 0)) return;
    const c = SK.consume(moves(), st, r.item, +r.qty, target, C.today(), Object.assign({gridId, reason: r.reason}, settingOf()));
    for (const m of c.moves) await saveMove(m);
    toast(c.short ? `Recorded ${+r.qty - c.short}; ${c.short} short (not enough usable stock).` : 'Recorded. Stock updated.');
    route();
  }
  function medsCard(p) {
    const h = SK.personHistory(moves(), p.id).slice(0, 8);
    return `<div class="card"><div class="row sb"><h2>💊 Medicines and supplies given</h2><button class="btn small ghost" id="give">+ Give</button></div>
      ${h.length ? `<table class="vtable">${h.map((m) => `<tr><td>${fmt(m.date)}</td><td>${esc(SK.item(m.itemId).name)} × ${m.qty}</td><td><small>${esc(m.reason || '')}${m.setting && m.setting !== 'Home visit' ? ' · at ' + esc(m.setting) : ''} · batch ${esc(m.batch || '-')}</small></td></tr>`).join('')}</table>` : '<p class="sub">Nothing recorded yet. Recording what is given links stock to people: IFA in pregnancy, deworming, ORS + zinc.</p>'}</div>`;
  }

  /* ---------- health records ---------- */
  const recData = () => ({responses: S.list('responses'), visits: S.list('visits'), events: S.list('events'), moves: moves()});
  function recordScreen(id) {
    const p = S.get('people', id);
    if (!p) return notFound();
    const r = RC.personRecord(p, recData());
    const h = S.get('houses', p.houseId), g = S.get('grids', p.gridId);
    crumbs([[g ? g.code : '', g ? '#/grid/' + g.id + '/houses' : ''], [p.name, '#/person/' + id], ['Health record', '']]);
    const sec = (title, rows, cols) => `<h2>${title}</h2>${rows.length ? `<table class="vtable">${rows.map((x) => `<tr>${cols.map((c) => `<td>${esc(c(x))}</td>`).join('')}</tr>`).join('')}</table>` : '<p class="sub">None recorded.</p>'}`;
    view.innerHTML = `<div class="card"><div class="row sb"><div><h1>📄 Health record: ${esc(p.name)}</h1><p class="sub">${esc(sexAge(p))}${p.dob ? ' · born ' + fmt(p.dob) : ''} · ${esc(p.hdssId || '')} · ${h ? 'House ' + esc(h.houseNo) + ', ' + esc(g.code) : 'house not known'} · printed ${fmt(C.today())}</p></div><button class="btn small" id="pr">🖨 Print</button></div>
      ${idLine(p)}${r.conditions.length ? `<p><b>Conditions:</b> ${esc(r.conditions.join(', '))}</p>` : ''}
      ${r.growth ? `<p><b>Last growth:</b> ${fmt(r.growth.date)} · ${r.growth.weightKg || '-'} kg · ${r.growth.heightCm || '-'} cm ${r.nutrition ? '· ' + esc(r.nutrition) : ''}</p>` : ''}
      ${p.dob ? `<p><b>Vaccines:</b> ${r.vaccinesGiven} given${r.vaccinesDue.length ? ' · due: ' + esc(r.vaccinesDue.join(', ')) : ''}${r.vaccinesMissed.length ? ' · missed: ' + esc(r.vaccinesMissed.join(', ')) : ''}</p>` : ''}
      ${sec('Screenings', r.screenings, [(x) => fmt(x.date), (x) => x.label, (x) => x.result + (x.value ? ' (' + x.value + ')' : ''), (x) => x.at])}
      ${sec('Assessments and work exams', r.forms, [(x) => fmt(x.date), (x) => x.title, (x) => x.label || '', (x) => x.at])}
      ${sec('Medicines and supplies given', r.medicines, [(x) => fmt(x.date), (x) => x.item + ' × ' + x.qty, (x) => 'batch ' + (x.batch || '-'), (x) => x.at])}
      ${sec('Illness reports', r.illness, [(x) => fmt(x.date), (x) => x.what, (x) => [x.lab, x.referredTo && 'referred to ' + x.referredTo, x.outcome].filter(Boolean).join(' · ')])}
      <p class="sub">Confidential health record. Share only with the person, their guardian or the treating health team.</p></div>`;
    $('#pr').addEventListener('click', () => window.print());
  }
  function registerScreen(placeId) {
    const pl = S.get('places', placeId);
    if (!pl || !RC.REGISTERS[pl.type]) return notFound();
    const employer = q('view') === 'employer';
    const members = LK.roster(pl.id, liveLinks(), (id) => S.get('people', id));
    const reg = RC.register(pl.type, members, recData(), C.today(), {employerView: employer});
    const g = S.get('grids', pl.gridId);
    crumbs([[g.code, '#/grid/' + g.id + '/places'], [pl.name || '', '#/place/' + pl.id], ['Register', '']]);
    view.innerHTML = `<div class="card"><div class="row sb"><div><h1>📄 ${esc(reg.title)}</h1><p class="sub">${esc(pl.name || '')} · ${members.length} people · ${fmt(C.today())}</p></div>
      <div class="row noprint"><button class="btn small" id="pr">🖨 Print</button><button class="btn small ghost" id="csv">CSV</button>${pl.type === 'workplace' ? `<a class="btn small ghost" href="#/register/${pl.id}${employer ? '' : '?view=employer'}">${employer ? 'Health team view' : 'Employer copy (fitness only)'}</a>` : ''}</div></div>
      ${reg.summary.length ? `<p>${reg.summary.map((s) => `<span class="pill warn">${esc(s.label)}: ${s.flagged} need attention</span>`).join(' ')}</p>` : ''}
      <div style="overflow-x:auto"><table class="vtable reg"><tr><th>Name</th>${reg.cols.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr>
      ${reg.rows.map((r) => `<tr><td><a href="#/person/${r.person.id}?at=${pl.id}">${esc(r.person.name)}</a></td>${r.cells.map((c) => `<td class="${c.flag ? 'f-' + c.flag : ''}">${esc(c.text)}</td>`).join('')}</tr>`).join('')}</table></div>
      ${employer ? '<p class="sub">Employer copy: fitness, restrictions and next exam only. Diagnoses and test results stay with the health team (medical confidentiality).</p>' : '<p class="sub">Yellow = due or missing, red = abnormal / overdue. Built from what was recorded at home, at this place or anywhere else.</p>'}</div>`;
    $('#pr').addEventListener('click', () => window.print());
    $('#csv').addEventListener('click', () => PF.saveFile((pl.name || 'register').replace(/\W+/g, '_') + (employer ? '-employer' : '') + '.csv', RC.toCsv(reg), 'text/csv'));
  }

  /* ---------- medicines and supplies: stores ---------- */
  function needsByStore() {
    const out = {};
    for (const s of stores().filter((x) => x.gridId)) out[s.id] = RS.needs(RS.incidents(bundle(s.gridId)));
    return out;
  }
  async function storeDialog(st) {
    const all = stores(), fac = S.list('facilities'), grids = S.list('grids'), staff = S.list('staff');
    const r = await ask(st ? 'Edit store' : 'New store / kit', '<p class="sub">Stores form a chain: district → CHC / block → PHC → sub-centre / AAM → ASHA / volunteer kit. A camp kit is a store too.</p>', [
      {key: 'name', label: 'Name', value: st ? st.name : ''},
      {key: 'level', label: 'Level', type: 'select', options: SK.LEVELS.map((l) => [l.id, l.label + (l.max ? ` (min ${l.min}, max ${l.max} months)` : '')]), value: st ? st.level : 'sc'},
      {key: 'parentId', label: 'Gets supplies from', type: 'select', options: [['', '(none: top level / supplier)']].concat(all.filter((x) => !st || x.id !== st.id).map((x) => [x.id, x.name])), value: st ? st.parentId || '' : ''},
      {key: 'facilityId', label: 'At facility', type: 'select', options: [['', '-']].concat(fac.map((f) => [f.id, f.name])), value: st ? st.facilityId || '' : ''},
      {key: 'gridId', label: 'Serves grid (field kits; links field-response needs)', type: 'select', options: [['', '-']].concat(grids.map((g) => [g.id, g.code])), value: st ? st.gridId || '' : ''},
      {key: 'staffId', label: 'Kept by', type: 'select', options: [['', '-']].concat(staff.map((x) => [x.id, x.name])), value: st ? st.staffId || '' : settings.staffId}]);
    if (!r || !r.name.trim()) return null;
    return S.save('stores', Object.assign({id: st ? st.id : undefined}, r, {name: r.name.trim()}));
  }
  function stockScreen() {
    crumbs([['Medicines & supplies', '']]);
    const all = stores(), mv = moves(), nb = needsByStore();
    const al = SK.suggest(all, mv, C.today(), nb);
    const red = SK.redistribute(all, mv);
    const tree = (pid, depth) => all.filter((s) => (s.parentId || '') === pid).map((s) => { const rows = SK.storeStatus(s, mv, C.today(), nb[s.id]); const c = (k) => rows.filter((r) => r.state === k).length; return `<a class="item" href="#/store/${s.id}" style="padding-left:${12 + depth * 18}px"><span class="ic">${s.level === 'kit' ? '🎒' : s.level === 'camp' ? '🏕' : '🏬'}</span><span class="grow"><b>${esc(s.name)}</b><small>${esc(SK.level(s.level).label)} · ${rows.length} items${s.id === settings.storeId ? ' · <b>my kit</b>' : ''}</small></span><span class="end">${c('stockout') ? `<span class="pill red">${c('stockout')} out</span>` : ''}${c('low') ? ` <span class="pill warn">${c('low')} low</span>` : ''}${rows.some((r) => r.expired) ? ' <span class="pill red">expired</span>' : ''}</span></a>` + tree(s.id, depth + 1); }).join('');
    view.innerHTML = `<div class="card"><div class="row sb"><h1>📦 Medicines & supplies</h1><div class="row"><button class="btn" id="add">+ Store / kit</button><a class="btn ghost" href="#/plan">🗓 Manager plan</a></div></div>
      <p class="sub">Every receipt, issue, dispensing and use is a ledger line; stock is worked out from the ledger, earliest expiry is issued first, and indents follow min-max months of stock plus what open field responses need.</p>
      <div class="list">${tree('', 0) || '<p class="empty">No stores yet. Start with your PHC store and the ASHA / volunteer kits under it.</p>'}</div>
      ${all.length ? `<div class="field"><label for="mykit">My kit on this phone (used when giving medicines)</label><select id="mykit"><option value="">Ask each time</option>${all.map((s) => `<option value="${s.id}" ${s.id === settings.storeId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : ''}</div>
      ${al.length ? `<div class="card"><h2>Alerts (${al.length})</h2>${al.map((s) => `<div class="alert ${s.level}"><b>${esc(s.title)}</b><div class="sub">${esc(s.why)}</div><ul>${s.actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>`).join('')}</div>` : ''}
      ${red.length ? `<div class="card"><h2>♻ Redistribution before ordering (${red.length})</h2><div class="list">${red.map((x, i) => `<div class="item"><span class="grow"><b>${esc(SK.item(x.itemId).name)} × ${x.qty}</b><small>${esc(x.from.name)} → ${esc(x.to.name)} · ${esc(x.why)}</small></span><span class="end"><button class="btn small" data-red="${i}">Send</button></span></div>`).join('')}</div></div>` : ''}
      <details class="card"><summary><b>Catalogue (${SK.ITEMS.length} items)</b></summary><table class="vtable">${SK.ITEMS.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.cat)}</td><td><small>${esc(x.use || '')}</small></td></tr>`).join('')}</table></details>`;
    $('#add').addEventListener('click', async () => { const s = await storeDialog(null); if (s) go('#/store/' + s.id); });
    if ($('#mykit')) $('#mykit').addEventListener('change', (e) => { settings.storeId = e.target.value; saveSettings(); toast('Saved for this phone.'); route(); });
    $$('[data-red]').forEach((b) => b.addEventListener('click', async () => { const x = red[+b.dataset.red]; const t = SK.transfer(mv, x.from, x.to, x.itemId, x.qty); for (const m of t.moves) await saveMove(Object.assign(m, {note: 'Redistribution: ' + x.why})); toast('Sent; the receiving store confirms on arrival.'); route(); }));
  }
  function storeScreen(id) {
    const st = S.get('stores', id);
    if (!st) return notFound();
    const mv = moves(), on = C.today(), need = needsByStore()[id] || {};
    const rows = SK.storeStatus(st, mv, on, need);
    const parent = st.parentId && S.get('stores', st.parentId);
    const pend = mv.filter((m) => m.storeId === id && m.type === 'transfer_in' && m.pending);
    const ind = SK.indent(st, mv, on, need);
    const roll = SK.rollup(stores(), mv, id, on);
    const kids = SK.descendants(stores(), id);
    crumbs([['Medicines & supplies', '#/stock'], [st.name, '']]);
    const stateTxt = {stockout: 'out', low: 'low', excess: 'excess', ok: 'ok'};
    view.innerHTML = `<div class="card"><div class="row sb"><div><h1>${esc(st.name)}</h1><p class="sub">${esc(SK.level(st.level).label)}${parent ? ' · supplied by ' + esc(parent.name) : ''}${st.staffId ? ' · kept by ' + esc((S.get('staff', st.staffId) || {}).name || '') : ''}</p></div><button class="btn small ghost" id="edit">Edit</button></div>
      <div class="row"><button class="btn" id="rcv">⬇ Receive</button><button class="btn ghost" id="iss">⬆ Issue to a store / kit</button><button class="btn ghost" id="adj">± Expired / damaged / count correction</button></div></div>
      ${pend.length ? `<div class="card"><h2>Arriving (${pend.length})</h2><div class="list">${pend.map((m) => `<div class="item"><span class="grow"><b>${esc(SK.item(m.itemId).name)} × ${m.qty}</b><small>from ${esc((S.get('stores', m.fromStoreId) || {}).name || '?')} · sent ${fmt(m.date)} · batch ${esc(m.batch || '-')} · exp ${esc(m.expiry || '-')}</small></span><span class="end"><button class="btn small" data-got="${m.id}">Received</button></span></div>`).join('')}</div></div>` : ''}
      <div class="card"><h2>Stock</h2><div style="overflow-x:auto"><table class="vtable reg"><tr><th>Item</th><th>In stock</th><th>Use / month</th><th>Months</th><th>Min-max</th><th>Field need</th><th>Next expiry</th><th></th></tr>
      ${rows.map((r) => `<tr><td>${esc(r.item.name)}</td><td>${r.soh} ${esc(r.item.unit)}${r.inTransit ? ` <small>(+${r.inTransit} coming)</small>` : ''}${r.expired ? ` <span class="pill red">${r.expired} expired</span>` : ''}</td><td>${r.amc}</td><td>${r.mos ?? '-'}</td><td>${r.min}-${r.max}</td><td>${r.need || ''}</td><td class="${r.expiringSoon ? 'f-warn' : ''}">${esc(r.nextExpiry || '-')}</td><td><span class="pill ${r.state === 'stockout' ? 'red' : r.state === 'low' ? 'warn' : r.state === 'ok' ? 'ok' : ''}">${stateTxt[r.state]}</span></td></tr>`).join('') || '<tr><td colspan="8" class="empty">Nothing yet: receive stock first.</td></tr>'}</table></div></div>
      <div class="card"><div class="row sb"><h2>Indent${parent ? ' to ' + esc(parent.name) : ''} (${ind.length})</h2>${ind.length && parent ? '<button class="btn small" id="pull">Issue these from the parent store now</button>' : ''}</div>
      <p class="sub">Quantity = maximum (months × use per month) + open field-response needs − stock − arriving.</p>
      ${ind.length ? `<table class="vtable">${ind.map((x) => `<tr><td>${esc(x.name)}</td><td><b>${x.qty}</b> ${esc(x.unit)}</td><td><small>stock ${x.soh} · use ${x.amc}/month${x.need ? ' · field need ' + x.need : ''}</small></td></tr>`).join('')}</table><button class="btn small ghost" id="indcsv">Indent as CSV</button>` : '<p class="sub">Nothing to order.</p>'}</div>
      ${kids.length ? `<details class="card"><summary><b>Stock here and below (${kids.length} stores / kits)</b></summary><table class="vtable">${Object.entries(roll).map(([k, v]) => `<tr><td>${esc(SK.item(k).name)}</td><td>here ${v.own}</td><td>below ${v.below}</td><td><b>${v.total}</b></td></tr>`).join('')}</table></details>` : ''}
      <details class="card"><summary><b>Ledger (last 40)</b></summary><table class="vtable">${mv.filter((m) => m.storeId === id).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 40).map((m) => `<tr><td>${fmt(m.date)}</td><td>${esc(m.type.replace('_', ' '))}${m.pending ? ' (arriving)' : ''}</td><td>${esc(SK.item(m.itemId).name)}</td><td>${(SK.MOVE_TYPES[m.type] || 0) > 0 ? '+' : '−'}${m.qty}</td><td><small>${esc(m.batch || '')} ${esc(m.reason || m.note || m.supplier || '')}${m.personId ? ' · ' + esc((S.get('people', m.personId) || {}).name || '') : ''}${m.placeId ? ' · ' + esc((S.get('places', m.placeId) || {}).name || '') : ''}</small></td></tr>`).join('')}</table></details>`;
    $('#edit').addEventListener('click', async () => { if (await storeDialog(st)) route(); });
    $('#rcv').addEventListener('click', async () => {
      const r = await ask('Receive into ' + st.name, '<p class="sub">From a supplier or another store outside the app. Stock sent from a store in the app arrives under "Arriving".</p>', [
        {key: 'item', label: 'Item', type: 'select', options: SK.ITEMS.map((x) => [x.id, x.name])}, {key: 'qty', label: 'Quantity', type: 'number'},
        {key: 'batch', label: 'Batch number'}, {key: 'expiry', label: 'Expiry date', type: 'date'}, {key: 'supplier', label: 'From (supplier / challan no.)'}]);
      if (!r || !(+r.qty > 0)) return;
      await saveMove({storeId: id, itemId: r.item, qty: +r.qty, batch: r.batch, expiry: r.expiry, supplier: r.supplier, type: 'receipt', date: C.today()});
      toast('Received.'); route();
    });
    $('#iss').addEventListener('click', async () => {
      const to = stores().filter((x) => x.id !== id);
      const avail = rows.filter((r) => r.soh > 0);
      if (!to.length || !avail.length) return toast(!to.length ? 'Add the receiving store / kit first.' : 'Nothing in stock.');
      const r = await ask('Issue from ' + st.name, '', [{key: 'to', label: 'To', type: 'select', options: to.sort((a, b) => (a.parentId === id ? -1 : 0) - (b.parentId === id ? -1 : 0)).map((x) => [x.id, x.name])},
        {key: 'item', label: 'Item', type: 'select', options: avail.map((x) => [x.itemId, x.item.name + ' · ' + x.soh + ' in stock'])}, {key: 'qty', label: 'Quantity', type: 'number'}]);
      if (!r || !(+r.qty > 0)) return;
      const t = SK.transfer(mv, st, S.get('stores', r.to), r.item, +r.qty);
      for (const m of t.moves) await saveMove(m);
      toast(t.short ? `Sent ${+r.qty - t.short}; ${t.short} short.` : 'Sent (earliest expiry first). The receiver confirms on arrival.'); route();
    });
    $('#adj').addEventListener('click', async () => {
      const r = await ask('Correct stock at ' + st.name, '', [{key: 'item', label: 'Item', type: 'select', options: rows.map((x) => [x.itemId, x.item.name])},
        {key: 'type', label: 'Reason', type: 'select', options: [['expired', 'Expired (remove)'], ['damaged', 'Damaged / lost (remove)'], ['adjust_minus', 'Count lower than the app (remove)'], ['adjust_plus', 'Count higher than the app (add)']]},
        {key: 'qty', label: 'Quantity', type: 'number'}, {key: 'batch', label: 'Batch (if known)'}, {key: 'note', label: 'Note'}]);
      if (!r || !(+r.qty > 0)) return;
      const b = SK.batches(mv, id).find((x) => x.itemId === r.item && (!r.batch || x.batch === r.batch)) || {};
      await saveMove({storeId: id, itemId: r.item, qty: +r.qty, batch: r.batch || b.batch || '', expiry: b.expiry || '', type: r.type, note: r.note, date: C.today()});
      toast('Recorded.'); route();
    });
    $$('[data-got]').forEach((b) => b.addEventListener('click', async () => { await saveMove({id: b.dataset.got, pending: false, receivedOn: C.today()}); toast('Received.'); route(); }));
    if ($('#pull')) $('#pull').addEventListener('click', async () => { let short = 0; for (const x of ind) { const t = SK.transfer(moves(), parent, st, x.itemId, x.qty); short += t.short; for (const m of t.moves) await saveMove(m); } toast(short ? 'Sent what the parent store had; some items short there.' : 'Sent from ' + parent.name + '.'); route(); });
    if ($('#indcsv')) $('#indcsv').addEventListener('click', () => PF.saveFile(st.name.replace(/\W+/g, '_') + '-indent-' + C.today() + '.csv', EX.csv(ind.map((x) => ({item: x.name, unit: x.unit, quantity: x.qty, stock: x.soh, monthlyUse: x.amc, fieldNeed: x.need}))), 'text/csv'));
  }

  /* ---------- manager plan: schedules, team-days, kits, supplies ---------- */
  function planScreen() {
    const grids = S.list('grids');
    if (!grids.length) return notFound();
    const gid = q('grid') || (grids.find((g) => g.staffId === settings.staffId) || grids[0]).id;
    const days = +(q('days') || 30);
    const b = bundle(gid);
    const P = LGX.plan(b, C.today(), days);
    const sid = q('store') || (stores().find((s) => s.gridId === gid) || stores()[0] || {}).id;
    const st = sid && S.get('stores', sid);
    const sf = st ? LGX.shortfall(P.supplies, st, moves()) : [];
    crumbs([[b.grid.code, '#/grid/' + gid + '/plan'], ['Manager plan', '']]);
    const T = LGX.TEAMS;
    view.innerHTML = `<div class="card"><h1>🗓 Manager plan: ${esc(b.grid.code)}, next ${days} days</h1>
      <div class="row"><select id="pg">${grids.map((g) => `<option value="${g.id}" ${g.id === gid ? 'selected' : ''}>${esc(g.code)}</option>`).join('')}</select>
      <select id="pd">${[7, 30, 90].map((d) => `<option ${d === days ? 'selected' : ''}>${d}</option>`).join('')}</select><span class="sub">days</span>
      <select id="ps">${stores().map((s) => `<option value="${s.id}" ${s.id === sid ? 'selected' : ''}>${esc(s.name)}</option>`).join('') || '<option value="">(no stores)</option>'}</select><button class="btn small ghost" id="pr">🖨 Print</button></div>
      <div class="stats">${Object.entries(P.teamDays).map(([k, v]) => `<div class="stat"><b>${v}</b><span>${T[k].icon} ${esc(T[k].label)} team-days</span></div>`).join('')}</div>
      <p class="sub">Team-days use planning rates (${LGX.RATES.housesPerDay} houses a day, ${LGX.RATES.campPerDay} people a camp day, ${LGX.RATES.envPointsPerDay} measurement points a day). Field responses: ${P.incidents.length} open.</p></div>
      ${Object.keys(T).map((k) => { const acts = P.activities.filter((a) => a.team === k); return `<div class="card"><h2>${T[k].icon} ${esc(T[k].label)}</h2><p class="sub">${esc(T[k].who)}</p>
        ${acts.length ? `<table class="vtable">${acts.map((a) => `<tr><td>${esc(a.what)}</td><td><b>${a.count}</b> ${esc(a.unit)}</td><td>${a.teamDays < 1e6 && a.teamDays ? a.teamDays + ' team-days' : ''}</td><td><small>${esc(a.note)}</small></td></tr>`).join('')}</table>` : '<p class="sub">Nothing due.</p>'}
        <details><summary>Kit (${T[k].kit.length} items) and checks</summary><ul>${T[k].kit.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="sub"><b>Checks:</b> ${esc(T[k].checks.join('; '))}</p></details></div>`; }).join('')}
      <div class="card"><h2>Supplies for this plan${st ? ' vs ' + esc(st.name) : ''}</h2>
      ${sf.length ? `<table class="vtable"><tr><th>Item</th><th>Needed</th><th>In stock</th><th>Short</th></tr>${sf.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.need} ${esc(x.unit)}</td><td>${x.soh}</td><td class="${x.short ? 'f-red' : ''}">${x.short || ''}</td></tr>`).join('')}</table>
        ${st && st.parentId && sf.some((x) => x.short) ? '<button class="btn small" id="req">Issue the shortfall from the parent store</button>' : ''}<button class="btn small ghost" id="sfcsv">Supply list as CSV</button>` : '<p class="sub">' + (st ? 'No supplies needed.' : 'Add a store to compare with stock.') + '</p>'}</div>`;
    const nav = () => go(`#/plan?grid=${$('#pg').value}&days=${$('#pd').value}&store=${$('#ps').value}`);
    ['#pg', '#pd', '#ps'].forEach((s) => $(s).addEventListener('change', nav));
    $('#pr').addEventListener('click', () => window.print());
    if ($('#sfcsv')) $('#sfcsv').addEventListener('click', () => PF.saveFile(b.grid.code + '-supplies-' + C.today() + '.csv', EX.csv(sf.map((x) => ({item: x.name, unit: x.unit, needed: x.need, inStock: x.soh, short: x.short}))), 'text/csv'));
    if ($('#req')) $('#req').addEventListener('click', async () => { const parent = S.get('stores', st.parentId); let short = 0; for (const x of sf.filter((y) => y.short)) { const t = SK.transfer(moves(), parent, st, x.itemId, x.short); short += t.short; for (const m of t.moves) await saveMove(Object.assign(m, {note: 'For the ' + days + '-day plan'})); } toast(short ? 'Sent what ' + parent.name + ' had; ' + short + ' units short there: raise its indent.' : 'Sent from ' + parent.name + '.'); route(); });
  }


  /* ---------- open-ended site types ---------- */
  const regTypes = () => STY.register(S.list('placetypes'));
  function sitetypesScreen() {
    crumbs([['Site types', '']]);
    const defs = S.list('placetypes');
    view.innerHTML = `<div class="card"><div class="row sb"><h1>🧩 Site types</h1><a class="btn" href="#/sitetype/new">+ New site type</a></div>
      <p class="sub">Add any kind of site to the map, with your own fields and problem list, without changing the app: garbage bins, ration shops, toilets, animal sheds, tube wells, kitchen gardens... Each type gets an add button on the Places tab, an inspection form, map pins, alerts when a problem is ticked, and a dashboard. Place forms (📋 Forms) can target them later.</p>
      <div class="list">${defs.map((d) => `<a class="item" href="#/sitetype/${d.id}"><span class="ic">${esc(d.icon || '📍')}</span><span class="grow"><b>${esc(d.label)}</b><small>${STY.parseFields(d.lines).length} fields${d.houseDistance ? ' · distance from houses (within ' + (d.nearMax || 100) + ' m)' : ''}${d.status === 'archived' ? ' · archived' : ''}</small></span></a>`).join('') || '<p class="empty">No custom site types yet.</p>'}</div></div>
      <div class="card"><h2>Start from a template</h2><div class="list">${STY.PRESETS.map((p) => `<a class="item" href="#/sitetype/new?preset=${p.key}"><span class="ic">${p.icon}</span><span class="grow"><b>${esc(p.label)}</b><small>${esc(p.why)}</small></span></a>`).join('')}</div></div>`;
  }
  function sitetypeScreen(id) {
    const isNew = id === 'new';
    const d = isNew ? Object.assign({}, STY.PRESETS.find((p) => p.key === q('preset')) || {label: '', icon: '📍', colour: '#4A6B8A', lines: '', checks: '', houseDistance: false, nearMax: 100}) : S.get('placetypes', id);
    if (!d) return notFound();
    crumbs([['Site types', '#/sitetypes'], [isNew ? 'New' : d.label, '']]);
    view.innerHTML = `<div class="card"><h1>${isNew ? 'New site type' : 'Edit ' + esc(d.label)}</h1>
      <div class="row"><div class="field grow"><label for="sl">Name</label><input id="sl" value="${esc(d.label)}"></div><div class="field"><label for="si">Icon (emoji)</label><input id="si" value="${esc(d.icon || '📍')}" style="width:5em"></div><div class="field"><label for="sc">Colour</label><input id="sc" type="color" value="${esc(d.colour || '#4A6B8A')}"></div></div>
      <div class="field"><label for="sw">Why it matters (shown to the field team)</label><input id="sw" value="${esc(d.why || '')}"></div>
      <div class="field"><label for="sf">Fields: one per line → Question | type | options (* = a problem) | why</label><textarea id="sf" rows="9">${esc(d.lines || '')}</textarea><small>Types: yesno, select, multi, number, text, date. Example: Condition | select | Good, Overflowing*, Broken* | Overflow breeds flies</small></div>
      <div class="field"><label for="sk">Problems to tick at inspection (one per line)</label><textarea id="sk" rows="4">${esc(d.checks || '')}</textarea></div>
      <div class="row"><label><input type="checkbox" id="sd" ${d.houseDistance ? 'checked' : ''}> Work out each house's distance to the nearest one</label><div class="field"><label for="sn">Houses should be within (m)</label><input id="sn" type="number" value="${esc(d.nearMax || 100)}" style="width:7em"></div></div>
      <div id="sp" class="zline"></div>
      <div class="row"><button class="btn" id="save">Save</button>${isNew ? '' : `<button class="btn ghost" id="arch">${d.status === 'archived' ? 'Restore' : 'Archive'}</button>`}</div>
      <p class="sub">Changing a question's text starts a new field (old answers stay in the history). Archiving hides the add button; mapped sites stay.</p></div>`;
    const read = () => ({label: $('#sl').value.trim(), icon: $('#si').value.trim() || '📍', colour: $('#sc').value, why: $('#sw').value.trim(), lines: $('#sf').value, checks: $('#sk').value, houseDistance: $('#sd').checked, nearMax: +$('#sn').value || 100});
    const preview = () => { try { const f = STY.parseFields($('#sf').value); $('#sp').innerHTML = '✓ ' + f.length + ' fields: ' + f.map((x) => esc(x.label) + ' <small>(' + x.type + (x.risky.length ? ', problem if ' + esc(x.risky.join(' / ')) : '') + ')</small>').join(' · '); return true; } catch (e) { $('#sp').innerHTML = '<span class="pill red">' + esc(e.message) + '</span>'; return false; } };
    $('#sf').addEventListener('input', preview); preview();
    $('#save').addEventListener('click', async () => {
      const v = read();
      if (!v.label) return toast('Give it a name.');
      if (!preview()) return toast('Fix the fields first.');
      const key = isNew ? STY.slug(v.label) : d.key;
      if (isNew && S.list('placetypes').some((x) => x.key === key)) return toast('A site type with this name exists.');
      await S.save('placetypes', Object.assign({id: isNew ? undefined : id, key, status: 'active'}, v));
      regTypes(); toast('Saved. It now appears under Places → Add a place.'); go('#/sitetypes');
    });
    if ($('#arch')) $('#arch').addEventListener('click', async () => { await S.save('placetypes', {id, status: d.status === 'archived' ? 'active' : 'archived'}); regTypes(); go('#/sitetypes'); });
  }
  function siteDashboards(b) {
    const keys = Object.entries(Q.PLACE_TYPES).filter(([k, t]) => t.custom && b.places.some((p) => p.type === k)).map(([k]) => k);
    return keys.map((k) => { const d = STY.dashboard(k, b); return `<div class="card"><h2>${esc(d.icon)} ${esc(d.label)}: dashboard</h2><div class="stats">${['open', 'needAction', 'inspectedRecent'].map((x, i) => `<div class="stat ${x === 'needAction' && d[x] ? 'red' : ''}"><b>${d[x]}</b><span>${['open sites', 'need action', 'inspected in 30 days'][i]}</span></div>`).join('')}
      ${d.houses ? `<div class="stat ${d.houses.within < d.houses.total ? 'warn' : ''}"><b>${d.houses.total ? Math.round((d.houses.within / d.houses.total) * 100) : '-'}%</b><span>houses within ${d.houses.limit} m (median ${d.houses.median ?? '-'} m)</span></div>` : ''}
      ${d.numbers.map((n) => `<div class="stat"><b>${n.agg === 'total' ? n.sumRecent : n.mean ?? '-'}</b><span>${esc(n.label)} ${n.agg === 'total' ? '(total of ' + n.readings + ' readings, 30 days)' : '(average)'}</span></div>`).join('')}</div>
      ${d.categories.map((c) => c.counts.length ? `<p class="sub"><b>${esc(c.label)}:</b> ${c.counts.map(([x, n]) => `<span class="pill ${c.risky.includes(x) ? 'red' : ''}">${esc(x)} ${n}</span>`).join(' ')}</p>` : '').join('')}
      ${d.houses && d.houses.far.length ? `<p class="sub">Houses beyond ${d.houses.limit} m: ${d.houses.far.slice(0, 25).map((x) => `<a href="#/house/${x.id}">${esc(x.houseNo)}${x.d != null ? ' (' + x.d + ' m)' : ''}</a>`).join(', ')}</p>` : ''}</div>`; }).join('');
  }

  /* ---------- Forms for each kind ---------- */

  /* =====================================================================
     Animal health (One Health), food shops, family nutrition (purchases, stock checks, meal photos),
     and the shop / family modes of the app.
     ===================================================================== */
  const SHOP_COLS = ['purchases', 'pantry', 'meals'];
  const useMode = () => (settings.use && settings.use.mode) || 'team';
  const SPECIES_SORT = Object.keys(AN.SPECIES);
  const FLAG_PILL = {urgent: 'red', high: 'warn', routine: ''};

  function metElsewhereCard(h, ppl) {
    const g = S.get('grids', h.gridId) || {};
    const c = LK.houseCandidates(ppl.filter((p) => F.isActive(p)), S.list('people').filter((p) => p.unlocated), {area: g.village, parentOf: parentName}).slice(0, 6);
    if (!c.length) return '';
    const fams = S.list('families', {houseId: h.id});
    return `<div class="card"><h2>👀 Met elsewhere, may live here</h2><p class="sub">Ask the family. If yes, add the person (they get their HDSS ID and keep all results from the school, workplace or camp).</p><div class="list">${c.map((x) => `<div class="item"><span class="grow"><b>${esc(x.person.name)} · ${esc(sexAge(x.person))}</b><small>met at ${esc(x.person.metAt || '?')} · ${esc(x.why.join('; '))}</small></span>
      <span class="end">${x.same ? `<button class="btn small" data-mergeun="${x.person.id}" data-into="${x.same.person.id}">Same as ${esc(x.same.person.name)}: merge</button>` : fams.map((f) => `<button class="btn small" data-settle="${x.person.id}" data-fam="${f.id}">Add to family of ${esc(f.head)}</button>`).join('')}</span></div>`).join('')}</div></div>`;
  }
  function bindMetElsewhere(h, ppl) {
    $$('[data-mergeun]').forEach((b) => b.addEventListener('click', () => mergePeople(b.dataset.into, b.dataset.mergeun)));
    $$('[data-settle]').forEach((b) => b.addEventListener('click', async () => {
      const p = S.get('people', b.dataset.settle), f = S.get('families', b.dataset.fam);
      const r = await ask('Add ' + p.name + ' to the family of ' + f.head, '', [{key: 'relation', label: 'Relation to head', type: 'select', options: Object.keys(Q.RELATIONS)}]);
      if (!r) return;
      const s2 = LK.settle(p, {house: h, family: f, grid: S.get('grids', h.gridId), members: ppl, relation: r.relation});
      await S.save('people', s2); await logVisit(h.gridId, 'house', 'house', h.id, {note: 'Added ' + p.name + ' (met at ' + (p.metAt || '?') + ')'});
      toast('Added. HDSS ID ' + (s2.hdssId || '-') + '; results from ' + (p.metAt || 'the place') + ' stay on the record.'); route();
    }));
  }
  function animalsCard(h) {
    const hold = S.list('animals', {houseId: h.id}).sort((a, b) => SPECIES_SORT.indexOf(a.species) - SPECIES_SORT.indexOf(b.species));
    return `<div class="card"><div class="row sb"><h2>🐾 Animals of this house</h2><button class="btn small ghost" id="addanimal">+ Animals</button></div>
      ${hold.length ? `<div class="list">${hold.map((x) => { const S2 = AN.SPECIES[x.species] || AN.SPECIES.other; const fl = AN.holdingFlags(x);
        return `<button class="item" data-animal="${x.id}"><span class="ic">${S2.icon}</span><span class="grow"><b>${esc(S2.label)}: ${x.count}</b>
          <small>${esc(x.kept || 'where kept not recorded')}${x.distanceM != null ? ' · ' + x.distanceM + ' m from the house' : ''}${x.sick ? ' · ' + x.sick + ' sick' : ''}${x.deaths ? ' · ' + x.deaths + ' died (30 days)' : ''} · updated ${fmt(x.updated)}</small>
          <small>${fl.map((f) => `<span class="pill ${FLAG_PILL[f.level]}">${esc(f.text)}</span>`).join(' ')}</small></span></button>`; }).join('')}</div>
        <p class="sub">Tap an entry to update it (set the number to 0 to remove). Zoonoses to watch: ${esc([...new Set(hold.map((x) => (AN.SPECIES[x.species] || {}).zoonoses).filter(Boolean))].join('; '))}.</p>`
        : '<p class="sub">No animals recorded. Cattle, goats, pigs, poultry, pet dogs and cats kept by the family, with where they are kept.</p>'}</div>`;
  }
  async function animalDialog(h, existing) {
    let species = existing && existing.species;
    if (!species) {
      const r = await ask('Animals kept by this house', '', [{key: 'species', label: 'Which animals', type: 'select', options: Object.entries(AN.SPECIES).map(([k, v]) => [k, v.icon + ' ' + v.label])}]);
      if (!r) return; species = r.species;
      const dup = S.list('animals', {houseId: h.id}).find((x) => x.species === species);
      if (dup) existing = dup;
    }
    const S2 = AN.SPECIES[species];
    const fields = AN.holdingFields(species, existing).concat([{key: 'gpsHere', label: 'Record the GPS of the shed now (stand at the shed)', type: 'select', options: ['No', 'Yes']}]);
    const r = await ask(S2.icon + ' ' + S2.label, `<p class="sub">Zoonoses: ${esc(S2.zoonoses)}. Vaccine dates are reminders only; follow the veterinary officer.</p>`, fields);
    if (!r) return;
    if (!(+r.count > 0)) { if (existing) { await S.remove('animals', existing.id); toast('Removed.'); } return route(); }
    const rec = Object.assign(AN.fromDialog(species, r), {houseId: h.id, gridId: h.gridId, updated: C.today()}, existing ? {id: existing.id} : {});
    if (r.gpsHere === 'Yes' && navigator.geolocation) {
      const pos = await new Promise((ok) => navigator.geolocation.getCurrentPosition((p) => ok(p), () => ok(null), {enableHighAccuracy: true, timeout: 15000}));
      if (pos) { rec.lat = pos.coords.latitude; rec.lon = pos.coords.longitude; if (rec.distanceM == null && C.hasPoint(h)) rec.distanceM = Math.round(C.distance(h, rec)); } else toast('GPS not available; distance kept as entered.');
    }
    await S.save('animals', rec);
    const urgent = AN.holdingFlags(rec).filter((f) => f.level === 'urgent');
    toast(urgent.length ? 'Saved. URGENT: ' + urgent[0].action : 'Saved.');
    route();
  }
  function bindAnimals(h) {
    const a = $('#addanimal'); if (a) a.addEventListener('click', () => animalDialog(h));
    $$('[data-animal]').forEach((b) => b.addEventListener('click', () => animalDialog(h, S.get('animals', b.dataset.animal))));
  }

  /* ---------- family food records ---------- */
  const famMembers = (fid) => active(S.list('people', {familyId: fid}).filter((p) => p.status !== 'merged'));
  function famRecords(f) {
    const ids = new Set(S.list('people', {familyId: f.id}).map((p) => p.id));
    const mine = (x) => x.familyId === f.id || (x.personId && ids.has(x.personId));
    return {purchases: S.list('purchases').filter(mine), checks: S.list('pantry').filter(mine), meals: S.list('meals').filter(mine)};
  }
  function famFood(f) { const r = famRecords(f); return FD.familyFood(famMembers(f.id), r.purchases, C.today(), 30, r.checks, r.meals); }
  function famFoodLine(f) {
    const r = famFood(f);
    if (!r.records && !r.meals.meals) return '';
    if (r.band === 'incomplete') return `<p class="sub">🧺 Food (30 days): ${r.records} record(s), ${r.meals.meals} meal(s) logged <span class="pill">too few to judge: add a stock check</span></p>`;
    return `<p class="sub">🧺 Food (30 days): ${r.energyPct != null ? 'energy ' + r.energyPct + '% · protein ' + r.proteinPct + '% · ' : ''}${r.groupCount}/12 food groups${r.meals.meals ? ' · ' + r.meals.meals + ' meals logged' : ''} ${r.band === 'incomplete' ? '<span class="pill">few records</span>' : bandPill(r.band, r.band)}</p>`;
  }
  /** Purchases kept only as a photo or amount: show the AI's list to accept, or enter the items. */
  function purchasePhotosCard(ps) {
    const todo = (ps || []).filter((p) => !p.deleted && !(p.items || []).length).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!todo.length) return '';
    return `<div class="card"><h2>📷 Bought, items not entered yet (${todo.length})</h2><p class="sub">Kept as a photo of the bill or food and the amount. Accept the AI's list (check it first) or enter the items.</p><div class="list">${todo.slice(0, 20).map((p) => `<div class="item">${p.photo ? `<img src="${p.photo}" alt="bill or food photo" class="thumb">` : ''}<span class="grow"><b>${fmt(p.date)} · ₹${p.total || '?'} · ${esc(p.shopName || (FD.SHOPS[p.sellerKind] || {}).label || '')}</b>
      ${p.ai ? (p.ai.items || []).length ? `<small>🤖 AI read (${Math.round((p.ai.confidence || 0) * 100)}%): ${esc(p.ai.items.map((i) => FD.food(i.food).name + ' ' + i.qty + ' ' + FD.food(i.food).unit + (i.price ? ' ₹' + i.price : '')).join(', '))}${p.ai.total ? ' · bill total ₹' + p.ai.total : ''}</small>` : `<small>🤖 AI could not read it: ${esc(p.ai.note || p.ai.error || '')}</small>` : '<small>Waiting for the AI (runs on the office computer)</small>'}</span>
      <span class="end">${p.ai && (p.ai.items || []).length ? `<button class="btn small" data-aiitems="${p.id}">Use this list</button> ` : ''}<a class="btn small ghost" href="#/buy?edit=${p.id}">Enter / correct items</a></span></div>`).join('')}</div></div>`;
  }
  function bindPurchasePhotos() {
    $$('[data-aiitems]').forEach((b) => b.addEventListener('click', async () => {
      const p = S.get('purchases', b.dataset.aiitems), its = p.ai.items.map((i) => ({food: i.food, qty: i.qty, price: i.price || 0}));
      await S.save('purchases', {id: p.id, items: its, total: p.total || FD.total(its), aiAccepted: true}); toast('Items saved from the photo.'); if (useMode() !== 'team') doSync(false); route();
    }));
  }
  function foodScreen(fid) {
    const f = S.get('families', fid);
    if (!f) return notFound();
    const h = S.get('houses', f.houseId), g = h && S.get('grids', h.gridId);
    crumbs([[g ? g.code : '', g ? '#/grid/' + g.id + '/houses' : ''], ['House ' + (h ? h.houseNo : ''), h ? '#/house/' + h.id : ''], ['Food', '']]);
    const rec = famRecords(f), r = famFood(f), mem = famMembers(fid);
    const shopName = (pu) => pu.shopName || (pu.placeId && (S.get('places', pu.placeId) || {}).name) || '';
    const stat = (v, label, warn) => `<div class="stat${warn ? ' warn' : ''}"><b>${v ?? '-'}</b><span>${esc(label)}</span></div>`;
    view.innerHTML = `<div class="card"><div class="row sb"><div><h1>🧺 Food and nutrition: family of ${esc(f.head)}</h1><p class="sub">${mem.length} people eat here · needs about ${r.needKcal} kcal and ${Math.round(r.needProt)} g protein a day (ICMR-NIN 2020)</p></div></div>
      <div class="row"><a class="btn" href="#/buy?family=${fid}">+ Food bought / received</a><a class="btn ghost" href="#/pantry/${fid}">🧮 Stock check (before the next purchase)</a><a class="btn ghost" href="#/meal/${fid}">📷 Meal photo</a></div>
      <p class="sub">Eaten = left at the last check + bought − left now − thrown away. ${r.checked ? `Period ${fmt(r.period[0])} to ${fmt(r.period[1])} (between stock checks).` : 'Until there are two stock checks, what was bought stands in for what was eaten (the first check only sets the starting stock).'} Food bought is not food eaten by each person: confirm worrying results with a 24-hour diet recall.</p></div>
      <div class="card"><h2>Last 30 days ${r.band === 'incomplete' ? '<span class="pill">too few records to judge</span>' : bandPill(r.band, r.band)}</h2>
        <div class="stats">${stat(r.energyPct != null ? r.energyPct + '%' : null, 'of energy needs', r.energyPct < 70)}${stat(r.proteinPct != null ? r.proteinPct + '%' : null, 'of protein needs', r.proteinPct < 70)}
        ${stat(r.groupCount + '/12', 'food groups')}${stat(r.asfDays, 'days with milk, egg, meat or fish bought')}${stat(r.oilG != null ? r.oilG + ' g' : null, 'oil per person a day', r.oilG > 30)}
        ${stat(r.sugarG != null ? r.sugarG + ' g' : null, 'sugar per person a day', r.sugarG > 25)}${stat(r.saltG != null ? r.saltG + ' g' : null, 'salt per person a day', r.saltG > 5)}${stat(r.spendDay ? '₹' + r.spendDay : null, 'food spend per person a day')}
        ${stat(r.discardedKcalPct != null ? r.discardedKcalPct + '%' : null, 'thrown away', r.discardedKcalPct >= 10)}${stat(r.upfPct != null ? r.upfPct + '%' : null, 'spent on snacks / sugary drinks', r.upfPct >= 20)}
        ${stat(r.meals.meals, 'meals logged (' + r.meals.photos + ' with photo)')}${stat(r.meals.avgGroups, 'food groups a day in logged meals', r.meals.avgGroups != null && r.meals.avgGroups < 4)}</div>
        ${r.flags.length ? `<ul>${r.flags.map((x) => `<li>${esc(x[0])}</li>`).join('')}</ul>` : ''}
        ${r.groups.length ? `<p class="sub">Groups: ${esc(r.groups.join(' · '))}</p>` : ''}
        <p class="sub">Sources: ${esc(Object.entries(r.bySource).map(([k, v]) => k + ' ' + v).join(' · ') || '-')}</p></div>
      ${purchasePhotosCard(rec.purchases)}<div class="card"><h2>Food bought / received</h2>${rec.purchases.length ? `<table class="vtable">${rec.purchases.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 30).map((pu) => `<tr><td>${fmt(pu.date)}</td><td>${esc(pu.source || 'Bought')}${shopName(pu) ? ' · ' + esc(shopName(pu)) : ''}<br><small>${esc((pu.items || []).map((it) => FD.food(it.food).name + ' ' + it.qty + ' ' + FD.food(it.food).unit).join(', '))}</small></td><td>₹${pu.total || 0}<br><small>${esc(pu.pay || '')}${pu.by && pu.by !== 'team' ? ' · entered by ' + esc(pu.by) : ''}</small></td></tr>`).join('')}</table>` : '<p class="sub">None yet.</p>'}</div>
      <div class="card"><h2>Stock checks</h2>${rec.checks.length ? `<table class="vtable">${rec.checks.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10).map((c) => `<tr><td>${fmt(c.date)}</td><td><small>Left: ${esc(Object.entries(c.left || {}).filter(([, q]) => q > 0).map(([k, q]) => FD.food(k).name + ' ' + q).join(', ') || 'nothing')}</small><br><small>Thrown away: ${esc(Object.entries(c.discarded || {}).filter(([, q]) => q > 0).map(([k, q]) => FD.food(k).name + ' ' + q).join(', ') || 'nothing')}${c.reason ? ' (' + esc(c.reason) + ')' : ''}</small></td></tr>`).join('')}</table>` : '<p class="sub">None yet. Before the next big purchase, note what is left and what was thrown away.</p>'}</div>
      <div class="card"><h2>Meals logged</h2>${rec.meals.length ? `<div class="list">${rec.meals.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 20).map((m) => `<div class="item">${m.photo ? `<img src="${m.photo}" alt="meal photo" style="width:72px;height:72px;object-fit:cover;border-radius:8px">` : '<span class="ic">🍽</span>'}
        <span class="grow"><b>${fmt(m.date)} · ${esc(m.meal || '')}</b><small>${esc((m.dishes || '') + (m.dishes ? ' · ' : ''))}${(m.groups || []).length} groups: ${esc((m.groups || []).map((x) => x.split(' (')[0]).join(', '))}</small>
        ${m.ai ? `<small>🤖 AI suggests (${esc(m.ai.model || '')}, confidence ${Math.round((m.ai.confidence || 0) * 100)}%): ${esc((m.ai.groups || []).map((x) => x.split(' (')[0]).join(', ') || m.ai.note || '-')}${m.ai.dishes && m.ai.dishes.length ? ' · ' + esc(m.ai.dishes.join(', ')) : ''}</small>` : m.photo ? '<small>Waiting for the AI on the office laptop</small>' : ''}</span>
        ${m.ai && !m.aiAccepted && (m.ai.groups || []).length ? `<span class="end"><button class="btn small ghost" data-aiok="${m.id}">Use AI groups</button></span>` : ''}</div>`).join('')}</div>` : '<p class="sub">None yet. Mothers can photograph the cooked food once a day and tick the food groups.</p>'}</div>`;
    bindPurchasePhotos();
    $$('[data-aiok]').forEach((b) => b.addEventListener('click', async () => { const m = S.get('meals', b.dataset.aiok); await S.save('meals', {id: m.id, groups: [...new Set((m.groups || []).concat(m.ai.groups))], aiAccepted: true}); toast('Food groups updated.'); route(); }));
  }

  /* ---------- scanning a family card into a field ---------- */
  function scanInto(video, cv, onText) {
    if (!navigator.mediaDevices || !window.jsQR) return toast('Camera scanning is not available here: type the code.');
    navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}}).then((s) => {
      camStream = s; video.hidden = false; video.srcObject = s; video.play();
      const ctx = cv.getContext('2d', {willReadFrequently: true});
      const tick = () => {
        if (!camStream || !document.body.contains(video)) return stopCamera();
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          cv.width = video.videoWidth; cv.height = video.videoHeight; ctx.drawImage(video, 0, 0);
          const r = window.jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
          if (r && r.data) { stopCamera(); video.hidden = true; return onText(r.data); }
        }
        requestAnimationFrame(tick);
      };
      tick();
    }).catch(() => toast('Camera not available: type the code.'));
  }
  /** Who a card code points to: {familyId} or {personId}, or null. */
  function cardTarget(text) {
    const sc = ID.parseScan(text);
    if (sc.kind === 'family') return {familyId: sc.id};
    if (sc.kind === 'person') { const p = S.get('people', sc.id); return p && p.familyId ? {familyId: p.familyId} : {personId: sc.id}; }
    if (S.get('families', String(text).trim())) return {familyId: String(text).trim()};
    return null;
  }
  const famLabel = (t) => { if (!t) return ''; const f = t.familyId && S.get('families', t.familyId); if (f) return 'Family of ' + f.head; return (t.familyId ? 'Family card ' : 'Person card ') + '…' + String(t.familyId || t.personId).slice(-6); };

  /* ---------- buying: shop counter, family self-entry, staff entry ---------- */
  function buyScreen() {
    const mode = useMode();
    let target = q('family') ? {familyId: q('family')} : mode === 'family' && settings.use.familyId ? {familyId: settings.use.familyId} : null;
    let shop = null;
    if (mode === 'shop') shop = {id: settings.use.shopId, name: settings.use.shopName, upi: settings.use.upi};
    else if (q('shop')) { const p = S.get('places', q('shop')); if (p) shop = {id: p.id, name: p.name, upi: (p.fields || {}).upiId}; }
    const fam = target && target.familyId && S.get('families', target.familyId), house = fam && S.get('houses', fam.houseId);
    const nearShops = mode === 'team' ? S.list('places').filter((p) => FD.isShop(p.type) && p.status !== 'closed' && (!house || p.gridId === house.gridId)) : [];
    crumbs(mode === 'team' ? [[fam ? 'Food: family of ' + fam.head : 'Food', fam ? '#/food/' + fam.id : ''], ['Food bought', '']] : [['Food bought', '']]);
    const editing = q('edit') && S.get('purchases', q('edit'));
    if (editing) target = editing.familyId ? {familyId: editing.familyId} : editing.personId ? {personId: editing.personId} : target;
    const opt = (f) => `<option value="${f.id}">${esc(f.name)} (${f.unit})</option>`;
    const foodOpts = `<optgroup label="Groceries, vegetables, meat, milk">${FD.FOODS.filter((f) => !f.ready && f.id !== 'other').map(opt).join('')}</optgroup><optgroup label="Ready food (hotel, mess, tiffin, tea, bakery)">${FD.FOODS.filter((f) => f.ready).map(opt).join('')}</optgroup><option value="other">Other (non-food or not listed)</option>`;
    const sellers = mode === 'shop' ? [] : S.list('shopinfo').filter((x) => !x.deleted);
    let photo = editing ? editing.photo || null : null;
    const lineHtml = () => `<div class="row bline"><select class="grow bf">${foodOpts}</select><input class="bq" type="number" step="any" min="0" placeholder="qty" style="width:5.5em"><input class="bp" type="number" step="any" min="0" placeholder="₹ price" style="width:6.5em"><button class="btn small ghost bx" type="button" aria-label="Remove line">✕</button></div>`;
    view.innerHTML = `<div class="card"><h1>🧾 ${mode === 'shop' ? 'Sale at ' + esc(shop.name || 'this shop') : 'Food bought or received'}</h1>
      ${mode === 'shop' ? '<p class="sub">Scan the family\'s CareGrid card, enter what they bought, take payment. Only the card code is kept on this phone: no names, no health data.</p>' : ''}
      <div class="field"><label>Family</label><div class="row"><input id="fam" class="grow" placeholder="Scan or type the family card code" value="${target ? esc(target.familyId ? 'CG:F:' + target.familyId : 'CG:P:' + target.personId) : ''}" ${mode === 'family' ? 'readonly' : ''}>${mode !== 'family' ? '<button class="btn ghost" id="scanfam" type="button">📷 Scan card</button>' : ''}</div><small id="famname">${esc(famLabel(target))}</small>
        <video id="cam" playsinline muted hidden style="width:100%;max-width:360px;border-radius:12px;background:#000"></video><canvas id="cv" hidden></canvas></div>
      <div class="row"><div class="field grow"><label>Date</label><input id="bdate" type="date" value="${C.today()}"></div>
        <div class="field grow"><label>Where from</label><select id="bsrc">${FD.SOURCES.map((s) => `<option>${s}</option>`).join('')}</select></div></div>
      ${mode === 'team' ? `<div class="field"><label>Shop</label><select id="bshop"><option value="">Other / not listed</option>${nearShops.map((p) => `<option value="${p.id}" ${shop && shop.id === p.id ? 'selected' : ''}>${esc((Q.PLACE_TYPES[p.type] || {}).icon || '')} ${esc(p.name || '')}</option>`).join('')}</select></div>` : ''}
      ${mode === 'family' ? `<div class="field"><label for="bseller">Bought from</label><select id="bseller"><option value="">Choose…</option>${sellers.length ? `<optgroup label="Sellers on CareGrid">${sellers.map((x) => `<option value="cg:${x.shopId}">${esc((FD.SHOPS[x.kind] || {}).icon || '🏪')} ${esc(x.name)}</option>`).join('')}</optgroup>` : ''}<optgroup label="Another seller (not on CareGrid)">${Object.entries(FD.SHOPS).map(([k, T]) => `<option value="k:${k}">${T.icon} ${esc(T.label)}</option>`).join('')}<option value="k:other">📍 Other (market, online, relative…)</option></optgroup></select></div>
        <div class="field" id="bnamebox" hidden><label for="bshopname">Seller's name (optional)</label><input id="bshopname"></div>` : ''}
      ${mode === 'team' ? `<div class="field" id="bkindbox"><label for="bkind">Kind of seller (if not listed above)</label><select id="bkind">${Object.entries(FD.SHOPS).map(([k, T]) => `<option value="${k}">${T.icon} ${esc(T.label)}</option>`).join('')}<option value="other">Other</option></select></div><div class="field"><label for="bshopname">Seller's name (optional)</label><input id="bshopname"></div>` : ''}
      ${mode !== 'shop' ? `<p class="sub">Write what you bought, <b>or</b> just take a photo of the bill or the food and type the amount paid: the health team's AI reads the photo and you (or your volunteer) accept the list.</p>` : ''}
      <h2>Items</h2><div id="lines">${lineHtml()}${lineHtml()}${lineHtml()}</div><button class="btn small ghost" id="addline" type="button">+ Another item</button>
      ${mode !== 'shop' ? `<details class="more" id="bphbox" ${photo ? 'open' : ''}><summary>📷 No list? Photo of the bill or the food</summary>${photoField('bph', 'Photo of the bill, or of the food bought (no faces)')}${photo ? `<img src="${photo}" alt="" class="thumb">` : ''}
        <div class="row"><div class="field grow"><label for="bphk">The photo shows</label><select id="bphk"><option value="bill">A bill / receipt</option><option value="food">The food (plate, parcel, items)</option></select></div><div class="field grow"><label for="bamount">Amount paid (₹)</label><input id="bamount" type="number" min="0" step="any" value="${editing && !(editing.items || []).length ? esc(editing.total || '') : ''}"></div></div></details>` : ''}
      <p><b>Total: ₹<span id="btotal">0</span></b></p>
      <div class="field"><label>Paid by</label><select id="bpay">${FD.PAY.map((p) => `<option>${p}</option>`).join('')}</select></div>
      <div id="upibox"></div>
      <div class="row"><button class="btn" id="bsave">Save</button></div></div>
      ${mode === 'shop' ? `<div class="card"><h2>Today on this phone</h2>${(() => { const t = S.list('purchases').filter((x) => x.date === C.today() && x.placeId === shop.id); return `<p>${t.length} sale(s) · ₹${Math.round(t.reduce((s, x) => s + (+x.total || 0), 0))} · ${t.filter((x) => x.pay === 'UPI').length} by UPI</p>`; })()}</div>` : ''}`;
    const lines = $('#lines');
    const sum = () => FD.total($$('.bline').map((l) => ({price: $('.bp', l).value}))) || (+($('#bamount') || {}).value || 0);
    bindPhoto('bph', (p) => { photo = p; });
    if ($('#bseller')) $('#bseller').addEventListener('change', () => { $('#bnamebox').hidden = !$('#bseller').value.startsWith('k:'); });
    if (editing) {
      $('#bdate').value = editing.date; $('#bsrc').value = editing.source || 'Bought'; $('#bpay').value = editing.pay || 'Cash';
      const its = (editing.items || []).length ? editing.items : (editing.ai && editing.ai.items) || [];
      while ($$('.bline').length < its.length) lines.insertAdjacentHTML('beforeend', lineHtml());
      its.forEach((it, i) => { const l = $$('.bline')[i]; $('.bf', l).value = it.food; $('.bq', l).value = it.qty; $('.bp', l).value = it.price || ''; });
      if ($('#bphk') && editing.photoKind) $('#bphk').value = editing.photoKind;
      if ($('#bseller') && editing.placeId) $('#bseller').value = 'cg:' + editing.placeId; else if ($('#bseller') && editing.sellerKind) { $('#bseller').value = 'k:' + editing.sellerKind; $('#bnamebox').hidden = false; $('#bshopname').value = editing.shopName || ''; }
    }
    if ($('#bamount')) $('#bamount').addEventListener('input', () => { $('#btotal').textContent = sum(); });
    const curShop = () => { if (mode !== 'team') return shop; const id = $('#bshop').value; const p = id && S.get('places', id); return p ? {id: p.id, name: p.name, upi: (p.fields || {}).upiId} : null; };
    const showUpi = () => {
      const s = curShop(), link = $('#bpay').value === 'UPI' && s && s.upi ? FD.upiLink(s.upi, s.name, sum(), 'CareGrid food') : null;
      $('#upibox').innerHTML = $('#bpay').value !== 'UPI' ? '' : link ? `<div class="card"><p class="sub">Customer scans this with any UPI app (amount ₹${sum()} filled in). CareGrid does not see the payment: tick it after the shop's UPI app shows it received.</p><div style="max-width:220px">${qrSvg(link)}</div>
        <div class="row"><a class="btn small ghost" href="${esc(link)}">Open UPI app on this phone</a></div><div class="field"><label>UPI reference number (optional, 12 digits)</label><input id="bupiref" inputmode="numeric" maxlength="12"></div></div>`
        : '<p class="sub">Add the shop\'s UPI ID (in the shop\'s inspection, or in Settings on a shop phone) to show a payment QR here.</p>';
    };
    const recalc = () => { $('#btotal').textContent = sum(); showUpi(); };
    lines.addEventListener('input', recalc);
    lines.addEventListener('click', (e) => { if (e.target.classList.contains('bx')) { e.target.closest('.bline').remove(); recalc(); } });
    $('#addline').addEventListener('click', () => { lines.insertAdjacentHTML('beforeend', lineHtml()); });
    $('#bpay').addEventListener('change', showUpi);
    if ($('#bshop')) $('#bshop').addEventListener('change', showUpi);
    const setTarget = (text) => { target = cardTarget(text); $('#fam').value = text; $('#famname').textContent = target ? famLabel(target) : 'Not a CareGrid family or person card.'; };
    $('#fam').addEventListener('change', () => setTarget($('#fam').value.trim()));
    if ($('#scanfam')) $('#scanfam').addEventListener('click', () => scanInto($('#cam'), $('#cv'), setTarget));
    $('#bsave').addEventListener('click', async () => {
      if (!target) return toast('Scan or type the family card first.');
      const items = $$('.bline').map((l) => ({food: $('.bf', l).value, qty: +$('.bq', l).value || 0, price: +$('.bp', l).value || 0})).filter((x) => x.qty > 0);
      const amount = +($('#bamount') || {}).value || 0;
      if (!items.length && !photo && !amount) return toast(mode === 'shop' ? 'Enter at least one item with a quantity.' : 'Enter the items, or add a photo of the bill / food and the amount paid.');
      let s = curShop(), sellerKind = mode === 'team' && !s ? $('#bkind').value : null;
      if (mode === 'family') {
        const v = $('#bseller').value;
        if (!v && $('#bsrc').value === 'Bought') return toast('Choose where you bought it.');
        if (v.startsWith('cg:')) { const inf = S.list('shopinfo').find((x) => x.shopId === v.slice(3)); s = inf ? {id: inf.shopId, name: inf.name, family: true} : null; sellerKind = inf ? inf.kind : null; }
        else if (v.startsWith('k:')) sellerKind = v.slice(2);
        const dup = s && S.list('purchases').find((x) => x.id !== (editing || {}).id && x.familyId === target.familyId && x.placeId === s.id && x.date === ($('#bdate').value || C.today()) && x.by === 'shop');
        if (dup && !confirm(s.name + ' has already recorded a sale to you on this day (₹' + dup.total + '). Save this as another purchase?')) return;
      }
      const f2 = target.familyId && S.get('families', target.familyId), h2 = f2 && S.get('houses', f2.houseId);
      await S.save('purchases', Object.assign({}, target, editing ? {id: editing.id} : {}, {date: $('#bdate').value || C.today(), source: $('#bsrc').value, items, total: FD.total(items) || amount, pay: $('#bpay').value,
        photo: mode === 'shop' ? null : photo, photoKind: photo && $('#bphk') ? $('#bphk').value : null, ai: items.length ? (editing ? editing.ai || null : null) : null, aiAccepted: !!(editing && editing.ai && items.length), sellerKind,
        upiRef: $('#bupiref') ? $('#bupiref').value.trim() : '', placeId: s ? s.id : null, shopId: s && !s.family ? s.id : null, shopName: s ? s.name : ($('#bshopname') ? $('#bshopname').value.trim() : ''),
        gridId: h2 ? h2.gridId : null, houseId: h2 ? h2.id : null, by: mode}));
      toast('Saved.' + (mode === 'team' ? '' : ' It will upload at the next sync.'));
      if (mode === 'shop') { stopCamera(); return route(); }
      go(mode === 'team' && target.familyId ? '#/food/' + target.familyId : '#/');
    });
  }

  /* ---------- stock check before the next purchase ---------- */
  function pantryScreen(fid) {
    const f = S.get('families', fid), mode = useMode();
    const ids = new Set(S.list('people', {familyId: fid}).map((p) => p.id));
    const mine = (x) => x.familyId === fid || (x.personId && ids.has(x.personId));
    const checks = S.list('pantry').filter(mine).sort((a, b) => (a.date < b.date ? -1 : 1)), last = checks.slice(-1)[0];
    const since = last ? last.date : C.addDays(C.today(), -30);
    const bought = {};
    for (const pu of S.list('purchases').filter((x) => mine(x) && x.date >= since)) for (const it of pu.items || []) bought[it.food] = (bought[it.food] || 0) + (+it.qty || 0);
    for (const [k, v] of Object.entries((last && last.left) || {})) if (v > 0) bought[k] = (bought[k] || 0) + v;
    const foods = Object.keys(bought).filter((k) => k !== 'other');
    crumbs(mode === 'team' && f ? [['Food: family of ' + f.head, '#/food/' + fid], ['Stock check', '']] : [['Stock check', '']]);
    view.innerHTML = `<div class="card"><h1>🧮 Stock check${f ? ': family of ' + esc(f.head) : ''}</h1>
      <p class="sub">Do this just before the next big purchase. For each food, how much is left in the kitchen, and how much was thrown away, spoiled or given to animals since ${last ? 'the last check on ' + fmt(last.date) : 'the last month'}.</p>
      <table class="vtable" id="ptab"><tr><th>Food</th><th>Had (bought + left before)</th><th>Left now</th><th>Thrown away</th></tr>
      ${foods.map((k) => `<tr data-food="${k}"><td>${esc(FD.food(k).name)}</td><td>${Math.round(bought[k] * 100) / 100} ${esc(FD.food(k).unit)}</td><td><input class="pl" type="number" step="any" min="0" style="width:6em"></td><td><input class="pd" type="number" step="any" min="0" style="width:6em"></td></tr>`).join('')}</table>
      <div class="row"><select id="pextra"><option value="">+ Another food…</option>${FD.FOODS.filter((x) => !foods.includes(x.id) && x.id !== 'other').map((x) => `<option value="${x.id}">${esc(x.name)} (${x.unit})</option>`).join('')}</select></div>
      <div class="field"><label>Main reason food was thrown away</label><select id="preason"><option value="">None thrown away</option>${FD.DISCARD_REASONS.map((x) => `<option>${x}</option>`).join('')}</select></div>
      <div class="row"><button class="btn" id="psave">Save stock check</button></div></div>`;
    $('#pextra').addEventListener('change', (e) => { const k = e.target.value; if (!k) return; $('#ptab').insertAdjacentHTML('beforeend', `<tr data-food="${k}"><td>${esc(FD.food(k).name)}</td><td>-</td><td><input class="pl" type="number" step="any" min="0" style="width:6em"></td><td><input class="pd" type="number" step="any" min="0" style="width:6em"></td></tr>`); e.target.querySelector(`option[value="${k}"]`).remove(); e.target.value = ''; });
    $('#psave').addEventListener('click', async () => {
      const left = {}, discarded = {};
      for (const tr of $$('#ptab tr[data-food]')) { const k = tr.dataset.food, l = $('.pl', tr).value, d = $('.pd', tr).value; if (l !== '') left[k] = +l; if (d !== '' && +d > 0) discarded[k] = +d; }
      if (!Object.keys(left).length && !Object.keys(discarded).length) return toast('Enter what is left (0 if finished).');
      const h = f && S.get('houses', f.houseId);
      await S.save('pantry', {familyId: fid, date: C.today(), left, discarded, reason: $('#preason').value, gridId: h ? h.gridId : null, by: mode});
      toast('Stock check saved.'); go(mode === 'team' ? '#/food/' + fid : '#/');
    });
  }

  /* ---------- meal photo log ---------- */
  function shrinkPhoto(file, max, quality) {
    return new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => { const s = Math.min(1, (max || 640) / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); ok(c.toDataURL('image/jpeg', quality || 0.6)); };
      img.onerror = no; img.src = URL.createObjectURL(file);
    });
  }
  function mealScreen(fid) {
    const f = S.get('families', fid), mode = useMode();
    crumbs(mode === 'team' && f ? [['Food: family of ' + f.head, '#/food/' + fid], ['Meal photo', '']] : [['Meal photo', '']]);
    const hour = new Date().getHours();
    let photo = null;
    view.innerHTML = `<div class="card"><h1>📷 Meal log${f ? ': family of ' + esc(f.head) : ''}</h1>
      <p class="sub">Photograph the plate or the cooking pot from above, in good light. Food only: no faces. Then tick what is in the meal. The AI on the office laptop suggests food groups later; it never replaces your ticks.</p>
      <div class="row"><div class="field grow"><label>Meal</label><select id="mmeal">${['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((m, i) => `<option ${[hour < 11, hour >= 11 && hour < 16, hour >= 18, hour >= 16 && hour < 18][i] ? 'selected' : ''}>${m}</option>`).join('')}</select></div><div class="field grow"><label>Date</label><input id="mdate" type="date" value="${C.today()}"></div></div>
      <div class="field"><label>Photo</label><input id="mphoto" type="file" accept="image/*" capture="environment"><div id="mprev"></div></div>
      <div class="field"><label>What was cooked (e.g. rice, toor dal, palak, curd)</label><input id="mdish"></div>
      <div class="field"><label>Food groups in this meal (tick all)</label><div class="opts">${AS.HDDS12.map((g) => `<label class="opt"><input type="checkbox" class="mg" value="${esc(g)}">${esc(g)}</label>`).join('')}</div></div>
      <div class="row"><button class="btn" id="msave">Save</button></div></div>`;
    $('#mphoto').addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try { photo = await shrinkPhoto(file, 640, 0.6); $('#mprev').innerHTML = `<img src="${photo}" alt="meal photo" style="max-width:240px;border-radius:12px"><small>${Math.round((photo.length * 0.75) / 1024)} KB</small>`; } catch (err) { toast('Could not read the photo.'); }
    });
    $('#msave').addEventListener('click', async () => {
      const groups = $$('.mg').filter((x) => x.checked).map((x) => x.value);
      if (!groups.length && !photo) return toast('Add a photo or tick at least one food group.');
      const h = f && S.get('houses', f.houseId);
      await S.save('meals', {familyId: fid, date: $('#mdate').value || C.today(), meal: $('#mmeal').value, dishes: $('#mdish').value.trim(), groups, photo, ai: null, gridId: h ? h.gridId : null, by: mode});
      toast('Meal saved.'); go(mode === 'team' ? '#/food/' + fid : '#/');
    });
  }

  /* ---------- shop place: counter and summary ---------- */
  function shopCard(p) {
    if (!FD.isShop(p.type)) return '';
    const s = FD.shopSummary(p, S.list('purchases'));
    const upiOk = !(p.fields || {}).upiId || FD.UPI_RE.test(p.fields.upiId);
    return `<div class="card"><div class="row sb"><h2>🧾 Sales recorded (30 days)</h2><div class="row"><a class="btn small" href="#/buy?shop=${p.id}">New sale</a><a class="btn small ghost" href="#/cards?place=${p.id}">Shop QR (for the shop phone)</a></div></div>
      <div class="stats"><div class="stat"><b>${s.sales}</b><span>sales</span></div><div class="stat"><b>${s.families}</b><span>families</span></div><div class="stat"><b>₹${s.value}</b><span>value</span></div><div class="stat"><b>${s.upi}</b><span>paid by UPI</span></div></div>
      ${s.items.length ? `<p class="sub">Most sold: ${esc(s.items.slice(0, 6).map((x) => x.food.name + ' ' + Math.round(x.qty * 10) / 10 + ' ' + x.food.unit).join(' · '))}</p>` : ''}
      ${upiOk ? '' : '<p class="pill warn">The UPI ID does not look right (name@bank).</p>'}
      <p class="sub">To let the shopkeeper record sales on their own phone: Settings → How this phone is used → Shop counter, scan this shop's QR, and give them a shop sync token (it can only upload sales).</p></div>`;
  }

  /* ---------- grid cards ---------- */
  function gridFamilies(b) { return S.list('families', {gridId: b.grid.id}).map((f) => Object.assign({}, f, {members: b.people.filter((p) => p.familyId === f.id)})); }
  function gridFoodData(b) {
    const fams = gridFamilies(b), ids = new Set(fams.map((f) => f.id)), pids = new Map(b.allPeople.map((p) => [p.id, p.familyId]));
    const norm = (x) => (x.familyId ? x : Object.assign({}, x, {familyId: pids.get(x.personId)}));
    const sel = (col) => S.list(col).map(norm).filter((x) => ids.has(x.familyId));
    return {fams, purchases: sel('purchases'), checks: sel('pantry'), meals: sel('meals')};
  }
  function animalsScoreCard(b) {
    const a = AN.gridAnimals(b);
    return `<div class="card"><h2>🐾 Animals and One Health</h2><div class="stats">
      <div class="stat"><b>${a.households}</b><span>households with animals</span></div>
      ${a.bySpecies.map((s) => `<div class="stat${s.close && s.species === 'pig' ? ' warn' : ''}"><b>${s.animals}</b><span>${esc((AN.SPECIES[s.species] || {}).icon || '')} ${esc((AN.SPECIES[s.species] || {}).label || s.species)} (${s.households} houses${s.close ? ', ' + s.close + ' kept close' : ''}${s.deaths ? ', ' + s.deaths + ' died' : ''})</span></div>`).join('')}
      <div class="stat${a.petVaxPct != null && a.petVaxPct < 70 ? ' warn' : ''}"><b>${a.petVaxPct ?? '-'}%</b><span>pet dogs / cats vaccinated (of ${a.petN})</span></div>
      <div class="stat"><b>${a.streetDogs}</b><span>street dogs at ${a.spots} count spots</span></div>
      <div class="stat${a.sterilisedPct != null && a.sterilisedPct < 70 ? ' warn' : ''}"><b>${a.sterilisedPct ?? '-'}%</b><span>street dogs ear-notched (target 70%)</span></div>
      <div class="stat"><b>${a.bites90}</b><span>animal bites in 90 days (${a.bitesFollowed} followed up, ${a.biteHigh} need action)</span></div>
      <div class="stat${a.urgent ? ' warn' : ''}"><b>${a.urgent}</b><span>urgent animal signals</span></div></div>
      <p class="sub">Count free-roaming animals with a <a href="#/new/place?grid=${b.grid.id}&type=roaming">🐕 count spot</a>; record household animals on each house page. Report sick or dead animals to the veterinary officer.</p></div>${bitesScoreCard(b)}`;
  }
  function bitesScoreCard(b) {
    const x = BT.gridBites(b);
    return `<div class="card"><h2>🐍 Snake bites, stings and wild animals</h2><div class="stats">
      <div class="stat${x.snake ? ' warn' : ''}"><b>${x.snake}</b><span>snake bites in a year${x.medianHours != null ? ` (usually ${x.medianHours} h to reach care)` : ''}</span></div>
      <div class="stat${x.scorpion ? ' warn' : ''}"><b>${x.scorpion}</b><span>scorpion stings</span></div>
      <div class="stat"><b>${x.wild}</b><span>wild or large animal injuries</span></div>
      <div class="stat"><b>${x.insect}</b><span>bee / wasp stings</span></div>
      <div class="stat${x.deaths ? ' warn' : ''}"><b>${x.deaths}</b><span>deaths from these</span></div>
      <div class="stat${x.housesHigh ? ' warn' : ''}"><b>${x.housesChecked}</b><span>houses checked for snake risk (${x.housesHigh} high)</span></div>
      <div class="stat"><b>${x.spots}</b><span>snake / wild animal spots mapped</span></div></div>
      <p class="sub">Do the snake and scorpion risk check from each house page, best before the monsoon. Map a <a href="#/new/place?grid=${b.grid.id}&type=wildlife">🐍 snake or wild animal spot</a>.</p></div>`;
  }
  function foodScoreCard(b) {
    const d = gridFoodData(b), g = FD.gridFood(b, d.fams, d.purchases, C.today(), d.checks, d.meals);
    const pr = Object.entries(g.prices).filter(([, v]) => v != null);
    return `<div class="card"><h2>🛒 Food environment and family nutrition</h2><div class="stats">
      ${Object.entries(FD.SHOPS).map(([k, T]) => `<div class="stat${T.essential && g.reach[k] != null && g.reach[k] < 50 ? ' warn' : ''}"><b>${g.byType[k]}</b><span>${T.icon} ${esc(T.label)}${T.essential && g.reach[k] != null ? ` · ${g.reach[k]}% of houses within ${T.houseDistance} m` : ''}</span></div>`).join('')}
      <div class="stat${g.unsafe ? ' warn' : ''}"><b>${g.unsafe}</b><span>food sellers needing action</span></div>
      <div class="stat"><b>${g.recording}/${d.fams.length}</b><span>families with food records (${g.complete} enough to judge)</span></div>
      <div class="stat${g.low.length ? ' warn' : ''}"><b>${g.low.length}</b><span>families under 70% of energy needs</span></div>
      <div class="stat"><b>${g.mealsLogged}</b><span>meals logged (${g.mealPhotos} photos, ${g.aiPending} waiting for AI)</span></div></div>
      ${pr.length ? `<p class="sub">Average prices: ${esc(pr.map(([k, v]) => k + ' ₹' + v).join(' · '))}</p>` : ''}
      ${g.low.length ? `<p class="sub">Check: ${g.low.map((f) => `<a href="#/food/${f.id}">family of ${esc(f.head)}</a>`).join(', ')}</p>` : ''}</div>`;
  }

  /* =====================================================================
     Family, shop and department phones (community.js): problems reported on the map, service requests,
     grocery orders, shop enrolment, catalogue, orders, credit book; joining with a volunteer's approval;
     and the team inbox where volunteers check what came in.
     ===================================================================== */
  const scope = () => settings.use || {};
  const STATUS = {new: ['Waiting for the volunteer to check', 'warn'], accepted: ['Checked, sent for action', ''], in_progress: ['Work started', ''], done: ['Fixed (volunteer to confirm)', 'ok'],
    closed: ['Fixed and confirmed', 'ok'], rejected: ['Not accepted', 'red'], placed: ['Sent to the shop', 'warn'], ready: ['Ready', 'ok'], delivered: ['Delivered', 'ok'],
    cancelled: ['Cancelled', 'red'], declined: ['Shop could not supply', 'red'], pending: ['Waiting', 'warn'], approved: ['Approved', 'ok']};
  const statusPill = (s) => { const m = STATUS[s] || [s || '?', '']; return `<span class="pill ${m[1]}">${esc(m[0])}</span>`; };
  const SHOP_WHY = ['A free sales book and credit (udhaar) book on your phone, backed up safely. Nobody else sees your credit book.',
    'Orders from families near you, for pickup or home delivery.',
    'A UPI QR with the bill amount filled in: money goes straight from the customer\'s bank to yours. CareGrid never touches it.',
    'Your hygiene grade (A / B / C, checked by the health team) is shown to families, and checked shops come first in their list.',
    'Daily, weekly and monthly sales totals and your best-selling items.',
    'Help from the health team with FSSAI registration and food safety, and a "Checked shop" poster for your counter.',
    'Families see your price list and what is in stock, so they come when you have it.'];
  function photoField(id, label) { return `<div class="field"><label for="${id}">${esc(label || 'Photo (of the problem only, no faces)')}</label><input id="${id}" type="file" accept="image/*" capture="environment"><div id="${id}_prev"></div></div>`; }
  function bindPhoto(id, onPhoto) {
    const i = $('#' + id); if (!i) return;
    i.addEventListener('change', async () => { const f = i.files && i.files[0]; if (!f) return; const ph = await shrinkPhoto(f, 800, 0.6); $('#' + id + '_prev').innerHTML = `<img src="${ph}" alt="" class="thumb">`; onPhoto(ph); });
  }
  function hereNow() {
    return new Promise((ok) => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition((p) => ok({lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.round(p.coords.accuracy)}), () => ok(null), {enableHighAccuracy: true, timeout: 10000, maximumAge: 60000}); });
  }
  const geoLink = (r) => (C.hasPoint(r) ? `<a class="btn small ghost" href="geo:${r.lat},${r.lon}?q=${r.lat},${r.lon}">🧭 Open in maps</a>` : '');
  const thumb = (ph) => (ph ? `<img src="${ph}" alt="" class="thumb">` : '');
  const nearestGrid = (pt) => { const gs = S.list('grids'); if (!gs.length) return null; if (!C.hasPoint(pt)) return gs[0]; const bg = BD.gridOf(pt, gs); if (bg.inside) return bg.grid; return gs.slice().sort((a, b) => C.distance(pt, a.centre || C.centre(S.list('houses', {gridId: a.id})) || pt) - C.distance(pt, b.centre || C.centre(S.list('houses', {gridId: b.id})) || pt))[0]; };

  /* ---------- joining: a family, shop or department phone asks; a volunteer (or the admin) approves ---------- */
  function joinCard() {
    const j = scope().join;
    if (settings.training) return '<div class="card"><p class="pill warn">Training mode: nothing is sent.</p></div>';
    if (settings.sync.token && !j) return '';
    if (j && j.status === 'pending') return `<div class="card"><p class="pill warn">Waiting for approval (asked on ${fmt(j.at)}).</p><p class="sub">${scope().mode === 'shop' ? 'A volunteer will visit to check the shop.' : 'Your volunteer will confirm it is you.'} You can use this phone meanwhile; what you record is sent once approved.</p><button class="btn small ghost" id="jcheck" type="button">Check now</button></div>`;
    if (j && j.status === 'rejected') return `<div class="card"><p class="pill red">Not approved${j.reason ? ': ' + esc(j.reason) : ''}.</p><a class="btn small" href="#/join">Ask again</a></div>`;
    return `<div class="card"><p class="sub">This phone is not connected to the health team yet.</p><a class="btn" href="#/join">Connect this phone</a></div>`;
  }
  async function checkJoin(loud) {
    const u = scope(), j = u.join;
    if (!j || j.status !== 'pending') return;
    try {
      const r = await fetch(j.url.replace(/\/$/, '') + '/api/join/' + j.id + '?s=' + encodeURIComponent(j.secret));
      const x = await r.json();
      if (x.status === 'approved' && x.token) {
        Object.assign(settings.sync, {mode: 'http', url: j.url, token: x.token});
        if (x.scope.familyId) u.familyId = x.scope.familyId;
        if (x.scope.shopId) u.shopId = x.scope.shopId;
        if (x.scope.agency) u.agency = x.scope.agency;
        if (x.scope.facilityId) u.facilityId = x.scope.facilityId;
        delete u.join; saveSettings(); toast('Approved. This phone is now connected.'); await doSync(false); return route();
      }
      if (x.status === 'rejected') { j.status = 'rejected'; j.reason = x.reason; saveSettings(); return route(); }
      if (x.collected || r.status === 410) { j.status = 'rejected'; j.reason = x.error; saveSettings(); return route(); }
      if (loud) toast('Still waiting for approval.');
    } catch (e) { if (loud) toast('Could not reach the server: ' + e.message); }
  }
  function joinScreen() {
    const u = scope(), mode = useMode();
    crumbs([['Home', '#/'], ['Connect this phone', '']]);
    const url = settings.sync.url || (/^https?:/.test(location.protocol) && !/localhost|127\.0/.test(location.host) ? location.origin : '');
    let photo = null, pt = null;
    view.innerHTML = `<div class="card"><h1>${mode === 'shop' ? '🏪 Join as a shop' : mode === 'agency' ? '🏛 Join as a department' : mode === 'clinic' ? '🩺 Join as a doctor / ANM / CHO' : '🏠 Connect our family'}</h1>
      ${mode === 'clinic' ? '<p class="sub">You will see only consultations sent to your facility by field workers, and can ask them to visit patients at home. The health team checks who you are before approving.</p>' : ''}
      ${mode === 'shop' ? `<p class="sub">Why join (free):</p><ul class="sub">${SHOP_WHY.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : mode === 'agency' ? '<p class="sub">Department staff see only problems the health team has checked, for their department: place, photo and what is wrong, never who reported it. Mark work started and fixed, with a photo.</p>' : '<p class="sub">Your volunteer gave you a family card. Scan it: your volunteer confirms it is you, then you can ask for services, report problems and order groceries.</p>'}
      <div class="field"><label for="jurl">Health team server address (ask your volunteer)</label><input id="jurl" type="url" value="${esc(url)}" placeholder="https://caregrid.example.org"></div>
      <div class="row"><div class="field grow"><label for="jname">${mode === 'shop' ? 'Owner name' : 'Your name'}</label><input id="jname" value="${esc(u.name || '')}"></div><div class="field grow"><label for="jphone">Phone</label><input id="jphone" type="tel" value="${esc(u.phone || '')}"></div></div>
      ${mode === 'family' ? `<div class="field"><label for="jcode">Family card code</label><div class="row"><input id="jcode" class="grow" value="${esc(u.familyId ? 'CG:F:' + u.familyId : '')}" placeholder="CG:F:…"><button class="btn small ghost" id="jscan" type="button">📷 Scan</button></div></div>` : ''}
      ${mode === 'agency' ? `<div class="field"><label for="jag">Department</label><select id="jag">${Object.entries(CM.AGENCIES).filter(([k]) => k !== 'health').map(([k, a]) => `<option value="${k}">${esc(a.icon + ' ' + a.label)}</option>`).join('')}</select></div><div class="field"><label for="jpost">Post and office (e.g. Sanitary inspector, Ward 4)</label><input id="jpost"></div>` : ''}
      ${mode === 'clinic' ? `<div class="row"><div class="field grow"><label for="jfac">Facility (sub-centre, PHC, CHC, hospital)</label><input id="jfac" value="${esc(u.facilityName || '')}"></div><div class="field grow"><label for="jrole">Role</label><select id="jrole">${CM.CONSULT_TO.map((x) => `<option>${esc(x)}</option>`).join('')}</select></div><div class="field grow"><label for="jreg">Registration no. (doctors / nurses)</label><input id="jreg"></div></div>` : ''}
      ${mode === 'shop' ? `<div class="field"><label for="jshop">Shop name</label><input id="jshop" value="${esc(u.shopName || '')}"></div>
        <div class="field"><label for="jkind">Kind of shop</label><select id="jkind">${Object.entries(FD.SHOPS).map(([k, T]) => `<option value="${k}">${esc(T.icon + ' ' + T.label)}</option>`).join('')}</select></div>
        <div class="field"><label for="jland">Landmark / street</label><input id="jland"></div>
        <div class="row"><button class="btn small ghost" id="jgps" type="button">📍 Stand at the shop and take its location</button><span class="sub" id="jgpst"></span></div>
        <div class="row"><div class="field grow"><label for="jupi">Shop UPI ID (name@bank)</label><input id="jupi" value="${esc(u.upi || '')}"></div><div class="field grow"><label for="jfssai">FSSAI registration / licence no. (if any)</label><input id="jfssai"></div></div>
        <div class="row"><label class="opt"><input type="checkbox" id="jdel"> We deliver to homes</label><div class="field grow"><label for="jhours">Open hours</label><input id="jhours" placeholder="7 am - 9 pm"></div></div>
        ${photoField('jph', 'Photo of the shop front')}` : ''}
      <div class="field"><label for="jnote">Note for the volunteer (optional)</label><input id="jnote"></div>
      <video id="cam" playsinline muted hidden class="cam"></video><canvas id="cv" hidden></canvas>
      <div class="row"><button class="btn" id="jsend" type="button">Ask to join</button></div></div>`;
    if ($('#jscan')) $('#jscan').addEventListener('click', () => scanInto($('#cam'), $('#cv'), (t) => { $('#jcode').value = t; }));
    if ($('#jgps')) $('#jgps').addEventListener('click', async () => { $('#jgpst').textContent = 'Finding…'; pt = await hereNow(); $('#jgpst').textContent = pt ? 'Saved (±' + pt.acc + ' m)' : 'Location not available'; });
    bindPhoto('jph', (p) => { photo = p; });
    $('#jsend').addEventListener('click', async () => {
      const base = $('#jurl').value.trim().replace(/\/$/, '');
      if (!/^https?:\/\//.test(base)) return toast('Enter the server address from your volunteer.');
      if (settings.training) return toast('Training mode: nothing is sent.');
      const body = {mode, name: $('#jname').value.trim(), phone: $('#jphone').value.trim(), note: $('#jnote').value.trim()};
      if (mode === 'family') { const sc = ID.parseScan($('#jcode').value); if (sc.kind !== 'family') return toast('Scan the family card (it starts with CG:F:).'); body.familyCode = sc.id; }
      if (mode === 'agency') Object.assign(body, {agency: $('#jag').value, post: $('#jpost').value.trim()});
      if (mode === 'clinic') { if (!$('#jfac').value.trim()) return toast('Give your facility.'); Object.assign(body, {facilityName: $('#jfac').value.trim(), post: $('#jrole').value, regNo: $('#jreg').value.trim()}); }
      if (mode === 'shop') {
        const upi = $('#jupi').value.trim();
        if (upi && !FD.UPI_RE.test(upi)) return toast('The UPI ID should look like name@bank.');
        if (!$('#jshop').value.trim()) return toast('Give the shop name.');
        body.shop = {name: $('#jshop').value.trim(), kind: $('#jkind').value, owner: body.name, landmark: $('#jland').value.trim(), lat: pt && pt.lat, lon: pt && pt.lon, upi, fssai: $('#jfssai').value.trim(), delivers: $('#jdel').checked, hours: $('#jhours').value.trim(), photo};
      }
      try {
        const r = await fetch(base + '/api/join', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
        const x = await r.json();
        if (!r.ok) return toast(x.error || 'The server said no (' + r.status + ').');
        Object.assign(u, {name: body.name, phone: body.phone, join: {id: x.id, secret: x.secret, url: base, status: 'pending', at: C.today()}});
        if (mode === 'family') u.familyId = body.familyCode;
        if (mode === 'shop') Object.assign(u, {shopName: body.shop.name, upi: body.shop.upi, shopKind: body.shop.kind});
        if (mode === 'clinic') Object.assign(u, {facilityName: body.facilityName, role: body.post, regNo: body.regNo});
        settings.use = u; saveSettings(); toast('Sent. You will be connected once approved.'); go('#/');
      } catch (e) { toast('Could not reach the server: ' + e.message); }
    });
  }

  /* ---------- family phone ---------- */
  function familyHome() {
    const u = scope(), fid = u.familyId;
    const mine = (col) => S.list(col).filter((x) => x.familyId === fid);
    const open = mine('reports').filter((r) => !['closed', 'rejected'].includes(r.status)).length + mine('requests').filter((r) => !['done', 'rejected'].includes(r.status)).length;
    const orders = mine('orders').filter((o) => ['placed', 'accepted', 'ready'].includes(o.status)).length;
    const n = (col) => mine(col).filter((x) => (x.date || '') >= C.addDays(C.today(), -30)).length;
    view.innerHTML = `${joinCard()}<div class="card"><h1>🏠 ${esc(u.name ? u.name + '\'s family' : 'Our family')}</h1>
      <p class="sub">Your health team sees what you send here. A shop you order from sees only your order and delivery details.</p>
      <div class="tiles">
        <a class="tile" href="#/request"><span>🙋</span><b>Ask for a service</b><small>home visit, BP / sugar, medicines, pregnancy…</small></a>
        <a class="tile" href="#/report"><span>📍</span><b>Report / tell us</b><small>births, deaths, sickness, dog bites, mosquitoes, garbage, drains</small></a>
        <a class="tile" href="#/shops"><span>🛒</span><b>Order food / groceries</b><small>${orders ? orders + ' open order(s)' : 'from shops near you'}</small></a>
        <a class="tile" href="#/mine"><span>📨</span><b>What we sent</b><small>${open ? open + ' open' : 'reports, requests, orders'}</small></a>
        <a class="tile" href="#/buy"><span>🧺</span><b>Food bought</b><small>${n('purchases')} in 30 days</small></a>
        <a class="tile" href="#/pantry/${esc(fid)}"><span>🧮</span><b>Stock check</b><small>before the next purchase</small></a>
        <a class="tile" href="#/meal/${esc(fid)}"><span>📷</span><b>Meal photo</b><small>${n('meals')} in 30 days</small></a>
        <a class="tile" href="#/meds"><span>💊</span><b>My medicines</b><small>from the doctor's prescriptions</small></a>
        <a class="tile" href="#/reminders"><span>⏰</span><b>Reminders</b><small>medicines, visits, vaccine dates</small></a>
        <a class="tile" href="#/points"><span>🏅</span><b>Points and gifts</b><small>${(() => { const st = EN.standing(EN.familyEvents(familyData(fid)), 'family', gifts(), []); return st.level.icon + ' ' + st.total + ' points'; })()}</small></a></div>
      <p class="sub">${esc(CM.EMERGENCY)}</p><div class="row"><a class="btn danger" href="tel:108">📞 Call 108</a></div></div>`;
  }
  function reportScreen() {
    const u = scope(), kind = q('kind'), K = CM.REPORT_KINDS[kind];
    crumbs([['Home', '#/'], ['Report', '']]);
    if (!K) {
      const tile = ([k, x]) => `<a class="tile" href="#/report?kind=${k}"><span>${x.icon}</span><b>${esc(x.label)}</b><small>${x.event ? (x.urgent ? 'urgent: volunteer comes within a day' : 'volunteer confirms on a visit') : esc((CM.AGENCIES[x.agency] || {}).label || '')}</small></a>`;
      view.innerHTML = `<div class="card"><h1>👀 Something happened in the neighbourhood</h1><p class="sub">Births, deaths, someone sick, a dog bite: tell your volunteer so nobody is missed. You earn points once the volunteer checks it.</p>
        <div class="tiles">${Object.entries(CM.REPORT_KINDS).filter(([, x]) => x.event).map(tile).join('')}</div></div>
        <div class="card"><h1>📍 Report a problem or map a place</h1><p class="sub">Your volunteer checks each report, then it goes to the right department. Stand at the place: the phone records where it is.</p>
        <div class="tiles">${Object.entries(CM.REPORT_KINDS).filter(([, x]) => !x.event).map(([k, x]) => `<a class="tile" href="#/report?kind=${k}"><span>${x.icon}</span><b>${esc(x.label)}</b><small>${esc((CM.AGENCIES[x.agency] || {}).label || '')}</small></a>`).join('')}</div></div>`;
      return;
    }
    let ptype = K.place === '*' ? q('type') : K.place;
    if (K.place === '*' && !Q.PLACE_TYPES[ptype]) {
      view.innerHTML = `<div class="card"><h1>📍 Which kind of place?</h1><div class="tiles">${Object.entries(Q.PLACE_TYPES).filter(([k]) => k !== 'other').map(([k, T]) => `<a class="tile" href="#/report?kind=new_place&type=${k}"><span>${T.icon}</span><b>${esc(T.label)}</b></a>`).join('')}<a class="tile" href="#/report?kind=new_place&type=other"><span>📍</span><b>Other</b></a></div></div>`;
      return;
    }
    const T = ptype && Q.PLACE_TYPES[ptype];
    let photo = null;
    const list = [{key: 'gps', label: K.event ? 'Where (the house, if you are near it)' : kind === 'wildlife' ? 'Where was it seen? (stay at a safe distance)' : 'Where is it? (stand there)', type: 'gps', vital: true, required: kind !== 'family_change' && !K.event, why: 'So the volunteer and the department can find it.', refs: ['who_gis']},
      {key: 'landmark', label: 'Landmark / street', type: 'text', vital: true, why: 'Helps find it when GPS is off by a few metres.', refs: ['who_gis']}]
      .concat(kind === 'family_change' ? [{key: 'change', label: 'What changed', type: 'select', options: CM.FAMILY_CHANGES, vital: true, required: true, why: 'Your volunteer updates the family record at the next visit.', refs: ['who_cbs2014']},
        {key: 'who', label: 'Who (name)', type: 'text', vital: true, why: 'Which member.', refs: ['who_cbs2014']}, {key: 'when', label: 'When', type: 'date', vital: true, why: 'Births and deaths are counted by date.', refs: ['who_cbs2014']}] : [])
      .concat(K.event ? [{key: 'who', label: 'Name / house / family (if you know)', type: 'text', vital: true, why: 'So the volunteer finds them quickly.', refs: ['who_cbs2014']}, {key: 'when', label: 'When did it happen', type: 'date', vital: true, why: 'Births, deaths and illness are counted by date.', refs: ['who_cbs2014']}]
        .concat((CM.EVENT_FIELDS[kind] || []).map((f) => Object.assign({}, f, {key: 'ev_' + f.key, vital: true, why: 'Helps the volunteer decide how soon to go.', refs: ['who_cbs2014']}))) : [])
      .concat(T ? (T.name === undefined ? [{key: 'name', label: 'Name of the place (if it has one)', type: 'text', vital: true, why: 'So everyone uses the same name.', refs: ['who_gis']}] : []).concat(T.fields.map((f) => Object.assign({}, f, {key: 'fx_' + f.key, vital: kind === 'wildlife' && f.key === 'animal', required: false}))) : [])
      .concat(T && T.checks.length ? [{key: 'checks', label: 'What is wrong (tick what you see)', type: 'multi', options: T.checks, vital: true, why: T.why, refs: T.refs}] : [])
      .concat([{key: 'note', label: kind === 'family_change' ? 'Anything else' : 'Describe the problem', type: 'text', vital: true, why: 'Anything the volunteer should know.', refs: ['who_gis']}]);
    const advice = {nb_bite: 'Wash the wound at once with soap and running water for 15 minutes, then go to the PHC today for the anti-rabies vaccine. Do not apply chilli, oil or turmeric.', nb_sick: 'If they have breathing difficulty, fits, are unconscious or very weak, call 108 now.', nb_death: 'If a woman died during pregnancy or within 6 weeks of delivery, or a baby died, the health team must review it.',
      nb_snake: 'Call 108 and go to hospital now, even with no pain. Keep the person still; they must not walk. Do not tie, cut, suck or wash the bite. Do not go to a healer first. Send this report after help is on the way.',
      nb_sting: 'Child stung by a scorpion: go to hospital now. Anyone with sweating, vomiting, cold hands and feet, trouble breathing, a swollen face or fainting: call 108 now. Do not cut or tie.',
      wildlife: 'Keep away and keep children and animals away. Do not try to catch or kill it.'}[kind];
    form({title: K.icon + ' ' + (T && kind === 'new_place' ? 'Map: ' + T.label : K.label), sub: (K.event ? 'Goes to your volunteer, who will confirm it.' : 'Goes to your volunteer first' + (K.agency !== 'health' ? ', then to the ' + CM.AGENCIES[K.agency].label : '') + '.'), values: {}, list, autoGps: kind !== 'family_change',
      top: (advice ? `<p class="alert high">${esc(advice)}${!['nb_death', 'wildlife'].includes(kind) ? ' <a class="btn small danger" href="tel:108">📞 108</a>' : ''}</p>` : '') + (kind === 'family_change' || ['nb_birth', 'nb_death', 'nb_pregnancy', 'nb_snake'].includes(kind) ? '' : photoField('rphoto', kind === 'nb_bite' ? 'Photo of the wound (optional, no face)' : kind === 'nb_sick' ? 'Photo (optional: rash or the problem only, no face)' : kind === 'wildlife' ? 'Photo (optional, only from a safe distance)' : undefined)),
      onSave: async (v) => {
        const fields = {}, event = {};
        for (const f of CM.EVENT_FIELDS[kind] || []) if (v['ev_' + f.key] != null && v['ev_' + f.key] !== '') event[f.key] = v['ev_' + f.key];
        if (T) for (const f of T.fields) if (v['fx_' + f.key] != null && v['fx_' + f.key] !== '') fields[f.key] = v['fx_' + f.key];
        await S.save('reports', Object.assign({familyId: u.familyId, kind, placeType: ptype || null, agency: K.agency, name: v.name || '', landmark: v.landmark || '', fields, checks: v.checks || [], note: v.note || '',
          change: v.change || null, who: v.who || null, when: v.when || null, event: K.event ? event : undefined, urgent: !!K.urgent, photo, status: 'new', reportedOn: C.today(), date: C.today()}, gpsToPoint(v.gps)));
        toast('Sent to your volunteer.'); doSync(false); go('#/mine');
      }});
    bindPhoto('rphoto', (p) => { photo = p; });
  }
  function requestScreen() {
    const u = scope();
    crumbs([['Home', '#/'], ['Ask for a service', '']]);
    view.innerHTML = `<div class="card"><h1>🙋 Ask for a service</h1><p class="alert high">${esc(CM.EMERGENCY)} <a class="btn small danger" href="tel:108">📞 108</a></p>
      <div class="field"><label>What do you need?</label><div class="list">${Object.entries(CM.REQUEST_KINDS).map(([k, x], i) => `<label class="item"><input type="radio" name="rk" value="${k}" ${i ? '' : 'checked'}><span class="grow"><b>${x.icon} ${esc(x.label)}</b><small>${esc(x.role)}</small></span></label>`).join('')}</div></div>
      <div class="row"><div class="field grow"><label for="rqwho">For whom (name, age)</label><input id="rqwho"></div><div class="field grow"><label for="rqurg">How soon</label><select id="rqurg"><option>Today</option><option selected>This week</option><option>When possible</option></select></div></div>
      <div class="row"><div class="field grow"><label for="rqph">Phone to call back</label><input id="rqph" type="tel" value="${esc(u.phone || '')}"></div><div class="field grow"><label for="rqwhen">Best time</label><input id="rqwhen" placeholder="after 5 pm"></div></div>
      <div class="field"><label for="rqnote">Tell us more</label><textarea id="rqnote" rows="3"></textarea></div>
      <div class="row"><button class="btn" id="rqsend" type="button">Send</button></div></div>`;
    $('#rqsend').addEventListener('click', async () => {
      const kind = ($('input[name=rk]:checked') || {}).value;
      await S.save('requests', {familyId: u.familyId, kind, forWhom: $('#rqwho').value.trim(), urgency: $('#rqurg').value, phone: $('#rqph').value.trim(), when: $('#rqwhen').value.trim(), note: $('#rqnote').value.trim(), status: 'new', date: C.today()});
      toast('Sent to your volunteer.'); doSync(false); go('#/mine');
    });
  }
  async function shopsScreen() {
    const u = scope();
    crumbs([['Home', '#/'], ['Order groceries', '']]);
    const draw = () => {
      const pt = u.home || null;
      const list = CM.shopsFor(pt, S.list('shopinfo'), S.list('shopgrade'), S.list('catalog'), C.hasPoint, C.distance);
      view.innerHTML = `<div class="card"><h1>🛒 Shops near you</h1><p class="sub">${pt ? 'Distances from your home.' : 'Set your home location to see the nearest shops first.'} Orders go straight to the shop; pay the shop by cash or UPI when you get the goods.</p>
        <div class="row"><button class="btn small ghost" id="sethome" type="button">📍 I am at home: save this location</button></div>
        <div class="list">${list.map((x) => { const T = FD.SHOPS[x.info.kind] || {icon: '🏪', label: 'Shop'}; return `<a class="item" href="#/order/${x.info.shopId}"><span class="ic">${T.icon}</span><span class="grow"><b>${esc(x.info.name)}</b><small>${esc(T.label)}${x.info.hours ? ' · ' + esc(x.info.hours) : ''} · ${x.items} items in stock${x.delivers ? ' · delivers' : x.info.delivers ? ' · delivers nearby only' : ' · pickup'}</small></span>
          <span class="end">${x.grade && x.grade.grade ? `<span class="pill ${x.grade.grade === 'A' ? 'ok' : x.grade.grade === 'B' ? '' : 'warn'}" title="${esc(x.grade.label)}">Grade ${x.grade.grade}</span><br>` : '<small class="sub">not checked yet</small><br>'}${x.d != null ? `<small>${esc(C.distanceText(x.d))}</small>` : ''}</span></a>`; }).join('') || '<p class="empty">No shops have joined yet. Tell your shop about CareGrid: it is free for them.</p>'}</div></div>`;
      $('#sethome').addEventListener('click', async () => { const p = await hereNow(); if (!p) return toast('Location not available.'); u.home = {lat: p.lat, lon: p.lon}; saveSettings(); toast('Home location saved.'); draw(); });
    };
    draw();
  }
  function orderScreen(shopId) {
    const u = scope(), info = S.list('shopinfo').find((s) => s.shopId === shopId), cat = S.list('catalog').find((c) => c.shopId === shopId);
    if (!info) return notFound();
    const items = ((cat && cat.items) || []).filter((i) => i.inStock !== false);
    const T = FD.SHOPS[info.kind] || {icon: '🏪'};
    crumbs([['Shops', '#/shops'], [info.name, '']]);
    view.innerHTML = `<div class="card"><h1>${T.icon} ${esc(info.name)}</h1><p class="sub">${esc([info.landmark, info.hours, info.phone && '📞 ' + info.phone].filter(Boolean).join(' · '))}</p>
      ${items.length ? `<table class="vtable"><tr><th>Item</th><th>Price</th><th>How many</th></tr>${items.map((i, n) => `<tr><td>${esc(i.name)}</td><td>₹${esc(i.price)} / ${esc(i.unit)}</td><td><input type="number" min="0" step="0.5" data-ol="${n}" style="width:6em" aria-label="${esc(i.name)}"></td></tr>`).join('')}</table>` : '<p class="empty">This shop has not put up its price list yet. Write what you need below.</p>'}
      <div class="field"><label for="onote">Anything else you need, or a note for the shop</label><input id="onote"></div>
      <p><b>Total: ₹<span id="otot">0</span></b> <small class="sub">(the shop confirms the final bill)</small></p>
      <div class="row"><div class="field grow"><label for="odel">Pickup or delivery</label><select id="odel"><option value="pickup">I will pick it up</option>${info.delivers ? '<option value="delivery">Deliver to my home</option>' : ''}</select></div>
      <div class="field grow"><label for="opay">Pay by</label><select id="opay"><option>Cash</option><option>UPI</option></select></div></div>
      <div id="odto" hidden><div class="row"><div class="field grow"><label for="oname">Name</label><input id="oname" value="${esc(u.name || '')}"></div><div class="field grow"><label for="ophone">Phone</label><input id="ophone" type="tel" value="${esc(u.phone || '')}"></div></div>
      <div class="field"><label for="oaddr">House / street / landmark</label><input id="oaddr" value="${esc(u.address || '')}"></div></div>
      <div class="row"><button class="btn" id="osend" type="button">Send order</button></div></div>`;
    const lines = () => $$('[data-ol]').map((i) => ({i: items[+i.dataset.ol], qty: +i.value || 0})).filter((x) => x.qty > 0).map((x) => ({key: x.i.key, food: x.i.food || null, name: x.i.name, unit: x.i.unit, qty: x.qty, price: +x.i.price || 0}));
    view.addEventListener('input', () => { $('#otot').textContent = CM.orderTotal(lines()); });
    $('#odel').addEventListener('change', () => { $('#odto').hidden = $('#odel').value !== 'delivery'; });
    $('#osend').addEventListener('click', async () => {
      const ls = lines(), note = $('#onote').value.trim();
      if (!ls.length && !note) return toast('Choose what you need.');
      const delivery = $('#odel').value;
      const to = delivery === 'delivery' ? {name: $('#oname').value.trim(), phone: $('#ophone').value.trim(), address: $('#oaddr').value.trim()} : {name: u.name || '', phone: u.phone || ''};
      if (delivery === 'delivery' && (!to.address || !to.phone)) return toast('Give the address and phone for delivery.');
      if (delivery === 'delivery') { u.address = to.address; saveSettings(); }
      await S.save('orders', {familyId: u.familyId, shopId, shopName: info.name, lines: ls, total: CM.orderTotal(ls), note, delivery, deliverTo: to, pay: $('#opay').value, status: 'placed', date: C.today(), placedAt: new Date().toISOString()});
      toast('Order sent to ' + info.name + '.'); doSync(false); go('#/mine');
    });
  }
  function mineScreen() {
    const u = scope(), fid = u.familyId;
    const by = (col) => S.list(col).filter((x) => x.familyId === fid).sort((a, b) => ((a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1));
    crumbs([['Home', '#/'], ['What we sent', '']]);
    view.innerHTML = `${purchasePhotosCard(S.list('purchases').filter((x) => x.familyId === fid))}<div class="card"><div class="row sb"><h1>📨 What we sent</h1><button class="btn small ghost" id="msync" type="button">Sync to see updates</button></div>
      <h2>🛒 Orders</h2><div class="list">${by('orders').slice(0, 20).map((o) => `<div class="item"><span class="grow"><b>${esc(o.shopName || 'Shop')} · ₹${o.billTotal != null ? o.billTotal : o.total}</b><small>${fmt(o.date)} · ${esc((o.lines || []).map((l) => l.name + ' ' + l.qty).join(', ') || o.note || '')}${o.shopNote ? ' · shop: ' + esc(o.shopNote) : ''}</small></span>
        <span class="end">${statusPill(o.status)}${['placed', 'accepted'].includes(o.status) ? `<br><button class="btn small ghost" data-cancel="${o.id}">Cancel</button>` : ''}</span></div>`).join('') || '<p class="sub">None.</p>'}</div>
      <h2>📍 Reports</h2><div class="list">${by('reports').slice(0, 30).map((r) => { const K = CM.REPORT_KINDS[r.kind] || CM.REPORT_KINDS.other; return `<div class="item"><span class="ic">${K.icon}</span><span class="grow"><b>${esc(r.change || K.label)}</b><small>${fmt(r.reportedOn)}${r.landmark ? ' · ' + esc(r.landmark) : ''}${r.checkedNote ? ' · volunteer: ' + esc(r.checkedNote) : ''}${r.reason ? ' · ' + esc(r.reason) : ''}${r.action && r.action.note ? ' · ' + esc((CM.AGENCIES[r.agency] || {}).label || '') + ': ' + esc(r.action.note) : ''}</small>${r.action && r.action.photo ? thumb(r.action.photo) : ''}</span><span class="end">${statusPill(r.status)}</span></div>`; }).join('') || '<p class="sub">None.</p>'}</div>
      <h2>🙋 Requests</h2><div class="list">${by('requests').slice(0, 30).map((r) => { const K = CM.REQUEST_KINDS[r.kind] || CM.REQUEST_KINDS.other; return `<div class="item"><span class="ic">${K.icon}</span><span class="grow"><b>${esc(K.label)}</b><small>${fmt(r.date)}${r.forWhom ? ' · ' + esc(r.forWhom) : ''}${r.reply ? ' · ' + esc(r.reply) : ''}</small></span><span class="end">${r.status === 'accepted' ? '<span class="pill ok">' + esc((r.takenBy || 'A volunteer') + ' will help') + '</span>' : r.status === 'new' ? '<span class="pill warn">Sent to your volunteer</span>' : statusPill(r.status)}</span></div>`; }).join('') || '<p class="sub">None.</p>'}</div></div>`;
    $('#msync').addEventListener('click', async () => { await doSync(true); route(); });
    bindPurchasePhotos();
    $$('[data-cancel]').forEach((b) => b.addEventListener('click', async () => { if (!confirm('Cancel this order?')) return; await S.save('orders', {id: b.dataset.cancel, status: 'cancelled', cancelledOn: C.today()}); doSync(false); route(); }));
  }

  /* ---------- shop phone ---------- */
  function shopHome() {
    const u = scope();
    if (!u.shopId) {
      view.innerHTML = `${joinCard()}<div class="card"><h1>🏪 CareGrid for shops</h1><ul class="sub">${SHOP_WHY.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>${u.join ? '' : '<a class="btn" href="#/join">Join (free)</a>'}</div>`;
      return;
    }
    const orders = S.list('orders').filter((o) => o.shopId === u.shopId), sales = S.list('purchases').filter((p) => p.placeId === u.shopId || p.shopId === u.shopId);
    const sm = CM.salesSummary(sales, orders, C.today()), g = S.list('shopgrade').find((x) => x.shopId === u.shopId);
    const newO = orders.filter((o) => o.status === 'placed').length, owed = CM.creditBook(S.list('credit').filter((c) => c.shopId === u.shopId)).owed;
    view.innerHTML = `${joinCard()}<div class="card"><h1>🏪 ${esc(u.shopName || 'My shop')}</h1>
      <div class="stats"><div class="stat"><b>₹${sm.today.value}</b><span>today (${sm.today.n} sales)</span></div><div class="stat"><b>₹${sm.month.value}</b><span>30 days · ${sm.month.upi} by UPI</span></div>
      <div class="stat${newO ? ' warn' : ''}"><b>${newO}</b><span>new orders</span></div><div class="stat"><b>₹${owed}</b><span>credit given, not paid back</span></div>
      <div class="stat"><b>${g && g.grade ? 'Grade ' + g.grade : '-'}</b><span>${esc(g ? g.label : 'Not checked yet')}</span></div></div>
      <div class="tiles"><a class="tile" href="#/buy"><span>🧾</span><b>New sale</b><small>scan the family card, UPI QR</small></a>
        <a class="tile" href="#/orders"><span>📥</span><b>Orders</b><small>${newO ? newO + ' new' : sm.orders.open + ' open'}</small></a>
        <a class="tile" href="#/catalog"><span>📋</span><b>Price list and stock</b><small>families see this</small></a>
        <a class="tile" href="#/credit"><span>📒</span><b>Credit book</b><small>only you see this</small></a>
        <a class="tile" href="#/sales"><span>📊</span><b>Sales</b><small>totals and best sellers</small></a>
        <a class="tile" href="#/poster"><span>🏅</span><b>Grade and poster</b><small>for your counter</small></a>
        <a class="tile" href="#/shopinfo"><span>⚙</span><b>Shop details</b><small>hours, delivery, UPI</small></a></div></div>`;
  }
  function shopOrdersScreen() {
    const u = scope();
    crumbs([['Home', '#/'], ['Orders', '']]);
    const os = S.list('orders').filter((o) => o.shopId === u.shopId).sort((a, b) => ((a.placedAt || '') < (b.placedAt || '') ? 1 : -1));
    const open = os.filter((o) => ['placed', 'accepted', 'ready'].includes(o.status)), done = os.filter((o) => !open.includes(o)).slice(0, 20);
    const btn = (o, to, label, cls) => (CM.canMove(o.status, to) ? `<button class="btn small ${cls || ''}" data-ord="${o.id}" data-to="${to}">${label}</button>` : '');
    const row = (o) => `<div class="item"><span class="grow"><b>₹${o.billTotal != null ? o.billTotal : o.total} · ${o.delivery === 'delivery' ? '🛵 deliver' : '🏪 pickup'} · pay ${esc(o.pay || '')}</b>
      <small>${esc((o.lines || []).map((l) => l.name + ' ' + l.qty + ' ' + l.unit).join(', '))}${o.note ? ' · “' + esc(o.note) + '”' : ''}</small>
      <small>${esc([o.deliverTo && o.deliverTo.name, o.deliverTo && o.deliverTo.phone, o.deliverTo && o.deliverTo.address].filter(Boolean).join(' · '))} · ${fmt(o.date)}</small></span>
      <span class="end">${statusPill(o.status)}<br>${btn(o, 'accepted', 'Accept')} ${btn(o, 'ready', 'Ready')} ${btn(o, 'delivered', 'Delivered & paid')} ${btn(o, 'declined', 'Cannot supply', 'ghost')}</span></div>`;
    view.innerHTML = `<div class="card"><div class="row sb"><h1>📥 Orders</h1><button class="btn small ghost" id="osync" type="button">Check for new orders</button></div><div class="list">${open.map(row).join('') || '<p class="sub">No open orders.</p>'}</div></div>
      <div class="card"><h2>Earlier</h2><div class="list">${done.map(row).join('') || '<p class="sub">None.</p>'}</div></div>`;
    $('#osync').addEventListener('click', async () => { await doSync(true); route(); });
    $$('[data-ord]').forEach((b) => b.addEventListener('click', async () => {
      const o = S.get('orders', b.dataset.ord), to = b.dataset.to, patch = {id: o.id, status: to};
      if (to === 'accepted') patch.acceptedOn = C.today();
      if (to === 'ready') patch.readyOn = C.today();
      if (to === 'declined') { const r = await ask('Cannot supply', '', [{key: 'note', label: 'Tell the family why', value: 'Out of stock'}]); if (!r) return; patch.shopNote = r.note; }
      if (to === 'delivered') {
        const r = await ask('Delivered and paid', `<p class="sub">Order total ₹${o.total}. ${o.pay === 'UPI' && FD.upiLink(u.upi, u.shopName, o.total) ? 'Show the UPI QR from New sale if needed.' : ''}</p>`, [{key: 'bill', label: 'Final bill (₹)', type: 'number', value: String(o.total)}, {key: 'pay', label: 'Paid by', type: 'select', options: FD.PAY, value: o.pay}]);
        if (!r) return;
        Object.assign(patch, {deliveredOn: C.today(), billTotal: +r.bill || o.total});
        await S.save('purchases', Object.assign(CM.orderToPurchase(Object.assign({}, o, {billTotal: +r.bill || o.total, pay: r.pay}), C.today()), {shopName: u.shopName}));
      }
      await S.save('orders', patch); doSync(false); toast('Updated.'); route();
    }));
  }
  function catalogScreen() {
    const u = scope(), id = 'cat_' + u.shopId, cur = S.get('catalog', id) || {items: []}, info = S.get('shopinfo', 'si_' + u.shopId) || {}, kind = info.kind || u.shopKind || 'grocery';
    const myItems = FD.sellsOf(kind).concat(FD.FOODS.filter((f) => (cur.items || []).some((i) => i.food === f.id) && !FD.sellsOf(kind).includes(f)));
    const have = new Map((cur.items || []).map((i) => [i.key, i]));
    const custom = (cur.items || []).filter((i) => !i.food);
    crumbs([['Home', '#/'], ['Price list', '']]);
    view.innerHTML = `<div class="card"><h1>📋 ${FD.SHOPS[kind] && FD.SHOPS[kind].sells === 'ready' ? 'Menu and prices' : 'Price list and stock'}</h1><p class="sub">Tick what you sell and give the price; add your own items below. Untick "in stock" when it runs out. Families near you see this list and can order. If you have no time to keep it up, that is fine: families record what they buy themselves.</p>
      <table class="vtable"><tr><th>Sell</th><th>Item</th><th>₹ per unit</th><th>In stock</th></tr>${myItems.map((f) => { const i = have.get(f.id); return `<tr><td><input type="checkbox" data-sell="${f.id}" ${i ? 'checked' : ''} aria-label="Sell ${esc(f.name)}"></td><td>${esc(f.name)} <small>(${esc(f.unit)})</small></td><td><input type="number" min="0" data-price="${f.id}" value="${i ? esc(i.price) : ''}" style="width:6em"></td><td><input type="checkbox" data-stock="${f.id}" ${!i || i.inStock !== false ? 'checked' : ''}></td></tr>`; }).join('')}</table>
      <h2>Other items</h2><div id="cust">${custom.map((i) => `<div class="row" data-c><input value="${esc(i.name)}" placeholder="Item" class="grow"><input value="${esc(i.unit)}" placeholder="unit" style="width:5em"><input type="number" value="${esc(i.price)}" placeholder="₹" style="width:6em"><label class="opt"><input type="checkbox" ${i.inStock !== false ? 'checked' : ''}> in stock</label></div>`).join('')}</div>
      <div class="row"><button class="btn small ghost" id="addc" type="button">+ Another item</button></div><div class="row"><button class="btn" id="csave" type="button">Save</button></div></div>`;
    const blank = () => '<div class="row" data-c><input placeholder="Item" class="grow"><input placeholder="unit" style="width:5em" value="piece"><input type="number" placeholder="₹" style="width:6em"><label class="opt"><input type="checkbox" checked> in stock</label></div>';
    $('#addc').addEventListener('click', () => $('#cust').insertAdjacentHTML('beforeend', blank()));
    $$('[data-price]').forEach((i) => i.addEventListener('input', () => { if (i.value) $(`[data-sell="${i.dataset.price}"]`).checked = true; }));
    $('#csave').addEventListener('click', async () => {
      const items = myItems.filter((f) => $(`[data-sell="${f.id}"]`).checked).map((f) => ({key: f.id, food: f.id, name: f.name, unit: f.unit, price: +$(`[data-price="${f.id}"]`).value || 0, inStock: $(`[data-stock="${f.id}"]`).checked}));
      $$('[data-c]').forEach((r, n) => { const x = $$('input', r); if (x[0].value.trim()) items.push({key: 'c' + n + '_' + x[0].value.trim().toLowerCase().replace(/\W+/g, '_').slice(0, 20), food: null, name: x[0].value.trim(), unit: x[1].value.trim() || 'piece', price: +x[2].value || 0, inStock: x[3].checked}); });
      await S.save('catalog', {id, shopId: u.shopId, items, updatedOn: C.today()}); doSync(false); toast('Saved: ' + items.length + ' items.'); go('#/');
    });
  }
  function creditScreen() {
    const u = scope(), all = S.list('credit').filter((c) => c.shopId === u.shopId), book = CM.creditBook(all);
    crumbs([['Home', '#/'], ['Credit book', '']]);
    view.innerHTML = `<div class="card"><h1>📒 Credit book</h1><p class="sub">Only this shop sees it (it is backed up on the health team's server but never shown to the team). Total to collect: <b>₹${book.owed}</b>.</p>
      <div class="row"><input id="cwho" placeholder="Customer name, or scan their family card" class="grow"><button class="btn small ghost" id="cscan" type="button">📷</button></div>
      <div class="row"><input id="camt" type="number" min="0" placeholder="₹" style="width:7em"><button class="btn small" id="cgive" type="button">Gave on credit</button><button class="btn small ghost" id="cpaid" type="button">Paid back</button></div>
      <video id="cam" playsinline muted hidden class="cam"></video><canvas id="cv" hidden></canvas>
      <div class="list">${book.list.map((c) => `<details class="item"><summary class="row sb"><b>${esc(c.label)}</b><span class="pill ${c.balance > 0 ? 'warn' : 'ok'}">₹${c.balance}</span></summary>
        <table class="vtable">${all.filter((e) => e.who === c.who).sort((a, b) => (a.date < b.date ? 1 : -1)).map((e) => `<tr><td>${fmt(e.date)}</td><td>${e.amount > 0 ? 'credit' : 'paid'}</td><td>₹${Math.abs(e.amount)}</td></tr>`).join('')}</table>
        <button class="btn small ghost" data-cpick="${esc(c.who)}" data-clabel="${esc(c.label)}" type="button">Add for ${esc(c.label)}</button></details>`).join('') || '<p class="sub">Nothing yet.</p>'}</div></div>`;
    let who = null, label = null;
    $('#cscan').addEventListener('click', () => scanInto($('#cam'), $('#cv'), (t) => { const sc = ID.parseScan(t); if (sc.kind === 'family') { who = 'F:' + sc.id; label = 'Family card …' + sc.id.slice(-6); $('#cwho').value = label; } else toast('That is not a family card.'); }));
    $('#cwho').addEventListener('input', () => { who = null; });
    $$('[data-cpick]').forEach((b) => b.addEventListener('click', () => { who = b.dataset.cpick; label = b.dataset.clabel; $('#cwho').value = label; $('#camt').focus(); }));
    const add = async (sign) => {
      const amt = +$('#camt').value, name = $('#cwho').value.trim();
      if (!(amt > 0) || !name) return toast('Give the customer and the amount.');
      if (!who) { who = 'N:' + name.toLowerCase(); label = name; }
      await S.save('credit', {shopId: u.shopId, who, label, amount: sign * amt, date: C.today()}); toast('Saved.'); route();
    };
    $('#cgive').addEventListener('click', () => add(1)); $('#cpaid').addEventListener('click', () => add(-1));
  }
  function salesScreen() {
    const u = scope(), sales = S.list('purchases').filter((p) => p.placeId === u.shopId || p.shopId === u.shopId);
    const sm = CM.salesSummary(sales, S.list('orders').filter((o) => o.shopId === u.shopId), C.today()), top = FD.shopSummary({id: u.shopId}, sales);
    crumbs([['Home', '#/'], ['Sales', '']]);
    const box = (t, x) => `<div class="stat"><b>₹${x.value}</b><span>${t}: ${x.n} sales · ${x.families} families · ${x.upi} UPI</span></div>`;
    view.innerHTML = `<div class="card"><h1>📊 Sales</h1><div class="stats">${box('Today', sm.today)}${box('7 days', sm.week)}${box('30 days', sm.month)}<div class="stat"><b>${sm.orders.delivered30}</b><span>orders delivered in 30 days</span></div></div>
      ${top.items.length ? `<h2>Best sellers (30 days)</h2><table class="vtable">${top.items.slice(0, 10).map((x) => `<tr><td>${esc(x.food.name)}</td><td>${Math.round(x.qty * 10) / 10} ${esc(x.food.unit)}</td></tr>`).join('')}</table>` : ''}
      <h2>Recent</h2><table class="vtable">${sales.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 25).map((x) => `<tr><td>${fmt(x.date)}</td><td><small>${esc((x.items || []).map((it) => FD.food(it.food).name + ' ' + it.qty).join(', '))}</small></td><td>₹${x.total}</td><td>${esc(x.pay || '')}</td></tr>`).join('')}</table></div>`;
  }
  function posterScreen() {
    const u = scope(), g = S.list('shopgrade').find((x) => x.shopId === u.shopId), link = FD.upiLink(u.upi, u.shopName);
    crumbs([['Home', '#/'], ['Grade and poster', '']]);
    view.innerHTML = `<div class="card noprint"><h1>🏅 Grade and poster</h1><p class="sub">${g && g.grade ? 'Checked by the health team on ' + fmt(g.inspected) + '.' : 'Not checked yet: ask your volunteer for a hygiene check.'}</p>
      ${g && g.problems && g.problems.length ? `<p class="sub"><b>To reach grade A, fix:</b> ${esc(g.problems.join('; '))}. Then ask for a re-check.</p>` : ''}<div class="row"><button class="btn" onclick="window.print()" type="button">🖨 Print the poster</button></div></div>
      <div class="card poster"><h1>${esc(u.shopName || 'Our shop')}</h1>${g && g.grade ? `<p class="grade g${g.grade}">Hygiene grade ${g.grade}</p><p>${esc(g.label)} · ${fmt(g.inspected)}</p>` : ''}
      <p><b>Order from us on CareGrid</b> · ask your health volunteer for a family card</p>${link ? `<div class="qr">${qrSvg(link)}</div><p>Pay by UPI: ${esc(u.upi)}</p>` : ''}</div>`;
  }
  function shopInfoScreen() {
    const u = scope(), id = 'si_' + u.shopId, s = S.get('shopinfo', id) || {name: u.shopName, kind: u.shopKind || 'grocery', upi: u.upi};
    let pt = C.hasPoint(s) ? {lat: s.lat, lon: s.lon} : null;
    crumbs([['Home', '#/'], ['Shop details', '']]);
    view.innerHTML = `<div class="card"><h1>⚙ Shop details</h1><p class="sub">Families see these.</p>
      <div class="field"><label for="siname">Shop name</label><input id="siname" value="${esc(s.name || '')}"></div>
      <div class="row"><div class="field grow"><label for="sihours">Open hours</label><input id="sihours" value="${esc(s.hours || '')}"></div><div class="field grow"><label for="siphone">Phone for orders</label><input id="siphone" type="tel" value="${esc(s.phone || u.phone || '')}"></div></div>
      <div class="row"><label class="opt"><input type="checkbox" id="sidel" ${s.delivers ? 'checked' : ''}> We deliver</label><div class="field grow"><label for="sirad">Up to (metres)</label><input id="sirad" type="number" value="${esc(s.radiusM || 1000)}"></div></div>
      <div class="row"><div class="field grow"><label for="siupi">UPI ID</label><input id="siupi" value="${esc(s.upi || u.upi || '')}"></div><div class="field grow"><label for="siland">Landmark</label><input id="siland" value="${esc(s.landmark || '')}"></div></div>
      <div class="row"><button class="btn small ghost" id="sigps" type="button">📍 Update location (stand at the shop)</button><span class="sub" id="sigpst">${pt ? 'Location saved' : 'No location yet'}</span></div>
      <label class="opt"><input type="checkbox" id="siact" ${s.active === false ? '' : 'checked'}> Taking orders now</label>
      <div class="row"><button class="btn" id="sisave" type="button">Save</button></div></div>`;
    $('#sigps').addEventListener('click', async () => { pt = await hereNow(); $('#sigpst').textContent = pt ? 'Saved (±' + pt.acc + ' m)' : 'Location not available'; });
    $('#sisave').addEventListener('click', async () => {
      const upi = $('#siupi').value.trim();
      if (upi && !FD.UPI_RE.test(upi)) return toast('The UPI ID should look like name@bank.');
      await S.save('shopinfo', Object.assign({id, shopId: u.shopId, kind: s.kind, name: $('#siname').value.trim(), hours: $('#sihours').value.trim(), phone: $('#siphone').value.trim(), delivers: $('#sidel').checked, radiusM: +$('#sirad').value || null, upi, landmark: $('#siland').value.trim(), active: $('#siact').checked}, pt ? {lat: pt.lat, lon: pt.lon} : {}));
      Object.assign(u, {shopName: $('#siname').value.trim(), upi}); saveSettings(); doSync(false); toast('Saved.'); go('#/');
    });
  }

  /* ---------- department phone (municipal / panchayat, veterinary, water supply) ---------- */
  function agencyHome() {
    const u = scope(), A = CM.AGENCIES[u.agency];
    if (!A) { view.innerHTML = `${joinCard()}<div class="card"><h1>🏛 Department</h1><p class="sub">Connect this phone to see the problems the health team sends to your department.</p>${u.join ? '' : '<a class="btn" href="#/join">Connect</a>'}</div>`; return; }
    const qs = CM.agencyQueue(S.list('reports'), u.agency, C.today());
    const open = qs.filter((x) => x.report.status !== 'done'), od = open.filter((x) => x.overdue).length;
    const fixed = qs.filter((x) => x.report.status === 'done' && (x.report.doneOn || '') >= C.addDays(C.today(), -30)).length;
    view.innerHTML = `${joinCard()}<div class="card"><div class="row sb"><h1>${A.icon} ${esc(A.label)}</h1><button class="btn small ghost" id="asy" type="button">Check for new</button></div>
      <div class="stats"><div class="stat"><b>${open.length}</b><span>to do</span></div><div class="stat${od ? ' warn' : ''}"><b>${od}</b><span>overdue</span></div><div class="stat"><b>${fixed}</b><span>fixed in 30 days</span></div></div>
      <p class="sub">Problems reported by families, checked by the health team. Fix, then mark fixed with a photo; the volunteer confirms.</p>
      <div class="list">${qs.slice(0, 60).map((x) => { const r = x.report, T = Q.PLACE_TYPES[r.placeType]; return `<div class="item"><span class="ic">${x.kind.icon}</span><span class="grow"><b>${esc(x.kind.label)}${r.name ? ' · ' + esc(r.name) : ''}</b>
        <small>${esc(r.landmark || '')}${T ? ' · ' + esc(T.label) : ''} · reported ${fmt(r.reportedOn)} · ${x.open} days${x.overdue ? ' <span class="pill red">overdue</span>' : ''}</small>
        <small>${esc([(r.checks || []).join('; '), r.note, r.checkedNote && 'health team: ' + r.checkedNote].filter(Boolean).join(' · '))}</small>${thumb(r.photo)}${r.action && r.action.photo ? thumb(r.action.photo) : ''}</span>
        <span class="end">${statusPill(r.status)}<br>${geoLink(r)}${r.status === 'accepted' ? ` <button class="btn small ghost" data-start="${r.id}">Work started</button>` : ''}${r.status !== 'done' ? ` <a class="btn small" href="#/fix/${r.id}">Mark fixed</a>` : ''}</span></div>`; }).join('') || '<p class="empty">Nothing for your department now.</p>'}</div></div>`;
    $('#asy').addEventListener('click', async () => { await doSync(true); route(); });
    $$('[data-start]').forEach((b) => b.addEventListener('click', async () => { await S.save('reports', {id: b.dataset.start, status: 'in_progress', action: {note: 'Work started', on: C.today(), by: u.name || ''}}); doSync(false); route(); }));
  }
  function fixScreen(id) {
    const u = scope(), r = S.get('reports', id);
    if (!r) return notFound();
    const K = CM.REPORT_KINDS[r.kind] || CM.REPORT_KINDS.other;
    let photo = null;
    crumbs([['Home', '#/'], ['Mark fixed', '']]);
    view.innerHTML = `<div class="card"><h1>${K.icon} Mark fixed: ${esc(K.label)}</h1><p class="sub">${esc(r.landmark || '')} · reported ${fmt(r.reportedOn)}</p>${thumb(r.photo)}
      ${photoField('fxph', 'Photo after the work (no faces)')}<div class="field"><label for="fxnote">What was done</label><input id="fxnote" placeholder="e.g. drain cleared, 3 tyres removed, garbage lifted"></div>
      <div class="row"><button class="btn" id="fxsave" type="button">Save as fixed</button></div></div>`;
    bindPhoto('fxph', (p) => { photo = p; });
    $('#fxsave').addEventListener('click', async () => {
      if (!photo) return toast('Add a photo after the work: the volunteer confirms from it.');
      await S.save('reports', {id, status: 'done', doneOn: C.today(), action: {note: $('#fxnote').value.trim(), photo, on: C.today(), by: u.name || ''}}); doSync(false); toast('Saved. The volunteer will confirm.'); go('#/');
    });
  }

  /* ---------- team inbox: volunteers check what families, shops and departments sent ---------- */
  function inboxCount() { return CM.inbox({reports: S.list('reports'), requests: S.list('requests'), joins: S.list('joins')}).total + consultTodo().length + S.list('rewards').filter((x) => x.status === 'asked' && !x.deleted).length; }
  function inboxScreen() {
    crumbs([['Home', '#/'], ['Inbox', '']]);
    const ib = CM.inbox({reports: S.list('reports'), requests: S.list('requests'), joins: S.list('joins')});
    const fam = (fid) => { const f = S.get('families', fid); return f ? `<a href="#/house/${f.houseId}">family of ${esc(f.head)}</a>` : 'family card …' + esc(String(fid || '').slice(-6)); };
    const joinRow = (j) => {
      if (j.mode === 'family') {
        const f = S.get('families', j.familyId), ph = String(j.phone).replace(/\D/g, '').slice(-10);
        const match = f && S.list('people', {familyId: f.id}).some((p) => String(p.phone || '').replace(/\D/g, '').slice(-10) === ph);
        return `<div class="item"><span class="ic">🏠</span><span class="grow"><b>${esc(j.name)} · ${esc(j.phone)}</b><small>${f ? 'Card of ' + fam(f.id) : '<b>Card not found on this phone</b>'} · ${match ? '<span class="pill ok">phone matches a member</span>' : '<span class="pill warn">phone not on the family record: call to confirm</span>'}</small></span>
          <span class="end">${f ? `<button class="btn small" data-jok="${j.id}">Approve</button>` : ''} <button class="btn small ghost" data-jno="${j.id}">Reject</button></span></div>`;
      }
      if (j.mode === 'shop') {
        const s = j.shop || {}, near = C.hasPoint(s) ? LK.nearbyPlaces(s, S.list('places'), {types: [s.kind], limit: 3}).filter((x) => x.d != null && x.d < 60) : [];
        return `<div class="item"><span class="ic">${(FD.SHOPS[s.kind] || {}).icon || '🏪'}</span><span class="grow"><b>${esc(s.name)} · ${esc(j.name)} · ${esc(j.phone)}</b><small>${esc([(FD.SHOPS[s.kind] || {}).label, s.landmark, s.hours, s.delivers && 'delivers', s.upi, s.fssai && 'FSSAI ' + s.fssai].filter(Boolean).join(' · '))}</small>${thumb(s.photo)}
          ${near.length ? `<small>Already mapped nearby: ${near.map((x) => `<button class="btn small ghost" data-jsame="${j.id}" data-place="${x.place.id}">Same as ${esc(x.place.name)} (${x.d} m)</button>`).join(' ')}</small>` : ''}</span>
          <span class="end"><button class="btn small" data-jshop="${j.id}">Approve and check the shop</button> <button class="btn small ghost" data-jno="${j.id}">Reject</button></span></div>`;
      }
      if (j.mode === 'clinic') {
        const fs2 = S.list('facilities').filter((f) => !f.deleted), guess = fs2.find((f) => String(f.name).toLowerCase().includes(String(j.facilityName || '').toLowerCase().split(' ')[0]));
        return `<div class="item"><span class="ic">🩺</span><span class="grow"><b>${esc(j.name)} · ${esc(j.post || '')} · ${esc(j.phone)}</b><small>Says: ${esc(j.facilityName || '')}${j.regNo ? ' · Reg. ' + esc(j.regNo) : ''}${j.note ? ' · “' + esc(j.note) + '”' : ''}</small><small>Call the facility to confirm before approving.</small>
          <select data-jfac="${j.id}">${fs2.map((f) => `<option value="${f.id}" ${guess && guess.id === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></span>
          <span class="end"><button class="btn small" data-jclin="${j.id}">Approve for this facility</button> <button class="btn small ghost" data-jno="${j.id}">Reject</button></span></div>`;
      }
      return `<div class="item"><span class="ic">🏛</span><span class="grow"><b>${esc(j.name)} · ${esc(j.phone)}</b><small>${esc((CM.AGENCIES[j.agency] || {}).label || '')} · ${esc(j.post || '')}</small></span><span class="end"><button class="btn small" data-jok="${j.id}">Approve</button> <button class="btn small ghost" data-jno="${j.id}">Reject</button></span></div>`;
    };
    const repRow = (r) => {
      const K = CM.REPORT_KINDS[r.kind] || CM.REPORT_KINDS.other, T = Q.PLACE_TYPES[r.placeType];
      const near = T && C.hasPoint(r) ? LK.nearbyPlaces(r, S.list('places'), {types: [r.placeType], limit: 2}).filter((x) => x.d != null && x.d < 50) : [];
      return `<div class="item"><span class="ic">${K.icon}</span><span class="grow"><b>${esc(r.change ? r.change + (r.who ? ': ' + r.who : '') : K.label)}${T && r.kind === 'new_place' ? ' · ' + esc(T.label) : ''}${r.name ? ' · ' + esc(r.name) : ''}</b>
        <small>${fmt(r.reportedOn)} · ${['drone', 'walk'].includes(r.source) ? (r.source === 'drone' ? '🛸 drone' : '🚶 walk-through') + ' photo · AI candidate, check on the ground' : fam(r.familyId)}${r.landmark ? ' · ' + esc(r.landmark) : ''}${C.hasPoint(r) ? '' : ' · no location'}</small>
        <small>${esc([(r.checks || []).join('; '), K.event && r.who && 'who: ' + r.who, K.event && r.when && 'on ' + fmt(r.when), r.event && Object.entries(r.event).map(([k, v]) => (Array.isArray(v) ? v.join(', ') : v)).join('; '), r.note && '“' + r.note + '”'].filter(Boolean).join(' · '))}</small>${r.urgent ? '<small><span class="pill red">visit within a day</span></small>' : ''}
        ${r.ai ? `<small>🤖 AI sees: ${esc((r.ai.seen || []).join(', ') || r.ai.note || '-')}${r.ai.kind && r.ai.kind !== r.kind ? ' (looks like: ' + esc((CM.REPORT_KINDS[r.ai.kind] || {}).label || r.ai.kind) + ')' : ''}</small>` : ''}${thumb(r.photo)}
        ${near.length ? `<small>Already mapped ${near[0].d} m away: ${esc(near[0].place.name || T.label)}</small>` : ''}</span>
        <span class="end">${geoLink(r)} <button class="btn small" data-racc="${r.id}" ${near.length ? `data-place="${near[0].place.id}"` : ''}>${r.kind === 'family_change' ? 'Accept (update at visit)' : 'Accept'}</button> <button class="btn small ghost" data-rno="${r.id}">Reject</button></span></div>`;
    };
    const fixRow = (r) => { const K = CM.REPORT_KINDS[r.kind] || CM.REPORT_KINDS.other; return `<div class="item"><span class="ic">${K.icon}</span><span class="grow"><b>${esc(K.label)} · fixed by ${esc((CM.AGENCIES[r.agency] || {}).label || '')}</b><small>${esc(r.landmark || '')} · ${fmt(r.doneOn)} · ${esc((r.action || {}).note || '')}</small>${thumb(r.photo)}${thumb((r.action || {}).photo)}</span>
      <span class="end"><button class="btn small" data-fok="${r.id}">Confirm fixed</button> <button class="btn small ghost" data-fno="${r.id}">Not fixed</button></span></div>`; };
    const reqRow = (r) => { const K = CM.REQUEST_KINDS[r.kind] || CM.REQUEST_KINDS.other; return `<div class="item"><span class="ic">${K.icon}</span><span class="grow"><b>${esc(K.label)}${r.forWhom ? ' · ' + esc(r.forWhom) : ''}</b><small>${fmt(r.date)} · ${esc(r.urgency || '')} · ${fam(r.familyId)}${r.phone ? ' · 📞 ' + esc(r.phone) : ''}${r.when ? ' · ' + esc(r.when) : ''}</small><small>${esc(r.note || '')}</small></span>
      <span class="end">${r.urgency === 'Today' ? '<span class="pill red">today</span><br>' : ''}${r.status === 'new' ? `<button class="btn small" data-qok="${r.id}">I will do it</button>` : `<span class="pill">${esc(r.takenBy || 'taken')}</span> <button class="btn small" data-qdone="${r.id}">Done</button>`} <button class="btn small ghost" data-qno="${r.id}">Cannot</button></span></div>`; };
    const reqs = ib.requests.sort((a, b) => (a.urgency === 'Today' ? 0 : 1) - (b.urgency === 'Today' ? 0 : 1) || (a.date < b.date ? -1 : 1));
    view.innerHTML = `<div class="card"><div class="row sb"><h1>📥 Inbox</h1><button class="btn small ghost" id="isync" type="button">Sync</button></div><p class="sub">What families, shops and departments sent. Check each before it counts; grocery orders go straight to shops and are not here.</p></div>
      <div class="card"><h2>🙋 Service requests (${reqs.length})</h2><div class="list">${reqs.map(reqRow).join('') || '<p class="sub">None.</p>'}</div></div>
      <div class="card"><h2>📍 Reports to check (${ib.reports.length})</h2><div class="list">${ib.reports.map(repRow).join('') || '<p class="sub">None.</p>'}</div></div>
      <div class="card"><h2>✅ Fixed by departments: confirm (${ib.fixed.length})</h2><div class="list">${ib.fixed.map(fixRow).join('') || '<p class="sub">None.</p>'}</div></div>
      ${(() => { const cs = consultTodo(); return `<div class="card"><h2>🩺 From doctors and ANMs (${cs.length})</h2><div class="list">${cs.map((c) => `<a class="item" href="#/consult/${c.id}"><span class="ic">🩺</span><span class="grow"><b>${esc((c.patient || {}).name || '')} · ${esc(c.facilityName || '')}</b><small>${c.direction === 'facility-to-field' ? 'Please visit: ' + esc((c.followUp || {}).what || c.reason || '') : c.advice ? 'Advice: ' + esc(c.advice.slice(0, 100)) : 'New message'}${c.followUp && c.followUp.date && !c.followUp.done ? ' · follow-up ' + fmt(c.followUp.date) : ''}</small></span><span class="end">${consultPill(c)}</span></a>`).join('') || '<p class="sub">None.</p>'}</div></div>`; })()}
      ${(() => { const gs = S.list('rewards').filter((x) => x.status === 'asked' && !x.deleted); return `<div class="card"><h2>🎁 Gifts to hand over (${gs.length})</h2><div class="list">${gs.map((x) => { const st = x.familyId ? EN.standing(EN.familyEvents(familyData(x.familyId)), 'family', gifts(), []) : EN.standing(EN.shopEvents(shopData(x.shopId)), 'shop', gifts(), []); const ok = st.level.n >= x.level;
        return `<div class="item"><span class="ic">🎁</span><span class="grow"><b>${esc(x.gift || '')}</b><small>Level ${x.level} · ${x.familyId ? fam(x.familyId) : esc(x.name || 'shop')} · asked ${fmt(x.askedOn)}</small><small>${ok ? `<span class="pill ok">checked: ${st.total} points on this phone</span>` : `<span class="pill warn">only ${st.total} points here: sync first, or check</span>`}</small></span><span class="end"><button class="btn small" data-gift="${x.id}">Given</button></span></div>`; }).join('') || '<p class="sub">None.</p>'}</div></div>`; })()}
      <div class="card"><h2>📱 Phones asking to join (${ib.joins.length})</h2><div class="list">${ib.joins.map(joinRow).join('') || '<p class="sub">None.</p>'}</div></div>`;
    $('#isync').addEventListener('click', async () => { await doSync(true); route(); });
    const saved = (m) => { toast(m); doSync(false); route(); };
    $$('[data-jok]').forEach((b) => b.addEventListener('click', async () => { await S.save('joins', {id: b.dataset.jok, status: 'approved', approvedBy: (me() || {}).name || '', approvedOn: C.today()}); saved('Approved: the phone connects at its next check (after you sync).'); }));
    $$('[data-jno]').forEach((b) => b.addEventListener('click', async () => { const r = await ask('Reject', '', [{key: 'reason', label: 'Reason (shown on their phone)', value: 'Could not confirm'}]); if (!r) return; await S.save('joins', {id: b.dataset.jno, status: 'rejected', reason: r.reason}); saved('Rejected.'); }));
    const approveShop = async (j, placeId) => {
      const s = j.shop || {};
      let pl = placeId && S.get('places', placeId);
      if (!pl) {
        const g = nearestGrid(s); if (!g) return toast('Make a grid first.');
        pl = await S.save('places', {gridId: g.id, type: s.kind, name: s.name, lat: s.lat || null, lon: s.lon || null, fields: {upiId: s.upi || ''}, checks: [], status: 'open', fromJoin: j.id});
      }
      await S.save('shopinfo', {id: 'si_' + pl.id, shopId: pl.id, kind: s.kind, name: s.name, owner: s.owner, phone: j.phone, landmark: s.landmark, hours: s.hours, delivers: !!s.delivers, radiusM: 1000, upi: s.upi, lat: s.lat || pl.lat || null, lon: s.lon || pl.lon || null, active: true});
      await S.save('joins', {id: j.id, status: 'approved', shopId: pl.id, approvedBy: (me() || {}).name || '', approvedOn: C.today()});
      doSync(false); toast('Approved. Now check the shop: the grade is shown to families.'); go('#/edit/place/' + pl.id);
    };
    $$('[data-jshop]').forEach((b) => b.addEventListener('click', () => approveShop(S.get('joins', b.dataset.jshop))));
    $$('[data-jclin]').forEach((b) => b.addEventListener('click', async () => { const f = S.get('facilities', $(`[data-jfac="${b.dataset.jclin}"]`).value); if (!f) return toast('Add the facility first (Home → Health facilities).'); await S.save('joins', {id: b.dataset.jclin, status: 'approved', facilityId: f.id, facilityName: f.name, approvedBy: (me() || {}).name || '', approvedOn: C.today()}); saved('Approved for ' + f.name + ': the phone connects after you sync.'); }));
    $$('[data-gift]').forEach((b) => b.addEventListener('click', async () => { await S.save('rewards', {id: b.dataset.gift, status: 'given', givenOn: C.today(), givenBy: (me() || {}).name || ''}); saved('Recorded as given.'); }));
    $$('[data-jsame]').forEach((b) => b.addEventListener('click', () => approveShop(S.get('joins', b.dataset.jsame), b.dataset.place)));
    $$('[data-racc]').forEach((b) => b.addEventListener('click', async () => {
      const r = S.get('reports', b.dataset.racc), K = CM.REPORT_KINDS[r.kind] || CM.REPORT_KINDS.other;
      const x = await ask('Accept this report', b.dataset.place ? '<p class="sub">It will be joined to the place already mapped there.</p>' : '', [{key: 'agency', label: 'Send to', type: 'select', options: Object.entries(CM.AGENCIES).map(([k, a]) => [k, a.label]), value: K.agency}, {key: 'note', label: 'Note for them (optional)'}]);
      if (!x) return;
      let placeId = b.dataset.place || null;
      if (!placeId && r.placeType && Q.PLACE_TYPES[r.placeType] && C.hasPoint(r)) {
        const g = nearestGrid(r);
        if (g) placeId = (await S.save('places', {gridId: g.id, type: r.placeType, name: r.name || r.landmark || (Q.PLACE_TYPES[r.placeType].label + ' (reported)'), lat: r.lat, lon: r.lon, fields: r.fields || {}, checks: r.checks || [], status: 'open', inspected: r.reportedOn, fromReport: r.id})).id;
      }
      await S.save('reports', {id: r.id, status: 'accepted', agency: x.agency, checkedNote: x.note, acceptedOn: C.today(), acceptedBy: settings.staffId, placeId, gridId: placeId ? S.get('places', placeId).gridId : r.gridId || null});
      saved(placeId ? 'Accepted and on the map.' : 'Accepted.');
    }));
    $$('[data-rno]').forEach((b) => b.addEventListener('click', async () => { const x = await ask('Reject the report', '', [{key: 'reason', label: 'Reason (the family sees it)', value: 'Already fixed / could not find it'}]); if (!x) return; await S.save('reports', {id: b.dataset.rno, status: 'rejected', reason: x.reason}); saved('Rejected.'); }));
    $$('[data-fok]').forEach((b) => b.addEventListener('click', async () => {
      const r = S.get('reports', b.dataset.fok);
      await S.save('reports', {id: r.id, status: 'closed', closedOn: C.today()});
      if (r.placeId && S.get('places', r.placeId) && ['breeding', 'waste'].includes(r.placeType)) await S.save('places', {id: r.placeId, status: 'closed', closedOn: C.today(), closeNote: 'Fixed by ' + ((CM.AGENCIES[r.agency] || {}).label || '') + ': ' + ((r.action || {}).note || '')});
      saved('Confirmed. The family sees it as fixed.');
    }));
    $$('[data-fno]').forEach((b) => b.addEventListener('click', async () => { const x = await ask('Not fixed', '', [{key: 'note', label: 'What is still wrong'}]); if (!x) return; await S.save('reports', {id: b.dataset.fno, status: 'accepted', checkedNote: x.note, doneOn: null}); saved('Sent back to the department.'); }));
    $$('[data-qok]').forEach((b) => b.addEventListener('click', async () => { await S.save('requests', {id: b.dataset.qok, status: 'accepted', takenBy: (me() || {}).name || '', takenById: settings.staffId, takenOn: C.today()}); saved('It is yours. The family sees it is being handled.'); }));
    $$('[data-qdone]').forEach((b) => b.addEventListener('click', async () => { const x = await ask('Done', '', [{key: 'reply', label: 'Note for the family (optional)'}]); if (!x) return; await S.save('requests', {id: b.dataset.qdone, status: 'done', reply: x.reply, doneOn: C.today()}); saved('Done.'); }));
    $$('[data-qno]').forEach((b) => b.addEventListener('click', async () => { const x = await ask('Cannot do it', '', [{key: 'reply', label: 'Tell the family why / where to go'}]); if (!x) return; await S.save('requests', {id: b.dataset.qno, status: 'rejected', reply: x.reply}); saved('Saved.'); }));
  }

  /* =====================================================================
     Reminders (Dawai Dost way), points, levels and gifts (engage.js), and consultations between field workers and
     doctors / ANMs / CHOs at the sub-centre, PHC or hospital (community.js).
     ===================================================================== */
  const NOTES = (() => { try { const Cap = window.Capacitor; return Cap && Cap.isNativePlatform && Cap.isNativePlatform() ? ((Cap.Plugins && Cap.Plugins.LocalNotifications) || (Cap.registerPlugin && Cap.registerPlugin('LocalNotifications'))) : null; } catch (e) { return null; } })();
  /** Reminders that belong on this phone. */
  function myReminders() {
    const m = useMode(), u = scope(), on = C.today();
    if (m === 'family') {
      const list = S.list('reminders').filter((r) => r.familyId === u.familyId && !r.deleted);
      if (u.autoStock !== false) list.push({id: 'auto_stock', kind: 'stock', title: 'Stock check before the next big purchase', repeat: 'weekly', weekday: 0, times: ['10:00'], auto: true});
      if (u.autoMeal) list.push({id: 'auto_meal', kind: 'meal', title: 'Photo of today\'s lunch (food only)', repeat: 'daily', times: ['13:30'], auto: true});
      return list;
    }
    if (m === 'team' && settings.staffId) {
      const mine = new Set(S.list('grids').filter((g) => g.staffId === settings.staffId).map((g) => g.id));
      const fu = S.list('consults').filter((c) => c.followUp && c.followUp.date && !c.followUp.done && !c.deleted && (!c.gridId || mine.has(c.gridId)) && c.followUp.date >= C.addDays(on, -30))
        .map((c) => ({id: 'fu_' + c.id, kind: 'appointment', title: 'Doctor\'s follow-up: ' + (c.followUp.what || 'visit'), who: (c.patient || {}).name || '', repeat: 'once', date: c.followUp.date < on ? on : c.followUp.date, times: ['09:00'], link: '#/consult/' + c.id}));
      return fu.concat(S.list('reminders').filter((r) => r.staffId === settings.staffId && !r.deleted));
    }
    return [];
  }
  let remTimer = null;
  const notified = new Set();
  async function scheduleReminders() {
    const list = myReminders();
    if (NOTES) {
      try {
        const perm = await NOTES.checkPermissions();
        if (perm.display !== 'granted' && (await NOTES.requestPermissions()).display !== 'granted') return;
        try { await NOTES.createChannel({id: 'care', name: 'CareGrid reminders', importance: 5, visibility: 1, vibration: true}); } catch (e) { /* older Android */ }
        const pend = await NOTES.getPending();
        if (pend.notifications && pend.notifications.length) await NOTES.cancel({notifications: pend.notifications.map((n) => ({id: n.id}))});
        const ns = EN.notifications(list, new Date()).map((n) => Object.assign(n, {channelId: 'care', schedule: Object.assign({}, n.schedule, n.schedule.at ? {at: new Date(n.schedule.at)} : {}, {allowWhileIdle: true})}));
        if (ns.length) await NOTES.schedule({notifications: ns});
      } catch (e) { console.warn('reminders', e); }
      return;
    }
    // browser: check every minute while the app is open
    if (remTimer) return;
    remTimer = setInterval(() => {
      const now = new Date(), hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'), on = C.today();
      for (const x of EN.today(myReminders(), on)) {
        const key = x.r.id + on + x.time;
        if (x.done || x.time !== hm || notified.has(key)) continue;
        notified.add(key);
        const K = EN.REMINDER_KINDS[x.r.kind] || EN.REMINDER_KINDS.other, title = K.icon + ' ' + (x.r.title || K.label) + (x.r.who ? ' · ' + x.r.who : '');
        toast(title);
        try { if ('Notification' in window && Notification.permission === 'granted') new Notification(title, {body: x.r.note || ''}); } catch (e) { /* ignore */ }
      }
    }, 30e3);
  }
  function remindersTodayCard() {
    const t = EN.today(myReminders(), C.today());
    if (!t.length) return '';
    return `<div class="card"><div class="row sb"><h2>⏰ Today</h2><a class="btn small ghost" href="#/reminders">All reminders</a></div><div class="list">${t.map((x) => { const K = EN.REMINDER_KINDS[x.r.kind] || EN.REMINDER_KINDS.other; return `<div class="item"><span class="ic">${K.icon}</span><span class="grow"><b>${esc(x.time)} · ${esc(x.r.title || K.label)}</b><small>${esc([x.r.who, x.r.food && x.r.food + ' food', x.r.note].filter(Boolean).join(' · '))}</small></span>
      <span class="end">${x.r.link ? `<a class="btn small" href="${x.r.link}">Open</a>` : x.r.auto ? `<a class="btn small ghost" href="${x.r.kind === 'stock' ? '#/pantry/' + esc(scope().familyId) : '#/meal/' + esc(scope().familyId)}">Do it</a>` : `<button class="btn small ${x.done ? '' : 'ghost'}" data-tick="${x.r.id}" data-time="${x.time}">${x.done ? '✓ Done' : x.r.kind === 'medicine' ? 'Taken' : 'Done'}</button>`}</span></div>`; }).join('')}</div></div>`;
  }
  function bindTicks() {
    $$('[data-tick]').forEach((b) => b.addEventListener('click', async () => { const r = S.get('reminders', b.dataset.tick); await S.save('reminders', {id: r.id, log: EN.tick(r, C.today(), b.dataset.time)}); route(); }));
  }
  function remindersScreen() {
    const m = useMode(), u = scope(), fam = m === 'team' && q('family') ? S.get('families', q('family')) : null;
    const fid = m === 'family' ? u.familyId : fam ? fam.id : null;
    crumbs(fam ? [['House', '#/house/' + fam.houseId], ['Reminders for the family of ' + fam.head, '']] : [['Home', '#/'], ['Reminders', '']]);
    const list = (fid ? S.list('reminders').filter((r) => r.familyId === fid) : S.list('reminders').filter((r) => r.staffId === settings.staffId)).filter((r) => !r.deleted);
    const members = fam ? S.list('people', {familyId: fam.id}).filter((p) => F.isActive(p)) : [];
    view.innerHTML = `${m === 'family' || !fam ? remindersTodayCard() : ''}<div class="card"><h1>⏰ Reminders${fam ? ': family of ' + esc(fam.head) : ''}</h1>
      <p class="sub">${m === 'family' ? 'Medicine times, visits, vaccine dates, tests and refills. The phone rings at the time even when the app is closed (allow notifications).' : fam ? 'Reminders you add here appear on the family\'s phone (if they use CareGrid) at the set times.' : 'Your own reminders. Doctors\' follow-ups are added for you automatically.'}</p>
      <div class="list">${list.map((r) => { const K = EN.REMINDER_KINDS[r.kind] || EN.REMINDER_KINDS.other; return `<div class="item"><span class="ic">${K.icon}</span><span class="grow"><b>${esc(r.title || K.label)}${r.who ? ' · ' + esc(r.who) : ''}</b><small>${esc((r.times || []).join(', '))} · ${r.repeat === 'once' ? fmt(r.date) : r.repeat === 'weekly' ? 'every ' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][+r.weekday || 0] : 'every day'}${r.until ? ' until ' + fmt(r.until) : ''}${r.food ? ' · ' + esc(r.food) + ' food' : ''}${r.byName ? ' · set by ' + esc(r.byName) : ''}${r.stopped ? ' · stopped' : ''}</small></span>
        <span class="end"><button class="btn small ghost" data-rstop="${r.id}">${r.stopped ? 'Restart' : 'Stop'}</button></span></div>`; }).join('') || '<p class="sub">None yet.</p>'}</div>
      ${m === 'family' ? `<div class="row"><label class="opt"><input type="checkbox" id="astock" ${u.autoStock !== false ? 'checked' : ''}> Weekly stock-check reminder (Sunday 10 am)</label><label class="opt"><input type="checkbox" id="ameal" ${u.autoMeal ? 'checked' : ''}> Daily meal-photo reminder (1:30 pm)</label></div>` : ''}</div>
      <div class="card"><h2>+ New reminder</h2>
      <div class="row"><div class="field grow"><label for="rkind">What</label><select id="rkind">${Object.entries(EN.REMINDER_KINDS).filter(([k]) => !['stock', 'meal'].includes(k)).map(([k, x]) => `<option value="${k}">${x.icon} ${esc(x.label)}</option>`).join('')}</select></div>
        <div class="field grow"><label for="rwho">For whom</label>${members.length ? `<select id="rwho">${members.map((p) => `<option>${esc(p.name)}</option>`).join('')}</select>` : `<input id="rwho" value="${esc(u.name || '')}">`}</div></div>
      <div class="field"><label for="rtitle">Medicine name / what for (e.g. BP tablet, Iron tablet, ANC check-up)</label><input id="rtitle"></div>
      <div class="row"><label class="opt"><input type="checkbox" class="rslot" value="morning" checked> Morning (8:00)</label><label class="opt"><input type="checkbox" class="rslot" value="afternoon"> Afternoon (1:30)</label><label class="opt"><input type="checkbox" class="rslot" value="night"> Night (8:30)</label><div class="field"><label for="rtime">or at</label><input id="rtime" type="time"></div></div>
      <div class="row"><div class="field grow"><label for="rrep">Repeat</label><select id="rrep"><option value="daily">Every day</option><option value="weekly">Every week</option><option value="once">Once, on a date</option></select></div>
        <div class="field grow"><label for="rdate">Date (once) / from</label><input id="rdate" type="date" value="${C.today()}"></div><div class="field grow"><label for="runtil">Until (optional)</label><input id="runtil" type="date"></div>
        <div class="field grow" id="rfoodbox"><label for="rfood">Food</label><select id="rfood"><option value="">-</option><option value="after">After food</option><option value="before">Before food</option></select></div></div>
      <div class="field"><label for="rnote">Note</label><input id="rnote"></div><div class="row"><button class="btn" id="radd" type="button">Save reminder</button></div></div>`;
    bindTicks();
    if ($('#astock')) $('#astock').addEventListener('change', () => { u.autoStock = $('#astock').checked; saveSettings(); scheduleReminders(); });
    if ($('#ameal')) $('#ameal').addEventListener('change', () => { u.autoMeal = $('#ameal').checked; saveSettings(); scheduleReminders(); });
    $$('[data-rstop]').forEach((b) => b.addEventListener('click', async () => { const r = S.get('reminders', b.dataset.rstop); await S.save('reminders', {id: r.id, stopped: !r.stopped}); scheduleReminders(); route(); }));
    $('#radd').addEventListener('click', async () => {
      const times = $$('.rslot').filter((x) => x.checked).map((x) => EN.SLOTS[x.value]).concat($('#rtime').value ? [$('#rtime').value] : []);
      if (!times.length) return toast('Choose a time.');
      const kind = $('#rkind').value, rep = $('#rrep').value;
      if (!$('#rtitle').value.trim() && kind === 'medicine') return toast('Write the medicine name or what it is for.');
      await S.save('reminders', {familyId: fid, staffId: fid ? null : settings.staffId, kind, who: $('#rwho').value.trim(), title: $('#rtitle').value.trim(), times: [...new Set(times)].sort(), repeat: rep, date: rep === 'once' ? $('#rdate').value : null,
        start: rep !== 'once' ? $('#rdate').value : null, weekday: rep === 'weekly' ? new Date($('#rdate').value).getDay() : null, until: $('#runtil').value || null, food: kind === 'medicine' ? $('#rfood').value : '', note: $('#rnote').value.trim(),
        byName: m === 'team' ? (me() || {}).name || '' : m === 'clinic' ? scope().name || '' : '', log: {}});
      toast('Reminder saved.'); scheduleReminders(); if (m !== 'team') doSync(false); route();
    });
  }

  /* ---------- points, levels and gifts ---------- */
  const gifts = () => ((S.get('config', 'gifts') || {}).list) || {};
  function familyData(fid) {
    const by = (col) => S.list(col).filter((x) => x.familyId === fid);
    return {reports: by('reports'), meals: by('meals'), pantry: by('pantry'), purchases: by('purchases'), reminders: by('reminders')};
  }
  function shopData(sid) {
    const cat = S.get('catalog', 'cat_' + sid), g = S.list('shopgrade').filter((x) => x.shopId === sid);
    return {shopId: sid, purchases: S.list('purchases').filter((x) => x.shopId === sid), orders: S.list('orders').filter((o) => o.shopId === sid), catalogUpdates: cat && cat.updatedOn ? [cat.updatedOn] : [], grades: g};
  }
  function staffData() { const all = (c) => S.list(c); return {houses: all('houses'), visits: all('visits'), responses: all('responses'), reports: all('reports'), requests: all('requests'), consults: all('consults')}; }
  function standingCard(st, link) {
    return `<div class="card"><div class="row sb"><h2>${st.level.icon} ${esc(st.level.name)}</h2>${link ? `<a class="btn small ghost" href="${link}">Points and gifts</a>` : ''}</div>
      <p><b>${st.total} points</b> · ${st.week} this week</p><div class="bar" role="progressbar" aria-valuenow="${st.pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${st.pct}%"></span></div>
      <p class="sub">${st.next ? `${st.toNext} more points to ${st.next.icon} ${esc(st.next.name)}` : 'Top level reached. Thank you!'}</p></div>`;
  }
  function pointsScreen() {
    const m = useMode(), u = scope();
    crumbs([['Home', '#/'], ['Points and gifts', '']]);
    if (m === 'team') return teamPointsScreen();
    const who = m === 'shop' ? 'shop' : 'family';
    const ev = who === 'shop' ? EN.shopEvents(shopData(u.shopId)) : EN.familyEvents(familyData(u.familyId));
    const claims = S.list('rewards').filter((r) => (who === 'shop' ? r.shopId === u.shopId : r.familyId === u.familyId));
    const st = EN.standing(ev, who, gifts(), claims);
    const how = who === 'shop' ? [['Each sale recorded (up to 20 a day)', 1], ['Each order delivered', 3], ['Price list kept up to date (weekly)', 5], ['Hygiene grade A / B', '50 / 20']]
      : Object.entries(EN.REPORT_POINTS).map(([k, p]) => [(CM.REPORT_KINDS[k] || {}).label + ' (once checked)', p]).concat([['Problem confirmed fixed', '+' + EN.FIXED_BONUS], ['Meal photo (1 a day)', 3], ['Stock check (1 a week)', 5], ['Food record (2 a day)', '1-2'], ['Medicines ticked as taken (a day)', 1]]);
    view.innerHTML = `${standingCard(st)}
      <div class="card"><h2>🎁 Gifts</h2><p class="sub">A gift at every level, from your health team (useful health items, never money). Ask for it here; your volunteer brings it.</p>
        <div class="list">${EN.LEVELS.filter((l) => l.n >= 2).map((l) => { const g = st.gifts.find((x) => x.level === l.n), gift = (Object.assign({}, EN.GIFTS[who], gifts()[who] || {}))[l.n];
          return `<div class="item"><span class="ic">${l.icon}</span><span class="grow"><b>Level ${l.n}: ${esc(l.name)} (${l.min} points)</b><small>${esc(gift || '')}</small></span>
          <span class="end">${!g ? '<span class="pill">locked</span>' : g.claim ? (g.claim.status === 'given' ? `<span class="pill ok">received ${fmt(g.claim.givenOn)}</span>` : '<span class="pill warn">asked</span>') : `<button class="btn small" data-claim="${l.n}" data-gift="${esc(gift)}">Ask for it</button>`}</span></div>`; }).join('')}</div></div>
      <div class="card"><h2>How to earn points</h2><p class="sub">Points count only after your volunteer checks what you sent. False reports earn nothing.</p><table class="vtable">${how.map(([a, b]) => `<tr><td>${esc(a)}</td><td><b>${esc(b)}</b></td></tr>`).join('')}</table></div>
      <div class="card"><h2>Recent points</h2><table class="vtable">${ev.slice(0, 25).map((e) => `<tr><td>${fmt(e.date)}</td><td>${esc(e.what)}</td><td>+${e.pts}</td></tr>`).join('') || '<tr><td class="sub">None yet: send a report or log a meal.</td></tr>'}</table></div>`;
    $$('[data-claim]').forEach((b) => b.addEventListener('click', async () => {
      await S.save('rewards', Object.assign({level: +b.dataset.claim, gift: b.dataset.gift, points: st.total, status: 'asked', askedOn: C.today()}, who === 'shop' ? {shopId: u.shopId, name: u.shopName} : {familyId: u.familyId, name: u.name || ''}));
      toast('Asked. Your volunteer will bring it.'); doSync(false); route();
    }));
  }
  function teamPointsScreen() {
    const d = staffData(), staff = S.list('staff').map((s) => ({s, st: EN.standing(EN.staffEvents(d, s.id), 'staff', gifts(), [])})).sort((a, b) => b.st.total - a.st.total);
    const fams = S.list('families').map((f) => ({f, st: EN.standing(EN.familyEvents(familyData(f.id)), 'family', gifts(), [])})).filter((x) => x.st.total > 0).sort((a, b) => b.st.total - a.st.total).slice(0, 15);
    const mine = staff.find((x) => x.s.id === settings.staffId);
    view.innerHTML = `${mine ? standingCard(mine.st) : ''}
      <div class="card"><h2>🏅 Staff and volunteers</h2><p class="sub">Houses listed 5, visits 2, forms 3, reports checked 2, requests and doctors' follow-ups done 5.</p><table class="vtable">${staff.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.s.name)}</td><td>${x.st.level.icon} ${esc(x.st.level.name)}</td><td><b>${x.st.total}</b></td><td>${x.st.week} this week</td></tr>`).join('')}</table></div>
      <div class="card"><h2>🏠 Most active families</h2><p class="sub">Only the team sees this list.</p><table class="vtable">${fams.map((x, i) => `<tr><td>${i + 1}</td><td><a href="#/house/${x.f.houseId}">Family of ${esc(x.f.head)}</a></td><td>${x.st.level.icon} ${esc(x.st.level.name)}</td><td><b>${x.st.total}</b></td></tr>`).join('') || '<tr><td class="sub">None yet.</td></tr>'}</table></div>
      <div class="card"><h2>🎁 Gift list</h2><p class="sub">What each level earns. Change it to what you can give (Panchayat, NHM IEC or CSR funds); keep to useful health items, never cash.</p>
        ${['family', 'shop', 'staff'].map((w) => `<h3>${w === 'family' ? 'Families' : w === 'shop' ? 'Shops' : 'Staff and volunteers'}</h3>${EN.LEVELS.filter((l) => l.n >= 2).map((l) => `<div class="field"><label for="g_${w}_${l.n}">${l.icon} Level ${l.n} (${l.min} points)</label><input id="g_${w}_${l.n}" value="${esc((Object.assign({}, EN.GIFTS[w], gifts()[w] || {}))[l.n] || '')}"></div>`).join('')}`).join('')}
        <div class="row"><button class="btn" id="gsave" type="button">Save gift list</button></div></div>`;
    $('#gsave').addEventListener('click', async () => {
      const list = {};
      for (const w of ['family', 'shop', 'staff']) { list[w] = {}; for (const l of EN.LEVELS.filter((x) => x.n >= 2)) list[w][l.n] = $(`#g_${w}_${l.n}`).value.trim(); }
      await S.save('config', {id: 'gifts', list}); toast('Gift list saved; phones see it after sync.');
    });
  }

  /* ---------- consultations ---------- */
  const seenMap = () => { try { return JSON.parse(localStorage.getItem('cg-seen') || '{}'); } catch (e) { return {}; } };
  function markSeen(id) { const m = seenMap(); m[id] = new Date().toISOString(); localStorage.setItem('cg-seen', JSON.stringify(m)); }
  /** Something new for this side? side: 'field' or 'clinic'. */
  function consultUnread(c, side) {
    const seen = seenMap()[c.id] || '';
    const other = side === 'field' ? 'clinic' : 'field';
    if (S.list('messages').some((x) => x.consultId === c.id && x.from === other && x.at > seen)) return true;
    if (side === 'field') return (c.repliedAt && c.repliedAt > seen) || (c.direction === 'facility-to-field' && !seen);
    return c.direction !== 'facility-to-field' && !seen;
  }
  /** Consultations the field team should look at: replies, the facility's requests, follow-ups due within 3 days. */
  function consultTodo() {
    const soon = C.addDays(C.today(), 3);
    return S.list('consults').filter((c) => !c.deleted && c.status !== 'closed' && (consultUnread(c, 'field') || (c.followUp && c.followUp.date && !c.followUp.done && c.followUp.date <= soon)));
  }
  const consultPill = (c) => ({waiting: '<span class="pill warn">waiting for the doctor</span>', seen: '<span class="pill">seen</span>', advised: '<span class="pill ok">advice given</span>', followup: '<span class="pill warn">follow-up due ' + fmt((c.followUp || {}).date) + '</span>', closed: '<span class="pill ok">closed</span>'})[CM.consultState(c)];
  function consultsCard(p) {
    const cs = S.list('consults').filter((c) => c.personId === p.id && !c.deleted).sort((a, b) => ((a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1));
    return `<div class="card"><div class="row sb"><h2>🩺 Doctor / ANM consultations</h2><div class="row"><a class="btn small" href="#/consult/new?person=${p.id}">Ask a doctor / refer</a>${p.familyId ? `<a class="btn small ghost" href="#/reminders?family=${p.familyId}">⏰ Remind the family</a>` : ''}</div></div>
      ${cs.length ? `<div class="list">${cs.map((c) => `<a class="item" href="#/consult/${c.id}"><span class="ic">🩺</span><span class="grow"><b>${esc(c.facilityName || '')} · ${esc(c.to || '')}</b><small>${fmt((c.sentOn || c.updatedAt || '').slice(0, 10))} · ${esc((c.question || '').slice(0, 90))}</small>${c.advice ? `<small>Advice: ${esc(c.advice.slice(0, 120))}</small>` : ''}</span><span class="end">${consultPill(c)}</span></a>`).join('')}</div>` : '<p class="sub">Ask the PHC / sub-centre doctor or ANM about this person; the advice and any follow-up come back here and to your reminders.</p>'}</div>`;
  }
  function facilitiesFor(pt) {
    return S.list('facilities').filter((f) => !f.deleted && !['pharmacy', 'lab', 'village'].includes(f.level)).map((f) => ({f, d: C.hasPoint(pt) && C.hasPoint(f) ? C.distance(pt, f) : null, rank: C.levelOf(f.level).rank}))
      .sort((a, b) => (a.rank === 2 ? -1 : 0) - (b.rank === 2 ? -1 : 0) || (a.d ?? 1e9) - (b.d ?? 1e9));
  }
  function consultNewScreen() {
    const p = S.get('people', q('person'));
    if (!p) return notFound();
    const h = p.houseId && S.get('houses', p.houseId), g = S.get('grids', p.gridId), fs = facilitiesFor(h || (g && g.centre));
    crumbs([[p.name, '#/person/' + p.id], ['Ask a doctor / refer', '']]);
    let photo = null;
    const meds = SK.personHistory(moves(), p.id).slice(0, 5).map((m) => SK.item(m.itemId).name);
    if (!fs.length) { view.innerHTML = '<div class="card"><p class="sub">Add the sub-centre, PHC or hospital first (Home → Health facilities).</p><a class="btn" href="#/facilities">Health facilities</a></div>'; return; }
    view.innerHTML = `<div class="card"><h1>🩺 Ask a doctor / refer: ${esc(p.name)}</h1><p class="sub">${esc(sexAge(p))} · ${esc(p.hdssId || '')}. The facility sees a short summary of this person (name, age, HDSS ID, village, phone, long-term illnesses, medicines given) with your question, never the whole record.</p>
      <div class="row"><div class="field grow"><label for="cfac">Facility</label><select id="cfac">${fs.map((x) => `<option value="${x.f.id}">${esc(x.f.name)} (${esc(C.levelOf(x.f.level).label.split(' (')[0])}${x.d != null ? ', ' + esc(C.distanceText(x.d)) : ''})</option>`).join('')}</select></div>
        <div class="field grow"><label for="cto">To</label><select id="cto">${CM.CONSULT_TO.map((x) => `<option>${esc(x)}</option>`).join('')}</select></div><div class="field grow"><label for="curg">How urgent</label><select id="curg">${CM.CONSULT_URGENCY.map((x, i) => `<option ${i === 2 ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div></div>
      <p class="alert high" id="cemerg" hidden>Emergency: call 108 and send the patient now. This message only helps the facility get ready.</p>
      <div class="field"><label for="cq">Your question</label><textarea id="cq" rows="3" placeholder="e.g. BP 170/104 twice this week on amlodipine 5 mg. Increase dose or send to PHC?"></textarea></div>
      <div class="field"><label for="cfind">What you found (BP, sugar, temperature, weight, MUAC, Hb, symptoms, since when)</label><textarea id="cfind" rows="3"></textarea></div>
      ${photoField('cph', 'Photo (wound, rash, report or prescription; no face unless needed and agreed)')}
      <label class="opt"><input type="checkbox" id="ccons"> The person (or parent) agrees to share this with the facility</label>
      <div class="row"><button class="btn" id="csend" type="button">Send</button></div></div>`;
    bindPhoto('cph', (x) => { photo = x; });
    $('#curg').addEventListener('change', () => { $('#cemerg').hidden = !/^Emergency/.test($('#curg').value); });
    $('#csend').addEventListener('click', async () => {
      if (!$('#ccons').checked) return toast('Ask the person first, and tick that they agree.');
      if (!$('#cq').value.trim()) return toast('Write your question.');
      const f = S.get('facilities', $('#cfac').value);
      const c = await S.save('consults', {personId: p.id, familyId: p.familyId || null, houseId: p.houseId || null, gridId: p.gridId, facilityId: f.id, facilityName: f.name, to: $('#cto').value, urgency: $('#curg').value,
        question: $('#cq').value.trim(), findings: $('#cfind').value.trim(), photo, consent: true, direction: 'field-to-facility', status: 'sent', fromStaff: settings.staffId, fromName: (me() || {}).name || '', sentOn: C.today(),
        patient: CM.snapshot(p, {sexAge: sexAge(p), village: g ? g.village || g.name : '', pregnant: SV.isPregnant(p), medicines: meds})});
      toast('Sent to ' + f.name + '. The reply comes to your inbox.'); doSync(false); go('#/consult/' + c.id);
    });
  }
  function consultScreen(id) {
    const c = S.get('consults', id), m = useMode();
    if (!c) return notFound();
    const pt = c.patient || {};
    crumbs(m === 'clinic' ? [['Patients', '#/'], [pt.name || 'Patient', '']] : [[pt.name || 'Person', c.personId ? '#/person/' + c.personId : ''], ['Consultation', '']]);
    const msgs = S.list('messages').filter((x) => x.consultId === id).sort((a, b) => (a.at < b.at ? -1 : 1));
    const fu = c.followUp || {};
    const clinic = m === 'clinic';
    view.innerHTML = `<div class="card"><div class="row sb"><h1>🩺 ${esc(pt.name || '')}</h1>${consultPill(c)}</div>
      <p class="sub">${esc([pt.sexAge, pt.hdssId, pt.village, pt.phone && '📞 ' + pt.phone].filter(Boolean).join(' · '))}${pt.pregnant ? ' · pregnant' + (pt.lmp ? ' (LMP ' + fmt(pt.lmp) + ')' : '') : ''}</p>
      ${(pt.conditions || []).length ? `<p class="sub">Long-term: ${esc(pt.conditions.join(', '))}</p>` : ''}${(pt.medicines || []).length ? `<p class="sub">Given recently: ${esc(pt.medicines.join(', '))}</p>` : ''}
      <p class="sub">${c.direction === 'facility-to-field' ? 'From ' + esc(c.facilityName || '') + ' to the field team' : 'From ' + esc(c.fromName || 'field worker') + ' to ' + esc(c.to || '') + ' at ' + esc(c.facilityName || '')} · ${fmt(c.sentOn)} · <b>${esc(c.urgency || '')}</b></p>
      ${c.question ? `<h2>Question</h2><p>${esc(c.question)}</p>` : ''}${c.findings ? `<h2>Findings</h2><p>${esc(c.findings)}</p>` : ''}${thumb(c.photo)}</div>
      ${c.advice || c.action ? `<div class="card"><h2>Advice from ${esc(c.doctor || c.seenBy || 'the facility')}${c.regNo ? ' (Reg. ' + esc(c.regNo) + ')' : ''}</h2><p>${esc(c.advice || '')}</p>
        ${c.action ? `<p><b>${esc(CM.CONSULT_ACTIONS[c.action] || c.action)}</b>${c.comeOn ? ' on ' + fmt(c.comeOn) : ''}${c.referTo ? ' → ' + esc(c.referTo) : ''}</p>` : ''}${c.rx ? `<p class="sub"><b>Medicines advised:</b> ${esc(c.rx)}</p>` : ''}<p class="sub">${fmt(c.seenOn)}</p></div>` : ''}
      ${fu.date ? `<div class="card"><h2>Follow-up for the field team</h2><p><b>${fmt(fu.date)}</b>: ${esc(fu.what || '')}</p>${fu.done ? `<p class="pill ok">Done ${fmt(fu.doneOn)}: ${esc(fu.result || '')}</p>` : clinic ? '<p class="sub">The field worker reports back here.</p>' : `<div class="field"><label for="furesult">Result (e.g. BP 138/88, taking tablets)</label><input id="furesult"></div><button class="btn" id="fudone" type="button">Follow-up done</button>`}</div>` : ''}
      ${clinic && c.status !== 'closed' ? `<div class="card"><h2>Your reply</h2><p class="sub">Telemedicine Practice Guidelines 2020: you advise the health worker who is with the patient. Medicines advised carry your name and registration number. For emergencies, refer.</p>
        <div class="field"><label for="radv">Advice</label><textarea id="radv" rows="3">${esc(c.advice || '')}</textarea></div>
        <div class="row"><div class="field grow"><label for="ract">Action</label><select id="ract">${Object.entries(CM.CONSULT_ACTIONS).map(([k, v]) => `<option value="${k}" ${c.action === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div><div class="field grow"><label for="rcome">Date (come / visit)</label><input id="rcome" type="date" value="${esc(c.comeOn || '')}"></div><div class="field grow"><label for="rref">Refer to</label><input id="rref" value="${esc(c.referTo || '')}"></div></div>
        <div class="field"><label for="rrx">Medicines advised (name, dose, how long)</label><input id="rrx" value="${esc(c.rx || '')}"></div>
        <div class="row"><div class="field grow"><label for="rfud">Ask the field team to check on</label><input id="rfud" type="date" value="${esc(fu.date || '')}"></div><div class="field grow"><label for="rfuw">What to check</label><input id="rfuw" value="${esc(fu.what || '')}" placeholder="e.g. BP after 2 weeks of the new dose"></div></div>
        <div class="row"><button class="btn" id="rsend" type="button">Send reply</button></div></div>` : ''}
      <div class="card"><h2>Messages</h2><div class="list">${msgs.map((x) => `<div class="item"><span class="ic">${x.from === 'clinic' ? '🩺' : '🧑‍⚕️'}</span><span class="grow"><b>${esc(x.name || (x.from === 'clinic' ? c.facilityName : 'Field'))}</b><small>${esc(new Date(x.at).toLocaleString())}</small><span>${esc(x.text)}</span>${thumb(x.photo)}</span></div>`).join('') || '<p class="sub">None.</p>'}</div>
        <div class="row"><input id="mtext" class="grow" placeholder="Write a message"><button class="btn small" id="msend" type="button">Send</button></div>
        ${!clinic && c.status !== 'closed' ? '<div class="row"><button class="btn small ghost" id="cclose" type="button">Close this consultation</button></div>' : ''}</div>`;
    markSeen(id); // kept on this phone only, so opening a consultation never overwrites the other side's reply
    $('#msend').addEventListener('click', async () => {
      const t = $('#mtext').value.trim(); if (!t) return;
      await S.save('messages', {consultId: id, facilityId: c.facilityId, from: clinic ? 'clinic' : 'field', name: clinic ? (scope().name || '') + ' (' + (scope().role || 'facility') + ')' : (me() || {}).name || '', text: t, at: new Date().toISOString()});
      doSync(false); route();
    });
    if ($('#rsend')) $('#rsend').addEventListener('click', async () => {
      const u = scope();
      await S.save('consults', {id, status: 'advised', advice: $('#radv').value.trim(), action: $('#ract').value, comeOn: $('#rcome').value || null, referTo: $('#rref').value.trim(), rx: $('#rrx').value.trim(),
        repliedAt: new Date().toISOString(), doctor: u.name || '', regNo: u.regNo || '', seenBy: (u.name || '') + (u.role ? ' (' + u.role + ')' : ''), seenOn: C.today(), followUp: $('#rfud').value ? {date: $('#rfud').value, what: $('#rfuw').value.trim()} : null});
      toast('Reply sent.'); doSync(false); route();
    });
    if ($('#fudone')) $('#fudone').addEventListener('click', async () => { await S.save('consults', {id, followUp: Object.assign({}, fu, {done: true, doneOn: C.today(), result: $('#furesult').value.trim(), doneById: settings.staffId})}); if (c.personId) await logVisit(c.gridId, 'followup', 'person', c.personId, {note: 'Doctor\'s follow-up: ' + $('#furesult').value.trim()}); toast('Saved; the facility sees the result.'); scheduleReminders(); doSync(false); route(); });
    if ($('#cclose')) $('#cclose').addEventListener('click', async () => { await S.save('consults', {id, status: 'closed', closedOn: C.today()}); toast('Closed.'); route(); });
  }
  /** Clinic phone home: consultations for this facility. */
  function clinicHome() {
    const u = scope();
    if (!u.facilityId) { view.innerHTML = `${joinCard()}<div class="card"><h1>🩺 For doctors, ANMs and CHOs</h1><p class="sub">See questions and referrals from field workers in your area, reply with advice, give a date to come, and ask the field team to follow up at home. You see only consultations sent to your facility.</p>${u.join ? '' : '<a class="btn" href="#/join">Connect</a>'}</div>`; return; }
    const cs = S.list('consults').filter((c) => c.facilityId === u.facilityId && !c.deleted);
    const unread = (c) => consultUnread(c, 'clinic');
    const urgentFirst = (a, b) => CM.CONSULT_URGENCY.indexOf(a.urgency) - CM.CONSULT_URGENCY.indexOf(b.urgency) || ((a.sentOn || '') < (b.sentOn || '') ? -1 : 1);
    const groups = [['🆕 New and waiting for you', cs.filter((c) => ['sent', 'seen'].includes(c.status) && c.direction !== 'facility-to-field').sort(urgentFirst)],
      ['💬 New messages', cs.filter((c) => c.status !== 'closed' && unread(c) && !['sent', 'seen'].includes(c.status))],
      ['✅ Follow-up results from the field team', cs.filter((c) => c.followUp && c.followUp.done && c.status !== 'closed')],
      ['🏠 Follow-ups waiting with the field team', cs.filter((c) => c.followUp && c.followUp.date && !c.followUp.done && c.status !== 'closed' && !['sent', 'seen'].includes(c.status))],
      ['✓ Recently closed', cs.filter((c) => c.status === 'closed').slice(-10)]];
    const row = (c) => `<a class="item" href="#/consult/${c.id}"><span class="ic">${/^Emergency/.test(c.urgency) ? '🚑' : '🩺'}</span><span class="grow"><b>${esc((c.patient || {}).name || '')} · ${esc((c.patient || {}).sexAge || '')}</b><small>${esc(c.urgency || '')} · ${fmt(c.sentOn)} · from ${esc(c.fromName || '')} · ${esc((c.question || c.reason || '').slice(0, 100))}</small></span><span class="end">${consultPill(c)}${unread(c) && !['sent', 'seen'].includes(c.status) ? ' <span class="pill red">new message</span>' : ''}${c.followUp && c.followUp.done ? ' <span class="pill ok">' + esc(c.followUp.result || 'done') + '</span>' : ''}</span></a>`;
    view.innerHTML = `${joinCard()}<div class="card"><div class="row sb"><h1>🩺 ${esc(u.facilityName || 'Facility')}</h1><button class="btn small ghost" id="csync" type="button">Check for new</button></div><p class="sub">${esc(u.name || '')}${u.role ? ' · ' + esc(u.role) : ''}</p>
      <div class="row"><a class="btn" href="#/consultask">➕ Ask the field team to see a patient at home</a></div></div>${clinicTiles()}
      ${groups.map(([t, list]) => `<div class="card"><h2>${t} (${list.length})</h2><div class="list">${list.map(row).join('') || '<p class="sub">None.</p>'}</div></div>`).join('')}`;
    $('#csync').addEventListener('click', async () => { await doSync(true); route(); });
  }
  /** Clinic: a patient seen at the facility needs a home visit (back-referral). */
  function consultAskScreen() {
    const u = scope();
    crumbs([['Patients', '#/'], ['Ask the field team', '']]);
    let personId = null;
    view.innerHTML = `<div class="card"><h1>➕ Ask the field team to see a patient</h1><p class="sub">For a patient seen here who needs a home visit: missed doses, a newborn, TB treatment, a high-risk pregnancy, BP / sugar control. Scan their CareGrid card if they have one.</p>
      <div class="row"><input id="aqcard" class="grow" placeholder="CareGrid card (CG:P:…) if they have one"><button class="btn small ghost" id="aqscan" type="button">📷 Scan</button></div><video id="cam" playsinline muted hidden class="cam"></video><canvas id="cv" hidden></canvas>
      <div class="row"><div class="field grow"><label for="aqname">Name</label><input id="aqname"></div><div class="field grow"><label for="aqage">Age / sex</label><input id="aqage" placeholder="e.g. 54 F"></div><div class="field grow"><label for="aqphone">Phone</label><input id="aqphone" type="tel"></div></div>
      <div class="field"><label for="aqvill">Village / ward / landmark</label><input id="aqvill"></div>
      <div class="field"><label for="aqwhy">Why (diagnosis, treatment, what happened)</label><textarea id="aqwhy" rows="3"></textarea></div>
      <div class="row"><div class="field grow"><label for="aqdate">Visit by</label><input id="aqdate" type="date" value="${C.addDays(C.today(), 3)}"></div><div class="field grow"><label for="aqwhat">What to check / do</label><input id="aqwhat" placeholder="e.g. check she takes the TB tablets daily"></div></div>
      <div class="row"><div class="field grow"><label for="aqurg">How urgent</label><select id="aqurg">${CM.CONSULT_URGENCY.slice(1).map((x) => `<option>${esc(x)}</option>`).join('')}</select></div></div>
      <div class="row"><button class="btn" id="aqsend" type="button">Send to the field team</button></div></div>`;
    $('#aqscan').addEventListener('click', () => scanInto($('#cam'), $('#cv'), (t) => { $('#aqcard').value = t; }));
    $('#aqsend').addEventListener('click', async () => {
      const sc = ID.parseScan($('#aqcard').value); personId = sc.kind === 'person' ? sc.id : null;
      if (!$('#aqname').value.trim() || !$('#aqwhat').value.trim()) return toast('Give the name and what to check.');
      await S.save('consults', {personId, facilityId: u.facilityId, facilityName: u.facilityName || '', direction: 'facility-to-field', status: 'advised', urgency: $('#aqurg').value, reason: $('#aqwhy').value.trim(), question: $('#aqwhy').value.trim(),
        patient: {name: $('#aqname').value.trim(), sexAge: $('#aqage').value.trim(), phone: $('#aqphone').value.trim(), village: $('#aqvill').value.trim()}, followUp: {date: $('#aqdate').value, what: $('#aqwhat').value.trim()},
        fromName: (u.name || '') + (u.role ? ' (' + u.role + ')' : ''), doctor: u.name || '', regNo: u.regNo || '', sentOn: C.today(), seenOn: C.today(), repliedAt: new Date().toISOString()});
      toast('Sent to the field team.'); doSync(false); go('#/');
    });
  }

  /* =====================================================================
     Sub-centre / PHC: OPD and prescriptions, pharmacy, laboratory, stock, daily report (clinic.js);
     the family's "My medicines" with reminders from the prescription (the Dawai Dost way);
     the team's view of facility reports and of a person's facility visits.
     ===================================================================== */
  /** Every stock move carries the facility of its store, so the facility's phone receives it. */
  const saveMove = (m) => { const st = m.storeId && S.get('stores', m.storeId); if (st && st.facilityId && !m.facilityId) m.facilityId = st.facilityId; return S.save('stockmoves', m); };
  const myStores = () => S.list('stores').filter((s) => !s.deleted && s.facilityId === scope().facilityId);
  async function myStore() {
    let st = myStores().find((s) => ['phc', 'sc', 'block'].includes(s.level)) || myStores()[0];
    if (!st) st = await S.save('stores', {name: (scope().facilityName || 'Facility') + ' pharmacy', level: 'phc', facilityId: scope().facilityId});
    return st;
  }
  const facOpd = () => S.list('opd').filter((o) => !o.deleted && o.facilityId === scope().facilityId);
  const rxText = (l) => `${l.dose || 1} ${esc(SK.item(l.itemId).unit)} ${esc(l.freq || '')}${l.days ? ' × ' + l.days + ' days' : ''}${l.food ? ' · ' + esc(l.food) + ' food' : ''}`;
  const sohOf = (store, itemId) => SK.batches(moves(), store.id).filter((b) => b.itemId === itemId && !(b.expiry && b.expiry < C.today())).reduce((s, b) => s + b.qty, 0);

  function clinicTiles() {
    const o = facOpd(), today = o.filter((x) => x.date === C.today()).length;
    const ph = CL.pharmacyQueue(o).length, lab = CL.labQueue(o.filter((x) => x.date >= C.addDays(C.today(), -7)), S.list('labs')).length;
    return `<div class="card"><div class="tiles">
      <a class="tile" href="#/opd/new"><span>🩺</span><b>New patient (OPD)</b><small>${today} seen today</small></a>
      <a class="tile" href="#/pharmacy"><span>💊</span><b>Pharmacy</b><small>${ph ? ph + ' prescription(s) waiting' : 'nothing waiting'}</small></a>
      <a class="tile" href="#/lab"><span>🧪</span><b>Laboratory</b><small>${lab ? lab + ' test(s) waiting' : 'nothing waiting'}</small></a>
      <a class="tile" href="#/stock"><span>📦</span><b>Stock and utilisation</b><small>medicines, vaccines, lab kits</small></a>
      <a class="tile" href="#/daily"><span>📊</span><b>Daily report</b><small>OPD, drugs, lab, stock-outs</small></a>
      <a class="tile" href="#/opd"><span>📒</span><b>OPD register</b><small>search past visits</small></a>
      <a class="tile" href="#/nursing"><span>🧑‍⚕️</span><b>Nursing station</b><small>injections, dressings (photos), procedures</small></a>
      <a class="tile" href="#/ot"><span>🏥</span><b>Operation theatre</b><small>minor and major OT checklists</small></a>
      <a class="tile" href="#/faccheck"><span>✅</span><b>Monthly facility checklist</b><small>MO / nursing officer</small></a></div></div>`;
  }

  /* ---------- OPD and prescription ---------- */
  function opdNewScreen() {
    const u = scope();
    crumbs([['Facility', '#/'], ['New patient', '']]);
    const meds = SK.ITEMS.filter((x) => ['Medicine', 'Vaccine', 'Consumable'].includes(x.cat));
    let personId = null, n = 0;
    const line = () => { n++; return `<div class="row bline" data-n="${n}"><select class="grow rxi"><option value="">Medicine…</option>${meds.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>
      <input class="rxd" type="number" step="0.5" min="0" value="1" title="Units each time" style="width:4.5em"><select class="rxf">${Object.keys(CL.FREQ).map((f) => `<option ${f === 'BD' ? 'selected' : ''}>${f}</option>`).join('')}</select>
      <input class="rxdays" type="number" min="1" value="5" title="Days" style="width:4.5em"><select class="rxfood"><option value="after">after food</option><option value="before">before food</option><option value="">-</option></select>
      <input class="rxq" type="number" min="0" title="Quantity" style="width:5em"><small class="rxs"></small></div>`; };
    view.innerHTML = `<div class="card"><h1>🩺 New patient: ${esc(u.facilityName || '')}</h1>
      <div class="row"><input id="ocard" class="grow" placeholder="CareGrid card (CG:P:…) if the patient has one"><button class="btn small ghost" id="oscan" type="button">📷 Scan</button></div><video id="cam" playsinline muted hidden class="cam"></video><canvas id="cv" hidden></canvas>
      <div class="row"><div class="field grow"><label for="oname">Name</label><input id="oname"></div><div class="field"><label for="oage">Age / sex</label><input id="oage" placeholder="54 F"></div><div class="field"><label for="ophone">Phone</label><input id="ophone" type="tel"></div></div>
      <div class="row"><div class="field grow"><label for="ovill">Village / ward</label><input id="ovill"></div><div class="field"><label for="ovisit">Visit</label><select id="ovisit"><option value="new">New</option><option value="follow-up">Follow-up</option></select></div></div>
      <div class="field"><label for="ocomp">Complaints (since when)</label><input id="ocomp"></div>
      <div class="row"><div class="field"><label for="obp">BP</label><input id="obp" placeholder="130/80" style="width:7em"></div><div class="field"><label for="opulse">Pulse</label><input id="opulse" type="number" style="width:5em"></div><div class="field"><label for="otemp">Temp °F</label><input id="otemp" type="number" step="0.1" style="width:5em"></div><div class="field"><label for="owt">Weight kg</label><input id="owt" type="number" step="0.1" style="width:5em"></div><div class="field"><label for="ospo2">SpO2 %</label><input id="ospo2" type="number" style="width:5em"></div></div>
      <div class="field"><label>Diagnosis group (for the daily report)</label><div class="row">${CL.DIAG.map(([k, l]) => `<label class="opt"><input type="checkbox" class="odiag" value="${k}"> ${esc(l)}</label>`).join('')}</div></div>
      <div class="field"><label for="odx">Diagnosis / notes</label><input id="odx"></div></div>
      <div class="card"><h2>💊 Prescription</h2><p class="sub">Units each time · how often (OD once, BD twice, TDS three times, QID four times, HS at night, SOS when needed, STAT once) · days. Quantity is worked out; change it if needed. Stock in the pharmacy is shown.</p>
        <div id="rxlines">${line()}</div><button class="btn small ghost" id="rxadd" type="button">+ Another medicine</button></div>
      <div class="card"><h2>🧪 Lab tests</h2><div class="row">${CL.LAB_TESTS.map((t) => `<label class="opt"><input type="checkbox" class="olab" value="${t.id}"> ${esc(t.name)}</label>`).join('')}</div></div>
      <div class="card"><h2>Advice and next step</h2><div class="field"><label for="oadv">Advice for the patient</label><input id="oadv"></div>
        <div class="row"><div class="field grow"><label for="oref">Refer to (if referred)</label><input id="oref"></div><div class="field"><label for="ofu">Review on</label><input id="ofu" type="date"></div><div class="field grow"><label for="ofuw">What to review</label><input id="ofuw"></div></div>
        <label class="opt"><input type="checkbox" id="oshare" checked> Send the prescription and review date to the family's CareGrid phone (medicine reminders; no diagnosis or lab results)</label>
        <label class="opt"><input type="checkbox" id="ofield"> Ask the field team to check at home (adherence, BP / sugar, wound, newborn…)</label>
        <div class="row"><button class="btn" id="osave" type="button">Save and send to pharmacy / lab</button></div></div>`;
    const store = myStores()[0];
    const recalc = (row) => { const it = row.querySelector('.rxi').value, l = {dose: row.querySelector('.rxd').value, freq: row.querySelector('.rxf').value, days: row.querySelector('.rxdays').value};
      if (!row.querySelector('.rxq').dataset.touched) row.querySelector('.rxq').value = it ? CL.qtyFor(l) : '';
      row.querySelector('.rxs').textContent = it && store ? sohOf(store, it) + ' in stock' : ''; };
    const bindLine = (row) => { row.querySelectorAll('select,input').forEach((x) => x.addEventListener(x.tagName === 'SELECT' ? 'change' : 'input', () => { if (x.classList.contains('rxq')) x.dataset.touched = 1; recalc(row); })); };
    $$('.bline').forEach(bindLine);
    $('#rxadd').addEventListener('click', () => { $('#rxlines').insertAdjacentHTML('beforeend', line()); bindLine($$('.bline').slice(-1)[0]); });
    $('#oscan').addEventListener('click', () => scanInto($('#cam'), $('#cv'), (t) => { $('#ocard').value = t; }));
    $('#osave').addEventListener('click', async () => {
      const sc = ID.parseScan($('#ocard').value); personId = sc.kind === 'person' ? sc.id : null;
      if (!$('#oname').value.trim()) return toast('Give the patient\'s name.');
      const rx = $$('.bline').map((r) => ({itemId: r.querySelector('.rxi').value, dose: +r.querySelector('.rxd').value || 1, freq: r.querySelector('.rxf').value, days: +r.querySelector('.rxdays').value || 1, food: r.querySelector('.rxfood').value, qty: +r.querySelector('.rxq').value || 0})).filter((l) => l.itemId);
      const labs = $$('.olab').filter((x) => x.checked).map((x) => x.value);
      const patient = {name: $('#oname').value.trim(), sexAge: $('#oage').value.trim(), phone: $('#ophone').value.trim(), village: $('#ovill').value.trim()};
      const fu = $('#ofu').value ? {date: $('#ofu').value, what: $('#ofuw').value.trim()} : null;
      const o = await S.save('opd', {facilityId: u.facilityId, facilityName: u.facilityName || '', date: C.today(), personId, patient, visit: $('#ovisit').value, complaint: $('#ocomp').value.trim(),
        vitals: {bp: $('#obp').value.trim(), pulse: $('#opulse').value, temp: $('#otemp').value, weight: $('#owt').value, spo2: $('#ospo2').value}, diag: $$('.odiag').filter((x) => x.checked).map((x) => x.value), diagnosis: $('#odx').value.trim(),
        rx, labs, advice: $('#oadv').value.trim(), referTo: $('#oref').value.trim(), followUp: fu, shareWithFamily: $('#oshare').checked, toField: $('#ofield').checked,
        doctor: u.name || '', regNo: u.regNo || '', role: u.role || '', pharmacy: rx.length ? 'waiting' : null, dispensed: []});
      if ($('#ofield').checked) await S.save('consults', {personId, facilityId: u.facilityId, facilityName: u.facilityName || '', opdId: o.id, direction: 'facility-to-field', status: 'advised', urgency: 'This week', reason: [$('#odx').value.trim(), $('#oadv').value.trim()].filter(Boolean).join(' · '), question: $('#odx').value.trim(),
        patient, followUp: {date: fu ? fu.date : C.addDays(C.today(), 7), what: (fu && fu.what) || 'Check the patient takes the medicines; report back'}, fromName: (u.name || '') + (u.role ? ' (' + u.role + ')' : ''), doctor: u.name || '', regNo: u.regNo || '', sentOn: C.today(), seenOn: C.today(), repliedAt: new Date().toISOString()});
      toast(rx.length ? 'Saved. The pharmacy sees it now.' : 'Saved.'); doSync(false); go('#/opd/' + o.id);
    });
  }
  function opdListScreen() {
    crumbs([['Facility', '#/'], ['OPD register', '']]);
    const all = facOpd().sort((a, b) => ((a.date + a.updatedAt) < (b.date + b.updatedAt) ? 1 : -1));
    view.innerHTML = `<div class="card"><div class="row sb"><h1>📒 OPD register</h1><a class="btn" href="#/opd/new">+ New patient</a></div><input id="oq" placeholder="Search name, phone, village"><div class="list" id="ol"></div></div>`;
    const draw = () => { const t = $('#oq').value.toLowerCase(); $('#ol').innerHTML = all.filter((o) => !t || JSON.stringify(o.patient).toLowerCase().includes(t)).slice(0, 80).map((o) => `<a class="item" href="#/opd/${o.id}"><span class="ic">🩺</span><span class="grow"><b>${esc(o.patient.name)} · ${esc(o.patient.sexAge || '')}</b><small>${fmt(o.date)} · ${esc((o.diag || []).map((k) => (CL.DIAG.find((d) => d[0] === k) || [k, k])[1]).join(', ') || o.diagnosis || '')} · ${(o.rx || []).length} medicine(s)</small></span><span class="end">${o.pharmacy ? `<span class="pill ${o.pharmacy === 'dispensed' ? 'ok' : 'warn'}">${esc(o.pharmacy)}</span>` : ''}</span></a>`).join('') || '<p class="sub">None.</p>'; };
    $('#oq').addEventListener('input', draw); draw();
  }
  function opdScreen(id) {
    const o = S.get('opd', id); if (!o) return notFound();
    const team = useMode() === 'team';
    crumbs(team ? [['Facility visit', '']] : [['OPD register', '#/opd'], [o.patient.name, '']]);
    const labs = S.list('labs').filter((l) => l.opdId === id);
    const given = new Map((o.dispensed || []).map((x) => [x.itemId, x.given]));
    const v = o.vitals || {};
    view.innerHTML = `<div class="card"><div class="row sb"><h1>🩺 ${esc(o.patient.name)}</h1>${o.pharmacy ? `<span class="pill ${o.pharmacy === 'dispensed' ? 'ok' : 'warn'}">${esc(o.pharmacy)}</span>` : ''}</div>
      <p class="sub">${esc([o.patient.sexAge, o.patient.village, o.patient.phone && '📞 ' + o.patient.phone].filter(Boolean).join(' · '))} · ${fmt(o.date)} · ${esc(o.facilityName || '')} · ${esc(o.doctor || '')}${o.regNo ? ' (Reg. ' + esc(o.regNo) + ')' : ''}</p>
      ${o.complaint ? `<p><b>Complaints:</b> ${esc(o.complaint)}</p>` : ''}<p class="sub">${esc(['BP ' + (v.bp || '-'), v.pulse && 'pulse ' + v.pulse, v.temp && v.temp + ' °F', v.weight && v.weight + ' kg', v.spo2 && 'SpO2 ' + v.spo2 + '%'].filter(Boolean).join(' · '))}</p>
      <p><b>Diagnosis:</b> ${esc([(o.diag || []).map((k) => (CL.DIAG.find((d) => d[0] === k) || [k, k])[1]).join(', '), o.diagnosis].filter(Boolean).join(' · ') || '-')}</p></div>
      <div class="card"><h2>💊 Prescription</h2><table class="vtable"><tr><th>Medicine</th><th>How</th><th>Prescribed</th><th>Given</th></tr>${(o.rx || []).map((l) => `<tr><td>${esc(SK.item(l.itemId).name)}</td><td>${rxText(l)}</td><td>${l.qty || CL.qtyFor(l)}</td><td>${given.has(l.itemId) ? given.get(l.itemId) : '-'}</td></tr>`).join('') || '<tr><td class="sub">None.</td></tr>'}</table>
        ${(o.short || []).length ? `<p class="pill red">Not available: ${esc(o.short.map((s) => SK.item(s.itemId).name + ' × ' + s.qty).join(', '))}</p>` : ''}${o.givenBy ? `<p class="sub">Given by ${esc(o.givenBy)} on ${fmt(o.givenOn)}</p>` : ''}</div>
      ${(o.labs || []).length ? `<div class="card"><h2>🧪 Lab</h2><table class="vtable">${o.labs.map((t) => { const r = labs.find((l) => l.testId === t); return `<tr><td>${esc(CL.test(t).name)}</td><td>${r ? esc(r.value) + ' ' + esc(r.unit || '') + (r.flag ? ` <span class="pill ${r.flag === 'positive' ? 'red' : 'warn'}">${esc(r.flag)}</span>` : '') : '<span class="pill warn">waiting</span>'}</td></tr>`; }).join('')}</table></div>` : ''}
      <div class="card"><h2>Advice and next step</h2><p>${esc(o.advice || '-')}</p>${o.referTo ? `<p><b>Referred to:</b> ${esc(o.referTo)}</p>` : ''}${o.followUp ? `<p><b>Review:</b> ${fmt(o.followUp.date)} ${esc(o.followUp.what || '')}</p>` : ''}
        <p class="sub">${o.shareWithFamily !== false ? (o.familyId ? '📱 Sent to the family\'s phone (prescription and review date only).' : o.personId ? '📱 Goes to the family\'s phone after the next sync.' : 'No CareGrid card: not sent to a family phone.') : 'Not shared with the family\'s phone.'}${o.toField ? ' · 🏠 Field team asked to follow up.' : ''}</p>
        ${team && o.familyId && (o.rx || []).length ? '<button class="btn small" id="orem" type="button">⏰ Add medicine reminders for the family</button>' : ''}
        ${!team && o.pharmacy && o.pharmacy !== 'dispensed' ? `<a class="btn small" href="#/dispense/${o.id}">💊 Dispense</a>` : ''}</div>`;
    if ($('#orem')) $('#orem').addEventListener('click', async () => { const have = S.list('reminders').some((r) => r.opdId === id); if (have) return toast('Already added.'); for (const r of CL.remindersFromRx(o)) await S.save('reminders', Object.assign(r, {familyId: o.familyId})); toast('Reminders added; the family\'s phone gets them after sync.'); });
  }

  /* ---------- pharmacy ---------- */
  function pharmacyScreen() {
    crumbs([['Facility', '#/'], ['Pharmacy', '']]);
    const q2 = CL.pharmacyQueue(facOpd()).sort((a, b) => (a.date + a.updatedAt < b.date + b.updatedAt ? -1 : 1));
    const done = facOpd().filter((o) => o.givenOn === C.today() && ['dispensed', 'partial'].includes(o.pharmacy));
    view.innerHTML = `<div class="card"><div class="row sb"><h1>💊 Pharmacy</h1><button class="btn small ghost" id="psync" type="button">Check for new</button></div><p class="sub">Prescriptions from the OPD, oldest first. Open one, check the quantities, and mark what you gave.</p>
      <div class="list">${q2.map((o) => `<a class="item" href="#/dispense/${o.id}"><span class="ic">💊</span><span class="grow"><b>${esc(o.patient.name)} · ${esc(o.patient.sexAge || '')}</b><small>${fmt(o.date)} · ${esc(o.doctor || '')} · ${(o.rx || []).map((l) => esc(SK.item(l.itemId).name.split(' ').slice(0, 2).join(' '))).join(', ')}</small></span><span class="end"><span class="pill warn">${o.pharmacy === 'partial' ? 'part given' : 'waiting'}</span></span></a>`).join('') || '<p class="sub">Nothing waiting.</p>'}</div></div>
      <div class="card"><h2>Given today (${done.length})</h2><div class="list">${done.map((o) => `<a class="item" href="#/opd/${o.id}"><span class="grow"><b>${esc(o.patient.name)}</b><small>${(o.dispensed || []).map((d) => esc(SK.item(d.itemId).name) + ' × ' + d.given).join(', ')}</small></span></a>`).join('') || '<p class="sub">None yet.</p>'}</div></div>`;
    $('#psync').addEventListener('click', async () => { await doSync(true); route(); });
  }
  async function dispenseScreen(id) {
    const o = S.get('opd', id); if (!o) return notFound();
    const store = await myStore(), mv = moves();
    crumbs([['Pharmacy', '#/pharmacy'], [o.patient.name, '']]);
    const prior = new Map((o.dispensed || []).map((x) => [x.itemId, x.given || 0]));
    const rest = (o.rx || []).map((l) => Object.assign({}, l, {qty: Math.max(0, (l.qty || CL.qtyFor(l)) - (prior.get(l.itemId) || 0))}));
    const plan = CL.dispensePlan(rest, mv, store, C.today());
    view.innerHTML = `<div class="card"><h1>💊 ${esc(o.patient.name)}</h1><p class="sub">${esc([o.patient.sexAge, o.patient.village].filter(Boolean).join(' · '))} · prescribed by ${esc(o.doctor || '')} on ${fmt(o.date)} · from ${esc(store.name)}</p>
      ${o.advice ? `<p class="sub">Doctor's advice: ${esc(o.advice)}</p>` : ''}
      <table class="vtable"><tr><th>Medicine</th><th>How to take</th><th>To give</th><th>In stock</th><th>Given now</th></tr>
      ${rest.map((l, i) => { const p = plan.lines[i], soh = sohOf(store, l.itemId), b = SK.batches(mv, store.id).find((x) => x.itemId === l.itemId && !(x.expiry && x.expiry < C.today()));
        return `<tr><td><b>${esc(SK.item(l.itemId).name)}</b>${prior.get(l.itemId) ? `<br><small>${prior.get(l.itemId)} given earlier</small>` : ''}</td><td>${rxText(l)}</td><td>${l.qty}</td><td>${soh}${b && b.expiry ? `<br><small>batch ${esc(b.batch || '-')} · exp ${fmt(b.expiry)}</small>` : ''}${p.noStock ? ' <span class="pill red">short</span>' : ''}</td>
        <td><input class="dq" data-i="${i}" type="number" min="0" max="${l.qty}" value="${p.give}" style="width:5em"></td></tr>`; }).join('')}</table>
      <p class="sub">Earliest-expiring batches are given first. Give less if the stock is short or the patient takes part now; the rest stays waiting.</p>
      <div class="row"><button class="btn" id="dgive" type="button">✓ Mark given</button><button class="btn ghost" id="dnone" type="button">Patient did not collect</button><a class="btn ghost" href="#/opd/${o.id}">Full visit</a></div></div>`;
    $('#dgive').addEventListener('click', async () => {
      const giv = $$('.dq').map((x) => +x.value || 0);
      const p = CL.dispensePlan(rest, moves(), store, C.today(), giv);
      for (const m of CL.dispenseMoves(p, store, o, C.today())) await saveMove(m);
      const dispensed = (o.rx || []).map((l, i) => ({itemId: l.itemId, want: l.qty || CL.qtyFor(l), given: (prior.get(l.itemId) || 0) + p.lines[i].give}));
      const short = dispensed.filter((d) => d.given < d.want).map((d) => ({itemId: d.itemId, qty: d.want - d.given}));
      await S.save('opd', {id, dispensed, short, pharmacy: short.length ? 'partial' : 'dispensed', givenOn: C.today(), givenBy: (scope().name || '') + (scope().role ? ' (' + scope().role + ')' : '')});
      toast(short.length ? 'Saved. Not all given: it stays in the queue.' : 'Given.'); doSync(false); go('#/pharmacy');
    });
    $('#dnone').addEventListener('click', async () => { await S.save('opd', {id, pharmacy: 'not_collected'}); toast('Marked not collected.'); go('#/pharmacy'); });
  }

  /* ---------- laboratory ---------- */
  function labScreen() {
    crumbs([['Facility', '#/'], ['Laboratory', '']]);
    const queue = CL.labQueue(facOpd().filter((x) => x.date >= C.addDays(C.today(), -7)), S.list('labs'));
    const today = S.list('labs').filter((l) => l.facilityId === scope().facilityId && l.date === C.today());
    const inp = (t, key) => t.kind === 'num' ? `<input class="lv" data-k="${key}" type="number" step="0.1" placeholder="${esc(t.unit)}" style="width:6em">` : t.kind === 'posneg' ? `<select class="lv" data-k="${key}"><option value="">-</option><option>Negative</option><option>Positive</option><option>Invalid</option></select>` : `<input class="lv" data-k="${key}" placeholder="result">`;
    view.innerHTML = `<div class="card"><h1>🧪 Laboratory</h1><p class="sub">Tests ordered in the OPD in the last 7 days. Each result uses one test kit / strip from stock. Positive malaria, dengue and TB samples are flagged for IHIP reporting.</p>
      <table class="vtable">${queue.map((x, i) => { const t = CL.test(x.testId); return `<tr><td><b>${esc(x.opd.patient.name)}</b><br><small>${esc(x.opd.patient.sexAge || '')} · ${fmt(x.opd.date)}</small></td><td>${esc(t.name)}${t.confidential ? ' <span class="pill">confidential</span>' : ''}</td><td>${inp(t, i)}</td><td><button class="btn small" data-lsave="${i}">Save</button></td></tr>`; }).join('') || '<tr><td class="sub">Nothing waiting.</td></tr>'}</table></div>
      <div class="card"><h2>Walk-in test</h2><div class="row"><input id="wname" class="grow" placeholder="Name"><input id="wage" placeholder="Age / sex" style="width:7em"><select id="wtest">${CL.LAB_TESTS.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select><input id="wval" placeholder="Result" style="width:8em"><button class="btn small" id="wsave" type="button">Save</button></div></div>
      <div class="card"><h2>Done today (${today.length})</h2><table class="vtable">${today.map((l) => `<tr><td>${esc(l.patientName)}</td><td>${esc(CL.test(l.testId).name)}</td><td>${esc(l.value)} ${esc(l.unit || '')}${l.flag ? ` <span class="pill ${l.flag === 'positive' ? 'red' : 'warn'}">${esc(l.flag)}</span>` : ''}${l.flag === 'positive' && CL.test(l.testId).notify ? ' <span class="pill red">notify IHIP</span>' : ''}</td></tr>`).join('') || '<tr><td class="sub">None.</td></tr>'}</table></div>`;
    const save = async (opd, testId, value, name) => {
      if (value === '' || value == null) return toast('Enter the result.');
      const store = await myStore(), t = CL.test(testId);
      const l = await S.save('labs', {facilityId: scope().facilityId, opdId: opd ? opd.id : null, personId: opd ? opd.personId || null : null, patientName: name, testId, value, unit: t.unit || '', flag: CL.flag(testId, value), date: C.today(), by: scope().name || ''});
      const rm = CL.reagentMoves(testId, moves(), store, l.id, C.today());
      for (const m of rm) await saveMove(m);
      toast(t.reagent && !rm.length ? 'Saved. No test kit in stock: record the receipt in Stock.' : 'Saved.'); doSync(false); route();
    };
    $$('[data-lsave]').forEach((b) => b.addEventListener('click', () => { const x = queue[+b.dataset.lsave]; save(x.opd, x.testId, $(`.lv[data-k="${b.dataset.lsave}"]`).value, x.opd.patient.name); }));
    $('#wsave').addEventListener('click', () => { if (!$('#wname').value.trim()) return toast('Give the name.'); save(null, $('#wtest').value, $('#wval').value.trim(), $('#wname').value.trim() + ($('#wage').value ? ' (' + $('#wage').value.trim() + ')' : '')); });
  }

  /* ---------- stock and utilisation ---------- */
  async function clinicStockScreen() {
    crumbs([['Facility', '#/'], ['Stock', '']]);
    const st = await myStore(), mv = moves(), rows = SK.storeStatus(st, mv, C.today());
    const month = q('month') || C.today().slice(0, 7), from = month + '-01', to = C.addDays(C.addDays(from, 32).slice(0, 7) + '-01', -1);
    const ut = CL.utilisation(mv, st, from, to);
    view.innerHTML = `<div class="card"><div class="row sb"><h1>📦 ${esc(st.name)}</h1><a class="btn" href="#/store/${st.id}">Receive / issue / correct stock</a></div>
      <p class="sub">Stock on hand is worked out from every receipt, dispensing, lab test and issue. ${rows.filter((r) => r.state === 'stockout').length} out of stock · ${rows.filter((r) => r.state === 'low').length} low · ${rows.filter((r) => r.expiringSoon).length} expiring within 90 days.</p>
      <table class="vtable"><tr><th>Item</th><th>In stock</th><th>Use / month</th><th>Months left</th><th>Next expiry</th><th></th></tr>${rows.map((r) => `<tr><td>${esc(r.item.name)}</td><td>${r.soh} ${esc(r.item.unit)}${r.inTransit ? ` <small>(+${r.inTransit} coming)</small>` : ''}</td><td>${r.amc}</td><td>${r.mos ?? '-'}</td><td>${r.nextExpiry ? fmt(r.nextExpiry) : '-'}${r.expiringSoon ? ` <span class="pill warn">${r.expiringSoon} soon</span>` : ''}</td><td>${r.state === 'stockout' ? '<span class="pill red">out</span>' : r.state === 'low' ? '<span class="pill warn">low</span>' : ''}</td></tr>`).join('') || '<tr><td class="sub">No stock recorded yet: tap "Receive".</td></tr>'}</table></div>
      <div class="card"><div class="row sb"><h2>Utilisation</h2><input id="umonth" type="month" value="${month}"></div><table class="vtable"><tr><th>Item</th><th>Opening</th><th>Received</th><th>Dispensed / used</th><th>Issued</th><th>Expired / lost</th><th>Closing</th></tr>
      ${ut.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.opening}</td><td>${x.received}</td><td><b>${x.used}</b></td><td>${x.issued}</td><td>${x.lost}</td><td>${x.closing}</td></tr>`).join('') || '<tr><td class="sub">No movement this month.</td></tr>'}</table><button class="btn small ghost" onclick="window.print()">🖨 Print</button></div>`;
    $('#umonth').addEventListener('change', () => go('#/stock?month=' + $('#umonth').value));
  }

  /* ---------- daily report ---------- */
  function reportHtml(r, name) {
    const t = (rows, head) => rows.length ? `<table class="vtable"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table>` : '<p class="sub">None.</p>';
    return `<div class="card"><h1>📊 Daily report: ${esc(name || '')}</h1><p class="sub">${fmt(r.date)}</p>
      <div class="grid2"><div class="stat"><b>${r.opd.total}</b><span>OPD (${r.opd.newCases} new, ${r.opd.followUp} follow-up)</span></div><div class="stat"><b>${r.opd.male} / ${r.opd.female}</b><span>male / female</span></div><div class="stat"><b>${r.opd.under5} / ${r.opd.over60}</b><span>under 5 / 60 and over</span></div><div class="stat"><b>${r.prescriptions}</b><span>prescriptions</span></div><div class="stat"><b>${r.labTotal}</b><span>lab tests</span></div><div class="stat"><b>${r.opd.referred}</b><span>referred</span></div><div class="stat"><b>${r.consults.received} / ${r.consults.answered}</b><span>field consultations in / answered</span></div><div class="stat"><b>${r.opd.toField + r.consults.toField}</b><span>sent to the field team</span></div></div></div>
      <div class="card"><h2>Diagnosis groups</h2>${t(r.diagnoses.map((d) => `<tr><td>${esc(d.label)}${d.notify ? ' <span class="pill red">IHIP</span>' : ''}</td><td>${d.n}</td></tr>`), ['Group', 'Cases'])}</div>
      <div class="card"><h2>Medicines dispensed</h2>${t(r.dispensed.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.qty} ${esc(x.unit)}</td></tr>`), ['Item', 'Quantity'])}
        <h2>Prescribed, not yet given (stock short or given in part)</h2>${t(r.shortages.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.qty}</td></tr>`), ['Item', 'Short'])}</div>
      <div class="card"><h2>Laboratory</h2>${t(r.lab.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.done}</td><td>${x.positive}</td><td>${x.abnormal}</td></tr>`), ['Test', 'Done', 'Positive', 'Abnormal'])}</div>
      <div class="card"><h2>Stock to act on</h2>${t(r.stock.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.soh}</td><td>${x.state === 'stockout' ? '<span class="pill red">out</span>' : x.state === 'low' ? '<span class="pill warn">low</span>' : ''}${x.expiringSoon ? ` <span class="pill warn">${x.expiringSoon} expire by ${fmt(x.nextExpiry)}</span>` : ''}${x.expired ? ` <span class="pill red">${x.expired} expired</span>` : ''}</td></tr>`), ['Item', 'In stock', ''])}
        <h2>Received today</h2>${t(r.received.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.qty}</td></tr>`), ['Item', 'Quantity'])}</div>`;
  }
  function dailyScreen() {
    const u = scope(), on = q('date') || C.today();
    crumbs([['Facility', '#/'], ['Daily report', '']]);
    const r = CL.dailyReport({opd: S.list('opd'), labs: S.list('labs'), stores: S.list('stores'), moves: moves(), consults: S.list('consults')}, u.facilityId, on);
    const sent = S.get('facreports', 'fr_' + u.facilityId + '_' + on);
    view.innerHTML = `<div class="card"><div class="row"><input id="rdate" type="date" value="${on}"><button class="btn" id="rsub" type="button">${sent ? 'Send again (updated)' : 'Send to the district'}</button><button class="btn ghost" onclick="window.print()">🖨 Print</button></div>${sent ? `<p class="sub">Sent ${esc(new Date(sent.sentAt).toLocaleString())}</p>` : ''}</div>${reportHtml(r, u.facilityName)}`;
    $('#rdate').addEventListener('change', () => go('#/daily?date=' + $('#rdate').value));
    $('#rsub').addEventListener('click', async () => { await S.save('facreports', {id: 'fr_' + u.facilityId + '_' + on, facilityId: u.facilityId, facilityName: u.facilityName || '', date: on, report: r, sentBy: u.name || '', sentAt: new Date().toISOString()}); toast('Sent to the district (after sync).'); doSync(false); route(); });
  }
  /** Team / district: the facilities' daily reports. */
  function facReportsScreen() {
    crumbs([['Home', '#/'], ['Facility daily reports', '']]);
    const all = S.list('facreports').sort((a, b) => (a.date < b.date ? 1 : -1));
    const open = q('id') && S.get('facreports', q('id'));
    if (open) { view.innerHTML = reportHtml(open.report, open.facilityName) + `<div class="card"><p class="sub">Sent by ${esc(open.sentBy || '')}</p><button class="btn ghost" onclick="window.print()">🖨 Print</button></div>`; return; }
    view.innerHTML = `<div class="card"><h1>🏥 Facility daily reports</h1><div class="list">${all.map((x) => `<a class="item" href="#/facreports?id=${x.id}"><span class="ic">📊</span><span class="grow"><b>${esc(x.facilityName)} · ${fmt(x.date)}</b><small>OPD ${x.report.opd.total} · lab ${x.report.labTotal} · ${x.report.shortages.length} item(s) short · ${x.report.stock.filter((s) => s.state === 'stockout').length} out of stock</small></span>${x.report.diagnoses.some((d) => d.notify) ? '<span class="end"><span class="pill red">IHIP</span></span>' : ''}</a>`).join('') || '<p class="sub">None yet. Facilities send them from their phone (Doctor / ANM mode → Daily report).</p>'}</div></div>`;
  }
  /** Team: a person's visits to facilities. */
  function opdCard(p) {
    const os = S.list('opd').filter((o) => o.personId === p.id && !o.deleted).sort((a, b) => (a.date < b.date ? 1 : -1));
    return os.length ? `<div class="card"><h2>🏥 Facility visits (${os.length})</h2><div class="list">${os.slice(0, 6).map((o) => `<a class="item" href="#/opd/${o.id}"><span class="ic">🩺</span><span class="grow"><b>${esc(o.facilityName || '')} · ${fmt(o.date)}</b><small>${esc(o.diagnosis || '')} · ${(o.rx || []).map((l) => esc(SK.item(l.itemId).name)).join(', ')}</small></span><span class="end">${o.pharmacy ? `<span class="pill ${o.pharmacy === 'dispensed' ? 'ok' : 'warn'}">${esc(o.pharmacy)}</span>` : ''}</span></a>`).join('')}</div></div>` : '';
  }

  /* ---------- family: My medicines (the Dawai Dost way) ---------- */
  /** New shared prescriptions become reminders on the family's phone by themselves (they can be stopped). */
  async function rxReminders() {
    const u = scope(); if (useMode() !== 'family' || !u.familyId) return 0;
    const have = new Set(S.list('reminders').filter((r) => r.opdId).map((r) => r.opdId)), skip = new Set(u.rxSkip || []);
    let n = 0;
    for (const o of S.list('opd').filter((x) => x.familyId === u.familyId && !have.has(x.id) && !skip.has(x.id) && C.addDays(x.date, 60) >= C.today())) {
      for (const r of CL.remindersFromRx(o)) { await S.save('reminders', Object.assign(r, {familyId: u.familyId})); n++; }
    }
    if (n) { toast('New prescription: medicine reminders set.'); scheduleReminders(); }
    return n;
  }
  function medsScreen() {
    const u = scope();
    crumbs([['Home', '#/'], ['My medicines', '']]);
    const os = S.list('opd').filter((o) => o.familyId === u.familyId).sort((a, b) => (a.date < b.date ? 1 : -1));
    const rems = S.list('reminders').filter((r) => r.familyId === u.familyId && r.kind === 'medicine' && !r.deleted);
    const last7 = [...Array(7)].map((_, i) => C.addDays(C.today(), -i)).reverse();
    const taken = (r) => last7.map((d) => { const due = EN.dueOn(r, d) ? (r.times || []).length : 0, got = ((r.log || {})[d] || []).length; return due ? (got >= due ? '✅' : got ? '🟡' : '❌') : '·'; }).join(' ');
    const current = rems.filter((r) => !r.stopped && (!r.until || r.until >= C.today()));
    view.innerHTML = `${remindersTodayCard()}<div class="card"><div class="row sb"><h1>💊 My medicines</h1><button class="btn small ghost" id="speak" type="button">🔊 Read aloud</button></div>
      <p class="sub">From the doctor's prescriptions. Reminders ring at the times below; tap "Taken" each time. Ask the doctor before stopping any medicine.</p>
      <table class="vtable"><tr><th>Medicine</th><th>For</th><th>Times</th><th>Until</th><th>Last 7 days</th></tr>${current.map((r) => `<tr><td><b>${esc(r.title)}</b><br><small>${esc(r.note || '')}${r.food ? ' · ' + esc(r.food) + ' food' : ''}${(SK.ITEMS.find((x) => x.name === r.title) || {}).use ? '<br>' + esc(SK.ITEMS.find((x) => x.name === r.title).use) : ''}</small></td><td>${esc(r.who || '')}</td><td>${esc((r.times || []).join(', '))}</td><td>${r.until ? fmt(r.until) : 'ongoing'}</td><td><small>${taken(r)}</small></td></tr>`).join('') || '<tr><td class="sub">No medicines now.</td></tr>'}</table>
      <p class="sub">✅ all taken · 🟡 some · ❌ missed · · not due</p></div>
      <div class="card"><h2>Prescriptions</h2><div class="list">${os.map((o) => { const left = CL.daysLeft(o); return `<div class="item"><span class="ic">🩺</span><span class="grow"><b>${esc(o.patient.name)} · ${esc(o.facilityName || '')} · ${fmt(o.date)}</b>
        <small>${(o.rx || []).map((l) => { const g = (o.dispensed || []).find((d) => d.itemId === l.itemId); const lf = left.find((x) => x.itemId === l.itemId); return esc(SK.item(l.itemId).name) + ' · ' + rxText(l) + (g ? ' · given ' + g.given : ' · not given yet') + (lf && lf.left ? ' · ' + lf.left + ' days left' : ''); }).join('<br>')}</small>
        ${o.advice ? `<small>Advice: ${esc(o.advice)}</small>` : ''}${o.followUp ? `<small>Review on ${fmt(o.followUp.date)}</small>` : ''}<small>${esc(o.doctor || '')}</small></span>
        <span class="end">${S.list('reminders').some((r) => r.opdId === o.id) ? '<span class="pill ok">reminders on</span>' : `<button class="btn small" data-rxon="${o.id}">Turn on reminders</button>`}</span></div>`; }).join('') || '<p class="sub">Prescriptions from the PHC or sub-centre appear here when the doctor sends them to your phone.</p>'}</div></div>`;
    bindTicks();
    $$('[data-rxon]').forEach((b) => b.addEventListener('click', async () => { u.rxSkip = (u.rxSkip || []).filter((x) => x !== b.dataset.rxon); saveSettings(); const o = S.get('opd', b.dataset.rxon); for (const r of CL.remindersFromRx(o)) await S.save('reminders', Object.assign(r, {familyId: u.familyId})); scheduleReminders(); doSync(false); route(); }));
    $('#speak').addEventListener('click', () => {
      const t = EN.today(myReminders(), C.today()).filter((x) => x.r.kind === 'medicine' && !x.done);
      const text = t.length ? t.map((x) => `${x.time}: ${x.r.title}${x.r.who ? ' for ' + x.r.who : ''}${x.r.food ? ', ' + x.r.food + ' food' : ''}.`).join(' ') : 'All medicines for today are taken.';
      try { speechSynthesis.cancel(); const s = new SpeechSynthesisUtterance(text); s.lang = 'en-IN'; speechSynthesis.speak(s); } catch (e) { toast(text); }
    });
  }

  /* ---------- nursing station: injections, dressings (photo before and after), other procedures ---------- */
  function nursingScreen() {
    const u = scope();
    crumbs([['Facility', '#/'], ['Nursing station', '']]);
    const today = S.list('nursing').filter((x) => x.facilityId === u.facilityId && x.date === C.today() && !x.deleted);
    const due = S.list('nursing').filter((x) => x.facilityId === u.facilityId && x.nextOn && x.nextOn <= C.addDays(C.today(), 1) && x.nextOn >= C.addDays(C.today(), -3) && !S.list('nursing').some((y) => y.prevId === x.id));
    const inj = facOpd().filter((o) => o.date === C.today() && (o.rx || []).some((l) => ['Vaccine'].includes(SK.item(l.itemId).cat) || /inj|vaccine/i.test(SK.item(l.itemId).name)));
    view.innerHTML = `<div class="card"><h1>🧑‍⚕️ Nursing station</h1><div class="tiles">${Object.entries(CL.NURSING).map(([k, x]) => `<a class="tile" href="#/nurse/new?kind=${k}"><span>${x.icon}</span><b>${esc(x.label)}</b></a>`).join('')}</div></div>
      ${inj.length ? `<div class="card"><h2>Injections / vaccines prescribed today (${inj.length})</h2><div class="list">${inj.map((o) => `<a class="item" href="#/nurse/new?kind=injection&opd=${o.id}"><span class="grow"><b>${esc(o.patient.name)}</b><small>${(o.rx || []).filter((l) => SK.item(l.itemId).cat === 'Vaccine' || /inj/i.test(SK.item(l.itemId).name)).map((l) => esc(SK.item(l.itemId).name)).join(', ')}</small></span></a>`).join('')}</div></div>` : ''}
      ${due.length ? `<div class="card"><h2>Dressings / stitches due (${due.length})</h2><div class="list">${due.map((x) => `<a class="item" href="#/nurse/new?kind=${x.kind}&prev=${x.id}"><span class="grow"><b>${esc(x.patientName)}</b><small>${esc(CL.NURSING[x.kind].label)} · ${esc(x.woundSite || '')} · due ${fmt(x.nextOn)}</small></span></a>`).join('')}</div></div>` : ''}
      <div class="card"><h2>Done today (${today.length})</h2><div class="list">${today.map((x) => `<a class="item" href="#/nurse/${x.id}"><span class="ic">${CL.NURSING[x.kind].icon}</span><span class="grow"><b>${esc(x.patientName)} · ${esc(CL.NURSING[x.kind].label)}</b><small>${esc([x.item && SK.item(x.item).name, x.route, x.woundSite, x.by].filter(Boolean).join(' · '))}</small></span><span class="end">${x.photoBefore ? '📷' : ''}${x.photoAfter ? '📷' : ''}</span></a>`).join('') || '<p class="sub">None yet.</p>'}</div></div>`;
  }
  function nurseNewScreen() {
    const u = scope(), kind = q('kind') || 'injection', K = CL.NURSING[kind] || CL.NURSING.other, prev = q('prev') && S.get('nursing', q('prev')), opd = q('opd') && S.get('opd', q('opd'));
    crumbs([['Nursing station', '#/nursing'], [K.label, '']]);
    const has = (f) => K.fields.includes(f), items = SK.ITEMS.filter((x) => ['Medicine', 'Vaccine', 'Consumable'].includes(x.cat));
    let before = null, after = null;
    view.innerHTML = `<div class="card"><h1>${K.icon} ${esc(K.label)}</h1>
      <div class="row"><div class="field grow"><label for="nname">Patient</label><input id="nname" value="${esc(prev ? prev.patientName : opd ? opd.patient.name : '')}"></div><div class="field"><label for="nage">Age / sex</label><input id="nage" value="${esc(prev ? prev.sexAge || '' : opd ? opd.patient.sexAge || '' : '')}" style="width:7em"></div></div>
      ${has('item') ? `<div class="field"><label for="nitem">Medicine / vaccine</label><select id="nitem">${items.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>` : ''}
      ${has('route') ? `<div class="row"><div class="field"><label for="nroute">Route</label><select id="nroute">${CL.ROUTES.map((r) => `<option>${esc(r)}</option>`).join('')}</select></div><div class="field grow"><label for="nsite">Site</label><input id="nsite" placeholder="e.g. left deltoid"></div><div class="field"><label for="ndose">Dose</label><input id="ndose" style="width:7em"></div></div>` : has('dose') ? '<div class="field"><label for="ndose">Dose</label><input id="ndose"></div>' : ''}
      ${has('testDose') ? '<label class="opt"><input type="checkbox" id="ntest"> Test dose given / sensitivity checked where required; patient observed 30 minutes after the injection</label>' : ''}
      ${has('reaction') ? '<div class="field"><label for="nreact">Reaction (if any)</label><select id="nreact"><option>None</option><option>Local pain / swelling</option><option>Rash / itching</option><option>Faint</option><option>Anaphylaxis (treated, adrenaline given)</option></select></div>' : ''}
      ${has('woundSite') ? `<div class="row"><div class="field grow"><label for="nwsite">Wound site</label><input id="nwsite" value="${esc(prev ? prev.woundSite || '' : '')}"></div>${has('woundType') ? `<div class="field"><label for="nwtype">Type</label><select id="nwtype">${CL.WOUND_TYPES.map((w) => `<option ${prev && prev.woundType === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></div>` : ''}${has('size') ? '<div class="field"><label for="nsize">Size (cm)</label><input id="nsize" placeholder="3 × 2" style="width:6em"></div>' : ''}</div>` : ''}
      ${has('stitches') ? '<div class="field"><label for="nstitch">Stitches (put / removed)</label><input id="nstitch"></div>' : ''}
      ${has('exudate') ? '<div class="field"><label for="nexu">Discharge</label><select id="nexu"><option>None</option><option>Serous</option><option>Blood-stained</option><option>Pus</option></select></div>' : ''}
      ${has('signs') ? `<div class="field"><label>Signs</label><div class="row">${CL.WOUND_SIGNS.map((w) => `<label class="opt"><input type="checkbox" class="nsign" value="${esc(w)}"> ${esc(w)}</label>`).join('')}</div></div>` : ''}
      ${has('material') ? '<div class="field"><label for="nmat">Dressing used</label><input id="nmat" placeholder="saline wash, povidone-iodine, gauze"></div>' : ''}
      ${has('volume') ? '<div class="field"><label for="nvol">Volume (ml)</label><input id="nvol" type="number"></div>' : ''}
      ${has('spo2Before') ? '<div class="row"><div class="field"><label for="nsb">SpO2 before</label><input id="nsb" type="number" style="width:5em"></div><div class="field"><label for="nsa">SpO2 after</label><input id="nsa" type="number" style="width:5em"></div></div>' : ''}
      ${has('photoBefore') ? `<div class="row"><div class="grow">${photoField('nphb', 'Photo BEFORE (wound only, no face)')}</div><div class="grow">${photoField('npha', 'Photo AFTER')}</div></div>${prev && prev.photoAfter ? `<p class="sub">Last time (${fmt(prev.date)}):</p>${thumb(prev.photoAfter)}` : ''}` : ''}
      ${has('nextOn') ? '<div class="field"><label for="nnext">Next dressing / suture removal on</label><input id="nnext" type="date"></div>' : ''}
      <div class="field"><label for="nnote">Note</label><input id="nnote"></div>
      <label class="opt"><input type="checkbox" id="ncons"> Patient agreed (and to photos, if taken)</label>
      <div class="row"><button class="btn" id="nsave" type="button">Save</button></div></div>`;
    bindPhoto('nphb', (p) => { before = p; }); bindPhoto('npha', (p) => { after = p; });
    $('#nsave').addEventListener('click', async () => {
      if (!$('#nname').value.trim()) return toast('Give the patient\'s name.');
      if ((before || after) && !$('#ncons').checked) return toast('Tick that the patient agreed to the photos.');
      const v = (id) => ($('#' + id) ? $('#' + id).value.trim() : undefined);
      const rec = {facilityId: u.facilityId, kind, date: C.today(), patientName: v('nname'), sexAge: v('nage'), opdId: opd ? opd.id : prev ? prev.opdId || null : null, personId: opd ? opd.personId || null : prev ? prev.personId || null : null, prevId: prev ? prev.id : null,
        item: v('nitem'), route: v('nroute'), site: v('nsite'), dose: v('ndose'), testDose: $('#ntest') ? $('#ntest').checked : undefined, reaction: v('nreact'), woundSite: v('nwsite'), woundType: v('nwtype'), size: v('nsize'), stitches: v('nstitch'), exudate: v('nexu'),
        signs: $$('.nsign').filter((x) => x.checked).map((x) => x.value), material: v('nmat'), volume: v('nvol'), spo2Before: v('nsb'), spo2After: v('nsa'), photoBefore: before, photoAfter: after, nextOn: v('nnext') || null, note: v('nnote'), consent: $('#ncons').checked, by: (u.name || '') + (u.role ? ' (' + u.role + ')' : '')};
      Object.keys(rec).forEach((k) => rec[k] === undefined && delete rec[k]);
      const n = await S.save('nursing', rec);
      if (rec.item && ['injection', 'nebulisation', 'iv'].includes(kind) && !(opd && (opd.dispensed || []).some((d) => d.itemId === rec.item))) { const st = await myStore(); const c = SK.consume(moves(), st, rec.item, 1, {type: 'person', id: rec.personId || 'walk-in'}, C.today(), {nursingId: n.id, reason: CL.NURSING[kind].label}); for (const m of c.moves) await saveMove(m); }
      toast('Saved.'); doSync(false); go('#/nursing');
    });
  }
  function nurseScreen(id) {
    const x = S.get('nursing', id); if (!x) return notFound();
    crumbs([['Nursing station', '#/nursing'], [x.patientName, '']]);
    const chain = []; let p = x; while (p && p.prevId) { p = S.get('nursing', p.prevId); if (p) chain.push(p); }
    view.innerHTML = `<div class="card"><h1>${CL.NURSING[x.kind].icon} ${esc(x.patientName)} · ${esc(CL.NURSING[x.kind].label)}</h1><p class="sub">${fmt(x.date)} · ${esc(x.by || '')}</p>
      <table class="vtable">${['item', 'route', 'site', 'dose', 'reaction', 'woundSite', 'woundType', 'size', 'stitches', 'exudate', 'material', 'volume', 'spo2Before', 'spo2After', 'nextOn', 'note'].filter((k) => x[k]).map((k) => `<tr><td>${esc(k)}</td><td>${esc(k === 'item' ? SK.item(x[k]).name : k === 'nextOn' ? fmt(x[k]) : x[k])}</td></tr>`).join('')}${(x.signs || []).length ? `<tr><td>signs</td><td>${esc(x.signs.join(', '))}</td></tr>` : ''}</table>
      <div class="row"><div><p class="sub">Before</p>${thumb(x.photoBefore) || '-'}</div><div><p class="sub">After</p>${thumb(x.photoAfter) || '-'}</div></div>
      ${chain.length ? `<h2>Earlier dressings</h2><div class="row">${chain.map((c) => `<div><p class="sub">${fmt(c.date)}</p>${thumb(c.photoAfter || c.photoBefore) || '-'}</div>`).join('')}</div>` : ''}
      ${x.nextOn ? `<a class="btn" href="#/nurse/new?kind=${x.kind}&prev=${x.id}">Next ${esc(CL.NURSING[x.kind].label.toLowerCase())}</a>` : ''}</div>`;
  }

  /* ---------- OT checklists ---------- */
  function otScreen(id) {
    const u = scope(), rec = id && id !== 'new' ? S.get('otlist', id) : null, kind = rec ? rec.kind : q('kind') || 'minor';
    crumbs([['Facility', '#/'], ['Operation theatre', '']]);
    if (!id) {
      const list = S.list('otlist').filter((x) => x.facilityId === u.facilityId && !x.deleted).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 30);
      view.innerHTML = `<div class="card"><h1>🏥 Operation theatre</h1><p class="sub">Major OT follows the WHO Surgical Safety Checklist (sign in, time out, sign out) with pre- and post-operative checks; the minor OT / procedure room uses a short list.</p>
        <div class="row"><a class="btn" href="#/ot/new?kind=minor">+ Minor procedure</a><a class="btn" href="#/ot/new?kind=major">+ Major surgery</a></div>
        <div class="list">${list.map((x) => `<a class="item" href="#/ot/${x.id}"><span class="ic">${x.kind === 'major' ? '🏥' : '✂'}</span><span class="grow"><b>${esc(x.patientName)} · ${esc(x.procedure || '')}</b><small>${fmt(x.date)} · ${x.kind} · ${esc(x.surgeon || '')}</small></span><span class="end">${CL.otComplete(x) ? '<span class="pill ok">checklist complete</span>' : '<span class="pill warn">incomplete</span>'}</span></a>`).join('') || '<p class="sub">None yet.</p>'}</div></div>`;
      return;
    }
    const r = rec || {kind, checks: {}};
    view.innerHTML = `<div class="card"><h1>${kind === 'major' ? '🏥 Major surgery' : '✂ Minor procedure'}</h1>
      <div class="row"><div class="field grow"><label for="tname">Patient</label><input id="tname" value="${esc(r.patientName || '')}"></div><div class="field"><label for="tage">Age / sex</label><input id="tage" value="${esc(r.sexAge || '')}" style="width:7em"></div></div>
      <div class="row"><div class="field grow"><label for="tproc">Procedure</label><input id="tproc" value="${esc(r.procedure || '')}"></div><div class="field grow"><label for="tsurg">Surgeon / operator</label><input id="tsurg" value="${esc(r.surgeon || u.name || '')}"></div><div class="field grow"><label for="tanae">Anaesthesia</label><select id="tanae">${['Local', 'Spinal', 'General', 'Regional block', 'Sedation'].map((x) => `<option ${r.anaesthesia === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
      ${CL.otLists(kind).map((k) => `<div class="card"><h2>${esc(CL.OT[k].label)}</h2>${CL.OT[k].items.map((it, i) => `<label class="opt"><input type="checkbox" class="tck" data-k="${k}" data-i="${i}" ${((r.checks || {})[k] || [])[i] ? 'checked' : ''}> ${esc(it)}</label>`).join('')}</div>`).join('')}
      <div class="field"><label for="tnote">Notes (findings, complications, blood loss)</label><input id="tnote" value="${esc(r.note || '')}"></div>
      <div class="row"><button class="btn" id="tsave" type="button">Save</button></div></div>`;
    $('#tsave').addEventListener('click', async () => {
      if (!$('#tname').value.trim()) return toast('Give the patient\'s name.');
      const checks = {}; for (const k of CL.otLists(kind)) checks[k] = CL.OT[k].items.map((_, i) => !!($(`.tck[data-k="${k}"][data-i="${i}"]`) || {}).checked);
      const x = await S.save('otlist', {id: rec ? rec.id : undefined, facilityId: u.facilityId, kind, date: rec ? rec.date : C.today(), patientName: $('#tname').value.trim(), sexAge: $('#tage').value.trim(), procedure: $('#tproc').value.trim(), surgeon: $('#tsurg').value.trim(), anaesthesia: $('#tanae').value, checks, note: $('#tnote').value.trim(), by: u.name || ''});
      toast(CL.otComplete(x) ? 'Saved: checklist complete.' : 'Saved. Some checks are still open.'); doSync(false); go('#/ot');
    });
  }

  /* ---------- monthly facility checklist (MO / nursing officer) ---------- */
  function facCheckScreen() {
    const u = scope(), month = q('month') || C.today().slice(0, 7), id = 'fc_' + u.facilityId + '_' + month, rec = S.get('faccheck', id) || {answers: {}};
    crumbs([['Facility', '#/'], ['Monthly facility checklist', '']]);
    const sc = CL.facilityScore(rec.answers);
    const hist = S.list('faccheck').filter((x) => x.facilityId === u.facilityId).sort((a, b) => (a.month < b.month ? 1 : -1)).slice(0, 6);
    view.innerHTML = `<div class="card"><div class="row sb"><h1>✅ Facility checklist</h1><input id="fmonth" type="month" value="${month}"></div>
      <p class="sub">Filled once a month by the MO or nursing officer. Themes follow Kayakalp, NQAS and IPHS 2022 (a summary: use the official toolkits for assessment and certification). Yes = 2, partly = 1, no = 0.</p>
      ${sc.overall != null ? `<p><b>Score: ${sc.overall}%</b></p>` : ''}${hist.length > 1 ? `<p class="sub">Earlier: ${hist.map((h) => esc(h.month) + ' ' + (CL.facilityScore(h.answers).overall ?? '-') + '%').join(' · ')}</p>` : ''}</div>
      ${CL.FACILITY_CHECKS.map(([name, items], si) => `<div class="card"><h2>${esc(name)}${sc.sections[si].score != null ? ` <span class="pill ${sc.sections[si].score >= 80 ? 'ok' : sc.sections[si].score >= 50 ? 'warn' : 'red'}">${sc.sections[si].score}%</span>` : ''}</h2>
        <table class="vtable">${items.map((it, i) => { const k = si + '.' + i, a = rec.answers[k]; return `<tr><td>${esc(it)}</td><td>${['yes', 'partly', 'no'].map((x) => `<label class="opt"><input type="radio" name="f${k.replace('.', '_')}" value="${x}" data-k="${k}" ${a === x ? 'checked' : ''}> ${x}</label>`).join(' ')}</td></tr>`; }).join('')}</table></div>`).join('')}
      <div class="card"><div class="field"><label for="fact">Actions planned for the gaps</label><textarea id="fact" rows="3">${esc(rec.actions || '')}</textarea></div><div class="row"><button class="btn" id="fsave" type="button">Save</button></div></div>`;
    $('#fmonth').addEventListener('change', () => go('#/faccheck?month=' + $('#fmonth').value));
    $('#fsave').addEventListener('click', async () => {
      const answers = {}; $$('input[type=radio][data-k]').filter((x) => x.checked).forEach((x) => { answers[x.dataset.k] = x.value; });
      await S.save('faccheck', {id, facilityId: u.facilityId, facilityName: u.facilityName || '', month, answers, actions: $('#fact').value.trim(), by: (u.name || '') + (u.role ? ' (' + u.role + ')' : ''), date: C.today()});
      toast('Saved.'); doSync(false); route();
    });
  }

  /* ---------- how this phone is used: team, shop counter, family or department ---------- */
  function useHome() {
    crumbs([]);
    const m = useMode();
    if (scope().join && scope().join.status === 'pending' && (!checkJoin.at || Date.now() - checkJoin.at > 120e3)) { checkJoin.at = Date.now(); checkJoin(false); }
    const r = m === 'shop' ? shopHome() : m === 'agency' ? agencyHome() : m === 'clinic' ? clinicHome() : familyHome();
    if (m === 'family' && scope().familyId) { view.insertAdjacentHTML('afterbegin', remindersTodayCard()); bindTicks(); rxReminders().then((n) => { if (n && location.hash.replace(/^#\/?/, '') === '') route(); }); }
    if (m === 'shop' && scope().shopId) view.insertAdjacentHTML('beforeend', standingCard(EN.standing(EN.shopEvents(shopData(scope().shopId)), 'shop', gifts(), S.list('rewards').filter((x) => x.shopId === scope().shopId)), '#/points'));
    if ($('#jcheck')) $('#jcheck').addEventListener('click', () => checkJoin(true));
    return r;
  }
  function useCard() {
    const u = settings.use || {mode: 'team'};
    return `<div class="card"><h2>How this phone is used</h2>
      <p class="sub">Team: health staff and volunteers (everything). Shop counter: a shopkeeper records sales to card holders. Family: a mother records food bought, stock checks and meal photos. Shop and family phones can only upload these records, need a limited sync token (LIMITED_TOKENS on the server) and never receive anyone's data.</p>
      <div class="field"><label>Use</label><select id="umode"><option value="team">Team (health staff / volunteer)</option><option value="shop" ${u.mode === 'shop' ? 'selected' : ''}>Shop counter</option><option value="clinic" ${u.mode === 'clinic' ? 'selected' : ''}>Doctor / ANM / CHO at a facility</option><option value="agency" ${u.mode === 'agency' ? 'selected' : ''}>Department (municipal / panchayat, veterinary, water)</option><option value="family" ${u.mode === 'family' ? 'selected' : ''}>Family</option></select></div>
      <div id="ushop" ${u.mode === 'shop' ? '' : 'hidden'}><div class="field"><label>Shop code (scan the shop's QR from the health team)</label><input id="ushopid" value="${esc(u.shopId ? 'CG:L:' + u.shopId : '')}"></div>
        <div class="field"><label>Shop name</label><input id="ushopname" value="${esc(u.shopName || '')}"></div><div class="field"><label>Shop UPI ID (name@bank), for the payment QR</label><input id="uupi" value="${esc(u.upi || '')}"></div></div>
      <div id="uag" ${u.mode === 'agency' ? '' : 'hidden'}><p class="sub">Department and doctor / ANM phones connect by asking to join (Home → Connect); the health team approves.</p></div>
      <p class="sub" id="ujoinhint" ${u.mode === 'shop' || u.mode === 'family' ? '' : 'hidden'}>Leave the code empty to connect by asking to join (the volunteer approves), or fill it in if the health team gave you a code and token.</p>
      <div id="ufam" ${u.mode === 'family' ? '' : 'hidden'}><div class="field"><label>Family card code (scan your family card)</label><input id="ufamid" value="${esc(u.familyId ? 'CG:F:' + u.familyId : '')}"></div></div>
      <div class="row"><button class="btn small ghost" id="uscan" type="button">📷 Scan code</button><button class="btn small" id="usave">Save</button></div>
      <video id="cam" playsinline muted hidden style="width:100%;max-width:320px;border-radius:12px;background:#000"></video><canvas id="cv" hidden></canvas></div>`;
  }
  function bindUseCard() {
    const show = () => { const m = $('#umode').value; $('#ushop').hidden = m !== 'shop'; $('#ufam').hidden = m !== 'family'; $('#uag').hidden = !['agency', 'clinic'].includes(m); $('#ujoinhint').hidden = !['shop', 'family'].includes(m); };
    $('#umode').addEventListener('change', show);
    $('#uscan').addEventListener('click', () => scanInto($('#cam'), $('#cv'), (t) => { if ($('#umode').value === 'shop') $('#ushopid').value = t; else $('#ufamid').value = t; }));
    $('#usave').addEventListener('click', () => {
      const mode = $('#umode').value;
      const keep = settings.use && settings.use.mode === mode ? settings.use : {};
      if (mode === 'team') settings.use = {mode};
      else if (mode === 'agency' || mode === 'clinic') settings.use = Object.assign({}, keep, {mode});
      else if (mode === 'shop' && !$('#ushopid').value.trim()) settings.use = Object.assign({}, keep, {mode, shopName: $('#ushopname').value.trim() || keep.shopName || '', upi: $('#uupi').value.trim() || keep.upi || ''});
      else if (mode === 'family' && !$('#ufamid').value.trim()) settings.use = Object.assign({}, keep, {mode});
      else if (mode === 'shop') {
        const sc = ID.parseScan($('#ushopid').value), upi = $('#uupi').value.trim();
        if (sc.kind !== 'place') return toast('Scan the shop QR (it starts with CG:L:).');
        if (upi && !FD.UPI_RE.test(upi)) return toast('The UPI ID should look like name@bank.');
        settings.use = Object.assign({}, keep, {mode, shopId: sc.id, shopName: $('#ushopname').value.trim() || 'Shop', upi});
      } else {
        const sc = ID.parseScan($('#ufamid').value);
        if (sc.kind !== 'family') return toast('Scan the family card (it starts with CG:F:).');
        settings.use = Object.assign({}, keep, {mode, familyId: sc.id});
      }
      saveSettings(); toast('Saved.'); go('#/');
    });
  }

  function q(param) { return new URLSearchParams(location.hash.split('?')[1] || '').get(param); }
  function editScreen(kind, id) {
    const isNew = id === 'new' || !id;
    if (kind === 'staff') {
      const s = isNew ? {} : S.get('staff', id);
      crumbs([['Staff', '#/staff'], [isNew ? 'New' : s.name, '']]);
      return form({title: isNew ? 'Add staff / volunteer' : 'Edit ' + s.name, values: Object.assign({}, s, {envEntry: s.envEntry ? 'Yes' : 'No'}), list: [
        {key: 'name', label: 'Name', type: 'text', required: true, vital: true},
        {key: 'role', label: 'Role', type: 'select', options: ['Field staff', 'Volunteer', 'Supervisor', 'Admin'], required: true, vital: true},
        {key: 'phone', label: 'Phone', type: 'tel', vital: true}].concat(standalone() && (me() || {}).role === 'Admin' ? [
        {key: 'envEntry', label: 'May enter environmental measurements (environment team, or volunteer on request)', type: 'select', options: ['No', 'Yes']},
        {key: 'envUntil', label: 'Until (leave empty for no end date)', type: 'date'}] : []),
      top: standalone() ? '' : '<p class="sub">Permission to enter environmental measurements is given on the NAS admin page (Environment tab).</p>',
      onSave: async (v) => { if ('envEntry' in v) { v.envEntry = v.envEntry === 'Yes' || v.envEntry === true; v.envGrantedOn = v.envEntry ? C.today() : null; v.envGrantedBy = v.envEntry ? (me() || {}).name : null; v.envRequest = null; }
        const r = await S.save('staff', Object.assign({id: isNew ? undefined : id}, v)); if (!settings.staffId) { settings.staffId = r.id; saveSettings(); } toast('Saved.'); go(isNew && !S.list('grids').length ? '#/' : '#/staff'); }});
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
          if (g.boundary && C.hasPoint(v.gps) && !BD.inside(v.gps, g.boundary)) { const other = BD.gridOf(v.gps, S.list('grids')); warn.push('This point is outside grid ' + g.code + "'s boundary" + (other.inside ? ', inside grid ' + other.grid.code : '') + '.'); }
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
      if (isNew && !q('checked') && S.list('places').some((x) => x.type === q('type') && x.status !== 'closed')) return go('#/placefind?type=' + q('type') + '&grid=' + q('grid'));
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
          if (FD.isShop(r.type)) await S.save('shopgrade', Object.assign({id: 'sg_' + r.id, shopId: r.id, inspected: r.inspected}, CM.shopGrade(r)));
          toast(C.placeRisky(r) ? 'Saved. This place needs action: see Alerts.' : 'Saved.');
          if (isNew && q('link') && S.get('people', q('link'))) return go('#/person/' + q('link') + '?linkto=' + r.id);
          go('#/grid/' + p.gridId + '/places');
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
    const boss = PN.canReset(me());
    view.innerHTML = `<div class="card"><div class="row sb"><h1>Staff & volunteers</h1><a class="btn" href="#/edit/staff/new">+ Person</a></div>
      <div class="card"><h2>🔒 PINs</h2><div class="list">${S.list('staff').map((x) => `<div class="item"><span class="grow"><b>${esc(x.name)}</b><small>${x.pinHash ? 'PIN set ' + fmt(String(x.pinSetAt || '').slice(0, 10)) : 'no PIN yet: set at first use'}${x.pinResetBy ? ' · last reset by ' + esc(x.pinResetBy) : ''}</small></span>${boss && x.pinHash && x.id !== settings.staffId ? `<span class="end"><button class="btn small ghost" data-preset="${x.id}">Reset PIN</button></span>` : ''}</div>`).join('')}</div>${boss ? '' : '<p class="sub">A supervisor or admin can reset a forgotten PIN.</p>'}</div>
      <div class="list">${S.list('staff').map((s) => { const g = grids.filter((x) => x.staffId === s.id); return `<a class="item" href="#/edit/staff/${s.id}"><span class="ic">👤</span><span class="grow"><b>${esc(s.name)}</b><small>${esc(s.role || '')} · ${g.length} grid(s): ${esc(g.map((x) => x.code).join(', '))}</small>${EA.canEnter(s, C.today()) ? '<small>📟 may enter environmental measurements' + (s.envUntil ? ' until ' + fmt(s.envUntil) : '') + '</small>' : s.envRequest && s.envRequest.on ? '<small>📟 asked for environmental entry on ' + fmt(s.envRequest.on) + '</small>' : ''}</span></a>`; }).join('')}</div></div>
      <div class="card"><h2>Grid volunteers</h2><div class="list">${grids.map((g) => `<a class="item" href="#/edit/grid/${g.id}"><span class="grow"><b>${esc(g.code)}: ${esc(g.volunteerName || 'no volunteer yet')}</b><small>${esc(g.volunteerPhone || '')}</small></span></a>`).join('')}</div></div>`;
    $$('[data-preset]').forEach((b) => b.addEventListener('click', async () => {
      const x = S.get('staff', b.dataset.preset);
      if (!confirm('Reset the PIN of ' + x.name + '? They set a new one the next time they open a team phone.')) return;
      await S.save('staff', {id: x.id, pinHash: null, pinSalt: null, pinResetBy: me().name, pinResetAt: new Date().toISOString()}); toast('Reset.'); doSync(false); route();
    }));
  }

  async function settingsScreen() {
    crumbs([['Settings', '']]);
    const s = settings.sync, last = await S.getMeta('lastSync'), pend = (await S.pending()).length;
    const cols = S.COLLECTIONS;
    view.innerHTML = `<div class="card"><h1>Settings</h1>
      <h2>Training mode</h2><p class="sub">Practise with made-up data in a separate database that never syncs.</p>
      <div class="row"><button class="btn ${settings.training ? 'danger' : 'ghost'}" id="train">${settings.training ? 'Leave training mode' : 'Turn on training mode'}</button>${settings.training ? '<button class="btn ghost" id="demo">Load demo grid</button>' : ''}</div></div>
      ${useCard()}
      <div class="card"><h2>Sync</h2><p class="sub">Everything is saved on this phone first. Upload sends it to your team's CareGrid server (laptop, office PC, NAS or cloud). ${pend} change(s) waiting · last sync ${last ? new Date(last).toLocaleString('en-IN') : 'never'}.</p>
      ${settings.training ? '<p class="pill warn">Sync is off in training mode.</p>' : `<div class="field"><label>Server address</label><input id="surl" type="url" placeholder="http://192.168.1.10:8790" value="${esc(s.url)}"></div>
      <div class="field"><label>Sync token</label><input id="stok" type="password" value="${esc(s.token)}"></div>
      ${useMode() === 'team' ? (() => { const mine = S.list('grids').filter((g) => g.staffId && g.staffId === settings.staffId); return `<div class="field"><label>Data on this phone</label><select id="sgrids"><option value="mine">Only my grids (${mine.length ? esc(mine.map((g) => g.code).join(', ')) : 'none assigned yet'})</option><option value="all">All grids (supervisor, office)</option></select><div class="hint">Field phones keep only the houses, families and reports of the grids assigned to the person signed in. Less data on each phone, less exposure if a phone is lost, faster sync. Forms, staff, grid list and facility data come to every team phone. Changing this downloads again from the server.</div></div>`; })() : ''}
      <div class="field"><label>Daily upload time</label><input id="sat" type="time" value="${esc(s.uploadAt)}"><div class="hint">Recommended 17:00, after field work, on office Wi-Fi. The app also uploads when it opens if the last upload missed this time.</div></div>
      <div class="row"><button class="btn" id="ssave">Save and sync now</button></div>`}</div>
      <div class="card"><h2>Map background</h2><p class="sub">Streets (OpenStreetMap) and satellite (Esri) are built in. To use another licensed tile service (e.g. Google Map Tiles API with your key, or Bhuvan), paste its XYZ address with {z}/{x}/{y}.</p>
      <div class="row"><input id="tname" placeholder="Name" value="${esc(settings.tilesName || '')}" style="flex:1"><input id="turl" placeholder="https://…/{z}/{x}/{y}.png" value="${esc(settings.tiles || '')}" style="flex:3"><button class="btn small ghost" id="tsave">Save</button></div></div>
      <div class="card"><h2>Backup (locked with a recovery code)</h2><p class="sub">Keep a backup file in Google Drive or on a PC. Only the recovery code opens it. Write the code down and keep it safe.</p>
      <div class="row"><button class="btn" id="bk">Save backup file</button><label class="btn ghost">Restore from file<input type="file" id="rs" accept=".txt,.cgb" hidden></label></div></div>
      <div class="card"><h2>Export</h2><div class="row"><select id="xc">${cols.map((c) => `<option>${c}</option>`).join('')}</select><button class="btn small ghost" id="xcsv">CSV</button><button class="btn small ghost" id="xgeo">All grids map (GeoJSON)</button><button class="btn small ghost" id="xtrain">AI training table (grid-weeks)</button><button class="btn small ghost" id="xjson">Everything (JSON)</button></div>
      <p class="sub">GeoJSON and the training table leave out names and phone numbers.</p></div>
      <div class="card"><h2>About</h2><p class="sub">CareGrid ${FORM_VERSION} · device ${esc(S.device)} · Every question has a reason and a reference: tap ⓘ on any form, or see docs/QUESTIONS.md.</p></div>`;
    bindUseCard();
    $('#train').addEventListener('click', () => { settings.training = !settings.training; settings.staffId = ''; saveSettings(); location.hash = '#/'; location.reload(); });
    if ($('#demo')) $('#demo').addEventListener('click', loadDemo);
    if ($('#sgrids')) $('#sgrids').value = syncGridMode();
    if ($('#ssave')) $('#ssave').addEventListener('click', async () => {
      Object.assign(settings.sync, {mode: $('#surl').value ? 'http' : 'none', url: $('#surl').value.trim(), token: $('#stok').value.trim(), uploadAt: $('#sat').value || '17:00'});
      if ($('#sgrids')) settings.syncGrids = $('#sgrids').value;
      saveSettings();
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
    try {
      const m = useMode();
      if (m === 'team') {
        // A team phone keeps only its own grids (unless set to all grids). When the set changes, download again from the start and drop what is no longer ours.
        let sent = 0, got = 0, dropped = 0;
        for (let round = 0; round < 2; round++) {
          const want = syncGrids(), key = JSON.stringify(want), changed = key !== ((await S.getMeta('gridsKey')) || 'null');
          if (round && !changed) break;
          if (changed) await S.setMeta('cursor', 0);
          const r = await SY.run(S, Object.assign({}, settings.sync, {grids: want}));
          sent += r.sent; got += r.received;
          if (changed) { dropped += await tidyGrids(want); await S.setMeta('gridsKey', key); }
        }
        toast(`Synced: ${sent} sent, ${got} received${dropped ? ', ' + dropped + ' records of other grids removed from this phone' : ''}.`);
      } else { const r = await SY.run(S, Object.assign({}, settings.sync, {only: CM.SENDS[m] || SHOP_COLS, receive: CM.RECEIVES[m] || []})); toast(`Synced: ${r.sent} sent, ${r.received} received.`); }
    } catch (e) { if (loud) toast('Sync failed: ' + e.message + ' Data is safe on this phone.'); }
    $('#syncbtn').textContent = 'Sync';
    scheduleReminders();
  }
  /** Which grids this team phone keeps: null = all (supervisors, office); else the ids of the grids assigned to the person signed in. */
  function syncGridMode() { return settings.syncGrids || (PN.canReset(me()) ? 'all' : 'mine'); }
  function syncGrids() { return syncGridMode() === 'all' ? null : S.list('grids').filter((g) => g.staffId && g.staffId === settings.staffId).map((g) => g.id).sort(); }
  /** Remove from this phone (not from the server) records of grids it no longer keeps; never ones still waiting to be sent. */
  async function tidyGrids(want) {
    if (!want) return 0;
    const wait = new Set((await S.pending()).map((c) => c.id)), all = S.dump(), drop = [];
    for (const c of S.COLLECTIONS) for (const r of all[c] || []) { const g = CM.gridOfRecord(r, S.find); if (g && !want.includes(g) && !wait.has(r.id)) drop.push(r.id); }
    return S.forget(drop);
  }
  async function autoSync() { if (navigator.onLine !== false && SY.due(settings.sync, await S.getMeta('lastSync'))) doSync(false); }

  function notFound() { view.innerHTML = '<div class="card empty">Not found. <a href="#/">Go home</a></div>'; }

  /* ---------- router ---------- */
  async function route() {
    if (map && !location.hash.includes('/map')) { map.remove(); map = null; }
    const [path] = location.hash.replace(/^#/, '').split('?');
    const p = path.split('/').filter(Boolean);
    atPlace = q('at') ? S.get('places', q('at')) || null : null;
    stopCamera();
    regTypes();
    $('#who').textContent = me() ? me().name : 'Field app';
    $('#trainflag').hidden = !settings.training;
    window.scrollTo(0, 0);
    if (useMode() !== 'team') {
      const m = useMode(), R = {settings: settingsScreen, join: joinScreen};
      if (m === 'family' || m === 'shop') Object.assign(R, {points: pointsScreen});
      if (m === 'family') Object.assign(R, {reminders: remindersScreen, buy: buyScreen, pantry: () => pantryScreen(settings.use.familyId), meal: () => mealScreen(settings.use.familyId), report: reportScreen, request: requestScreen, shops: shopsScreen, order: () => orderScreen(p[1]), mine: mineScreen});
      if (m === 'shop' && settings.use.shopId) Object.assign(R, {buy: buyScreen, orders: shopOrdersScreen, catalog: catalogScreen, credit: creditScreen, sales: salesScreen, poster: posterScreen, shopinfo: shopInfoScreen});
      if (m === 'agency' && settings.use.agency) R.fix = () => fixScreen(p[1]);
      if (m === 'clinic' && settings.use.facilityId) Object.assign(R, {consult: () => consultScreen(p[1]), consultask: consultAskScreen, opd: () => (p[1] === 'new' ? opdNewScreen() : p[1] ? opdScreen(p[1]) : opdListScreen()),
        pharmacy: pharmacyScreen, dispense: () => dispenseScreen(p[1]), lab: labScreen, stock: clinicStockScreen, store: () => storeScreen(p[1]), daily: dailyScreen,
        nursing: nursingScreen, nurse: () => (p[1] === 'new' ? nurseNewScreen() : nurseScreen(p[1])), ot: () => otScreen(p[1]), faccheck: facCheckScreen});
      if (m === 'family') R.meds = medsScreen;
      $('#who').textContent = m === 'shop' ? 'Shop' : m === 'agency' ? 'Department' : m === 'clinic' ? (settings.use.facilityName || 'Clinic') : 'Family';
      return R[p[0]] ? R[p[0]]() : useHome();
    }
    if (me() && unlocked !== settings.staffId) return lockScreen();
    if (!p.length) return home();
    if (!me() && p[0] !== 'edit' && p[0] !== 'settings') return home();
    switch (p[0]) {
      case 'pin': return pinScreen();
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
      case 'cards': return cardsScreen();
      case 'scan': return scanScreen();
      case 'record': return recordScreen(p[1]);
      case 'register': return registerScreen(p[1]);
      case 'stock': return stockScreen();
      case 'store': return storeScreen(p[1]);
      case 'plan': return planScreen();
      case 'sitetypes': return sitetypesScreen();
      case 'placefind': return placeFindScreen();
      case 'inbox': return inboxScreen();
      case 'opd': return opdScreen(p[1]);
      case 'facreports': return facReportsScreen();
      case 'reminders': return remindersScreen();
      case 'points': return pointsScreen();
      case 'consult': return p[1] === 'new' ? consultNewScreen() : consultScreen(p[1]);
      case 'food': return foodScreen(p[1]);
      case 'buy': return buyScreen();
      case 'pantry': return pantryScreen(p[1]);
      case 'meal': return mealScreen(p[1]);
      case 'sitetype': return sitetypeScreen(p[1]);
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
  scheduleReminders();
})();
