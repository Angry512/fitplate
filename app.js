'use strict';
/* FitPlate — personal calorie + eat-out planner. Everything is stored on this device (localStorage). */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r0 = n => Math.round(n || 0);
const r1 = n => Math.round((n || 0) * 10) / 10;
const DAY = 864e5;
const KEY = 'fitplate.v1';
const ymd = (d = new Date()) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
const parseD = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => ymd(new Date(parseD(s).getTime() + n * DAY));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const MEALS = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'];
const mealNow = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 18.5 ? 'Snacks' : 'Dinner'; };
const OIL_TSP = { k: 40, f: 4.5 };
const OIL_OPTS = [[-1, 'Less (−1 tsp)'], [0, 'Normal'], [1, 'Extra (+1 tsp)'], [2, 'Heavy (+2 tsp)']];

/* ---------- state ---------- */
function blank() { return { v: 1, profile: null, logs: {}, weights: [], meals: [], custom: [], recent: [], settings: { key: '', model: 'gemini-flash-latest' } }; }
let S;
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch { S = blank(); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Storage full — export a backup in Settings'); } }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
const U = { tab: 'today', date: ymd(), q: '', addMode: 'recent', rest: null, budget: null, sheet: null, build: {} };

/* ---------- food database ---------- */
const FOODS = [], byId = {};
function addFood(o) { o.q = (o.name + ' ' + (o.al || '') + ' ' + o.src).toLowerCase(); FOODS.push(o); byId[o.id] = o; return o; }
for (const [cat, rows] of Object.entries(window.INDIAN)) rows.forEach(r => addFood({ id: 'in-' + slug(r[0]), name: r[0], k: r[1], p: r[2], c: r[3], f: r[4], s: r[5], tags: r[6] || '', al: r[7] || '', src: 'Indian · ' + cat, cat }));
window.RESTAURANTS.forEach(R => {
  R.foods = [];
  R.items.forEach(r => R.foods.push(addFood({ id: R.id + '-' + slug(r[0]), name: r[0], k: r[1], p: r[2], c: r[3], f: r[4], s: r[5], tags: r[6] || '', src: R.name, rest: R.id })));
  (R.presets || []).forEach(([n, parts]) => {
    const o = { id: R.id + '-p-' + slug(n), name: n, k: 0, p: 0, c: 0, f: 0, s: 'bowl', tags: 'm', src: R.name, rest: R.id, preset: true, parts: [] };
    parts.split('|').forEach(pt => {
      const [nm, mult] = pt.split('*'); const m = +(mult || 1);
      const comp = R.foods.find(x => x.name === nm); if (!comp) return;
      o.k += comp.k * m; o.p += comp.p * m; o.c += comp.c * m; o.f += comp.f * m; o.parts.push((m !== 1 ? m + '× ' : '') + nm);
    });
    o.s = o.parts.join(', ');
    R.foods.push(addFood(o));
  });
});
S.custom.forEach(c => addFood(Object.assign({}, c, { src: c.src || 'My foods' })));

function search(q, limit = 40) {
  const t = q.toLowerCase().trim().split(/\s+/).filter(Boolean); if (!t.length) return [];
  const out = [];
  for (const f of FOODS) {
    let sc = 0;
    for (const w of t) {
      let i = f.q.indexOf(w);
      if (i < 0 && w.length > 3 && w.endsWith('s')) i = f.q.indexOf(w.slice(0, -1));
      if (i < 0) { sc = -1; break; }
      sc += (i === 0 || ' (/'.includes(f.q[i - 1])) ? 3 : 1;
    }
    if (sc > 0) { if (f.name.toLowerCase().startsWith(t[0])) sc += 2; if (f.tags.includes('b')) sc -= 1; out.push([sc, f]); }
  }
  return out.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length).slice(0, limit).map(x => x[1]);
}

