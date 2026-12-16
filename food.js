'use strict';
/* FitPlate food: database, search, offline meal parser, Today diary, Add sheet, Eat Out, Progress (weight + nutrition). */

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const mealNow = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 18.5 ? 'Snacks' : 'Dinner'; };
const OIL_OPTS = [[-1, 'Less'], [0, 'Normal'], [1, '+1 tsp'], [2, '+2 tsp']];

/* ---------- database ---------- */
const FOODS = [], byId = {};
function addFood(o) { o.q = (o.name + ' ' + (o.al || '') + ' ' + o.src).toLowerCase(); FOODS.push(o); byId[o.id] = o; return o; }
for (const [cat, rows] of Object.entries(window.INDIAN)) rows.forEach(r => addFood({ id: 'in-' + slug(r[0]), name: r[0], k: r[1], p: r[2], c: r[3], f: r[4], s: r[5], tags: r[6] || '', al: r[7] || '', src: 'Indian · ' + cat, cat }));
window.RESTAURANTS.forEach(R => {
  R.foods = [];
  R.items.forEach(r => R.foods.push(addFood({ id: R.id + '-' + slug(r[0]), name: r[0], k: r[1], p: r[2], c: r[3], f: r[4], s: r[5], tags: r[6] || '', src: R.name, rest: R.id })));
  (R.presets || []).forEach(([n, parts]) => {
    const o = { id: R.id + '-p-' + slug(n), name: n, k: 0, p: 0, c: 0, f: 0, tags: 'm', src: R.name, rest: R.id, preset: true, parts: [] };
    parts.split('|').forEach(pt => { const [nm, mult] = pt.split('*'); const m = +(mult || 1); const c = R.foods.find(x => x.name === nm); if (!c) return; o.k += c.k * m; o.p += c.p * m; o.c += c.c * m; o.f += c.f * m; o.parts.push((m !== 1 ? m + '× ' : '') + nm); });
    o.s = o.parts.join(', ');
    R.foods.push(addFood(o));
  });
});
S.custom.forEach(c => addFood(Object.assign({}, c, { src: 'My foods', tags: c.tags || '' })));
const isPart = f => (f.tags || '').includes('b');

function search(q, limit = 50) {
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
    if (sc > 0) { if (f.name.toLowerCase().startsWith(t[0])) sc += 2; if (isPart(f)) sc -= 1; if (S.recent.includes(f.id)) sc += 1.5; out.push([sc, f]); }
  }
  return out.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length).slice(0, limit).map(x => x[1]);
}

