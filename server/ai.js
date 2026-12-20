/* Local AI (Ollama) for CareGrid photos. Nothing leaves your network.
   - meals: which of the 12 household food groups are on the plate (suggestion only; the mother's ticks stay)
   - purchases kept only as a photo (bill or food): the items, quantities and prices (suggestion; the family or staff accept)
   - reports: what a family's problem photo shows (stagnant water, garbage, dead animals...) to help the volunteer check it
   Used by server/server.js (NAS admin page: run now / nightly) and scripts/ai-meals.js. */
'use strict';
const GROUPS = require('../www/js/assess.js').HDDS12;
const KINDS = Object.keys(require('../www/js/community.js').REPORT_KINDS);
const FOODS = require('../www/js/food.js').FOODS.filter((f) => f.id !== 'other');

const MEAL_PROMPT = `You are helping a community health worker in India. The photo shows food cooked at home.
Answer ONLY with JSON: {"dishes": ["..."], "groups": ["..."], "portion": "small|medium|large", "confidence": 0-1, "note": "..."}.
"groups" must use only these exact names, for foods you can actually see: ${GROUPS.map((g) => JSON.stringify(g)).join(', ')}.
Do not guess hidden ingredients except oil in fried or curry dishes. If the photo shows no food or a person, return empty lists and say so in "note".`;

const REPORT_PROMPT = `You are helping a community health volunteer in India check a problem reported by a family with a photo.
Answer ONLY with JSON: {"kind": "...", "seen": ["..."], "severity": "low|medium|high", "confidence": 0-1, "note": "..."}.
"kind" must be one of: ${KINDS.map((k) => JSON.stringify(k)).join(', ')}.
"seen" lists only things you can actually see (for example: stagnant water, discarded tyres, open containers with water, garbage heap, plastic waste, blocked drain, sewage overflow, leaking pipe, dead bird, dead animal, stray dogs).
Never describe or identify people. If the photo shows a person's face, say "person visible" in "note".`;

const BILL_PROMPT = `You are helping a family in India keep a record of the food they paid for. The photo is either a shop bill / receipt or the food itself (a plate, a parcel, items bought).
Answer ONLY with JSON: {"photo": "bill|food|other", "items": [{"food": "<id>", "qty": number, "price": number|null, "text": "what you read or see"}], "total": number|null, "confidence": 0-1, "note": "..."}.
"food" must be one of these ids (unit in brackets; qty in that unit): ${FOODS.map((f) => f.id + ' = ' + f.name + ' [' + f.unit + ']').join('; ')}.
Use "other" for non-food lines (soap, phone recharge). For a bill, read each line; price is the line amount in rupees. For food, count plates / pieces / cups you can see and leave price null.
Never describe people. If you cannot read it, return empty items and say why in "note".`;

/** Drone (aerial) and walk-through (street) survey photos, read on the office Windows PC (CareGrid NAS link → AI station). */
const SURVEY_KINDS = ['breeding', 'garbage', 'drain', 'water', 'dead_animal', 'none'];
const SURVEY_PROMPT = `You are helping a vector-control team in India. The photo is from a drone survey (looking down, 40-60 m up) or from a walk along a street.
Find possible mosquito breeding sites and sanitation problems that a field worker should check on the ground.
Answer ONLY with JSON: {"kind": "...", "seen": ["..."], "count": number, "severity": "low|medium|high", "confidence": 0-1, "note": "..."}.
"kind" is the most important problem, one of: ${SURVEY_KINDS.map((k) => JSON.stringify(k)).join(', ')} ("none" if nothing worth checking).
"seen" lists only things you can actually see: stagnant water, pond, waterlogged ground, open water tank, overhead tank without lid, discarded tyres, open containers, plastic waste, garbage heap, blocked drain, open drain, construction site water, coconut shells, dead animal.
"count" is how many such items you can see. Never describe or identify people, vehicles' number plates or house numbers.`;

/** A survey result worth checking becomes a 'new' report in the team inbox (no family; the field team confirms or rejects it). */
function surveyReport(x, now) {
  const ai = x.ai || {};
  if (!SURVEY_KINDS.includes(ai.kind) || ai.kind === 'none' || !(typeof x.lat === 'number' && typeof x.lon === 'number')) return null;
  const K = require('../www/js/community.js').REPORT_KINDS[ai.kind];
  const day = String(x.taken || now).slice(0, 10);
  const id = 'ai_' + require('crypto').createHash('sha1').update(String(x.file) + '|' + x.lat.toFixed(6) + '|' + x.lon.toFixed(6)).digest('hex').slice(0, 16);
  return {id, col: 'reports', kind: ai.kind, placeType: K.place || null, agency: K.agency, familyId: null, source: x.source === 'drone' ? 'drone' : 'walk', file: String(x.file || '').slice(0, 120),
    name: '', landmark: '', fields: {}, checks: [], status: 'new', reportedOn: day, date: day, lat: x.lat, lon: x.lon, photo: x.photo || null,
    note: (x.source === 'drone' ? 'Drone' : 'Walk-through') + ' photo: AI suggests checking here' + (ai.count ? ' (' + ai.count + ' item(s))' : '') + '. Confirm on the ground.',
    ai: Object.assign({}, ai, {at: now}), rev: 1, updatedAt: now};
}