/* Offline "describe your meal" parser: "2 roti, 1 katori dal and some aloo gobi" */
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, half: 0.5, '½': 0.5, quarter: 0.25, some: 1, few: 2, couple: 2 };
const UNITW = new Set(['katori', 'katoris', 'bowl', 'bowls', 'cup', 'cups', 'plate', 'plates', 'piece', 'pieces', 'pc', 'pcs', 'glass', 'glasses', 'slice', 'slices', 'serving', 'servings', 'of', 'with', 'and', 'x', 'had', 'ate', 'i', 'my', 'the', 'bit', 'little', 'scoop', 'scoops', 'nos', 'no']);
function parseLocal(text) {
  return text.split(/,|\+|\n|;|\band\b|\bwith\b/i).map(s => s.trim()).filter(Boolean).map(chunk => {
    let qty = 1; const m = chunk.match(/(\d+(?:\.\d+)?|½)\s*x?/i);
    if (m) qty = m[1] === '½' ? 0.5 : parseFloat(m[1]);
    const words = chunk.toLowerCase().replace(/[\d.½]+x?/g, ' ').split(/[^a-z'-]+/).filter(Boolean);
    words.forEach(w => { if (!m && NUMW[w] !== undefined) qty = NUMW[w] === 1 && w === 'some' ? 1 : NUMW[w]; });
    if (words.includes('half') && m) qty = qty * 0.5;
    const terms = words.filter(w => !UNITW.has(w) && NUMW[w] === undefined);
    if (!terms.length) return null;
    let best = null, bestSc = 0;
    for (const f of FOODS) {
      if (f.tags.includes('b')) continue;
      const nm = (f.name + ' ' + (f.al || '')).toLowerCase(), al = ' ' + (f.al || '').toLowerCase() + ' ', lname = f.name.toLowerCase();
      let sc = 0, bonus = 0;
      for (const w of terms) {
        const variants = [w, w.endsWith('s') ? w.slice(0, -1) : null, w.endsWith('es') ? w.slice(0, -2) : null].filter(Boolean).map(v => v.replace(/[^a-z'-]/g, ''));
        if (variants.some(v => new RegExp('(^|[ (/])' + v).test(nm))) sc += 2;
        else if (variants.some(v => nm.includes(v))) sc += 1;
        else if (variants.some(v => f.q.includes(v))) sc += 0.3;
        if (variants.some(v => al.includes(' ' + v + ' '))) bonus += 0.1;
        if (variants.some(v => lname.startsWith(v))) bonus += 0.08;
      }
      sc = sc / (terms.length * 2) + bonus;
      if (f.src.startsWith('Indian')) sc += 0.05;
      if (f.name.toLowerCase().includes('restaurant') && !terms.includes('restaurant')) sc -= 0.04;
      sc -= f.name.length / 2000;
      if (sc > bestSc) { bestSc = sc; best = f; }
    }
    return bestSc >= 0.45 ? { text: chunk, food: best, qty } : { text: chunk, food: null, qty };
  }).filter(Boolean);
}

/* ---------- targets ---------- */
function curWeight() { const w = sortedWeights(); return w.length ? w[w.length - 1].lb : (S.profile ? S.profile.lb : 0); }
function sortedWeights() { return [...S.weights].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); }
function dayTotals(d) { const t = { k: 0, p: 0, c: 0, f: 0 }; (S.logs[d] || []).forEach(e => { const x = etot(e); t.k += x.k; t.p += x.p; t.c += x.c; t.f += x.f; }); return t; }
function etot(e) { const q = e.qty || 1, oil = (e.oil || 0) * q; return { k: e.k * q + oil * OIL_TSP.k, p: e.p * q, c: e.c * q, f: e.f * q + oil * OIL_TSP.f }; }
function formula() {
  const p = S.profile, lb = curWeight(), kg = lb * 0.45359, cm = (p.ft * 12 + (+p.inch || 0)) * 2.54;
  const bmr = 10 * kg + 6.25 * cm - 5 * p.age + (p.sex === 'f' ? -161 : 5);
  return { bmr, tdee: bmr * p.act };
}
function regressionSlope(pts) { // pts [{x days, y lb}]
  const n = pts.length; if (n < 2) return 0;
  const mx = pts.reduce((a, b) => a + b.x, 0) / n, my = pts.reduce((a, b) => a + b.y, 0) / n;
  let num = 0, den = 0; pts.forEach(p => { num += (p.x - mx) * (p.y - my); den += (p.x - mx) ** 2; });
  return den ? num / den : 0;
}
function adaptive() {
  if (!S.profile) return null;
  const end = addDays(ymd(), -1), start = addDays(end, -27);
  const w = sortedWeights().filter(x => x.d >= start && x.d <= ymd());
  if (w.length < 5) return null;
  const span = (parseD(w[w.length - 1].d) - parseD(w[0].d)) / DAY;
  if (span < 10) return null;
  let days = 0, sum = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) { const t = dayTotals(d).k; if (t >= 1000) { days++; sum += t; } }
  if (days < 7) return null;
  const t0 = parseD(w[0].d).getTime();
  const slope = regressionSlope(w.map(x => ({ x: (parseD(x.d).getTime() - t0) / DAY, y: x.lb })));
  const f = formula().tdee;
  let obs = sum / days - slope * 3500;
  obs = Math.max(f * 0.6, Math.min(f * 1.4, obs));
  const wt = Math.min(1, days / 21) * Math.min(1, span / 21);
  return { obs, wt, days, span, perWeek: slope * 7, avgIn: sum / days };
}
function targets() {
  const p = S.profile; if (!p) return null;
  const fm = formula(), ad = adaptive();
  const tdee = ad ? ad.wt * ad.obs + (1 - ad.wt) * fm.tdee : fm.tdee;
  const lb = curWeight(), toLose = Math.max(0, lb - p.goalLb);
  const daysLeft = Math.max(14, (parseD(p.goalDate) - parseD(ymd())) / DAY);
  let deficit = toLose * 3500 / daysLeft;
  deficit = Math.min(deficit, tdee * 0.25, 1000);
  let kcal = Math.max(tdee - deficit, fm.bmr, p.sex === 'f' ? 1200 : 1500);
  kcal = Math.round(kcal / 10) * 10;
  let protein = Math.round(Math.min(lb, Math.max(p.goalLb, lb * 0.8)));
  let fat = Math.round(Math.max(lb * 0.3, kcal * 0.25 / 9));
  if (p.okcal) kcal = +p.okcal;
  if (p.oprot) protein = +p.oprot;
  if (p.okcal) fat = Math.round(Math.max(lb * 0.3, kcal * 0.25 / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, fat, carbs, tdee, bmr: fm.bmr, formulaTdee: fm.tdee, deficit: tdee - kcal, ad, perWeek: (tdee - kcal) * 7 / 3500, toLose, daysLeft };
}

/* ---------- logging ---------- */
function logFood(f, qty = 1, meal, oil = 0, date) {
  const d = date || U.date;
  (S.logs[d] = S.logs[d] || []).push({ id: uid(), t: Date.now(), meal: meal || mealNow(), fid: f.id || null, name: f.name, s: f.s || '', src: f.src || '', k: +f.k || 0, p: +f.p || 0, c: +f.c || 0, f: +f.f || 0, qty: +qty || 1, oil: +oil || 0 });
  if (f.id) { S.recent = [f.id, ...S.recent.filter(x => x !== f.id)].slice(0, 30); }
  save();
}
function findEntry(id) { for (const d in S.logs) { const i = S.logs[d].findIndex(e => e.id === id); if (i >= 0) return { d, i, e: S.logs[d][i] }; } return null; }

/* ---------- UI helpers ---------- */
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms); }
function openSheet(html) { $('#sheet .sheet-body').innerHTML = html; $('#sheet').classList.add('on'); document.body.classList.add('noscroll'); }
function closeSheet() { $('#sheet').classList.remove('on'); document.body.classList.remove('noscroll'); U.sheet = null; }
const fmtK = n => r0(n).toLocaleString();
const macroLine = x => `${fmtK(x.k)} kcal · <b>${r0(x.p)}P</b> · ${r0(x.c)}C · ${r0(x.f)}F`;
function foodRow(f, extra = '') {
  return `<button class="row" data-act="pick" data-id="${esc(f.id)}"><div class="row-main"><div class="row-title">${esc(f.name)}</div><div class="row-sub">${esc(f.s)} · ${esc(f.src)}</div></div><div class="row-right"><div>${fmtK(f.k)}</div><div class="pro">${r0(f.p)}g P</div>${extra}</div></button>`;
}
function ring(eaten, target) {
  const pct = Math.min(1, eaten / Math.max(1, target)), R = 54, C = 2 * Math.PI * R, over = eaten > target;
  return `<svg viewBox="0 0 128 128" class="ring"><circle cx="64" cy="64" r="${R}" class="ring-bg"/><circle cx="64" cy="64" r="${R}" class="ring-fg ${over ? 'over' : ''}" stroke-dasharray="${C * pct} ${C}" ${pct === 0 ? 'opacity="0"' : ''} transform="rotate(-90 64 64)"/></svg>`;
}
function bar(label, v, t, cls) { const pct = Math.min(100, v / Math.max(1, t) * 100); return `<div class="mbar"><div class="mbar-top"><span>${label}</span><span>${r0(v)} / ${r0(t)} g</span></div><div class="mbar-track"><div class="mbar-fill ${cls}" style="width:${pct}%"></div></div></div>`; }

/* ---------- views ---------- */
function render() {
  document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === U.tab));
  const v = $('#view');
  if (!S.profile) { $('.nav').style.display = 'none'; v.innerHTML = vProfile(true); return; }
  $('.nav').style.display = '';
  v.innerHTML = ({ today: vToday, add: vAdd, eat: vEat, progress: vProgress, settings: vSettings })[U.tab]();
  if (U.tab === 'progress') drawChart();
}

function quickActions() {
  return `<div class="qa">
    <button data-act="snap"><span>📷</span>Snap meal</button>
    <button data-act="describe"><span>✍️</span>Describe</button>
    <button data-act="barcode"><span>▥</span>Barcode</button>
    <button data-act="quick"><span>＋</span>Quick add</button>
  </div>`;
}

