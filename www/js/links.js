/* One person, many settings.
   The same person is met at home (house-to-house), at work, at school and at the Anganwadi. Rules:
   1. ONE person record. Settings are LINKS (person ↔ place with a role), never copies of the person.
   2. Before creating a person at a place, SEARCH everyone (name, age, sex, phone, father / mother name) and link if found.
   3. If not found, create the person as "house not known yet" (unlocated); the house visit later finds them and MERGES.
   4. Every form / screening is saved on the person with WHERE it was done (setting), so nothing is repeated:
      a BP check at the workplace counts at home too, and the due list is the same everywhere.
   5. Each place is linked to the health facility that serves it (school → RBSK team / PHC, Anganwadi → sub-centre,
      workplace → ESI dispensary / occupational health clinic), so referrals from that setting go to the right place.
   6. People met first at a school, workplace, Anganwadi, health camp or anywhere else carry what helps find them later:
      parent / spouse name, phone, village or area, and any ID (PEN, MCP / RCH, ABHA, e-Shram, ESI, camp token).
      The same ID number is an exact match. Each house page lists "met elsewhere, may live here" (houseCandidates),
      and settling the person into a family gives them their HDSS ID (settle). A QR card can be given on the spot. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js')) : factory(root.CG.core);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.links = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core) {
  'use strict';
  /** Roles a person can have at each kind of place, the ID used there, and the service the linked facility should have. */
  const ROLES = {
    workplace: {roles: ['Worker', 'Contract / migrant worker', 'Supervisor / owner'], idLabel: 'Employee / e-Shram / ESI number', service: 'Occupational health clinic', alt: ['ESI dispensary / hospital', 'NCD screening and drugs'], facilityWhy: 'Workers\' periodic and pre-placement exams, ESI care and injury treatment.'},
    school: {roles: ['Student', 'Teacher', 'Staff'], idLabel: 'Class, section and roll number (or UDISE student ID)', service: 'DEIC (child development)', alt: ['NCD screening and drugs', 'Immunisation'], facilityWhy: 'PHC whose RBSK mobile health team screens this school; the DEIC takes the referrals.'},
    anganwadi: {roles: ['Child enrolled (0-6)', 'Pregnant woman', 'Lactating mother', 'Adolescent girl', 'Anganwadi worker', 'Anganwadi helper'], idLabel: 'Poshan Tracker / MCP card number', service: 'Immunisation', alt: ['ANC', 'DEIC (child development)'], facilityWhy: 'Sub-centre / AAM that runs the VHSND and immunisation session here; NRC for SAM.'},
    camp: {roles: ['Attendee', 'Volunteer / staff'], idLabel: 'Camp token / registration number', service: 'NCD screening and drugs', alt: ['Free medicines'], facilityWhy: 'Referrals from the camp go to the nearest facility with the service.'},
    hostel: {roles: ['Resident', 'Staff'], idLabel: 'Room / admission number', service: 'NCD screening and drugs', alt: [], facilityWhy: 'Nearest PHC for outbreaks in residents.'},
    gathering: {roles: ['Member / regular visitor'], idLabel: '', service: '', alt: [], facilityWhy: ''}
  };
  const linkable = (type) => !!ROLES[type];
  /** Suggested facility for a place: the first service in order of preference found within maxM (default 15 km), else the nearest of any of them. */
  function suggestFacility(place, facilities, maxM) {
    const R = ROLES[place.type];
    if (!R) return null;
    const found = [R.service].concat(R.alt).filter(Boolean).map((s) => core.nearestFacility(place, facilities, s)).filter(Boolean);
    return found.find((f) => f.d <= (maxM || 15000)) || found.sort((a, b) => a.d - b.d)[0] || core.nearestFacility(place, facilities);
  }

  /* ---------- name matching (Indian names, different spellings) ---------- */
  const TITLES = /\b(mr|mrs|ms|dr|smt|sri|shri|kum|kumari|master|baby|late|w\/o|s\/o|d\/o|c\/o)\b\.?/g;
  /** Lower-case, drop titles and initials, and fold common spelling variants (aa→a, ee→i, th→t, w→v, double letters). */
  function normName(n) {
    return String(n || '').toLowerCase().replace(TITLES, ' ').replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1)
      .map((w) => w.replace(/(.)\1+/g, '$1').replace(/aa/g, 'a').replace(/ee|ie/g, 'i').replace(/oo|ou/g, 'u').replace(/th/g, 't').replace(/dh/g, 'd').replace(/bh/g, 'b').replace(/kh/g, 'k').replace(/sh/g, 's').replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j').replace(/y$/, 'i').replace(/a$/, ''))
      .sort().join(' ');
  }
  function lev(a, b) {
    const d = Array.from({length: a.length + 1}, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  /** 0-1 similarity of two names after normalising (word order ignored, one name may be shorter). */
  function nameSim(a, b) {
    const x = normName(a), y = normName(b);
    if (!x || !y) return 0;
    if (x === y) return 1;
    const xs = x.split(' '), ys = y.split(' ');
    const [short, long] = xs.length <= ys.length ? [xs, ys] : [ys, xs];
    const per = short.map((w) => Math.max(...long.map((v) => 1 - lev(w, v) / Math.max(w.length, v.length))));
    const s = (per.reduce((t, v) => t + v, 0) / short.length + Math.min(...per)) / 2; // every word must match, not just one shared surname
    return Math.round(s * (short.length === long.length ? 1 : 0.92) * 100) / 100;
  }
  const digits = (s) => String(s || '').replace(/\D/g, '').slice(-10);
  /** Rank possible matches for a person met somewhere. q: {name, dob or age, sex, phone, parent}. Returns [{person, score, why[]}]. */
  const ID_KEYS = ['pen', 'rchId', 'abha', 'eshram', 'esiNo'];
  const ID_NAMES = {pen: 'school PEN', rchId: 'MCP / RCH ID', abha: 'ABHA number', eshram: 'e-Shram UAN', esiNo: 'ESI number'};

  /** People met elsewhere (house not known) who may live in this house: parent / spouse name matches a member,
      same phone as a member, or the same ID. Also says whether one of the members may be the same person (then merge).
      Returns [{person, score, why, same: {person, score} | null}], best first. */
  function houseCandidates(members, unlocated, opts) {
    opts = opts || {};
    const out = [];
    for (const u of unlocated || []) {
      if (!u.unlocated || u.status === 'merged') continue;
      let score = 0;
      const why = [];
      const parent = u.parentName && members.find((m) => nameSim(u.parentName, m.name) >= 0.8);
      if (parent) { score += 60; why.push('parent / spouse ' + parent.name + ' lives here'); }
      const ph = digits(u.phone);
      if (ph.length >= 10 && members.some((m) => digits(m.phone) === ph)) { score += 60; why.push('same phone as a member'); }
      if (u.area && opts.area && nameSim(u.area, opts.area) >= 0.8) { score += 10; why.push('same village / area'); }
      const same = findMatches(u, members.filter((m) => !m.unlocated), {min: 70, limit: 1, parentOf: opts.parentOf})[0] || null;
      if (same) { score = Math.max(score, same.score); why.push('may be ' + same.person.name + ' (' + same.why.join(', ') + ')'); }
      if (score >= 60) out.push({person: u, score: Math.min(100, score), why, same});
    }
    return out.sort((a, b) => b.score - a.score);
  }

  /** Patch that settles a person met elsewhere into a family: house, family, grid, next person number and HDSS ID. */
  function settle(person, to) {
    const nums = (to.members || []).map((m) => +m.personNo || 0);
    const personNo = Math.max(0, ...nums) + 1;
    const hdssId = core.hdss({village: to.grid.villageCode, ward: to.grid.ward, house: to.house.houseNo, person: personNo, sex: person.sex});
    return {id: person.id, houseId: to.house.id, familyId: to.family.id, gridId: to.house.gridId, relation: to.relation || person.relation || '', personNo, hdssId,
      unlocated: false, settledOn: to.on || core.today(),
      history: (person.history || []).concat({date: to.on || core.today(), type: 'settled', toHouse: to.house.id, toFamily: to.family.id, metAt: person.metAt || ''})};
  }

  /** Places already in the app, nearest first (or best name match first when the user types).
      point: where the user is (GPS), or a guess (the person's house, the grid centre). Includes places imported from
      government lists (UDISE+ schools, ICDS Anganwadis). Returns [{place, d (metres or null), nameScore, likelySame}]. */
  function nearbyPlaces(point, places, opts) {
    opts = opts || {};
    const q = String(opts.q || '').trim().toLowerCase();
    const out = [];
    for (const p of places || []) {
      if (p.status === 'closed' || p.status === 'merged' || p.deleted) continue;
      if (opts.types && !opts.types.includes(p.type)) continue;
      const d = point && core.hasPoint(point) && core.hasPoint(p) ? Math.round(core.distance(point, p)) : null;
      const nm = String(p.name || '').toLowerCase();
      const ns = q ? Math.max(nameSim(q, nm), nm.includes(q) ? 1 : 0, ...String((p.fields || {}).code || '').toLowerCase() === q ? [1] : [0]) : null;
      if (q && ns < 0.5) continue;
      if (opts.maxM && d != null && d > opts.maxM && !q) continue;
      out.push({place: p, d, nameScore: ns, likelySame: d != null && d <= 150});
    }
    out.sort((a, b) => (q ? b.nameScore - a.nameScore : 0) || (a.d == null) - (b.d == null) || (a.d || 0) - (b.d || 0));
    return out.slice(0, opts.limit || 20);
  }

  function findMatches(q, people, opts) {
    opts = opts || {};
    const on = opts.on || core.today();
    const qAge = q.dob ? core.ageDays(q.dob, on) / 365.25 : q.age != null && q.age !== '' ? +q.age : null;
    const out = [];
    for (const p of people || []) {
      if (p.id === q.id || p.status === 'merged') continue;
      const sameId = ID_KEYS.find((k) => q[k] && p[k] && String(q[k]).replace(/\s/g, '') === String(p[k]).replace(/\s/g, ''));
      if (sameId) { out.push({person: p, score: 100, why: ['same ' + ID_NAMES[sameId]]}); continue; }
      const ns = nameSim(q.name, p.name);
      if (ns < 0.6) continue;
      let score = ns * 60;
      const why = [ns === 1 ? 'same name' : 'similar name (' + Math.round(ns * 100) + '%)'];
      if (q.sex && p.sex) { if (q.sex === p.sex) score += 10; else { score -= 40; why.push('different sex'); } }
      const pAge = p.dob ? core.ageDays(p.dob, on) / 365.25 : null;
      if (qAge != null && pAge != null) {
        const gap = Math.abs(qAge - pAge), tol = qAge < 5 ? 0.5 : qAge < 18 ? 1.5 : 3;
        if (gap <= tol) { score += 20; why.push('age matches'); } else if (gap > tol * 2) { score -= 30; why.push('age differs by ' + Math.round(gap) + ' y'); }
      }
      if (q.phone && digits(q.phone).length >= 10 && digits(q.phone) === digits(p.phone)) { score += 25; why.push('same phone'); }
      if (q.parent && opts.parentOf) { const pn = opts.parentOf(p); if (pn && nameSim(q.parent, pn) >= 0.8) { score += 15; why.push('parent name matches'); } }
      if (q.gridId && p.gridId === q.gridId) { score += 5; why.push('same grid'); }
      out.push({person: p, score: Math.max(0, Math.min(100, Math.round(score))), why});
    }
    return out.filter((m) => m.score >= (opts.min || 50)).sort((a, b) => b.score - a.score).slice(0, opts.limit || 8);
  }

  /* ---------- links ---------- */
  const isOpen = (l, on) => !l.until || l.until >= (on || core.today());
  /** Current members of a place: [{link, person}]. */
  function roster(placeId, links, getPerson, on) {
    return (links || []).filter((l) => l.placeId === placeId && isOpen(l, on) && !l.deleted).map((l) => ({link: l, person: getPerson(l.personId)})).filter((x) => x.person && x.person.status !== 'merged');
  }
  /** All places a person is linked to (open links first). */
  function placesOf(personId, links, on) { return (links || []).filter((l) => l.personId === personId && !l.deleted).sort((a, b) => (isOpen(a, on) === isOpen(b, on) ? 0 : isOpen(a, on) ? -1 : 1)); }
  /** Build a link record. */
  function makeLink(person, place, role, extra) {
    return Object.assign({personId: person.id, placeId: place.id, placeType: place.type, gridId: place.gridId, homeGridId: person.gridId || null, role, since: core.today(), until: null}, extra || {});
  }

  /* ---------- merge two records of the same person ---------- */
  const uniq = (a) => [...new Set(a)];
  const byDate = (a) => a.slice().sort((x, y) => (x.date < y.date ? -1 : 1));
  /** Merge `drop` into `keep`. Keeps the located (house) record; fills blanks; unions vaccines, growth, conditions, history.
      Returns {keep: patch for the kept record, drop: patch that marks the other as merged}. Re-point events, visits, responses
      and links with relink(). */
  function merge(keep, drop) {
    if (!keep.houseId && drop.houseId) [keep, drop] = [drop, keep];
    const patch = {id: keep.id};
    for (const k of ['dob', 'sex', 'phone', 'lmp', 'delivered', 'personNo', 'tobacco', 'disability']) if ((keep[k] == null || keep[k] === '') && drop[k] != null && drop[k] !== '') patch[k] = drop[k];
    const vac = Object.assign({}, drop.vaccines || {}, keep.vaccines || {});
    for (const [k, d] of Object.entries(drop.vaccines || {})) if (keep.vaccines && keep.vaccines[k] && d < keep.vaccines[k]) vac[k] = d; // earliest recorded date
    if (Object.keys(vac).length) patch.vaccines = vac;
    const growth = byDate([].concat(keep.growth || [], drop.growth || [])).filter((g, i, a) => !i || g.date !== a[i - 1].date);
    if (growth.length) patch.growth = growth;
    const conds = uniq([].concat(keep.conditions || [], drop.conditions || [])).filter((c) => c !== 'none');
    if (conds.length) patch.conditions = conds;
    patch.unlocated = false;
    patch.history = (keep.history || []).concat(drop.history || [], {date: core.today(), type: 'merge', reason: 'Same person as record ' + (drop.hdssId || drop.id) + (drop.metAt ? ' (met at ' + drop.metAt + ')' : '')});
    return {keep: patch, drop: {id: drop.id, status: 'merged', mergedInto: keep.id, history: (drop.history || []).concat({date: core.today(), type: 'merge', reason: 'Merged into ' + (keep.hdssId || keep.id)})}, keepId: keep.id, dropId: drop.id};
  }
  /** Records (from any collection) that point at dropId and must be re-pointed to keepId: [{collection, patch}]. */
  function relink(dropId, keepId, data) {
    const out = [];
    for (const e of data.events || []) if (e.personId === dropId) out.push({collection: 'events', patch: {id: e.id, personId: keepId}});
    for (const v of data.visits || []) if (v.targetType === 'person' && v.targetId === dropId) out.push({collection: 'visits', patch: {id: v.id, targetId: keepId}});
    for (const r of data.responses || []) if (r.targetType === 'person' && r.targetId === dropId) out.push({collection: 'responses', patch: {id: r.id, targetId: keepId}});
    const kept = new Set((data.links || []).filter((l) => l.personId === keepId && !l.deleted).map((l) => l.placeId + '|' + l.role));
    for (const l of data.links || []) if (l.personId === dropId) out.push({collection: 'links', patch: kept.has(l.placeId + '|' + l.role) ? {id: l.id, deleted: true} : {id: l.id, personId: keepId}}); // same place and role twice: keep one
    for (const t of data.tasks || []) if (t.targetType === 'person' && t.targetId === dropId) out.push({collection: 'tasks', patch: {id: t.id, targetId: keepId}});
    return out;
  }
  /** Where things were done, for a person's page: counts of responses / visits by setting. */
  function settingsSeen(responses, visits) {
    const c = {};
    for (const x of [].concat(responses || [], visits || [])) { const s = x.setting || 'Home visit'; c[s] = (c[s] || 0) + 1; }
    return c;
  }
  return {nearbyPlaces, ID_KEYS, houseCandidates, settle, ROLES, linkable, suggestFacility, normName, nameSim, findMatches, roster, placesOf, makeLink, isOpen, merge, relink, settingsSeen};
});