async function chat(url, model, prompt, photo) {
  const b64 = String(photo).replace(/^data:image\/\w+;base64,/, '');
  const r = await fetch(url.replace(/\/$/, '') + '/api/chat', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({model, stream: false, format: 'json', options: {temperature: 0}, messages: [{role: 'user', content: prompt, images: [b64]}]})});
  if (!r.ok) throw new Error('Ollama answered ' + r.status + ' (is the model downloaded? ollama pull ' + model + ')');
  const j = await r.json();
  try { return JSON.parse(j.message && j.message.content); } catch (e) { return {error: 'not JSON'}; }
}
const clamp = (x) => Math.max(0, Math.min(1, +x || 0));

async function askMeal(url, model, photo) {
  const out = await chat(url, model, MEAL_PROMPT, photo);
  if (out.error) return out;
  return {dishes: (out.dishes || []).map(String).slice(0, 10), groups: (out.groups || []).filter((g) => GROUPS.includes(g)),
    portion: ['small', 'medium', 'large'].includes(out.portion) ? out.portion : null, confidence: clamp(out.confidence), note: String(out.note || '').slice(0, 200)};
}
async function askReport(url, model, photo) {
  const out = await chat(url, model, REPORT_PROMPT, photo);
  if (out.error) return out;
  return {kind: KINDS.includes(out.kind) ? out.kind : null, seen: (out.seen || []).map(String).slice(0, 10),
    severity: ['low', 'medium', 'high'].includes(out.severity) ? out.severity : null, confidence: clamp(out.confidence), note: String(out.note || '').slice(0, 200)};
}

async function askBill(url, model, photo) {
  const out = await chat(url, model, BILL_PROMPT, photo);
  if (out.error) return out;
  const ids = new Set(FOODS.map((f) => f.id).concat(['other']));
  const items = (out.items || []).filter((i) => i && ids.has(i.food) && +i.qty > 0 && +i.qty < 1000).slice(0, 40)
    .map((i) => ({food: i.food, qty: Math.round(+i.qty * 100) / 100, price: +i.price > 0 ? Math.round(+i.price) : 0, text: String(i.text || '').slice(0, 60)}));
  return {photo: ['bill', 'food', 'other'].includes(out.photo) ? out.photo : null, items, total: +out.total > 0 ? Math.round(+out.total) : null, confidence: clamp(out.confidence), note: String(out.note || '').slice(0, 200)};
}

/** Is Ollama reachable, and which models does it have? */
async function status(url) {
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/api/tags', {signal: AbortSignal.timeout(4000)});
    if (!r.ok) return {reachable: false, error: 'answered ' + r.status};
    const j = await r.json();
    return {reachable: true, models: (j.models || []).map((m) => ({name: m.name, sizeGB: Math.round((m.size || 0) / 1e8) / 10}))};
  } catch (e) { return {reachable: false, error: e.message}; }
}

/** Look at every meal photo and new report photo without an AI result. save(record) stores the updated record.
    Returns {meals, reports, errors, stopped}. */
async function runAll(list, save, cfg, log) {
  const res = {meals: 0, reports: 0, purchases: 0, errors: 0, stopped: null};
  const todo = list.filter((r) => !r.deleted && r.photo && !r.ai && (r.col === 'meals' || (r.col === 'reports' && r.status === 'new') || (r.col === 'purchases' && !(r.items || []).length)));
  for (const r of todo) {
    try {
      const ai = Object.assign(r.col === 'meals' ? await askMeal(cfg.url, cfg.model, r.photo) : r.col === 'purchases' ? await askBill(cfg.url, cfg.model, r.photo) : await askReport(cfg.url, cfg.model, r.photo), {model: cfg.model, at: new Date().toISOString()});
      save(Object.assign({}, r, {ai, rev: (+r.rev || 1) + 1, updatedAt: new Date().toISOString()}));
      res[r.col]++;
      if (log) log('AI ' + r.col + ' ' + r.id + ': ' + (ai.groups || ai.seen || (ai.items || []).map((i) => i.food + ' ' + i.qty)).join('; '));
    } catch (e) { res.errors++; res.stopped = e.message; if (log) log('AI stopped: ' + e.message); break; }
  }
  return res;
}

module.exports = {SURVEY_PROMPT, SURVEY_KINDS, surveyReport, askBill, BILL_PROMPT, askMeal, askReport, status, runAll, MEAL_PROMPT, REPORT_PROMPT};
