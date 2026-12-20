/* Identification without biometrics.
   - QR health card: the QR holds only a random record code ("CG:P:<id>" / "CG:F:<id>"), never a name or health data,
     so a lost card reveals nothing. Scanning it at a house, school, workplace or Anganwadi opens the same record.
   - IDs people already carry (with consent): MCP / RCH ID, ABHA number, school PEN / roll number, e-Shram UAN, ESI IP number.
     Aadhaar numbers are NOT stored (Aadhaar Act restrictions; not needed for care).
   - lookup(): one search box that accepts a QR text, an HDSS ID or any of the numbers above. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js')) : factory(root.CG.core);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.ids = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core) {
  'use strict';
  const digits = (s) => String(s || '').replace(/\D/g, '');
  /** ID types. `len` is the usual digit count, used only to warn (formats differ by state and year). */
  const ID_TYPES = [
    {key: 'rchId', label: 'RCH ID / MCP card number', len: [12], who: 'Pregnant women and children under 5'},
    {key: 'abha', label: 'ABHA number (Ayushman Bharat health account)', len: [14], who: 'Anyone who has one'},
    {key: 'pen', label: 'School PEN / UDISE+ student ID', len: [11, 12], who: 'School children'},
    {key: 'eshram', label: 'e-Shram UAN', len: [12], who: 'Unorganised workers'},
    {key: 'esiNo', label: 'ESI insurance (IP) number', len: [10], who: 'ESI-covered workers'}
  ];
  /** Warning text if a number does not look right (never blocks saving). */
  function check(key, value) {
    const t = ID_TYPES.find((x) => x.key === key);
    if (!t || !value) return '';
    const n = digits(value).length;
    return t.len.includes(n) ? '' : `${t.label} usually has ${t.len.join(' or ')} digits; you entered ${n}. Check the card.`;
  }
  const qrText = (kind, id) => `CG:${kind === 'family' ? 'F' : kind === 'place' ? 'L' : 'P'}:${id}`;
  /** Parse a scanned QR / typed text. Returns {kind, id} for CareGrid codes, {kind:'text', text} otherwise. */
  function parseScan(s) {
    const t = String(s || '').trim();
    const m = /^CG:([PFL]):([A-Za-z0-9_-]+)$/.exec(t);
    if (m) return {kind: m[1] === 'F' ? 'family' : m[1] === 'L' ? 'place' : 'person', id: m[2]};
    return {kind: 'text', text: t};
  }
  /** Find people by QR, HDSS ID or any stored ID number. Returns [{person, by}]. */
  function lookup(s, people, families) {
    const p = parseScan(s);
    const live = (people || []).filter((x) => x.status !== 'merged');
    if (p.kind === 'person') { const x = live.find((y) => y.id === p.id) || (people || []).find((y) => y.id === p.id); if (x && x.status === 'merged') return lookup(qrText('person', x.mergedInto), people, families); return x ? [{person: x, by: 'QR card'}] : []; }
    if (p.kind === 'family') return live.filter((y) => y.familyId === p.id).map((y) => ({person: y, by: 'Family QR card'}));
    if (p.kind === 'place') return [];
    const t = p.text.toUpperCase().replace(/\s+/g, ''), d = digits(p.text);
    const out = [];
    for (const x of live) {
      if (x.hdssId && x.hdssId.toUpperCase().replace(/\s+/g, '') === t) { out.push({person: x, by: 'HDSS ID'}); continue; }
      if (d.length >= 6) { const k = ID_TYPES.find((it) => digits(x[it.key]) === d); if (k) out.push({person: x, by: k.label}); }
    }
    return out;
  }
  /** Cards to print for a set of people: one per person, grouped by family (family card first). */
  function cards(people, families, houses, grids) {
    const out = [];
    const byFam = {};
    for (const p of people.filter((x) => x.status !== 'merged' && (!x.status || x.status === 'active'))) (byFam[p.familyId || 'none'] = byFam[p.familyId || 'none'] || []).push(p);
    for (const [fid, list] of Object.entries(byFam)) {
      const f = (families || []).find((x) => x.id === fid), h = f && (houses || []).find((x) => x.id === f.houseId), g = h && (grids || []).find((x) => x.id === h.gridId);
      const where = [g && g.code, h && 'House ' + h.houseNo].filter(Boolean).join(' · ');
      if (f) out.push({kind: 'family', id: f.id, qr: qrText('family', f.id), title: 'Family of ' + (f.head || ''), sub: where, lines: list.map((p) => p.name)});
      for (const p of list.sort((a, b) => (a.personNo || 0) - (b.personNo || 0))) out.push({kind: 'person', id: p.id, qr: qrText('person', p.id), title: p.name, sub: [p.hdssId, where].filter(Boolean).join(' · '), lines: []});
    }
    return out;
  }
  return {ID_TYPES, check, qrText, parseScan, lookup, cards};
});
