/* The interactive system map: nodes from roles.js, hover for the role, click for the page, stories animate data flows. */
(function () {
  const POS = {server: [500, 400], tunnel: [500, 300], ai: [595, 470], district: [405, 470],
    opd: [430, 95], pharmacy: [570, 95], lab: [560, 195], nurse: [440, 195],
    animals: [810, 260], dogbite: [900, 350],
    vector: [700, 600], drone: [830, 600], dept: [765, 690],
    shop: [180, 620], nutrition: [305, 620],
    field: [100, 255], family: [210, 255], school: [155, 345]};
  const STORIES = [
    {name: '🐕 A dog bite', text: 'A family reports a dog bite → the volunteer checks it → the PHC doctor starts anti-rabies vaccine and the dates become reminders on the family\'s phone → the veterinary / municipal department gets the dog report (without the reporter\'s name).',
      path: [['family', 'tunnel'], ['tunnel', 'server'], ['server', 'field'], ['field', 'opd'], ['opd', 'pharmacy'], ['opd', 'family'], ['server', 'dept'], ['dept', 'dogbite'], ['family', 'dogbite']]},
    {name: '🦟 Fever and mosquitoes', text: 'Fever cases rise in the OPD and a malaria RDT is positive → the daily report flags IHIP → the field team inspects the grid for breeding → drone / photo AI suggests sites, workers confirm → the municipal department clears them.',
      path: [['opd', 'lab'], ['lab', 'server'], ['server', 'district'], ['server', 'field'], ['drone', 'ai'], ['ai', 'server'], ['field', 'vector'], ['server', 'dept']]},
    {name: '💊 A prescription', text: 'The doctor prescribes → the pharmacist sees the patient\'s name and prescription, gives it from the earliest-expiring batch and enters the quantity → the family\'s phone sets reminders until the course ends, a refill and a review reminder → the field worker checks adherence at home.',
      path: [['opd', 'server'], ['server', 'pharmacy'], ['pharmacy', 'server'], ['server', 'tunnel'], ['tunnel', 'family'], ['opd', 'field']]},
    {name: '🛒 Food environment', text: 'Shops post what is available and record sales to card holders → families record food bought (list or bill photo) and meal photos → the local AI reads the bills → the team sees diet diversity per grid.',
      path: [['shop', 'tunnel'], ['family', 'nutrition'], ['nutrition', 'tunnel'], ['tunnel', 'server'], ['server', 'ai'], ['server', 'field']]},
    {name: '🐔 Sick poultry', text: 'A volunteer reports several dead hens in one lane → the veterinary department is told and samples → the field team asks about fever and flu-like illness in those houses → the PHC watches for cases (bird flu is a zoonosis).',
      path: [['field', 'animals'], ['animals', 'tunnel'], ['tunnel', 'server'], ['server', 'dept'], ['server', 'field'], ['field', 'family'], ['server', 'opd']]},
    {name: '🩹 A dressing', text: 'The nurse dresses a wound with a photo before and after and sets the next date → it shows on the "due" list → if the patient does not come, the field team is asked to check at home.',
      path: [['nurse', 'server'], ['server', 'field'], ['field', 'family']]}
  ];
  const svg = document.getElementById('sysmap'), tip = document.getElementById('tip'), NS = 'http://www.w3.org/2000/svg';
  const el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const byId = Object.fromEntries(ROLES.map((r) => [r.id, r]));
  // zones
  const zones = [['🩺 Health', 500, 145, 130, '#9333ea'], ['🐄 Animals', 855, 305, 115, '#b45309'], ['🌿 Environment', 765, 640, 130, '#15803d'], ['🥗 Food', 242, 635, 115, '#dc2626'], ['🏘 Community', 155, 300, 125, '#2563eb']];
  svg.append(el('circle', {cx: 500, cy: 400, r: 135, fill: '#334155', 'fill-opacity': '.04', stroke: '#334155', 'stroke-opacity': '.3', 'stroke-dasharray': '2 5'}));
  for (const [t, cx, cy, r, c] of zones) { svg.append(el('circle', {cx, cy, r, fill: c, 'fill-opacity': '.07', stroke: c, 'stroke-opacity': '.45', 'stroke-dasharray': '4 4'})); const tx = el('text', {x: cx, y: cy - r - 10, 'text-anchor': 'middle', 'font-size': 19, 'font-weight': 700, fill: c}); tx.textContent = t; svg.append(tx); }
  { const tx = el('text', {x: 500, y: 555, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#334155'}); tx.textContent = 'Data backbone'; svg.append(tx); }
  // base edges: everything talks to the server (through the tunnel when outside the office)
  const inside = ['ai', 'district', 'tunnel'];
  for (const r of ROLES) { if (r.id === 'server') continue; const [x1, y1] = POS[r.id], [x2, y2] = inside.includes(r.id) ? POS.server : POS.tunnel; svg.append(el('line', {class: 'edge', x1, y1, x2, y2})); }
  const flows = el('g', {}); svg.append(flows);
  // nodes
  for (const r of ROLES) {
    const [x, y] = POS[r.id], c = GROUPS[r.group].color, big = r.id === 'server';
    const g = el('g', {class: 'node', tabindex: 0, 'data-id': r.id, role: 'link', 'aria-label': r.name});
    g.append(el('circle', {cx: x, cy: y, r: big ? 42 : 30, fill: '#fff', stroke: c, 'stroke-width': 3}));
    const ic = el('text', {x, y: y + 8, 'text-anchor': 'middle', 'font-size': big ? 34 : 26}); ic.textContent = r.icon; g.append(ic);
    const short = r.name.split(/ \(|,| and /)[0];
    const lb = el('text', {x, y: y + (big ? 62 : 48), 'text-anchor': 'middle'}); lb.textContent = short.length > 26 ? short.slice(0, 25) + '…' : short; g.append(lb);
    const open = () => { location.href = r.link || 'role.html#' + r.id; };
    g.addEventListener('click', open); g.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    g.addEventListener('mousemove', (e) => {
      tip.innerHTML = `<b>${r.icon} ${r.name}</b>${r.role}<small>📱 ${r.device}</small><small>Click to open →</small>`;
      const box = svg.parentElement.getBoundingClientRect(); let lx = e.clientX - box.left + 14, ly = e.clientY - box.top + 14;
      if (lx > box.width - 330) lx -= 350; if (ly > box.height - 160) ly -= 170; tip.style.left = lx + 'px'; tip.style.top = ly + 'px'; tip.style.opacity = 1;
    });
    g.addEventListener('mouseleave', () => { tip.style.opacity = 0; });
    svg.append(g);
  }
  // stories
  const sbox = document.getElementById('stories'), stext = document.getElementById('storytext');
  const play = (s, btn) => {
    flows.innerHTML = ''; document.querySelectorAll('#sysmap .node').forEach((n) => n.classList.remove('hi'));
    document.querySelectorAll('#stories .btn').forEach((b) => b.classList.add('ghost')); btn.classList.remove('ghost');
    s.path.forEach(([a, b], i) => {
      const [x1, y1] = POS[a], [x2, y2] = POS[b], mx = (x1 + x2) / 2 + (y2 - y1) * 0.15, my = (y1 + y2) / 2 - (x2 - x1) * 0.15;
      const p = el('path', {class: 'flow', d: `M${x1},${y1} Q${mx},${my} ${x2},${y2}`, stroke: GROUPS[byId[a].group].color});
      flows.append(p); setTimeout(() => { p.classList.add('show'); document.querySelector(`#sysmap .node[data-id="${a}"]`).classList.add('hi'); document.querySelector(`#sysmap .node[data-id="${b}"]`).classList.add('hi'); }, 350 * i);
    });
    stext.hidden = false; stext.textContent = s.text;
  };
  STORIES.forEach((s) => { const b = document.createElement('a'); b.className = 'btn ghost'; b.href = '#map'; b.textContent = s.name; b.addEventListener('click', (e) => { e.preventDefault(); play(s, b); }); sbox.append(b); });
  document.getElementById('legend').innerHTML = Object.values(GROUPS).map((g) => `<span style="--c:${g.color}">${g.label}</span>`).join('');
  document.querySelectorAll('#legend span').forEach((s) => s.style.setProperty('--c', s.style.getPropertyValue('--c')));
  const cards = document.getElementById('cards');
  if (cards) cards.innerHTML = ROLES.map((r) => `<a class="card" href="${r.link || 'role.html#' + r.id}"><div class="ic">${r.icon}</div><h3>${r.name}</h3><p class="sub">${r.role}</p><span class="tag" style="color:${GROUPS[r.group].color}">${GROUPS[r.group].label}</span><span class="tag">${r.device.split(/[,(+]/)[0].trim()}</span></a>`).join('');
})();