function vToday() {
  const T = targets(), t = dayTotals(U.date), list = S.logs[U.date] || [];
  const left = T.kcal - t.k, isToday = U.date === ymd();
  const label = isToday ? 'Today' : U.date === addDays(ymd(), -1) ? 'Yesterday' : parseD(U.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  let html = `<div class="datebar"><button data-act="day" data-n="-1">‹</button><div>${label}</div><button data-act="day" data-n="1" ${isToday ? 'disabled' : ''}>›</button></div>
  <div class="card hero"><div class="ring-wrap">${ring(t.k, T.kcal)}<div class="ring-txt"><div class="big">${fmtK(Math.abs(left))}</div><div class="muted">${left >= 0 ? 'kcal left' : 'kcal over'}</div></div></div>
  <div class="hero-side"><div class="muted sm">Eaten ${fmtK(t.k)} / ${fmtK(T.kcal)}</div>${bar('Protein', t.p, T.protein, 'p')}${bar('Carbs', t.c, T.carbs, 'c')}${bar('Fat', t.f, T.fat, 'f')}</div></div>
  ${quickActions()}`;
  if (!list.length) {
    const y = S.logs[addDays(U.date, -1)] || [];
    html += `<div class="empty">Nothing logged ${isToday ? 'yet today' : 'this day'}.${y.length ? ` <button class="link" data-act="copyday">Copy yesterday (${y.length} items)</button>` : ''}</div>`;
  }
  MEALS.forEach(m => {
    const es = list.filter(e => e.meal === m); if (!es.length) return;
    const mt = es.reduce((a, e) => { const x = etot(e); a.k += x.k; a.p += x.p; return a; }, { k: 0, p: 0 });
    html += `<div class="sec"><div class="sec-h"><span>${m}</span><span class="muted sm">${fmtK(mt.k)} kcal · ${r0(mt.p)}g P <button class="link" data-act="savemeal" data-meal="${m}">Save as meal</button></span></div>`;
    es.forEach(e => { const x = etot(e); html += `<button class="row" data-act="entry" data-id="${e.id}"><div class="row-main"><div class="row-title">${esc(e.name)}</div><div class="row-sub">${r1(e.qty)} × ${esc(e.s)}${e.oil ? ` · oil ${e.oil > 0 ? '+' : ''}${e.oil} tsp` : ''}</div></div><div class="row-right"><div>${fmtK(x.k)}</div><div class="pro">${r0(x.p)}g P</div></div></button>`; });
    html += `</div>`;
  });
  return html;
}

function vAdd() {
  let html = `<input id="q" class="search" type="search" placeholder="Search: roti, dal, chipotle chicken, big mac…" value="${esc(U.q)}" autocomplete="off">${quickActions()}`;
  if (U.q.trim()) {
    const r = search(U.q);
    html += `<div class="sec">${r.length ? r.map(f => foodRow(f)).join('') : `<div class="empty">No match. <button class="link" data-act="newfood">Create “${esc(U.q)}”</button> or try <button class="link" data-act="describe">Describe</button>.</div>`}</div>`;
    return html;
  }
  const modes = [['recent', 'Recent'], ['meals', 'Saved meals'], ['indian', 'Indian'], ['mine', 'My foods']];
  html += `<div class="chips">${modes.map(([k, l]) => `<button class="chip ${U.addMode === k ? 'on' : ''}" data-act="addmode" data-m="${k}">${l}</button>`).join('')}</div>`;
  if (U.addMode === 'recent') {
    const r = S.recent.map(id => byId[id]).filter(Boolean);
    html += r.length ? `<div class="sec">${r.map(f => foodRow(f)).join('')}</div>` : `<div class="empty">Foods you log show up here for one-tap re-logging.</div>`;
  } else if (U.addMode === 'meals') {
    html += S.meals.length ? `<div class="sec">${S.meals.map(m => { const t = m.items.reduce((a, e) => { const x = etot(e); a.k += x.k; a.p += x.p; return a; }, { k: 0, p: 0 }); return `<div class="row"><div class="row-main"><div class="row-title">${esc(m.name)}</div><div class="row-sub">${m.items.map(e => esc(e.name)).join(', ')}</div></div><div class="row-right"><div>${fmtK(t.k)}</div><div class="pro">${r0(t.p)}g P</div></div><button class="btn sm" data-act="logmeal" data-id="${m.id}">Log</button><button class="x" data-act="delmeal" data-id="${m.id}">×</button></div>`; }).join('')}</div>` : `<div class="empty">On the Today tab, tap <b>Save as meal</b> on any meal (for example your usual dal-roti-sabzi thali). After that, it's one tap to log.</div>`;
  } else if (U.addMode === 'indian') {
    for (const cat of Object.keys(window.INDIAN)) html += `<details class="sec"><summary class="sec-h">${cat}</summary>${FOODS.filter(f => f.cat === cat).map(f => foodRow(f)).join('')}</details>`;
  } else {
    const mine = FOODS.filter(f => f.src === 'My foods' || f.id.startsWith('cu-'));
    html += `<button class="btn wide" data-act="newfood">＋ Create a food</button>` + (mine.length ? `<div class="sec">${mine.map(f => foodRow(f)).join('')}</div>` : `<div class="empty">Barcode scans and foods you create are saved here.</div>`);
  }
  return html;
}

/* ---- Eat out ---- */
function remaining() { const T = targets(), t = dayTotals(ymd()); return { k: T.kcal - t.k, p: T.protein - t.p, T }; }
function combos(R, budget, pTarget, n = 5) {
  const pool = R.foods.filter(f => !f.tags.includes('b') && (f.tags.includes('m') || f.tags.includes('s')) && f.k <= budget);
  const mains = pool.filter(f => f.tags.includes('m')), sides = pool.filter(f => f.tags.includes('s'));
  const res = [], seen = new Set();
  const consider = arr => {
    const k = arr.reduce((a, f) => a + f.k, 0); if (k > budget || k === 0) return;
    const key = arr.map(f => f.id).sort().join('|'); if (seen.has(key)) return; seen.add(key);
    const cnt = {}, base = {};
    for (const f of arr) {
      cnt[f.id] = (cnt[f.id] || 0) + 1;
      if (cnt[f.id] > (f.k <= 200 && /^1\b/.test(f.s) ? 3 : 1)) return; // only repeat single small items (tacos, fingers)
      const b = f.name.split(' (')[0]; if (cnt[f.id] === 1 && base[b]) return; base[b] = 1; // no "12 ct + 8 ct" of the same thing
    }
    const p = arr.reduce((a, f) => a + f.p, 0), c = arr.reduce((a, f) => a + f.c, 0), fat = arr.reduce((a, f) => a + f.f, 0);
    const score = Math.min(p, pTarget) + 0.2 * Math.max(0, p - pTarget) + 0.008 * k - 0.05 * fat;
    res.push({ arr, k, p, c, f: fat, score });
  };
  for (let i = 0; i < mains.length; i++) {
    consider([mains[i]]);
    sides.forEach(s => consider([mains[i], s]));
    for (let j = i; j < mains.length; j++) {
      consider([mains[i], mains[j]]);
      sides.forEach(s => consider([mains[i], mains[j], s]));
      const small = f => f.k <= 200 && /^1\b/.test(f.s);
      if (small(mains[i]) && small(mains[j])) for (let l = j; l < mains.length; l++) if (small(mains[l])) consider([mains[i], mains[j], mains[l]]);
    }
  }
  res.sort((a, b) => b.score - a.score);
  return res.slice(0, n);
}
function comboLabel(arr) { const m = new Map(); arr.forEach(f => m.set(f, (m.get(f) || 0) + 1)); return [...m].map(([f, c]) => (c > 1 ? c + '× ' : '') + f.name).join(' + '); }
function comboHtml(cb, i) {
  return `<div class="combo"><div class="combo-t">${esc(comboLabel(cb.arr))}</div><div class="row-sub">${macroLine(cb)}</div><button class="btn sm" data-act="logcombo" data-ids="${cb.arr.map(f => f.id).join(',')}">Log it</button></div>`;
}
function vEat() {
  const rm = remaining();
  const def = Math.max(300, Math.min(1500, Math.round((rm.k > 250 ? rm.k : 500) / 50) * 50));
  const budget = U.budget || def, pT = Math.max(30, Math.min(rm.p, budget / rm.T.kcal * rm.T.protein * 1.2));
  let html = `<div class="card"><div class="muted sm">Left today: <b>${fmtK(Math.max(0, rm.k))} kcal</b> and <b>${r0(Math.max(0, rm.p))} g protein</b></div>
  <label class="lbl">Budget for this meal: <b id="bv">${budget}</b> kcal</label><input type="range" id="budget" min="200" max="1500" step="50" value="${budget}"></div>`;
  html += `<div class="chips scroll">${window.RESTAURANTS.map(R => `<button class="chip ${U.rest === R.id ? 'on' : ''}" data-act="rest" data-id="${R.id}">${esc(R.name)}</button>`).join('')}</div>`;
  if (!U.rest) {
    const best = window.RESTAURANTS.map(R => ({ R, cb: combos(R, budget, pT, 1)[0] })).filter(x => x.cb).sort((a, b) => b.cb.score - a.cb.score);
    html += `<div class="sec"><div class="sec-h">Best order at each place for ${budget} kcal</div>${best.map(({ R, cb }) => `<div class="combo"><div class="combo-r">${esc(R.name)}</div><div class="combo-t">${esc(comboLabel(cb.arr))}</div><div class="row-sub">${macroLine(cb)}</div><button class="btn sm" data-act="logcombo" data-ids="${cb.arr.map(f => f.id).join(',')}">Log it</button></div>`).join('')}</div>`;
    return html;
  }
  const R = window.RESTAURANTS.find(r => r.id === U.rest);
  html += `<div class="card tip">💡 ${esc(R.tip)}</div>`;
  const cbs = combos(R, budget, pT, 6);
  html += `<div class="sec"><div class="sec-h">Top orders for ${budget} kcal</div>${cbs.length ? cbs.map(comboHtml).join('') : '<div class="empty">Nothing fits that budget. Raise it with the slider.</div>'}</div>`;
  if (R.build) {
    const b = U.build[R.id] || (U.build[R.id] = {});
    const comps = R.foods.filter(f => f.tags.includes('b'));
    const tot = comps.reduce((a, f) => { const n = b[f.id] || 0; a.k += f.k * n; a.p += f.p * n; a.c += f.c * n; a.f += f.f * n; return a; }, { k: 0, p: 0, c: 0, f: 0 });
    html += `<details class="sec" ${Object.values(b).some(Boolean) ? 'open' : ''}><summary class="sec-h">Build your own</summary>${comps.map(f => `<div class="row"><div class="row-main"><div class="row-title">${esc(f.name)}</div><div class="row-sub">${f.k} kcal · ${f.p}g P · ${esc(f.s)}</div></div><div class="step"><button data-act="bstep" data-id="${f.id}" data-n="-0.5">−</button><span>${b[f.id] || 0}</span><button data-act="bstep" data-id="${f.id}" data-n="0.5">+</button></div></div>`).join('')}
    <div class="combo"><div class="combo-t">Your build</div><div class="row-sub">${macroLine(tot)}</div><button class="btn sm" data-act="logbuild" ${tot.k ? '' : 'disabled'}>Log it</button></div></details>`;
  }
  const menu = R.foods.filter(f => !f.tags.includes('b')).sort((a, b) => (b.p / Math.max(b.k, 1)) - (a.p / Math.max(a.k, 1)));
  html += `<div class="sec"><div class="sec-h">Full menu, sorted by protein per calorie</div>${menu.map(f => foodRow(f, `<div class="muted xs">${r0(f.p / Math.max(f.k, 1) * 100)}g/100kcal</div>`)).join('')}</div>`;
  return html;
}

/* ---- Progress ---- */
function vProgress() {
  const T = targets(), p = S.profile, w = sortedWeights(), cw = curWeight();
  const last7 = []; for (let i = 1; i <= 7; i++) { const d = addDays(ymd(), -i); const t = dayTotals(d); if (t.k > 0) last7.push(t); }
  const avgK = last7.length ? last7.reduce((a, t) => a + t.k, 0) / last7.length : 0;
  const pHit = last7.filter(t => t.p >= T.protein * 0.9).length;
  const ad = T.ad;
  let proj = '';
  if (ad && ad.perWeek < -0.05 && cw > p.goalLb) { const wk = (cw - p.goalLb) / -ad.perWeek; proj = parseD(addDays(ymd(), Math.round(wk * 7))).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); }
  let html = `<div class="card"><div class="lbl">Log weight (lb)</div><div class="inline"><input id="wIn" type="number" inputmode="decimal" step="0.1" value="${r1(cw)}"><input id="wDate" type="date" value="${ymd()}" max="${ymd()}"><button class="btn" data-act="addw">Save</button></div><div class="muted xs">Weigh in each morning after the bathroom, before eating. The trend line evens out water swings.</div></div>
  <div class="card"><svg id="chart" viewBox="0 0 340 190"></svg><div class="legend"><span class="lg dot">weigh-ins</span><span class="lg tr">trend</span><span class="lg pl">plan</span></div></div>
  <div class="stats">
    <div class="stat"><div class="muted xs">Now</div><div class="big2">${r1(cw)}</div><div class="muted xs">goal ${p.goalLb} lb</div></div>
    <div class="stat"><div class="muted xs">Rate</div><div class="big2">${ad ? (ad.perWeek > 0 ? '+' : '') + r1(ad.perWeek) : '—'}</div><div class="muted xs">lb / week</div></div>
    <div class="stat"><div class="muted xs">7-day avg</div><div class="big2">${avgK ? fmtK(avgK) : '—'}</div><div class="muted xs">kcal / day</div></div>
    <div class="stat"><div class="muted xs">Protein hit</div><div class="big2">${pHit}/7</div><div class="muted xs">days</div></div>
  </div>
  <div class="card sm2"><b>Your burn (TDEE):</b> ${fmtK(T.tdee)} kcal/day. ${ad ? `That's ${r0(ad.wt * 100)}% from your own data (${ad.days} logged days, weight ${ad.perWeek <= 0 ? 'down' : 'up'} ${r1(Math.abs(ad.perWeek))} lb/wk) and the rest from the formula (${fmtK(T.formulaTdee)}).` : `This is a formula estimate. After about 2 weeks of weigh-ins (5+) and logging (7+ days), it adapts to your real metabolism, MacroFactor-style.`}
  ${proj ? `<br><b>At this rate you'll hit ${p.goalLb} lb around ${proj}.</b> (Your goal date is ${parseD(p.goalDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}.)` : ''}</div>
  <div class="sec"><div class="sec-h">Weigh-ins</div>${w.slice(-14).reverse().map(x => `<div class="row"><div class="row-main"><div class="row-title">${r1(x.lb)} lb</div><div class="row-sub">${x.d}</div></div><button class="x" data-act="delw" data-d="${x.d}">×</button></div>`).join('') || '<div class="empty">No weigh-ins yet.</div>'}</div>`;
  return html;
}
function drawChart() {
  const svg = $('#chart'); if (!svg) return;
  const p = S.profile, w = sortedWeights();
  const start = addDays(ymd(), -60), end = p.goalDate > ymd() ? p.goalDate : addDays(ymd(), 14);
  const pts = w.filter(x => x.d >= start);
  const planStart = { d: p.startDate || (w[0] ? w[0].d : ymd()), lb: p.startLb || p.lb };
  const xs = parseD(start).getTime(), xe = parseD(end).getTime();
  const all = pts.map(x => x.lb).concat([p.goalLb, planStart.lb, curWeight()]);
  const lo = Math.floor(Math.min(...all) - 2), hi = Math.ceil(Math.max(...all) + 2);
  const X = d => 30 + (parseD(d).getTime() - xs) / (xe - xs) * 300, Y = lb => 10 + (hi - lb) / (hi - lo) * 160;
  let g = '';
  for (let i = 0; i <= 4; i++) { const lb = lo + (hi - lo) * i / 4; g += `<line x1="30" x2="330" y1="${Y(lb)}" y2="${Y(lb)}" class="grid"/><text x="2" y="${Y(lb) + 3}" class="axis">${r0(lb)}</text>`; }
  g += `<line x1="${X(ymd())}" x2="${X(ymd())}" y1="10" y2="170" class="today"/>`;
  const ps = planStart.d < start ? start : planStart.d;
  const planLb = d => planStart.lb + (p.goalLb - planStart.lb) * Math.min(1, Math.max(0, (parseD(d) - parseD(planStart.d)) / Math.max(DAY, parseD(p.goalDate) - parseD(planStart.d))));
  g += `<line x1="${X(ps)}" y1="${Y(planLb(ps))}" x2="${X(p.goalDate)}" y2="${Y(p.goalLb)}" class="plan"/>`;
  if (pts.length) {
    let t = null; const tr = [];
    w.forEach(x => { t = t === null ? x.lb : t + 0.25 * (x.lb - t); if (x.d >= start) tr.push([X(x.d), Y(t)]); });
    g += pts.map(x => `<circle cx="${X(x.d)}" cy="${Y(x.lb)}" r="2.6" class="pt"/>`).join('');
    if (tr.length > 1) g += `<polyline points="${tr.map(a => a.join(',')).join(' ')}" class="trend"/>`;
  }
  g += `<text x="30" y="186" class="axis">${start.slice(5)}</text><text x="300" y="186" class="axis">${end.slice(5)}</text>`;
  svg.innerHTML = g;
}

/* ---- Settings / profile ---- */
const ACTS = [[1.2, 'Mostly sitting, little exercise'], [1.375, 'Light: 1-3 workouts/week'], [1.55, 'Moderate: 3-5 workouts/week'], [1.725, 'Very active: 6-7 hard sessions/week']];
function vProfile(first) {
  const p = S.profile || { sex: 'm', ft: 6, inch: 0, act: 1.55, goalDate: addDays(ymd(), 91) };
  return `<div class="card">${first ? `<h1>FitPlate</h1><p class="muted">Your free, private calorie and eat-out planner. Set up once. Everything stays on this phone.</p>` : '<div class="sec-h">Profile</div>'}
  <div class="grid2">
    <label>Sex<select id="pSex"><option value="m" ${p.sex !== 'f' ? 'selected' : ''}>Male</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>Female</option></select></label>
    <label>Age<input id="pAge" type="number" inputmode="numeric" value="${p.age || ''}" placeholder="years"></label>
    <label>Height (ft)<input id="pFt" type="number" inputmode="numeric" value="${p.ft ?? ''}"></label>
    <label>Height (in)<input id="pIn" type="number" inputmode="numeric" value="${p.inch ?? 0}"></label>
    <label>Weight now (lb)<input id="pLb" type="number" inputmode="decimal" value="${p.lb || ''}" placeholder="lb"></label>
    <label>Goal weight (lb)<input id="pGoal" type="number" inputmode="decimal" value="${p.goalLb || ''}" placeholder="lb"></label>
    <label class="span2">Reach goal by<input id="pDate" type="date" value="${p.goalDate}"></label>
    <label class="span2">Activity<select id="pAct">${ACTS.map(([v, l]) => `<option value="${v}" ${+p.act === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  </div>
  ${first ? '' : `<details><summary class="muted sm">Override targets (optional)</summary><div class="grid2"><label>Calories<input id="pOK" type="number" value="${p.okcal || ''}" placeholder="auto"></label><label>Protein g<input id="pOP" type="number" value="${p.oprot || ''}" placeholder="auto"></label></div></details>`}
  <button class="btn wide" data-act="saveprofile">${first ? 'Start' : 'Save profile'}</button></div>`;
}
function vSettings() {
  const T = targets(), st = S.settings;
  return `<div class="card"><div class="sec-h">Your daily targets</div>
    <div class="stats"><div class="stat"><div class="big2">${fmtK(T.kcal)}</div><div class="muted xs">kcal</div></div><div class="stat"><div class="big2">${T.protein}</div><div class="muted xs">protein g</div></div><div class="stat"><div class="big2">${T.carbs}</div><div class="muted xs">carbs g</div></div><div class="stat"><div class="big2">${T.fat}</div><div class="muted xs">fat g</div></div></div>
    <p class="muted sm">BMR ${fmtK(T.bmr)} · burn ${fmtK(T.tdee)} · deficit ${fmtK(T.deficit)}/day → about ${r1(T.perWeek)} lb/week. To go: ${r1(T.toLose)} lb in ${r0(T.daysLeft)} days. Protein is about 1 g per lb of goal weight, which keeps muscle on a cut. Fat stays at 25% or more of calories for hormones, and carbs fill the rest. The deficit is capped at 25% of your burn.</p></div>
  ${vProfile(false)}
  <div class="card"><div class="sec-h">Photo AI (optional, free)</div>
    <p class="muted sm">For photo and description AI, paste a free Google Gemini API key. Get one at <b>aistudio.google.com</b> → Get API key, with no card needed. The key stays on this phone only. Without a key, everything else still works, including offline describe-matching.</p>
    <input id="sKey" type="password" placeholder="Gemini API key" value="${esc(st.key)}" autocomplete="off">
    <label class="lbl">Model<input id="sModel" value="${esc(st.model || 'gemini-flash-latest')}"></label>
    <div class="inline"><button class="btn" data-act="savekey">Save</button><button class="btn ghost" data-act="testkey">Test</button></div></div>
  <div class="card"><div class="sec-h">Your data</div><p class="muted sm">Data lives in this browser. Export a backup now and then, and import it on a new phone.</p>
    <div class="inline"><button class="btn" data-act="export">Export backup</button><label class="btn ghost">Import<input type="file" id="impIn" accept="application/json,.json" hidden></label></div>
    <button class="btn danger wide" data-act="reset">Erase everything</button></div>
  <p class="muted xs center">FitPlate · values are estimates. Restaurant data comes from chains' published nutrition info. Indian dishes use typical home recipes (IFCT/INDB-style).</p>`;
}

/* ---------- sheets ---------- */
function itemSheet(f, entry) {
  U.sheet = { f, entry, qty: entry ? entry.qty : 1, oil: entry ? entry.oil || 0 : 0, meal: entry ? entry.meal : mealNow() };
  drawItemSheet();
}
function drawItemSheet() {
  const { f, entry, qty, oil, meal } = U.sheet;
  const x = etot({ k: f.k, p: f.p, c: f.c, f: f.f, qty, oil });
  const hasOil = (f.tags || '').includes('oil');
  openSheet(`<div class="sheet-h">${esc(f.name)}</div><div class="muted sm">${esc(f.s)} · ${esc(f.src)}</div>
  <div class="tot">${macroLine(x)}</div>
  <div class="lbl">Servings</div><div class="step big"><button data-act="qty" data-n="-0.5">−</button><input id="qtyIn" type="number" inputmode="decimal" step="0.25" value="${qty}"><button data-act="qty" data-n="0.5">+</button></div>
  <div class="chips">${[0.5, 1, 1.5, 2, 3].map(v => `<button class="chip ${qty === v ? 'on' : ''}" data-act="qtyset" data-v="${v}">${v}</button>`).join('')}</div>
  ${hasOil ? `<div class="lbl">Oil / ghee (per serving)</div><div class="chips">${OIL_OPTS.map(([v, l]) => `<button class="chip ${oil === v ? 'on' : ''}" data-act="oil" data-v="${v}">${l}</button>`).join('')}</div>` : ''}
  <div class="lbl">Meal</div><div class="chips">${MEALS.map(m => `<button class="chip ${meal === m ? 'on' : ''}" data-act="meal" data-m="${m}">${m}</button>`).join('')}</div>
  <div class="inline">${entry ? `<button class="btn danger" data-act="delentry">Delete</button><button class="btn wide" data-act="saveentry">Save</button>` : `<button class="btn wide" data-act="additem">Add ${fmtK(x.k)} kcal</button>`}</div>`);
}
function quickSheet(prefill = {}) {
  openSheet(`<div class="sheet-h">${prefill.title || 'Quick add / create food'}</div>
  <div class="grid2"><label class="span2">Name<input id="nName" value="${esc(prefill.name || '')}" placeholder="e.g. Mom's aloo matar"></label>
  <label class="span2">Serving<input id="nServ" value="${esc(prefill.s || '1 serving')}"></label>
  <label>Calories<input id="nK" type="number" inputmode="decimal" value="${prefill.k ?? ''}"></label><label>Protein g<input id="nP" type="number" inputmode="decimal" value="${prefill.p ?? ''}"></label>
  <label>Carbs g<input id="nC" type="number" inputmode="decimal" value="${prefill.c ?? ''}"></label><label>Fat g<input id="nF" type="number" inputmode="decimal" value="${prefill.f ?? ''}"></label></div>
  <label class="chk"><input type="checkbox" id="nSave" ${prefill.saveDefault ? 'checked' : ''}> Save to My foods</label>
  <button class="btn wide" data-act="quicklog">Log it</button>`);
}
function newCustom(o) {
  const c = { id: 'cu-' + uid(), name: o.name, s: o.s || '1 serving', k: +o.k || 0, p: +o.p || 0, c: +o.c || 0, f: +o.f || 0, tags: '', src: 'My foods', al: o.al || '' };
  S.custom.push(c); addFood(Object.assign({}, c)); save(); return byId[c.id];
}

/* ---- AI (Gemini) ---- */
const AI_SCHEMA = `Return ONLY JSON: {"items":[{"name":string,"portion":string,"grams":number,"kcal":number,"protein":number,"carbs":number,"fat":number,"confidence":"high"|"medium"|"low"}],"notes":string}`;
const AI_RULES = `You estimate nutrition for one person who is cutting (losing fat), eats mostly Indian home-cooked food, sometimes eats out in the US.
Rules: list each distinct food separately. Use household units in "portion": roti count and size, katori (150 ml bowl), cups of rice, pieces, glasses.
Include typical cooking oil/ghee: Indian home sabzi/dal/curry usually has 1-2 tsp oil per katori; restaurant Indian curries far more (butter, cream).
Photo estimates usually UNDER-estimate by ~30% because of hidden oil and portion size — correct for this, be realistic not optimistic.
Rotis: medium 6-inch phulka ≈ 100 kcal without ghee. 1 cup cooked rice ≈ 205 kcal. If a food is a known chain menu item, use its published nutrition.`;
async function gemini(parts) {
  const key = (S.settings.key || '').trim(); if (!key) throw new Error('NOKEY');
  const call = async model => {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } })
    });
    if (!r.ok) { const t = await r.text(); const e = new Error(`Gemini ${r.status}: ${t.slice(0, 200)}`); e.status = r.status; throw e; }
    const j = await r.json();
    const txt = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').replace(/^```(json)?|```$/g, '').trim();
    return JSON.parse(txt);
  };
  const model = S.settings.model || 'gemini-flash-latest';
  try { return await call(model); } catch (e) { if ((e.status === 404 || e.status === 400) && model !== 'gemini-2.5-flash') return await call('gemini-2.5-flash'); throw e; }
}
function aiErr(e) { return e.message === 'NOKEY' ? 'Add a free Gemini key in Settings to use AI.' : e.message.includes('429') ? 'Free AI quota hit for now. Try again later, or use Describe → Match offline.' : 'AI error: ' + e.message.slice(0, 140); }
async function shrink(file, max = 1024) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}
function aiReview(items, notes, img) {
  U.sheet = { ai: items.map(it => ({ ...it, mult: 1, on: true })), notes, img };
  drawAiReview();
}
function drawAiReview() {
  const { ai, notes, img } = U.sheet;
  const tot = ai.filter(a => a.on).reduce((s, a) => { s.k += a.kcal * a.mult; s.p += a.protein * a.mult; s.c += a.carbs * a.mult; s.f += a.fat * a.mult; return s; }, { k: 0, p: 0, c: 0, f: 0 });
  openSheet(`<div class="sheet-h">Review the estimate</div>${img ? `<img class="thumb" src="${img}" alt="">` : ''}
  <p class="muted xs">Adjust portions if they look off. Portion size is where AI is least accurate.</p>
  ${ai.map((a, i) => `<div class="airow ${a.on ? '' : 'off'}"><label class="chk"><input type="checkbox" data-act="aion" data-i="${i}" ${a.on ? 'checked' : ''}></label><div class="row-main"><div class="row-title">${esc(a.name)} <span class="conf ${esc(a.confidence)}">${esc(a.confidence || '')}</span></div><div class="row-sub">${esc(a.portion)} · ${r0(a.kcal * a.mult)} kcal · ${r0(a.protein * a.mult)}g P</div></div>
  <select data-act="aimult" data-i="${i}">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(v => `<option value="${v}" ${a.mult === v ? 'selected' : ''}>${v}×</option>`).join('')}</select></div>`).join('')}
  ${notes ? `<p class="muted xs">${esc(notes)}</p>` : ''}
  <div class="tot">${macroLine(tot)}</div>
  <div class="chips">${MEALS.map(m => `<button class="chip ${(U.sheet.meal || mealNow()) === m ? 'on' : ''}" data-act="aimeal" data-m="${m}">${m}</button>`).join('')}</div>
  <button class="btn wide" data-act="ailog">Log ${fmtK(tot.k)} kcal</button>`);
}
function describeSheet(text = '') {
  openSheet(`<div class="sheet-h">Describe what you ate</div>
  <textarea id="dIn" rows="3" placeholder="2 roti, 1 katori dal, aloo gobi, glass of chaas">${esc(text)}</textarea>
  <div class="inline"><button class="btn" data-act="dlocal">Match offline</button><button class="btn ghost" data-act="dai" ${S.settings.key ? '' : 'disabled'}>Ask AI</button></div>
  <div id="dOut"></div>`);
}
function drawLocalMatches(res) {
  U.sheet = { local: res.map(r => ({ ...r, on: !!r.food })), meal: mealNow() };
  const box = $('#dOut'); if (!box) return;
  const tot = U.sheet.local.filter(r => r.on && r.food).reduce((s, r) => { s.k += r.food.k * r.qty; s.p += r.food.p * r.qty; s.c += r.food.c * r.qty; s.f += r.food.f * r.qty; return s; }, { k: 0, p: 0, c: 0, f: 0 });
  box.innerHTML = U.sheet.local.map((r, i) => r.food ? `<div class="airow"><label class="chk"><input type="checkbox" data-act="lon" data-i="${i}" checked></label><div class="row-main"><div class="row-title">${r1(r.qty)} × ${esc(r.food.name)}</div><div class="row-sub">“${esc(r.text)}” → ${esc(r.food.s)} · ${r0(r.food.k * r.qty)} kcal</div></div></div>` : `<div class="airow off"><div class="row-main"><div class="row-title">No match: “${esc(r.text)}”</div><div class="row-sub">Try different words, or search it in Add.</div></div></div>`).join('') + `<div class="tot">${macroLine(tot)}</div><button class="btn wide" data-act="llog">Log matched items</button>`;
}

