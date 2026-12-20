#!/usr/bin/env node
/* Suggest food groups for meal photos with a local AI model (Ollama), on the office laptop or a PC next to the NAS.
   Nothing leaves your network: photos come from your own CareGrid sync server and go to Ollama on this machine.

   The NAS admin page (/admin/) can do the same without this script, if the NAS can reach Ollama.
   Setup (once):
     1. Install Ollama (https://ollama.com) and pull a vision model, e.g.:  ollama pull qwen2.5vl:7b   (or gemma3:12b)
     2. Run:  SYNC_URL=http://<nas-ip>:8790 SYNC_TOKEN=<full team token> node scripts/ai-meals.js
        Options: OLLAMA_URL (default http://localhost:11434), MODEL (default qwen2.5vl:7b), --dry (print, do not upload)
   It reads meal logs that have a photo and no AI result yet, asks the model which of the 12 household food groups
   (HDDS) are on the plate and roughly how much, and writes the suggestion into meal.ai. It never changes the groups the
   mother ticked: staff compare and accept in the app. AI portion and calorie estimates for mixed Indian dishes are rough
   (often 30-50% off); use them for food groups, not for calories. Run it every evening (Task Scheduler / cron). */
'use strict';
const fs = require('fs');
const path = require('path');

const SYNC_URL = (process.env.SYNC_URL || 'http://localhost:8790').replace(/\/$/, '');
const TOKEN = process.env.SYNC_TOKEN || '';
const OLLAMA = (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/$/, '');
const MODEL = process.env.MODEL || 'qwen2.5vl:7b';
const DRY = process.argv.includes('--dry');
const STATE = path.join(__dirname, '..', 'data', 'ai-meals-state.json');
const DEVICE = 'ai-meals-' + require('os').hostname();

const AI = require('../server/ai.js');

async function sync(changes, since) {
  const r = await fetch(SYNC_URL + '/api/sync', {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN},
    body: JSON.stringify({device: DEVICE, since, changes})});
  if (!r.ok) throw new Error('Sync server answered ' + r.status);
  return r.json();
}
const ask = (photo) => AI.askMeal(OLLAMA, MODEL, photo);

async function main() {
  if (!TOKEN) { console.error('Set SYNC_TOKEN (the full team token).'); process.exit(1); }
  const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {cursor: 0, meals: {}};
  const res = await sync([], state.cursor);
  for (const r of res.records || []) if (r.col === 'meals') { const cur = state.meals[r.id]; if (!cur || r.rev >= cur.rev) state.meals[r.id] = r; }
  state.cursor = res.cursor;
  const todo = Object.values(state.meals).filter((m) => m.photo && !m.ai && !m.deleted);
  console.log(`${todo.length} meal photo(s) to look at with ${MODEL}.`);
  const done = [];
  for (const m of todo) {
    try {
      const ai = Object.assign(await ask(m.photo), {model: MODEL, at: new Date().toISOString()});
      console.log(m.date, m.meal || '', '→', ai.groups.join('; ') || ai.note || ai.error);
      const next = Object.assign({}, m, {ai, rev: (m.rev || 1) + 1, updatedAt: new Date().toISOString()});
      done.push(next); state.meals[m.id] = next;
    } catch (e) { console.error('Stopped:', e.message); break; }
  }
  if (done.length && !DRY) { await sync(done, state.cursor); console.log('Uploaded', done.length, 'suggestion(s).'); }
  if (!DRY) { for (const m of Object.values(state.meals)) if (m.ai) delete m.photo; fs.mkdirSync(path.dirname(STATE), {recursive: true}); fs.writeFileSync(STATE, JSON.stringify(state)); }
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = {ask};