/* Offline meal-text parser: "2 roti, 1 katori dal and aloo gobi" */
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, quarter: 0.25, couple: 2, few: 3 };
const UNITW = new Set(['katori', 'katoris', 'bowl', 'bowls', 'cup', 'cups', 'plate', 'plates', 'piece', 'pieces', 'pc', 'pcs', 'glass', 'glasses', 'slice', 'slices', 'serving', 'servings', 'of', 'and', 'x', 'had', 'ate', 'i', 'my', 'the', 'some', 'bit', 'little', 'scoop', 'scoops', 'nos', 'small', 'medium', 'big', 'tbsp', 'tsp']);
function parseLocal(text) {
  return text.split(/,|\+|\n|;|\band\b|\bwith\b|\bthen\b/i).map(s => s.trim()).filter(Boolean).map(chunk => {
    let qty = 1; const m = chunk.match(/(\d+(?:\.\d+)?|½)/);
    if (m) qty = m[1] === '½' ? 0.5 : parseFloat(m[1]);
    const words = chunk.toLowerCase().replace(/[\d.½]+x?/g, ' ').split(/[^a-z'-]+/).filter(Boolean);
    words.forEach(w => { if (!m && NUMW[w] !== undefined) qty = NUMW[w]; });
    if (words.includes('half') && m) qty *= 0.5;
    const terms = words.filter(w => !UNITW.has(w) && NUMW[w] === undefined);
    if (!terms.length) return null;
    let best = null, bestSc = 0;
    for (const f of FOODS) {
      if (isPart(f)) continue;
      const nm = (f.name + ' ' + (f.al || '')).toLowerCase(), al = ' ' + (f.al || '').toLowerCase() + ' ', ln = f.name.toLowerCase();
      let sc = 0, bonus = 0;
      for (const w of terms) {
        const vs = [w, w.endsWith('s') ? w.slice(0, -1) : null, w.endsWith('es') ? w.slice(0, -2) : null].filter(Boolean).map(v => v.replace(/[^a-z'-]/g, ''));
        if (vs.some(v => new RegExp('(^|[ (/])' + v).test(nm))) sc += 2; else if (vs.some(v => nm.includes(v))) sc += 1; else if (vs.some(v => f.q.includes(v))) sc += 0.3;
        if (vs.some(v => al.includes(' ' + v + ' '))) bonus += 0.1;
        if (vs.some(v => ln.startsWith(v))) bonus += 0.08;
      }
      sc = sc / (terms.length * 2) + bonus + (f.src.startsWith('Indian') ? 0.05 : 0) - (ln.includes('restaurant') && !terms.includes('restaurant') ? 0.04 : 0) - f.name.length / 2000 + (S.recent.includes(f.id) ? 0.03 : 0);
      if (sc > bestSc) { bestSc = sc; best = f; }
    }
    return { text: chunk, food: bestSc >= 0.45 ? best : null, qty, on: bestSc >= 0.45 };
  }).filter(Boolean);
}

/* ---------- logging ---------- */
function logFood(f, qty = 1, meal, oil = 0, date) {
  const d = date || U.date;
  (S.logs[d] = S.logs[d] || []).push({ id: uid(), t: Date.now(), meal: meal || mealNow(), fid: f.id || null, name: f.name, s: f.s || '', src: f.src || '', k: +f.k || 0, p: +f.p || 0, c: +f.c || 0, f: +f.f || 0, qty: +qty || 1, oil: +oil || 0, tags: f.tags || '' });
  if (f.id) S.recent = [f.id, ...S.recent.filter(x => x !== f.id)].slice(0, 40);
  save();
}
function findEntry(id) { for (const d in S.logs) { const i = S.logs[d].findIndex(e => e.id === id); if (i >= 0) return { d, i, e: S.logs[d][i] }; } return null; }
function newCustom(o) {
  const c = { id: 'cu-' + uid(), name: o.name, s: o.s || '1 serving', k: +o.k || 0, p: +o.p || 0, c: +o.c || 0, f: +o.f || 0, tags: '', al: '' };
  S.custom.push(c); save(); return addFood(Object.assign({}, c, { src: 'My foods' }));
}
const macroLine = x => `${fmt(x.k)} kcal · <span class="p-col">${r0(x.p)}g P</span> · ${r0(x.c)}g C · ${r0(x.f)}g F`;
function foodItem(f, act = 'pickFood') {
  return `<ion-item button detail="false" data-act="${act}" data-id="${esc(f.id)}"><ion-label><div class="it-t">${esc(f.name)}</div><div class="it-s">${esc(f.s)} · ${esc(f.src)}</div></ion-label><div slot="end" class="it-r">${fmt(f.k)}<div class="p-col">${r0(f.p)}g P</div></div></ion-item>`;
}

/* ---------- Today ---------- */
function ring(eaten, target) {
  const pct = Math.min(1, eaten / Math.max(1, target)), R = 56, C = 2 * Math.PI * R;
  return `<svg viewBox="0 0 132 132"><circle cx="66" cy="66" r="${R}" class="ring-bg"/><circle cx="66" cy="66" r="${R}" class="ring-fg ${eaten > target ? 'over' : ''}" stroke-dasharray="${C * pct} ${C}" ${pct === 0 ? 'opacity="0"' : ''} transform="rotate(-90 66 66)"/></svg>`;
}
const mbar = (l, v, t, col) => `<div class="mb"><div class="mb-top"><span>${l}</span><span>${r0(v)} / ${r0(t)}g</span></div><div class="mb-track"><div class="mb-fill" style="width:${Math.min(100, v / Math.max(1, t) * 100)}%;background:${col}"></div></div></div>`;
function todayPage() {
  return makePage({
    title: 'Today', end: `<ion-button data-act="openAdd">${ic('add', 'lg')}</ion-button>`,
    render: el => {
      el._title(relDay(U.date));
      const T = targets(); if (!T) return '';
      const t = dayTotals(U.date), list = S.logs[U.date] || [], left = T.kcal - t.k, isToday = U.date === ymd();
      let h = `<div class="datenav"><ion-button fill="clear" data-act="day" data-n="-1">${ic('left')}</ion-button><ion-button fill="clear" color="medium" data-act="dayToday" class="dl">${fmtDate(U.date, { weekday: 'long', month: 'long', day: 'numeric' })}</ion-button><ion-button fill="clear" data-act="day" data-n="1" ${isToday ? 'disabled' : ''}>${ic('right')}</ion-button></div>
      <div class="card sum"><div class="ring-wrap">${ring(t.k, T.kcal)}<div class="ring-txt"><div class="big">${fmt(Math.abs(left))}</div><div class="muted sm">${left >= 0 ? 'kcal left' : 'kcal over'}</div></div></div>
      <div class="macros"><div class="muted sm">${fmt(t.k)} eaten · goal ${fmt(T.kcal)}</div>${mbar('Protein', t.p, T.protein, 'var(--fp-p)')}${mbar('Carbs', t.c, T.carbs, 'var(--fp-c)')}${mbar('Fat', t.f, T.fat, 'var(--fp-f)')}</div></div>`;
      if (!list.length) {
        const y = S.logs[addDays(U.date, -1)] || [];
        if (y.length) h += `<div class="pad"><ion-button expand="block" fill="outline" data-act="copyDay">${ic('copy', 'sm')}&nbsp; Copy yesterday (${plural(y.length, 'item')})</ion-button></div>`;
      }
      MEALS.forEach(m => {
        const es = list.filter(e => e.meal === m);
        const mt = es.reduce((a, e) => { const x = etot(e); a.k += x.k; a.p += x.p; return a; }, { k: 0, p: 0 });
        h += `<ion-list inset="true" class="inset"><ion-list-header class="mh"><div class="mhead"><span>${m}</span><span class="muted">${es.length ? `${fmt(mt.k)} kcal · ${r0(mt.p)}g P` : ''}</span></div></ion-list-header>`;
        es.forEach(e => {
          const x = etot(e);
          h += `<ion-item-sliding><ion-item button detail="false" data-act="editEntry" data-id="${e.id}"><ion-label><div class="it-t">${esc(e.name)}</div><div class="it-s">${r1(e.qty)} × ${esc(e.s)}${e.oil ? ` · oil ${e.oil > 0 ? '+' : ''}${e.oil} tsp` : ''}</div></ion-label><div slot="end" class="it-r">${fmt(x.k)}<div class="p-col">${r0(x.p)}g P</div></div></ion-item>
          <ion-item-options side="end"><ion-item-option color="danger" data-act="delEntry" data-id="${e.id}">${ic('trash')}</ion-item-option></ion-item-options></ion-item-sliding>`;
        });
        h += `<ion-item button detail="false" data-act="openAdd" data-meal="${m}"><ion-label class="addrow">${ic('add', 'sm')} Add food</ion-label>${es.length ? `<ion-button slot="end" fill="clear" size="small" data-act="saveMeal" data-meal="${m}">${ic('bookmark', 'sm')}&nbsp;Save</ion-button>` : ''}</ion-item></ion-list>`;
      });
      return h;
    }
  });
}
ACT.day = el => { const nd = addDays(U.date, +el.dataset.n); if (nd <= ymd()) { U.date = nd; refresh(); } };
ACT.dayToday = () => { U.date = ymd(); refresh(); };
ACT.delEntry = el => { const fe = findEntry(el.dataset.id); if (fe) { S.logs[fe.d].splice(fe.i, 1); save(); } refresh(); };
ACT.copyDay = () => { const y = S.logs[addDays(U.date, -1)] || []; S.logs[U.date] = (S.logs[U.date] || []).concat(y.map(e => ({ ...e, id: uid(), t: Date.now() }))); save(); refresh(); toast('Copied yesterday'); };
ACT.saveMeal = async el => {
  const es = (S.logs[U.date] || []).filter(e => e.meal === el.dataset.meal); if (!es.length) return;
  const name = await promptBox('Save as a meal', { value: es.map(e => e.name.split(' (')[0]).slice(0, 3).join(' + '), message: 'Log it again later in one tap.' });
  if (!name) return;
  S.meals.unshift({ id: uid(), name, items: es.map(e => ({ ...e, id: undefined })) }); save(); toast('Saved to My meals');
};
ACT.editEntry = el => { const fe = findEntry(el.dataset.id); if (fe) portionSheet({ name: fe.e.name, s: fe.e.s, src: fe.e.src, k: fe.e.k, p: fe.e.p, c: fe.e.c, f: fe.e.f, tags: fe.e.tags || byId[fe.e.fid]?.tags || '' }, { entry: fe.e }); };

/* ---------- portion sheet ---------- */
async function portionSheet(f, { entry, meal, date, onDone } = {}) {
  const st = { qty: entry ? entry.qty : 1, oil: entry ? entry.oil || 0 : 0, meal: entry ? entry.meal : meal || mealNow() };
  const m = await openModal({
    sheet: true, bp: [0, 0.82, 1], init: 0.82, noHeader: true,
    render: () => {
      const x = etot({ k: f.k, p: f.p, c: f.c, f: f.f, qty: st.qty, oil: st.oil });
      const hasOil = (f.tags || '').includes('oil');
      return `<div class="sheet-pad"><div class="sh-title">${esc(f.name)}</div><div class="muted sm">${esc(f.s)} · ${esc(f.src)}</div>
      <div class="totbox"><div><div class="v">${fmt(x.k)}</div><div class="l">kcal</div></div><div><div class="v p-col">${r0(x.p)}g</div><div class="l">protein</div></div><div><div class="v c-col">${r0(x.c)}g</div><div class="l">carbs</div></div><div><div class="v f-col">${r0(x.f)}g</div><div class="l">fat</div></div></div>
      <div class="lbl">Servings</div>
      <div class="stepper"><button data-act="pq" data-n="-0.5">−</button><input id="pqIn" type="number" inputmode="decimal" step="0.25" value="${st.qty}" data-chg="pqIn"><button data-act="pq" data-n="0.5">+</button></div>
      <div class="chips wrap" style="justify-content:center">${[0.5, 1, 1.5, 2, 3, 4].map(v => `<button class="chip ${st.qty === v ? 'on' : ''}" data-act="pqs" data-v="${v}">${v}</button>`).join('')}</div>
      ${hasOil ? `<div class="lbl">Oil / ghee per serving</div><ion-segment value="${st.oil}" data-chg="poil">${OIL_OPTS.map(([v, l]) => `<ion-segment-button value="${v}"><ion-label>${l}</ion-label></ion-segment-button>`).join('')}</ion-segment>` : ''}
      <div class="lbl">Meal</div><ion-segment value="${st.meal}" data-chg="pmeal">${MEALS.map(x => `<ion-segment-button value="${x}"><ion-label>${x === 'Breakfast' ? 'Bfast' : x}</ion-label></ion-segment-button>`).join('')}</ion-segment>
      <div class="btn-row">${entry ? `<ion-button class="big" color="danger" fill="outline" data-act="pdel">Delete</ion-button><ion-button class="big" data-act="psave">Save</ion-button>` : `<ion-button class="big" expand="block" data-act="padd">Add · ${fmt(x.k)} kcal</ion-button>`}</div></div>`;
    }
  });
  m._st = st; m._f = f; m._entry = entry; m._date = date; m._done = onDone;
  return m;
}
const PM = el => el.closest('ion-modal');
ACT.pq = el => { const m = PM(el); m._st.qty = Math.max(0.25, r1(m._st.qty + +el.dataset.n)); m._render(); };
ACT.pqs = el => { const m = PM(el); m._st.qty = +el.dataset.v; m._render(); };
CHG.pqIn = el => { const m = PM(el); m._st.qty = Math.max(0.1, +el.value || 1); m._render(); };
CHG.poil = el => { const m = PM(el); m._st.oil = +el.value; m._render(); };
CHG.pmeal = el => { const m = PM(el); m._st.meal = el.value; m._render(); };
ACT.padd = el => { const m = PM(el), st = m._st; logFood(m._f, st.qty, st.meal, st.oil, m._date); toast(`Added ${m._f.name} · ${fmt(etot({ ...m._f, qty: st.qty, oil: st.oil }).k)} kcal`, 'success'); m.dismiss(); refresh(); m._done && m._done(); };
ACT.psave = el => { const m = PM(el); Object.assign(m._entry, { qty: m._st.qty, oil: m._st.oil, meal: m._st.meal }); save(); m.dismiss(); refresh(); };
ACT.pdel = el => { const m = PM(el), fe = findEntry(m._entry.id); if (fe) { S.logs[fe.d].splice(fe.i, 1); save(); } m.dismiss(); refresh(); };

/* ---------- Add food sheet ---------- */
ACT.openAdd = async el => {
  const st = { meal: el.dataset.meal || (U.date === ymd() ? mealNow() : 'Lunch'), q: '', seg: 'recent', text: '', parsed: null, added: 0 };
  const m = await openModal({
    title: 'Add Food', end: `<ion-button strong="true" data-act="closeTop">Done</ion-button>`,
    search: `<ion-toolbar><ion-searchbar data-inp="addQ" placeholder="Search dishes & restaurants" debounce="100" show-clear-button="focus"></ion-searchbar></ion-toolbar>
      <ion-toolbar><ion-segment value="${st.meal}" data-chg="addMeal">${MEALS.map(x => `<ion-segment-button value="${x}"><ion-label>${x === 'Breakfast' ? 'Bfast' : x}</ion-label></ion-segment-button>`).join('')}</ion-segment></ion-toolbar>`,
    render: () => {
      if (st.q.trim()) {
        const r = search(st.q);
        return `<ion-list inset="true" class="inset">${r.map(f => foodItem(f)).join('')}<ion-item button detail="false" data-act="newFood" data-name="${esc(st.q)}"><ion-label class="addrow">${ic('plusbox', 'sm')} Create “${esc(st.q)}”</ion-label></ion-item></ion-list>${r.length ? '' : '<div class="empty">No match. Create it above, or describe the meal in words.</div>'}`;
      }
      let h = `<div class="card"><div class="b" style="margin-bottom:8px">${ic('text', 'sm')} Type what you ate</div><textarea class="ta" rows="2" data-inp="addText" placeholder="2 roti, 1 katori dal, aloo gobi, chaas">${esc(st.text)}</textarea>
        <ion-button expand="block" size="default" data-act="parseText" style="margin-top:8px">Match foods</ion-button>`;
      if (st.parsed) {
        const tot = st.parsed.filter(r => r.on && r.food).reduce((s, r) => { const x = etot({ ...r.food, qty: r.qty }); s.k += x.k; s.p += x.p; s.c += x.c; s.f += x.f; return s; }, { k: 0, p: 0, c: 0, f: 0 });
        h += `<div style="margin-top:10px">${st.parsed.map((r, i) => r.food ? `<div class="combo"><ion-checkbox ${r.on ? 'checked' : ''} data-chg="ptog" data-i="${i}"></ion-checkbox><div style="flex:1;min-width:0"><div class="ct">${esc(r.food.name)}</div><div class="cm">“${esc(r.text)}” · ${esc(r.food.s)}</div></div><div class="stepper" style="margin:0;gap:6px"><button style="width:34px;height:34px;font-size:20px" data-act="pqty" data-i="${i}" data-n="-0.5">−</button><b style="min-width:26px;text-align:center">${r1(r.qty)}</b><button style="width:34px;height:34px;font-size:20px" data-act="pqty" data-i="${i}" data-n="0.5">+</button></div></div>` : `<div class="combo"><div style="flex:1"><div class="ct danger">No match: “${esc(r.text)}”</div><div class="cm">Search it above, or use other words.</div></div></div>`).join('')}
        <div class="muted sm center" style="margin:8px 0">${macroLine(tot)}</div><ion-button expand="block" data-act="addParsed" ${tot.k ? '' : 'disabled'}>Add ${st.parsed.filter(r => r.on && r.food).length} items to ${st.meal}</ion-button></div>`;
      }
      h += `</div><div class="grid2"><ion-button fill="outline" data-act="quickAdd">${ic('bolt', 'sm')}&nbsp;Quick calories</ion-button><ion-button fill="outline" data-act="newFood">${ic('plusbox', 'sm')}&nbsp;New food</ion-button></div>
      <div class="chips">${[['recent', 'Recent'], ['meals', 'My meals'], ['indian', 'Indian'], ['mine', 'My foods']].map(([k, l]) => `<button class="chip ${st.seg === k ? 'on' : ''}" data-act="addSeg" data-v="${k}">${l}</button>`).join('')}</div>`;
      if (st.seg === 'recent') {
        const r = S.recent.map(id => byId[id]).filter(Boolean);
        h += r.length ? `<ion-list inset="true" class="inset">${r.map(f => foodItem(f)).join('')}</ion-list>` : `<div class="empty">${ic('history')}<br>Foods you log show up here for one-tap re-adding.</div>`;
      } else if (st.seg === 'meals') {
        h += S.meals.length ? `<ion-list inset="true" class="inset">${S.meals.map(ml => { const t = ml.items.reduce((a, e) => { const x = etot(e); a.k += x.k; a.p += x.p; return a; }, { k: 0, p: 0 }); return `<ion-item-sliding><ion-item button detail="false" data-act="logMeal" data-id="${ml.id}"><ion-label><div class="it-t">${esc(ml.name)}</div><div class="it-s">${ml.items.map(e => esc(e.name)).join(', ')}</div></ion-label><div slot="end" class="it-r">${fmt(t.k)}<div class="p-col">${r0(t.p)}g P</div></div></ion-item><ion-item-options side="end"><ion-item-option color="danger" data-act="delMeal" data-id="${ml.id}">${ic('trash')}</ion-item-option></ion-item-options></ion-item-sliding>`; }).join('')}</ion-list><div class="muted xs center">Tap to add the whole meal. Swipe left to delete.</div>` : `<div class="empty">${ic('bookmark')}<br>On Today, tap <b>Save</b> under a meal (for example your usual dal-roti-sabzi). It then shows up here.</div>`;
      } else if (st.seg === 'indian') {
        h += Object.keys(window.INDIAN).map(cat => `<ion-list inset="true" class="inset"><ion-list-header class="mh">${cat}</ion-list-header>${FOODS.filter(f => f.cat === cat).map(f => foodItem(f)).join('')}</ion-list>`).join('');
      } else {
        const mine = FOODS.filter(f => f.src === 'My foods');
        h += mine.length ? `<ion-list inset="true" class="inset">${mine.map(f => foodItem(f)).join('')}</ion-list>` : `<div class="empty">Foods you create are saved here.</div>`;
      }
      return h;
    }
  });
  m._st = st; m._live = true;
};
ACT.closeTop = el => closeModal(el);
INP.addQ = el => { const m = PM(el); m._st.q = el.value || ''; m._render(); };
INP.addText = el => { PM(el)._st.text = el.value; };
CHG.addMeal = el => { const m = PM(el); m._st.meal = el.value; m._render(); };
ACT.addSeg = el => { const m = PM(el); m._st.seg = el.dataset.v; m._render(); };
ACT.parseText = el => { const m = PM(el); m._st.parsed = parseLocal(m._st.text || ''); if (!m._st.parsed.length) toast('Type something like: 2 roti, dal, aloo gobi'); m._render(); };
CHG.ptog = el => { const m = PM(el); m._st.parsed[+el.dataset.i].on = el.checked; m._render(); };
ACT.pqty = el => { const m = PM(el), r = m._st.parsed[+el.dataset.i]; r.qty = Math.max(0.5, r.qty + +el.dataset.n); m._render(); };
ACT.addParsed = el => { const m = PM(el), st = m._st; const items = st.parsed.filter(r => r.on && r.food); items.forEach(r => logFood(r.food, r.qty, st.meal)); st.parsed = null; st.text = ''; toast(`Added ${plural(items.length, 'item')} to ${st.meal}`, 'success'); refresh(); };
ACT.pickFood = el => { const f = byId[el.dataset.id], am = PM(el); if (am && am._st) portionSheet(f, { meal: am._st.meal, date: U.date }); else portionSheet(f, { date: el.closest('.fp-eat') ? ymd() : U.date }); };
ACT.logMeal = el => { const m = PM(el), ml = S.meals.find(x => x.id === el.dataset.id); const meal = m._st.meal; ml.items.forEach(e => (S.logs[U.date] = S.logs[U.date] || []).push({ ...e, id: uid(), t: Date.now(), meal })); save(); toast(`Added ${ml.name}`, 'success'); refresh(); };
ACT.delMeal = async el => { if (await confirmBox('Delete saved meal?', '', 'Delete', true)) { S.meals = S.meals.filter(x => x.id !== el.dataset.id); save(); refresh(); } };

/* quick add / new food form */
async function foodForm({ title, name = '', save: saveDefault = false }) {
  const am = topModal(); const meal = am && am._st ? am._st.meal : mealNow();
  const m = await openModal({
    sheet: true, bp: [0, 0.92], init: 0.92, noHeader: true,
    render: () => `<div class="sheet-pad"><div class="sh-title">${esc(title)}</div>
      <div class="formgrid" style="margin-top:12px"><label class="span2">Name<input class="field" id="nfName" value="${esc(name)}" placeholder="e.g. Mom's aloo matar"></label>
      <label class="span2">Serving<input class="field" id="nfServ" value="1 serving"></label>
      <label>Calories<input class="field" id="nfK" type="number" inputmode="decimal"></label><label>Protein (g)<input class="field" id="nfP" type="number" inputmode="decimal"></label>
      <label>Carbs (g)<input class="field" id="nfC" type="number" inputmode="decimal"></label><label>Fat (g)<input class="field" id="nfF" type="number" inputmode="decimal"></label></div>
      <ion-item lines="none" style="--background:transparent;--padding-start:0;margin-top:8px"><ion-toggle id="nfSave" ${saveDefault ? 'checked' : ''}>Save to My foods</ion-toggle></ion-item>
      <ion-button class="big" expand="block" data-act="nfLog">Add to ${meal}</ion-button></div>`
  });
  m._meal = meal;
  setTimeout(() => { const i = $(saveDefault ? '#nfK' : '#nfK', m); if (i && !name) $('#nfName', m).focus(); else if (i) i.focus(); }, 400);
}
ACT.quickAdd = () => foodForm({ title: 'Quick add calories' });
ACT.newFood = el => foodForm({ title: 'New food', name: el.dataset.name || '', save: true });
ACT.nfLog = el => {
  const m = PM(el), v = id => $(id, m).value.trim();
  const o = { name: v('#nfName') || 'Quick add', s: v('#nfServ') || '1 serving', k: +v('#nfK'), p: +v('#nfP') || 0, c: +v('#nfC') || 0, f: +v('#nfF') || 0 };
  if (!(o.k > 0)) { toast('Enter calories', 'warning'); return; }
  const f = $('#nfSave', m).checked ? newCustom(o) : { ...o, src: 'Quick add' };
  logFood(f, 1, m._meal); toast(`Added ${o.name}`, 'success'); m.dismiss(); refresh();
};

/* ---------- Eat Out ---------- */
function remainingToday() { const T = targets(), t = dayTotals(ymd()); return { k: T.kcal - t.k, p: T.protein - t.p, T }; }
function combos(R, budget, pT, n = 5) {
  const pool = R.foods.filter(f => !isPart(f) && (f.tags.includes('m') || f.tags.includes('s')) && f.k <= budget);
  const mains = pool.filter(f => f.tags.includes('m')), sides = pool.filter(f => f.tags.includes('s'));
  const res = [], seen = new Set(), small = f => f.k <= 200 && /^1\b/.test(f.s);
  const consider = arr => {
    const k = arr.reduce((a, f) => a + f.k, 0); if (k > budget || k === 0) return;
    const key = arr.map(f => f.id).sort().join('|'); if (seen.has(key)) return; seen.add(key);
    const cnt = {}, base = {};
    for (const f of arr) { cnt[f.id] = (cnt[f.id] || 0) + 1; if (cnt[f.id] > (small(f) ? 3 : 1)) return; const b = f.name.split(' (')[0]; if (cnt[f.id] === 1 && base[b]) return; base[b] = 1; }
    const p = arr.reduce((a, f) => a + f.p, 0), c = arr.reduce((a, f) => a + f.c, 0), fat = arr.reduce((a, f) => a + f.f, 0);
    res.push({ arr, k, p, c, f: fat, score: Math.min(p, pT) + 0.2 * Math.max(0, p - pT) + 0.008 * k - 0.05 * fat });
  };
  for (let i = 0; i < mains.length; i++) {
    consider([mains[i]]); sides.forEach(s => consider([mains[i], s]));
    for (let j = i; j < mains.length; j++) {
      consider([mains[i], mains[j]]); sides.forEach(s => consider([mains[i], mains[j], s]));
      if (small(mains[i]) && small(mains[j])) for (let l = j; l < mains.length; l++) if (small(mains[l])) consider([mains[i], mains[j], mains[l]]);
    }
  }
  return res.sort((a, b) => b.score - a.score).slice(0, n);
}
const comboLabel = arr => { const m = new Map(); arr.forEach(f => m.set(f, (m.get(f) || 0) + 1)); return [...m].map(([f, c]) => (c > 1 ? c + '× ' : '') + f.name).join(' + '); };
const comboRow = (cb, R) => `<div class="combo"><div style="flex:1;min-width:0">${R ? `<div class="cr">${esc(R.name)}</div>` : ''}<div class="ct">${esc(comboLabel(cb.arr))}</div><div class="cm">${macroLine(cb)}</div></div><ion-button size="small" data-act="logCombo" data-ids="${cb.arr.map(f => f.id).join(',')}">Log</ion-button></div>`;
function eatBudget() { const rm = remainingToday(); const def = clamp(Math.round((rm.k > 250 ? rm.k : 600) / 50) * 50, 300, 1500); return { rm, budget: U.budget || def, pT: Math.max(30, Math.min(rm.p, (U.budget || def) / rm.T.kcal * rm.T.protein * 1.2)) }; }
function budgetCard() {
  const { rm, budget } = eatBudget();
  return `<div class="card"><div class="muted sm">Left today: <b style="color:#fff">${fmt(Math.max(0, rm.k))} kcal</b> · <b class="p-col">${r0(Math.max(0, rm.p))}g protein</b></div>
  <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:10px"><span class="muted sm">Budget for this meal</span><span><span class="budget-v" id="bv">${budget}</span> <span class="muted">kcal</span></span></div>
  <ion-range min="200" max="1500" step="50" value="${budget}" data-inp="budget" data-chg="budgetSet" aria-label="Meal budget"></ion-range></div>`;
}
INP.budget = el => { const b = $('#bv', el.closest('.pg')); if (b) b.textContent = el.value; };
CHG.budgetSet = el => { U.budget = +el.value; refresh(); };
function eatPage() {
  return makePage({
    title: 'Eat Out', cls: 'fp-eat',
    render: () => {
      if (!S.profile) return '';
      const { budget, pT } = eatBudget();
      const best = window.RESTAURANTS.map(R => ({ R, cb: combos(R, budget, pT, 1)[0] })).filter(x => x.cb).sort((a, b) => b.cb.score - a.cb.score);
      return `${budgetCard()}<div class="sec-title">Best order at each place</div><div class="card">${best.map(({ R, cb }) => comboRow(cb, R)).join('')}</div>
      <div class="sec-title">Restaurants</div><ion-list inset="true" class="inset">${window.RESTAURANTS.map(R => `<ion-item button data-act="openRest" data-id="${R.id}"><ion-label><div class="it-t">${esc(R.name)}</div><div class="it-s">${R.foods.filter(f => !isPart(f)).length} items${R.build ? ' · build your own' : ''}</div></ion-label></ion-item>`).join('')}</ion-list>
      <div class="muted xs center pad">Numbers come from each chain's published nutrition info and are approximate.</div>`;
    }
  });
}
ACT.openRest = el => {
  const R = window.RESTAURANTS.find(r => r.id === el.dataset.id); U.build = U.build || {};
  push(el, makePage({
    title: R.name, back: true, large: false, cls: 'fp-eat',
    render: () => {
      const { budget, pT } = eatBudget();
      const cbs = combos(R, budget, pT, 6);
      let h = `${budgetCard()}<div class="card tip">${ic('bolt', 'sm')} ${esc(R.tip)}</div><div class="sec-title">Top orders for ${budget} kcal</div><div class="card">${cbs.length ? cbs.map(cb => comboRow(cb)).join('') : '<div class="muted">Nothing fits. Raise the budget.</div>'}</div>`;
      if (R.build) {
        const b = U.build[R.id] || (U.build[R.id] = {}), comps = R.foods.filter(isPart);
        const tot = comps.reduce((a, f) => { const n = b[f.id] || 0; a.k += f.k * n; a.p += f.p * n; a.c += f.c * n; a.f += f.f * n; return a; }, { k: 0, p: 0, c: 0, f: 0 });
        h += `<div class="sec-title">Build your own</div><ion-list inset="true" class="inset">${comps.map(f => `<ion-item><ion-label><div class="it-t">${esc(f.name)}</div><div class="it-s">${f.k} kcal · ${f.p}g P</div></ion-label><div slot="end" class="stepper" style="margin:0;gap:8px"><button style="width:34px;height:34px;font-size:20px" data-act="bstep" data-r="${R.id}" data-id="${f.id}" data-n="-0.5">−</button><b style="min-width:24px;text-align:center">${b[f.id] || 0}</b><button style="width:34px;height:34px;font-size:20px" data-act="bstep" data-r="${R.id}" data-id="${f.id}" data-n="0.5">+</button></div></ion-item>`).join('')}</ion-list>
        <div class="card"><div class="b">Your build</div><div class="cm muted sm">${macroLine(tot)}</div><ion-button expand="block" data-act="logBuild" data-r="${R.id}" ${tot.k ? '' : 'disabled'} style="margin-top:10px">Log build</ion-button></div>`;
      }
      const menu = R.foods.filter(f => !isPart(f)).sort((a, b) => b.p / Math.max(b.k, 1) - a.p / Math.max(a.k, 1));
      h += `<div class="sec-title">Menu <span class="muted sm" style="font-weight:400">most protein per calorie first</span></div><ion-list inset="true" class="inset">${menu.map(f => foodItem(f)).join('')}</ion-list>`;
      return h;
    }
  }));
};
ACT.logCombo = el => { const meal = mealNow(); el.dataset.ids.split(',').forEach(id => logFood(byId[id], 1, meal, 0, ymd())); toast('Logged to today', 'success'); refresh(); };
ACT.bstep = el => { const b = U.build[el.dataset.r]; b[el.dataset.id] = Math.max(0, (b[el.dataset.id] || 0) + +el.dataset.n); refresh(); };
ACT.logBuild = el => {
  const R = window.RESTAURANTS.find(r => r.id === el.dataset.r), b = U.build[R.id], comps = R.foods.filter(f => b[f.id]);
  const o = comps.reduce((s, f) => { const n = b[f.id]; s.k += f.k * n; s.p += f.p * n; s.c += f.c * n; s.f += f.f * n; return s; }, { k: 0, p: 0, c: 0, f: 0 });
  logFood({ name: R.name + ' build', s: comps.map(f => (b[f.id] !== 1 ? b[f.id] + '× ' : '') + f.name).join(', '), src: R.name, ...o }, 1, mealNow(), 0, ymd());
  U.build[R.id] = {}; toast('Logged your build', 'success'); refresh();
};

/* ---------- Progress (weight + nutrition) ---------- */
U.wRange = '3M';
function progressPage() {
  return makePage({
    title: 'Progress', end: `<ion-button data-act="logWeight">${ic('add', 'lg')}</ion-button>`,
    render: () => {
      const T = targets(); if (!T) return '';
      const p = S.profile, w = sortedWeights(), cw = curWeight(), tr = trendSeries();
      const trendNow = tr.length ? tr[tr.length - 1].y : cw;
      const startLb = p.startLb || p.lb, lost = startLb - trendNow;
      const rangeDays = { '1M': 30, '3M': 91, '6M': 182, 'All': 9999 }[U.wRange];
      const x0 = U.wRange === 'All' ? (w[0] ? w[0].d : ymd()) : [addDays(ymd(), -rangeDays), w[0] ? w[0].d : ymd(), addDays(ymd(), -14)].sort()[1];
      const x1 = U.wRange === 'All' && p.goalDate > ymd() ? p.goalDate : ymd();
      const plan = (X, Y, a, b) => {
        const ps = parseD(p.startDate || (w[0] ? w[0].d : ymd())).getTime(), pe = parseD(p.goalDate).getTime();
        const at = t => startLb + (p.goalLb - startLb) * clamp((t - ps) / Math.max(DAY, pe - ps), 0, 1);
        const s = Math.max(a, ps), e = b; if (e <= s) return '';
        return `<line class="goal" stroke="#ffd60a" x1="${X(s)}" y1="${Y(at(s))}" x2="${X(e)}" y2="${Y(at(e))}" style="stroke-dasharray:3 4;opacity:.8"/>`;
      };
      const chart = lineChart('wchart', [
        { pts: w.filter(x => x.d >= x0).map(x => ({ x: x.d, y: x.lb })), color: '#636366', line: false, r: 2.5, label: 'scale', fmt: v => r1(v) + ' lb' },
        { pts: tr.filter(x => x.x >= x0), color: '#30d158', dots: false, area: true, label: 'trend', fmt: v => r1(v) + ' lb' }
      ], { x0, x1, extra: plan, yfmt: r0, minSpan: 6, empty: 'Log a weigh-in to start your chart.' });
      const ad = T.ad;
      const rate = ad ? ad.perWeek : null;
      const needRate = -(Math.max(0, trendNow - p.goalLb)) / Math.max(1, daysBetween(ymd(), p.goalDate) / 7);
      let proj = '—';
      if (rate && rate < -0.05 && trendNow > p.goalLb) proj = fmtDate(addDays(ymd(), Math.round((trendNow - p.goalLb) / -rate * 7)), { month: 'short', day: 'numeric' });
      else if (trendNow <= p.goalLb) proj = 'Reached!';
      // nutrition, last 14 days
      const days = []; for (let i = 13; i >= 0; i--) { const d = addDays(ymd(), -i); days.push({ d, t: dayTotals(d) }); }
      const maxK = Math.max(T.kcal * 1.3, ...days.map(x => x.t.k));
      const logged = d => d.t.n > 0;
      const l7 = days.slice(-8, -1).filter(logged), l7avg = l7.length ? l7.reduce((a, x) => a + x.t.k, 0) / l7.length : 0;
      const pHit = l7.filter(x => x.t.p >= T.protein * 0.9).length;
      let streak = 0; for (let i = 0; ; i++) { const d = addDays(ymd(), -i); if ((S.logs[d] || []).length) streak++; else if (i > 0) break; if (i > 999) break; }
      return `<div class="card"><div class="chart-head"><div><div class="muted sm">Trend weight</div><div class="big">${r1(trendNow)} <span class="muted" style="font-size:17px;font-weight:500">lb</span></div><div class="sm ${lost >= 0 ? 'up' : 'down'}">${lost >= 0 ? '−' : '+'}${r1(Math.abs(lost))} lb since start</div></div><div style="text-align:right"><div class="muted sm">Goal</div><div class="kpi">${p.goalLb}</div><div class="muted xs">by ${fmtDate(p.goalDate, { month: 'short', day: 'numeric' })}</div></div></div>
        ${chart}<div class="legend"><span><i style="background:#30d158"></i>trend</span><span><i style="background:#636366;height:6px;width:6px;border-radius:50%"></i>weigh-ins</span><span><i style="background:#ffd60a"></i>plan</span></div>
        <div class="chips" style="padding:10px 0 0;justify-content:center">${['1M', '3M', '6M', 'All'].map(r => `<button class="chip ${U.wRange === r ? 'on' : ''}" data-act="wRange" data-v="${r}">${r}</button>`).join('')}</div></div>
      <div class="card"><div class="grid4"><div class="stat"><div class="v">${rate != null ? (rate > 0 ? '+' : '') + r1(rate) : '—'}</div><div class="l">lb/wk now</div></div><div class="stat"><div class="v">${r1(needRate)}</div><div class="l">lb/wk needed</div></div><div class="stat"><div class="v">${r1(Math.max(0, trendNow - p.goalLb))}</div><div class="l">lb to go</div></div><div class="stat"><div class="v" style="font-size:16px">${proj}</div><div class="l">projected</div></div></div>
        <p class="muted sm" style="margin:12px 0 0">Burn (TDEE) <b style="color:#fff">${fmt(T.tdee)}</b> kcal/day. ${ad ? `${r0(ad.wt * 100)}% of that comes from your own data (${ad.days} logged days), and the rest from the formula.` : 'This is a formula estimate. After about 2 weeks of daily weigh-ins and logging, FitPlate learns your real burn and adjusts your target.'}</p></div>
      <div class="sec-title">Calories, last 14 days</div>
      <div class="card"><div class="bars">${days.map((x, i) => { const v = x.t.k, pct = v / maxK * 100, cls = !logged(x) ? '' : v > T.kcal * 1.1 ? 'hi' : 'ok'; return `<div class="bar ${cls} ${i === 13 ? 'today' : ''}" style="height:${Math.max(1.5, pct)}%"></div>`; }).join('')}<div class="tline" style="bottom:${T.kcal / maxK * 100}%"></div></div>
        <div class="bar-lbls">${days.map((x, i) => `<span>${i % 2 === 1 ? parseD(x.d).toLocaleDateString(undefined, { weekday: 'narrow' }) : ''}</span>`).join('')}</div>
        <div class="grid4" style="margin-top:12px"><div class="stat"><div class="v">${l7avg ? fmt(l7avg) : '—'}</div><div class="l">7-day avg</div></div><div class="stat"><div class="v">${fmt(T.kcal)}</div><div class="l">target</div></div><div class="stat"><div class="v">${pHit}/${l7.length || 7}</div><div class="l">protein hit</div></div><div class="stat"><div class="v">${streak}</div><div class="l">day streak</div></div></div></div>
      <div class="sec-title">Weigh-ins</div>
      ${w.length ? `<ion-list inset="true" class="inset">${w.slice(-30).reverse().map((x, i, a) => { const prev = a[i + 1]; const d = prev ? x.lb - prev.lb : 0; return `<ion-item-sliding><ion-item><ion-label><div class="it-t">${r1(x.lb)} lb</div><div class="it-s">${fmtDate(x.d)}</div></ion-label><div slot="end" class="sm ${d > 0 ? 'down' : d < 0 ? 'up' : 'muted'}">${prev ? (d > 0 ? '+' : '') + r1(d) : ''}</div></ion-item><ion-item-options side="end"><ion-item-option color="danger" data-act="delW" data-d="${x.d}">${ic('trash')}</ion-item-option></ion-item-options></ion-item-sliding>`; }).join('')}</ion-list>` : ''}
      <div class="muted xs center pad">Weigh in every morning after the bathroom, before eating. The trend line evens out water swings.</div>`;
    }
  });
}
ACT.wRange = el => { U.wRange = el.dataset.v; refresh(); };
ACT.delW = el => { S.weights = S.weights.filter(x => x.d !== el.dataset.d); save(); refresh(); };
ACT.logWeight = async () => {
  const m = await openModal({
    sheet: true, bp: [0, 0.6], init: 0.6, noHeader: true,
    render: () => `<div class="sheet-pad"><div class="sh-title">Log weigh-in</div>
      <div class="stepper" style="margin-top:18px"><button data-act="wstep" data-n="-0.2">−</button><input id="wIn" type="number" inputmode="decimal" step="0.1" value="${r1(curWeight())}"><button data-act="wstep" data-n="0.2">+</button></div><div class="center muted">lb</div>
      <div class="lbl">Date</div><input class="field" id="wDate" type="date" value="${ymd()}" max="${ymd()}">
      <ion-button class="big" expand="block" data-act="saveW" style="margin-top:18px">Save</ion-button></div>`
  });
  setTimeout(() => { const i = $('#wIn', m); i && i.focus(); }, 400);
};
ACT.wstep = el => { const i = $('#wIn', PM(el)); i.value = r1((+i.value || 0) + +el.dataset.n); };
ACT.saveW = el => { const m = PM(el), lb = +$('#wIn', m).value, d = $('#wDate', m).value || ymd(); if (!(lb > 50 && lb < 700)) { toast('Enter your weight in lb', 'warning'); return; } S.weights = S.weights.filter(x => x.d !== d).concat({ d, lb }); save(); m.dismiss(); refresh(); toast('Weigh-in saved', 'success'); };