/* ---- barcode ---- */
function loadScript(src) { return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load scanner (offline?)')); document.head.appendChild(s); }); }
async function decodeBarcode(file) {
  if ('BarcodeDetector' in window) {
    try { const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] }); const r = await det.detect(await createImageBitmap(file)); if (r[0]) return r[0].rawValue; } catch { }
  }
  await loadScript('https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js');
  const hints = new Map(); hints.set(window.ZXing.DecodeHintType.TRY_HARDER, true);
  const reader = new window.ZXing.BrowserMultiFormatReader(hints);
  for (const size of [1400, 900]) { try { const res = await reader.decodeFromImageUrl(await shrink(file, size)); if (res) return res.getText(); } catch { } }
  return null;
}
async function lookupBarcode(code) {
  openSheet(`<div class="sheet-h">Looking up ${esc(code)}…</div><div class="spinner"></div>`);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,nutriments,serving_size,serving_quantity`);
    const j = await r.json();
    if (j.status !== 1 || !j.product) throw new Error('nf');
    const pr = j.product, n = pr.nutriments || {}, name = [pr.brands?.split(',')[0], pr.product_name].filter(Boolean).join(' ') || 'Product ' + code;
    const per100 = { k: n['energy-kcal_100g'] ?? (n.energy_100g ? n.energy_100g / 4.184 : 0), p: n.proteins_100g || 0, c: n.carbohydrates_100g || 0, f: n.fat_100g || 0 };
    const sq = +pr.serving_quantity || 0;
    U.sheet = { bc: { code, name, per100, sq, sl: pr.serving_size || '' } };
    openSheet(`<div class="sheet-h">${esc(name)}</div><div class="muted sm">Per 100 g: ${macroLine(per100)}</div>
      <label class="lbl">Amount eaten (grams)${sq ? ` · 1 serving = ${esc(pr.serving_size)}` : ''}<input id="bcG" type="number" inputmode="decimal" value="${sq || 100}"></label>
      <div id="bcT" class="tot"></div><button class="btn wide" data-act="bclog">Log it</button><p class="muted xs">From Open Food Facts. It's saved to My foods so you can find it by name next time.</p>`);
    const upd = () => { const g = +$('#bcG').value || 0; $('#bcT').innerHTML = macroLine({ k: per100.k * g / 100, p: per100.p * g / 100, c: per100.c * g / 100, f: per100.f * g / 100 }); };
    $('#bcG').addEventListener('input', upd); upd();
  } catch (e) {
    quickSheet({ title: `Barcode ${code} not found. Enter it from the label`, s: '1 serving', saveDefault: true });
  }
}

