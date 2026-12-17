/* Form rules that save the field worker time. Pure functions, tested in test/forms.test.js.
   - which questions to show (vital first, skip logic by age and sex)
   - prefills: next number, sex from relation, phone from family, answers shared across a grid
   - quick derived values: date of birth from age, crowding, HDSS number, "card seen" vaccines
   - validation that stops impossible answers early (CRHA style) */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./questions.js'), require('./vaccines.js'))
    : factory(root.CG.core, root.CG.questions, root.CG.vaccines);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.forms = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, Q, vax) {
  'use strict';

  /** Context the skip rules read: age in years, sex, and the answers so far. */
  function context(values) {
    const v = values || {};
    const ageDays = v.dob ? core.ageDays(v.dob) : null;
    return Object.assign({}, v, {age: ageDays == null ? null : ageDays / 365.25});
  }
  /** Is a question shown for these answers? Questions with an age rule wait until age is known. */
  function visible(q, values) {
    if (!q.when) return true;
    const c = context(values);
    try { return !!q.when(c); } catch (e) { return false; }
  }
  /** Split a form into the vital questions (always on screen) and the extra ones ("More details"). */
  function split(list, values) {
    const shown = list.filter((q) => visible(q, values));
    return {vital: shown.filter((q) => q.vital), extra: shown.filter((q) => !q.vital)};
  }

  /** Next free number in a list of records (house numbers in a grid, person numbers in a house). */
  function nextNumber(records, key) {
    const used = (records || []).map((r) => +r[key]).filter(Number.isFinite);
    return used.length ? Math.max(...used) + 1 : 1;
  }
  /** Prefill a new house: next number, and the 'grid' answers copied from the last house saved in this grid. */
  function newHouse(gridHouses) {
    const out = {houseNo: nextNumber(gridHouses, 'houseNo')}, copied = [];
    const last = (gridHouses || []).slice().sort((a, b) => ((a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1))[0];
    if (last) for (const q of Q.HOUSE) if (q.prefill === 'grid' && last[q.key] != null && last[q.key] !== '') { out[q.key] = last[q.key]; copied.push(q.key); }
    return {values: out, copied};
  }
  /** Prefill a new person: next person number in the house, phone from the family, Head if first in the family. */
  function newPerson(housepeople, family) {
    const familyPeople = (housepeople || []).filter((p) => family && p.familyId === family.id);
    const v = {personNo: nextNumber(housepeople, 'personNo'), relation: familyPeople.length ? '' : 'Head'};
    if (!familyPeople.length && family && family.head) v.name = family.head;
    if (family && family.phone) v.phone = family.phone;
    return v;
  }
  /** Sex from relation ('' when the relation does not say). */
  const sexFromRelation = (rel) => Q.RELATIONS[rel] || '';
  /** Date of birth from age in years (1 July of that year if only years are known, the usual census convention), or from months for babies. */
  function dobFromAge(years, months, on) {
    const d = core.parseDate(on || core.today());
    if (months != null && months !== '' && (!years || +years < 2)) return core.isoDate(new Date(d.getFullYear(), d.getMonth() - (+years || 0) * 12 - +months, 15));
    if (years == null || years === '' || !(+years >= 0)) return '';
    return (d.getFullYear() - Math.round(+years)) + '-07-01';
  }
  /** "Card seen, up to date": mark every vaccine already due as given on its due date (approximate, flagged). */
  function vaccinesUpToDate(child, on) {
    const out = Object.assign({}, child.vaccines || {});
    // Walk the schedule in order so later doses see the earlier ones.
    for (let pass = 0; pass < 4; pass++) {
      for (const s of vax.status(Object.assign({}, child, {vaccines: out}), on, {soonDays: 0})) {
        if (!out[s.id] && (s.state === 'due' || s.state === 'overdue')) out[s.id] = s.due;
      }
    }
    return out;
  }
  /** People per sleeping room and square feet per person, with a plain flag. */
  function crowding(house, peopleCount) {
    const n = +peopleCount || 0;
    const perRoom = house.rooms > 0 && n ? Math.round((n / house.rooms) * 10) / 10 : null;
    const sqftPer = house.areaSqft > 0 && n ? Math.round(house.areaSqft / n) : null;
    return {perRoom, sqftPer, overcrowded: (perRoom != null && perRoom > 3) || (sqftPer != null && sqftPer < 50)};
  }

  /** Check a filled form. Returns {key: message} for problems; empty object if fine. */
  function validate(list, values, extra) {
    const err = {};
    const v = values || {};
    for (const q of list) {
      if (!visible(q, v)) continue;
      const x = v[q.key];
      if (q.required && (x == null || x === '' || (Array.isArray(x) && !x.length))) err[q.key] = 'Needed';
      if (q.type === 'number' && x !== '' && x != null && !(+x >= 0)) err[q.key] = 'Enter a number (0 or more)';
      if (q.type === 'conditions' && Array.isArray(x) && x.length) { const m = core.checkTicks(x); if (m) err[q.key] = m; }
    }
    if (v.containersPositive != null && v.containersWet != null && +v.containersPositive > +v.containersWet) err.containersPositive = 'Cannot be more than the containers checked';
    if (v.dob && v.dob > core.today()) err.dob = 'Date of birth is in the future';
    if (v.dob && core.ageDays(v.dob) > 120 * 365.25) err.dob = 'Age over 120 years: check';
    if (v.lmp) { const g = core.daysBetween(v.lmp, core.today()); if (g < 0 || g > 300) err.lmp = 'LMP must be within the last 10 months'; }
    if (v.relation && v.sex && sexFromRelation(v.relation) && sexFromRelation(v.relation) !== v.sex) err.sex = 'Does not match the relation (' + v.relation + ')';
    if (extra && extra.personNoTaken && extra.personNoTaken.includes(+v.personNo)) err.personNo = 'This number is already used in this house';
    if (extra && extra.houseNoTaken && extra.houseNoTaken.includes(+v.houseNo)) err.houseNo = 'This house number is already used in this grid';
    return err;
  }
  /* ---------- family changes at revisits (moves, splits, exits). Nothing is deleted; every change is kept in history ---------- */
  const EXIT_REASONS = ['Migrated out (left the grid)', 'Died', 'Married out', 'Duplicate record (merged)', 'Refused to continue'];
  /** Move a person to another family (and maybe another house). The HDSS ID given at registration stays the same. */
  function movePerson(person, to, reason, on) {
    const step = {date: on || core.today(), type: 'move', fromHouse: person.houseId, fromFamily: person.familyId, toHouse: to.houseId, toFamily: to.familyId, gridFrom: person.gridId, gridTo: to.gridId || person.gridId, reason: reason || ''};
    return Object.assign({}, person, {houseId: to.houseId, familyId: to.familyId, gridId: to.gridId || person.gridId, relation: to.relation || person.relation, history: (person.history || []).concat(step)});
  }
  /** Close a person's record (migrated, died...). They stay in the data, out of counts and visit plans. */
  function exitPerson(person, reason, on) {
    return Object.assign({}, person, {status: reason === 'Died' ? 'died' : 'left', exit: {date: on || core.today(), reason}, history: (person.history || []).concat({date: on || core.today(), type: 'exit', reason})});
  }
  /** Back in the grid (or joined: in-migration). */
  function returnPerson(person, to, on) {
    const p = to ? movePerson(person, to, 'Came back', on) : Object.assign({}, person);
    return Object.assign(p, {status: 'active', exit: null, history: (p.history || []).concat({date: on || core.today(), type: 'return'})});
  }
  const isActive = (p) => !p.status || p.status === 'active';

  return {EXIT_REASONS, movePerson, exitPerson, returnPerson, isActive, context, visible, split, nextNumber, newHouse, newPerson, sexFromRelation, dobFromAge, vaccinesUpToDate, crowding, validate};
});