/* ---------- events ---------- */
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, d = el.dataset;
  if (el.tagName === 'INPUT' && el.type === 'checkbox') { /* handled in change */ return; }
  switch (a) {
    case 'tab': U.tab = d.tab; if (d.tab === 'today') U.date = U.date || ymd(); render(); scrollTo(0, 0); break;
    case 'day': { const nd = addDays(U.date, +d.n); if (nd <= ymd()) { U.date = nd; render(); } break; }
    case 'pick': itemSheet(byId[d.id]); break;
    case 'entry': { const fe = findEntry(d.id); if (fe) itemSheet({ name: fe.e.name, s: fe.e.s, src: fe.e.src, k: fe.e.k, p: fe.e.p, c: fe.e.c, f: fe.e.f, tags: (byId[fe.e.fid]?.tags) || (fe.e.oil ? 'oil' : '') }, fe.e); break; }
    case 'qty': U.sheet.qty = Math.max(0.25, r1((+U.sheet.qty || 0) + +d.n)); drawItemSheet(); break;
    case 'qtyset': U.sheet.qty = +d.v; drawItemSheet(); break;
    case 'oil': U.sheet.oil = +d.v; drawItemSheet(); break;
    case 'meal': U.sheet.meal = d.m; drawItemSheet(); break;
    case 'additem': { const s = U.sheet; logFood(s.f, s.qty, s.meal, s.oil); closeSheet(); toast(`Logged ${s.f.name}`); render(); break; }
    case 'saveentry': { const s = U.sheet; Object.assign(s.entry, { qty: s.qty, oil: s.oil, meal: s.meal }); save(); closeSheet(); render(); break; }
    case 'delentry': { const fe = findEntry(U.sheet.entry.id); if (fe) { S.logs[fe.d].splice(fe.i, 1); save(); } closeSheet(); render(); break; }
    case 'close': closeSheet(); break;
    case 'copyday': { const y = S.logs[addDays(U.date, -1)] || []; S.logs[U.date] = (S.logs[U.date] || []).concat(y.map(e => ({ ...e, id: uid(), t: Date.now() }))); save(); render(); toast('Copied yesterday'); break; }
    case 'savemeal': { const es = (S.logs[U.date] || []).filter(e => e.meal === d.meal); const name = prompt('Name this meal', es.map(e => e.name.split(' (')[0]).slice(0, 3).join(' + ')); if (name) { S.meals.unshift({ id: uid(), name, items: es.map(e => ({ ...e, id: undefined })) }); save(); toast('Saved. Find it under Add → Saved meals'); } break; }
    case 'logmeal': { const m = S.meals.find(x => x.id === d.id); const meal = mealNow(); m.items.forEach(e => (S.logs[U.date] = S.logs[U.date] || []).push({ ...e, id: uid(), t: Date.now(), meal })); save(); toast(`Logged ${m.name}`); U.tab = 'today'; render(); break; }
    case 'delmeal': if (confirm('Delete this saved meal?')) { S.meals = S.meals.filter(x => x.id !== d.id); save(); render(); } break;
    case 'addmode': U.addMode = d.m; render(); break;
    case 'rest': U.rest = U.rest === d.id ? null : d.id; render(); break;
    case 'logcombo': { const meal = mealNow(); U.date = ymd(); d.ids.split(',').forEach(id => logFood(byId[id], 1, meal)); toast('Logged. Enjoy!'); render(); break; }
    case 'bstep': { const b = U.build[U.rest]; b[d.id] = Math.max(0, (b[d.id] || 0) + +d.n); render(); break; }
    case 'logbuild': { const R = window.RESTAURANTS.find(r => r.id === U.rest), b = U.build[R.id]; const comps = R.foods.filter(f => b[f.id]); const o = comps.reduce((s, f) => { const n = b[f.id]; s.k += f.k * n; s.p += f.p * n; s.c += f.c * n; s.f += f.f * n; return s; }, { k: 0, p: 0, c: 0, f: 0 }); U.date = ymd(); logFood({ name: R.name + ' build', s: comps.map(f => (b[f.id] !== 1 ? b[f.id] + '× ' : '') + f.name).join(', '), src: R.name, ...o }, 1); U.build[R.id] = {}; toast('Logged your build'); render(); break; }
    case 'quick': quickSheet(); break;
    case 'newfood': quickSheet({ name: U.q, saveDefault: true, title: 'Create a food' }); break;
    case 'quicklog': {
      const o = { name: $('#nName').value.trim() || 'Quick add', s: $('#nServ').value.trim(), k: $('#nK').value, p: $('#nP').value, c: $('#nC').value, f: $('#nF').value };
      if (!(+o.k > 0)) { toast('Enter calories'); break; }
      const f = $('#nSave').checked ? newCustom(o) : { ...o, src: 'Quick add', k: +o.k, p: +o.p || 0, c: +o.c || 0, f: +o.f || 0 };
      logFood(f, 1); closeSheet(); toast('Logged'); render(); break;
    }
    case 'snap': $('#camIn').click(); break;
    case 'barcode': openSheet(`<div class="sheet-h">Scan a barcode</div><p class="muted sm">Take a close, sharp photo of the barcode, or type the number.</p><button class="btn wide" data-act="bcphoto">📷 Take photo of barcode</button><div class="inline"><input id="bcNum" inputmode="numeric" placeholder="Barcode number"><button class="btn" data-act="bcnum">Look up</button></div>`); break;
    case 'bcphoto': $('#bcIn').click(); break;
    case 'bcnum': { const c = $('#bcNum').value.replace(/\D/g, ''); if (c) lookupBarcode(c); break; }
    case 'bclog': { const b = U.sheet.bc, g = +$('#bcG').value || 0; const per = { k: b.per100.k * g / 100, p: b.per100.p * g / 100, c: b.per100.c * g / 100, f: b.per100.f * g / 100 }; const f = newCustom({ name: b.name, s: `${g} g`, ...per, al: b.code }); logFood(f, 1); closeSheet(); toast('Logged ' + b.name); render(); break; }
    case 'describe': describeSheet(); break;
    case 'dlocal': drawLocalMatches(parseLocal($('#dIn').value)); break;
    case 'dai': {
      const txt = $('#dIn').value.trim(); if (!txt) break;
      el.disabled = true; el.textContent = 'Thinking…';
      try { const j = await gemini([{ text: `${AI_RULES}\nThe user ate: "${txt}"\n${AI_SCHEMA}` }]); aiReview(j.items || [], j.notes); } catch (e) { toast(aiErr(e), 5000); el.disabled = false; el.textContent = 'Ask AI'; }
      break;
    }
    case 'llog': { const meal = U.sheet.meal; U.sheet.local.filter(r => r.on && r.food).forEach(r => logFood(r.food, r.qty, meal)); closeSheet(); toast('Logged'); render(); break; }
    case 'aimeal': U.sheet.meal = d.m; drawAiReview(); break;
    case 'ailog': { const meal = U.sheet.meal || mealNow(); U.sheet.ai.filter(x => x.on).forEach(x => logFood({ name: x.name, s: x.portion || '', src: 'AI estimate', k: x.kcal, p: x.protein, c: x.carbs, f: x.fat }, x.mult, meal)); closeSheet(); toast('Logged'); render(); break; }
    case 'addw': { const lb = +$('#wIn').value, dd = $('#wDate').value || ymd(); if (!(lb > 50)) { toast('Enter weight'); break; } S.weights = S.weights.filter(x => x.d !== dd).concat({ d: dd, lb }); save(); render(); toast('Saved'); break; }
    case 'delw': S.weights = S.weights.filter(x => x.d !== d.d); save(); render(); break;
    case 'saveprofile': {
      const v = id => $(id)?.value;
      const p = { ...(S.profile || {}), sex: v('#pSex'), age: +v('#pAge'), ft: +v('#pFt'), inch: +v('#pIn') || 0, lb: +v('#pLb'), goalLb: +v('#pGoal'), goalDate: v('#pDate'), act: +v('#pAct') };
      if ($('#pOK')) { p.okcal = +v('#pOK') || 0; p.oprot = +v('#pOP') || 0; }
      if (!(p.age > 10 && p.ft >= 3 && p.lb > 60 && p.goalLb > 60 && p.goalDate)) { toast('Fill in age, height, weight, goal and date'); break; }
      const first = !S.profile;
      if (first) { p.startDate = ymd(); p.startLb = p.lb; S.weights = S.weights.filter(x => x.d !== ymd()).concat({ d: ymd(), lb: p.lb }); }
      S.profile = p; save(); U.tab = first ? 'today' : 'settings'; render(); toast(first ? 'All set. Your targets are ready.' : 'Saved'); break;
    }
    case 'savekey': S.settings.key = $('#sKey').value.trim(); S.settings.model = $('#sModel').value.trim() || 'gemini-flash-latest'; save(); toast('Saved'); break;
    case 'testkey': S.settings.key = $('#sKey').value.trim(); S.settings.model = $('#sModel').value.trim() || 'gemini-flash-latest'; save(); el.textContent = 'Testing…';
      try { const j = await gemini([{ text: `${AI_RULES}\nThe user ate: "2 roti and 1 katori dal"\n${AI_SCHEMA}` }]); toast(`Key works ✓ (2 roti + dal ≈ ${r0((j.items || []).reduce((a, x) => a + (+x.kcal || 0), 0))} kcal)`, 4000); } catch (e) { toast(aiErr(e), 6000); }
      el.textContent = 'Test'; break;
    case 'export': {
      const data = JSON.stringify({ ...S, settings: { ...S.settings, key: '' } }, null, 1);
      const blob = new Blob([data], { type: 'application/json' }); const f = new File([blob], `fitplate-backup-${ymd()}.json`, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'FitPlate backup' }); break; } catch { } }
      const u = URL.createObjectURL(blob), aEl = document.createElement('a'); aEl.href = u; aEl.download = f.name; aEl.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); break;
    }
    case 'reset': if (confirm('Erase ALL FitPlate data on this phone? Export a backup first if unsure.')) { localStorage.removeItem(KEY); location.reload(); } break;
  }
});
document.addEventListener('change', async ev => {
  const el = ev.target, d = el.dataset;
  if (d.act === 'aion') { U.sheet.ai[+d.i].on = el.checked; drawAiReview(); }
  else if (d.act === 'aimult') { U.sheet.ai[+d.i].mult = +el.value; drawAiReview(); }
  else if (d.act === 'lon') { U.sheet.local[+d.i].on = el.checked; }
  else if (el.id === 'qtyIn') { U.sheet.qty = Math.max(0.1, +el.value || 1); drawItemSheet(); }
  else if (el.id === 'camIn' && el.files[0]) {
    const file = el.files[0]; el.value = '';
    const img = await shrink(file, 1024);
    openSheet(`<div class="sheet-h">Snap meal</div><img class="thumb" src="${img}" alt=""><textarea id="snapNote" rows="2" placeholder="Optional hint: e.g. 'rotis have ghee', 'restaurant', '2 katori'"></textarea>
      ${S.settings.key ? `<button class="btn wide" id="snapGo">Estimate with AI</button>` : `<p class="muted sm">Add a free Gemini key in Settings to estimate photos automatically. For now, describe it:</p><button class="btn wide" data-act="describe">Describe instead</button>`}`);
    const go = $('#snapGo');
    if (go) go.onclick = async () => {
      go.disabled = true; go.textContent = 'Looking at your plate…';
      try {
        const note = $('#snapNote').value.trim();
        const j = await gemini([{ text: `${AI_RULES}\nIdentify the food in this photo.${note ? ` User hint: "${note}".` : ''}\n${AI_SCHEMA}` }, { inline_data: { mime_type: 'image/jpeg', data: img.split(',')[1] } }]);
        aiReview(j.items || [], j.notes, img);
      } catch (e) { toast(aiErr(e), 5000); go.disabled = false; go.textContent = 'Estimate with AI'; }
    };
  }
  else if (el.id === 'bcIn' && el.files[0]) {
    const file = el.files[0]; el.value = '';
    openSheet(`<div class="sheet-h">Reading barcode…</div><div class="spinner"></div>`);
    try { const code = await decodeBarcode(file); if (code) lookupBarcode(code); else { closeSheet(); toast('No barcode found. Try a closer, sharper photo or type the number.', 4000); } }
    catch (e) { closeSheet(); toast(e.message, 4000); }
  }
  else if (el.id === 'impIn' && el.files[0]) {
    try { const j = JSON.parse(await el.files[0].text()); if (!j.logs) throw 0; const key = S.settings.key; S = Object.assign(blank(), j); S.settings.key = S.settings.key || key; save(); toast('Backup imported'); setTimeout(() => location.reload(), 600); } catch { toast('That file is not a FitPlate backup'); }
  }
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'q') { U.q = ev.target.value; const pos = ev.target.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); }
  if (ev.target.id === 'budget') { U.budget = +ev.target.value; $('#bv').textContent = U.budget; clearTimeout(U._bt); U._bt = setTimeout(() => { const y = scrollY; render(); scrollTo(0, y); }, 250); }
});
$('#sheet').addEventListener('click', ev => { if (ev.target.id === 'sheet') closeSheet(); });

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
render();
