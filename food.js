'use strict';
/* FitPlate food: database, search, offline meal parser, Today diary, Add sheet, Eat Out, Progress (weight + nutrition). */

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const mealNow = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 18.5 ? 'Snacks' : 'Dinner'; };
const OIL_OPTS = [[-1, 'Less'], [0, 'Normal'], [1, '+1 tsp'], [2, '+2 tsp']];

/* ---------- database ---------- */
const FOODS = [], byId = {};
function addFood(o) { o.q = (o.name + ' ' + (o.al || '') + ' ' + o.src).toLowerCase(); FOODS.push(o); byId[o.id] = o; return o; }
/* older Indian dishes (data.js, typical estimates). A dish rebuilt as a documented recipe, or pointed at a USDA food, is served by
   that record under the old id, so diary history, favorites, recents and saved meals keep working (tools/recipes/replacements.json). */
const DOC = window.RECIPES_DOC || { rows: [], ingredients: [], point: {} }, OLDROW = new Map();
DOC.rows.forEach(r => (r[11] || []).forEach(o => OLDROW.set(o, null))); Object.keys(DOC.point || {}).forEach(o => OLDROW.set(o, null));
for (const [cat, rows] of Object.entries(window.INDIAN)) rows.forEach(r => {
  if (OLDROW.has(r[0])) { OLDROW.set(r[0], { r, cat }); return; }
  addFood({ id: 'in-' + slug(r[0]), name: r[0], k: r[1], p: r[2], c: r[3], f: r[4], s: r[5], tags: r[6] || '', al: r[7] || '', src: 'Indian · ' + cat, cat, est: true });
});
const oldWords = o => { const x = OLDROW.get(o); return x ? ' ' + (o + ' ' + (x.r[7] || '')).toLowerCase() : ''; };
/* restaurants: a chain's official US nutrition file (restaurants.js: source URL, printed date, check date) replaces the older
   hand-copied list in data.js. Old item ids keep working where the official menu has the same item. Unpublished values stay missing. */
const OFFICIAL = new Map((window.REST_OFFICIAL || []).map(c => [c.id, c]));
const normName = x => x.toLowerCase().replace(/\b(\d+)\s*(pc|pcs|pieces?)\b\.?/g, '$1piece').replace(/\b(\d+)\s*(ct|count)\b/g, '$1count').replace(/[^a-z0-9]+/g, '');
const missOf = (k, p, c, f) => p == null || c == null || f == null ? { miss: [k, p, c, f] } : {};
OFFICIAL.forEach((c, id) => { if (!window.RESTAURANTS.some(R => R.id === id)) window.RESTAURANTS.push({ id, name: c.name, tip: '', items: [] }); });
window.RESTAURANTS.sort((a, b) => (a.id === 'indian') - (b.id === 'indian') || a.name.localeCompare(b.name));
window.RESTAURANTS.forEach(R => {
  R.foods = []; const O = OFFICIAL.get(R.id);
  if (O) {
    R.off = O; R.name = O.name; R.bsteps = [];
    O.items.forEach(([n, cat, s, k, p, c, f, tags]) => { if (!tags.includes('c')) R.foods.push(addFood({ id: R.id + '-' + slug(n), name: n, k, p: p ?? 0, c: c ?? 0, f: f ?? 0, s: s || '1 serving', tags: tags.replace(/b/g, 'r'), rcat: cat, src: R.name, rest: R.id, ...missOf(k, p, c, f) })); });
    (O.builder ? O.builder.steps : []).forEach(([sn, pick, max, comps]) => R.bsteps.push({ name: sn, pick, max, items: comps.map(([n, s, k, p, c, f, dbl]) => {
      let id = R.id + '-' + slug(n); const same = byId[id];
      if (same && same.rest === R.id && same.k === k && same.p === (p ?? 0) && same.c === (c ?? 0) && same.f === (f ?? 0)) return [same, dbl]; // the menu item itself (Panda sides)
      if (same) id = R.id + '-b-' + slug(sn + ' ' + n); while (byId[id]) id += '-';
      const o = addFood({ id, name: n, k, p: p ?? 0, c: c ?? 0, f: f ?? 0, s: s || '1 portion', tags: 'b', rcat: sn, src: R.name, rest: R.id, ...missOf(k, p, c, f) }); if (!k) o.q = ''; R.foods.push(o); return [o, dbl];
    }) }));
    // an older item with the same name points at the official one; one the official menu names differently stays reachable by its id
    // (favorites, saved meals) but is kept out of search and menus, and is labelled as an older value
    R.items.forEach(r => {
      const id = R.id + '-' + slug(r[0]); if (byId[id]) return; const m = R.foods.find(f => normName(f.name) === normName(r[0]));
      byId[id] = m || { id, name: r[0], k: r[1], p: r[2], c: r[3], f: r[4], s: r[5], tags: r[6] || '', src: R.name, rest: R.id, est: true, legacy: true, q: '' };
    });
    // older ready-made orders (Chipotle bowls) likewise, added up from the older item values
    (R.presets || []).forEach(([n, parts]) => {
      const id = R.id + '-p-' + slug(n); if (byId[id]) return;
      const o = { id, name: n, k: 0, p: 0, c: 0, f: 0, tags: 'm', src: R.name, rest: R.id, est: true, legacy: true, q: '', parts: [] };
      parts.split('|').forEach(pt => { const [nm, mult] = pt.split('*'), k = +(mult || 1), r = R.items.find(x => x[0] === nm); if (!r) return; o.k += r[1] * k; o.p += r[2] * k; o.c += r[3] * k; o.f += r[4] * k; o.parts.push((k !== 1 ? k + '× ' : '') + nm); });
      o.s = o.parts.join(', '); byId[id] = o;
    });
    return;
  }
  R.items.forEach(r => R.foods.push(addFood({ id: R.id + '-' + slug(r[0]), name: r[0], k: r[1], p: r[2], c: r[3], f: r[4], s: r[5], tags: r[6] || '', src: R.name, rest: R.id, est: true })));
  (R.presets || []).forEach(([n, parts]) => {
    const o = { id: R.id + '-p-' + slug(n), name: n, k: 0, p: 0, c: 0, f: 0, tags: 'm', src: R.name, rest: R.id, preset: true, parts: [] };
    parts.split('|').forEach(pt => { const [nm, mult] = pt.split('*'); const m = +(mult || 1); const c = R.foods.find(x => x.name === nm); if (!c) return; o.k += c.k * m; o.p += c.p * m; o.c += c.c * m; o.f += c.f * m; o.parts.push((m !== 1 ? m + '× ' : '') + nm); });
    o.s = o.parts.join(', ');
    R.foods.push(addFood(o));
  });
});
/* USDA generic foods: values per 100 g plus household portions. Unit u = portion index, -1 = 100 g, 'g' = grams. */
const uom = f => f.ml ? 'ml' : 'g'; // packaged drinks are per 100 ml (1 ml counted as 1 g)
const KATORI_STD = 150; // grams in FitPlate's "1 katori" portions; Profile › Household measures sets the size of yours
// your own foods and recipes are left alone: their "katori" is already your bowl, worked out from your pot
const katoriScaled = (f, d) => { const k = +(S.measures && S.measures.katori); return k > 0 && k !== KATORI_STD && f.src !== 'My foods' && /\bkatori\b/i.test(d) && !/\b(small|big|large|mini)\b/i.test(d) ? k : 0; };
const portionG = (d, g, f) => { const k = f ? katoriScaled(f, d) : 0; return k ? Math.round(g * k / KATORI_STD) : g; };
function unitOf(f, u) {
  if (u === 'g') return [uom(f), 1]; const p = u >= 0 && f.portions[u]; if (!p) return ['100 ' + uom(f), 100];
  // a scaled katori drops the standard amount from its label, so the label shows the grams actually counted
  return katoriScaled(f, p[0]) ? [p[0].replace(/\s*\(\s*\d+(\.\d+)?\s*(g|ml)\s*\)/i, ''), portionG(p[0], p[1], f)] : [p[0], p[1]];
}
function withUnit(f, u) {
  if (!f.per) return f;
  const [d, g] = unitOf(f, u), m = g / 100;
  return { ...f, k: f.per[0] * m, p: f.per[1] * m, c: f.per[2] * m, f: f.per[3] * m, s: u === 'g' ? '1 ' + uom(f) : d === '100 ' + uom(f) || /\d\s*(g|ml)\b/i.test(d) ? d : `${d} (${g} ${uom(f)})`, u };
}
if (window.USDA) {
  const C = window.USDA.cats;
  window.USDA.rows.forEach(([name, k, p, c, f, ci, ps, di, fdc]) => {
    let id = 'us-' + slug(name); while (byId[id]) id += '-';
    const o = { id, name, fdc, per: [k, p, c, f], portions: ps ? ps.split('|').map(x => { const [d, g] = x.split('~'); return [d, +g]; }) : [], du: di, src: C[ci], usda: true, tags: '' };
    addFood(Object.assign(o, withUnit(o, di)));
  });
}
/* documented recipes (tools/recipes/regional.json): per 100 g of the cooked dish, calculated from USDA SR Legacy ingredients */
DOC.rows.forEach(([name, k, p, c, f, cat, ps, al, y, notes, ing, rp]) => {
  if (!window.INDIAN[cat]) window.INDIAN[cat] = [];
  rp = (rp || []).filter(x => OLDROW.get(x));
  const old = rp.length ? OLDROW.get(rp[0]).r : null;
  const o = { id: old ? 'in-' + slug(rp[0]) : 'ir-' + slug(name), name, per: [k, p, c, f], portions: ps.split('|').map(x => { const [d, g] = x.split('~'); return [d, +g]; }), du: 0, src: 'Indian · ' + cat, cat, al: al + ' recipe' + rp.map(oldWords).join(''), tags: old ? old[6] || '' : '', doc: { y, notes, ing } };
  addFood(Object.assign(o, withUnit(o, 0)));
  rp.slice(1).forEach(x => { byId['in-' + slug(x)] = o; });
});
DOC.ingredients.forEach(([name, k, p, c, f, ps, al, fdc, note]) => {
  const o = { id: 'iu-' + slug(name), name, fdc, note, per: [k, p, c, f], portions: ps.split('|').map(x => { const [d, g] = x.split('~'); return [d, +g]; }), du: 0, src: 'Indian · Ingredients', ingr: true, al: al + ' raw ingredient', tags: '' };
  addFood(Object.assign(o, withUnit(o, 0)));
});
// One-word searches whose plain reading is clear but whose alphabetical USDA match is not ("chicken" -> chicken back).
// Only ids that exist are boosted (tests check them); more specific searches are unaffected.
const EVERYDAY = Object.assign(Object.create(null), {
  egg: ['us-egg-whole-boiled-or-poached', 'in-boiled-egg', 'in-plain-omelette-2-eggs', 'us-egg-whole-fried-no-added-fat'], tea: ['in-chai-no-sugar', 'us-tea-hot-leaf-black'], chai: ['in-chai-no-sugar'], coffee: ['us-coffee-brewed'],
  chicken: ['us-chicken-breast-baked-broiled-or-roasted-skin-not-eaten-from-raw', 'ig-chicken-breast-raw-boneless'], pea: ['us-green-peas-fresh-cooked-no-added-fat'],
  bread: ['us-bread-white', 'us-bread-whole-wheat'], salmon: ['us-fish-salmon-baked-or-broiled'], tuna: ['us-fish-tuna-canned'],
  'chicken breast': ['us-chicken-breast-baked-broiled-or-roasted-skin-not-eaten-from-raw', 'ig-chicken-breast-raw-boneless'], fries: ['us-potato-french-fries', 'us-potato-french-fries-fast-food'], 'french fries': ['us-potato-french-fries', 'us-potato-french-fries-fast-food'],
  juice: ['us-orange-juice-100'], 'orange juice': ['us-orange-juice-100'], cappuccino: ['us-coffee-cappuccino'], latte: ['us-coffee-latte'],
  'boiled egg': ['us-egg-whole-boiled-or-poached', 'in-boiled-egg'], 'boiled eggs': ['us-egg-whole-boiled-or-poached', 'in-boiled-egg'], 'hard boiled egg': ['sr-173424'], 'hard boiled eggs': ['sr-173424'], corn: ['us-corn-canned-cooked-no-added-fat'], lettuce: ['us-lettuce-raw'], salad: ['us-lettuce-salad-with-assorted-vegetables-excluding-tomatoes-and-carrots-no-dressing']
});
/* ---------- optional food packs: downloaded only when the user adds them (Profile › Food packs), kept in IndexedDB ---------- */
const PACKS = {}, BRANDQ = new Set(), BRANDFOODS = new Map(); // loaded pack id -> {version, sha, count}; squashed brand names (to notice a brand in a search) -> their products
const PACKIDX = new Map(); // first 3 letters of each word of a packaged product -> products, so a search scores only the few that can match
// keys: each word split at punctuation ("s'mores" -> mores) and each typed-style token with punctuation removed (smores, mms for M&M's, 8020 for 80/20)
const wordKeys = x => { const out = new Set(); for (const tok of x.split(/\s+/)) { for (const w of tok.split(/[^a-z0-9]+/)) if (w.length >= 3) out.add(w.slice(0, 3)); const sq = squash(tok); if (sq.length >= 3) out.add(sq.slice(0, 3)); } return out; };
function indexPackFood(o) {
  for (const k of wordKeys(o.q)) { let a = PACKIDX.get(k); if (!a) PACKIDX.set(k, a = []); a.push(o); }
  if (o.bq.length >= 2) { BRANDQ.add(o.bq); let b = BRANDFOODS.get(o.bq); if (!b) BRANDFOODS.set(o.bq, b = []); b.push(o); }
}
function addPack(pk, sha) {
  if (!pk || typeof pk.id !== 'string' || PACKS[pk.id] || !Array.isArray(pk.rows)) return 0;
  const B = pk.brands || [], C = pk.cats || [], added = [], BQ = B.map(b => squash(String(b || '')));
  try {
    for (const r of pk.rows) {
      if (!Array.isArray(r)) continue;
      const [name, bi, ci, k, p, c, f, ml, sg, sl, gtin, fdc] = r;
      if (typeof name !== 'string' || typeof k !== 'number' || !(k >= 0) || !gtin || byId['ub-' + gtin]) continue; // kcal is required; a missing protein/carbs/fat stays missing
      const brand = String(B[bi] || ''), cat = String(C[ci] || ''), per = [k, p, c, f].map(v => typeof v === 'number' ? v : null);
      const o = { id: 'ub-' + gtin, name, brand, fdc, gtin: String(gtin), per: per.map(v => v == null ? 0 : v), portions: sg > 0 ? [[String(sl || '1 serving'), +sg]] : [], src: brand || 'Packaged', pack: pk.id, al: '', tags: '' };
      if (ml) o.ml = true;
      if (per.includes(null)) o.miss = per; // shown as missing on the portion sheet, never as a real 0
      o.du = o.portions.length ? 0 : -1;
      const [d, g] = o.du === 0 ? o.portions[0] : [ml ? '100 ml' : '100 g', 100], m = g / 100; // what withUnit(o, du) gives, without copying the object (30k+ products)
      o.k = o.per[0] * m; o.p = o.per[1] * m; o.c = o.per[2] * m; o.f = o.per[3] * m; o.u = o.du;
      o.s = o.du === -1 || /\d\s*(g|ml)\b/i.test(d) ? d : `${d} (${g} ${ml ? 'ml' : 'g'})`;
      FOODS.push(o); byId[o.id] = o;
      o.qn = (name + ' ' + cat).toLowerCase(); o.q = o.qn + ' ' + brand.toLowerCase(); // the category helps "protein bar" find a bar, but isn't used for typo matching
      o.bq = BQ[bi] || ''; added.push(o);
    }
  } catch (e) { added.forEach(o => { delete byId[o.id]; }); const ids = new Set(added); for (let i = FOODS.length - 1; i >= 0; i--) if (ids.has(FOODS[i])) FOODS.splice(i, 1); throw e; } // all or nothing
  added.forEach(indexPackFood);
  PACKS[pk.id] = { version: pk.version, sha: sha || '', count: added.length };
  return added.length;
}
function dropPack(id) { for (let i = FOODS.length - 1; i >= 0; i--) if (FOODS[i].pack === id) { delete byId[FOODS[i].id]; FOODS.splice(i, 1); } delete PACKS[id]; BRANDQ.clear(); BRANDFOODS.clear(); PACKIDX.clear(); FOODS.forEach(f => { if (f.pack) indexPackFood(f); }); }
function idbReq(mode, fn) {
  return new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('This browser has no storage for packs (IndexedDB).'));
    let done = false; const end = (ok, v) => { if (!done) { done = true; clearTimeout(t); (ok ? res : rej)(v); } };
    const t = setTimeout(() => end(false, new Error('Storage did not respond. Close other FitPlate tabs and try again.')), 15000); // iOS can leave open() hanging
    let o; try { o = indexedDB.open('fitplate-packs', 1); } catch (e) { return end(false, e); }
    o.onupgradeneeded = () => o.result.createObjectStore('packs');
    o.onerror = () => end(false, o.error || new Error('Storage failed'));
    o.onblocked = () => end(false, new Error('Storage is busy in another FitPlate tab. Close it and try again.'));
    o.onsuccess = () => {
      const db = o.result;
      try { const tx = db.transaction('packs', mode), r = fn(tx.objectStore('packs')); tx.oncomplete = () => { db.close(); end(true, r && r.result); }; tx.onerror = tx.onabort = () => { db.close(); end(false, tx.error || new Error('Storage failed (the phone may be out of space).')); }; }
      catch (e) { db.close(); end(false, e); }
    };
  });
}
const packGet = id => idbReq('readonly', s => s.get(id)), packPut = (id, v) => idbReq('readwrite', s => s.put(v, id)), packDel = id => idbReq('readwrite', s => s.delete(id)), packKeys = () => idbReq('readonly', s => s.getAllKeys());
// Loads the packs stored on this phone. A pack stored here but missing from S.packs (a backup restored without it) is kept and listed again.
let PACKS_READY = Promise.resolve();
function loadPacks() {
  return PACKS_READY = (async () => {
    let keys = []; try { keys = await packKeys(); } catch { return; }
    let changed = false;
    for (const id of keys) {
      try { const v = await packGet(id); if (!v || !v.data) continue; addPack(JSON.parse(v.data), v.sha256); if (PACKS[id] && !(S.packs || {})[id]) { (S.packs = S.packs || {})[id] = PACKS[id].version; changed = true; } } catch { }
    }
    if (changed) save();
  })();
}
/* raw and cooked ingredients from USDA SR Legacy (foods-ingredients.js). Older FitPlate ingredients keep their ids and names;
   where SR Legacy has the same food its values replace the old estimate (past diary entries keep the values they were logged with). */
const SRI = window.SR_INGREDIENTS || { rows: [], groups: [], old: {} }, SRROW = new Map(SRI.rows.map(r => [r[0], r]));
const srPortions = s => s ? s.split('|').map(x => { const [d, g] = x.split('~'); return [d, +g]; }).filter(([, g]) => g > 0) : []; // a 0 g measure would divide by zero
// the measure a person would pick first: a whole item or a cup before a spoonful ("1 large" egg, not "1 tbsp")
const srDefault = ps => { const rank = d => /\b(large|medium|whole|each|piece|fruit|egg|slice|patty|breast|thigh|fillet|link|bar|serving)\b/i.test(d) ? 0 : /\bcup\b/i.test(d) ? 1 : /\b(oz|tbsp|tsp|tablespoon|teaspoon)\b/i.test(d) ? 3 : 2; let bi = 0; ps.forEach(([d], i) => { if (rank(d) < rank(ps[bi][0])) bi = i; }); return bi; };
const srCovered = new Set(FOODS.filter(f => f.ingr && f.fdc).map(f => f.fdc));
(window.INGREDIENTS || []).forEach(([name, k, p, c, f, ps, al]) => {
  const m = SRI.old[name], r = m && SRROW.get(m[0]);
  const o = { id: 'ig-' + slug(name), name, per: [k, p, c, f], portions: ps.split('|').map(x => { const [d, g] = x.split('~'); return [d, +g]; }), du: 0, src: 'Indian · Ingredients', ingr: true, al: al + ' raw ingredient', tags: '' };
  if (r) { o.per = r.slice(2, 6); o.fdc = r[0]; o.note = m[1] ? m[1] + ' (' + r[1] + ')' : r[1]; if (!srCovered.has(r[0])) o.al += ' ' + r[1].toLowerCase() + ' ' + (r[8] || ''); srCovered.add(r[0]); }
  else o.est = true;
  addFood(Object.assign(o, withUnit(o, 0)));
});
SRI.rows.forEach(r => {
  if (srCovered.has(r[0])) return;
  const o = { id: 'sr-' + r[0], name: r[1], fdc: r[0], per: r.slice(2, 6), portions: srPortions(r[7]), du: 0, src: 'Ingredients · ' + SRI.groups[r[6]].replace(/ Products| and Vegetable| and Fruit Juices| and Legume| and Egg| and Shellfish| and Seed| and Pasta/g, ''), ingr: true, sr: true, al: (r[8] || '') + (/\braw\b/i.test(r[1]) ? ' raw ingredient' : ''), tags: '' };
  o.du = o.portions.length ? srDefault(o.portions) : 0;
  addFood(Object.assign(o, withUnit(o, o.portions.length ? o.du : -1)));
});
for (const [old, tgt] of Object.entries(DOC.point || {})) {
  const x = OLDROW.get(old); if (!x) continue;
  const f = tgt.startsWith('sr:') ? FOODS.find(z => z.ingr && z.fdc === +tgt.slice(3)) : FOODS.find(z => z.doc && z.name === tgt);
  if (!f) { const r = x.r; addFood({ id: 'in-' + slug(old), name: old, k: r[1], p: r[2], c: r[3], f: r[4], s: r[5], tags: r[6] || '', al: r[7] || '', src: 'Indian · ' + x.cat, cat: x.cat, est: true }); continue; }
  byId['in-' + slug(old)] = f; f.al = (f.al || '') + oldWords(old); f.q = (f.name + ' ' + f.al + ' ' + f.src).toLowerCase(); delete f._w; delete f._n;
  if (!f.cat) f.cat2 = x.cat; // still listed under its old category when browsing Indian foods
}
const mineFood = c => { const o = Object.assign({}, c, { src: 'My foods', tags: c.tags || '' }); return c.per ? Object.assign(o, withUnit(o, 0)) : o; };
S.custom.forEach(c => addFood(mineFood(c)));
const isPart = f => (f.tags || '').includes('b');
/* where a food's numbers come from, shown on the portion sheet so estimates never look like lab values */
function provenance(f) {
  if (f.pack) return `${f.brand} label, via USDA FoodData Central Branded Foods · FDC ${f.fdc} · per 100 ${f.ml ? 'ml (1 ml counted as 1 g)' : 'g'} · check your package, recipes change`;
  if (f.usda) return `USDA FoodData Central${f.fdc ? ` · FDC ${f.fdc}` : ''} · survey food values per 100 g`;
  if (f.ingr && f.fdc) return `USDA SR Legacy · FDC ${f.fdc} · per 100 g as described${f.note ? ` · ${f.note}` : ''}`;
  if (f.ingr) return 'Raw ingredient · estimated typical values per 100 g (no matching USDA entry)';
  if (f.doc) return `Recipe estimate · ${plural(f.doc.ing.filter(i => i[2]).length, 'USDA ingredient')}, ${f.doc.y} g cooked pot · home versions vary`;
  if (f.rec) return `Your recipe · calculated from ${plural(f.rec.items.length, 'ingredient')}, an estimate`;
  if (f.src === 'My foods' || f.src === 'Quick add') return 'Your own numbers';
  if (f.rest === 'indian') return 'Typical restaurant estimate · varies a lot by kitchen';
  if (f.legacy) return `${f.src} · an older hand-copied value; this item is not on the chain's current official list`;
  if (f.rest && OFFICIAL.has(f.rest)) { const o = OFFICIAL.get(f.rest).src; return `${f.src} official US nutrition${o.published ? ` (${o.published})` : ''} · checked ${o.checked} · standard recipe, changes to your order change it`; }
  if (f.rest) return `${f.src} · older hand-copied value with no per-item source · check the chain's own nutrition page`;
  if (f.rest) return `${f.src} published nutrition · portions vary`;
  if ((f.src || '').startsWith('Indian')) return 'Typical home-style estimate · oil and portion change it';
  return '';
}
/* the recipe behind a documented dish: what it assumes, so the user can judge or rebuild it with their own amounts */
const docDetails = d => `<details class="doc xs muted"><summary>How this is calculated</summary><div>${esc(d.notes)}</div><div>Whole pot (raw): ${d.ing.map(([n, g]) => `${esc(n)} ${g} g`).join(' · ')}. Cooked weight ${d.y} g. Values per 100 g = ingredients ÷ cooked weight. Your family's amounts will differ: use <b>Build a recipe</b> for your own version.</div></details>`;
const missingMacros = f => f.per || f.miss ? ['protein', 'carbs', 'fat'].filter((_, i) => (f.miss || f.per)[i + 1] == null) : [];

const SRC_FILTERS = [['all', 'All'], ['indian', 'Indian'], ['rest', 'Restaurants'], ['usda', 'Everyday'], ['brand', 'Brands'], ['ingr', 'Ingredients'], ['mine', 'Mine']];
const srcOk = (f, k) => k === 'indian' ? f.src.startsWith('Indian') : k === 'rest' ? !!f.rest : k === 'usda' ? !!f.usda : k === 'brand' ? !!f.pack : k === 'ingr' ? !!f.ingr : k === 'mine' ? f.src === 'My foods' : true;
/* bounded edit distance (Levenshtein with transpositions); returns max+1 when over max */
function editDist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let pp = null, p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let lo = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      c.push(v); if (v < lo) lo = v;
    }
    if (lo > max) return max + 1;
    pp = p; p = c;
  }
  return p[b.length];
}
// fuzzy words come from the food's name and aliases only (not its category), and must start with the same letter
const wordsOf = f => f._w || (f._w = [...new Set((f.name + ' ' + (f.al || '')).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2))]);
function fuzzyDist(f, w, cache) { // cache: word -> distance for this typed word, so a word shared by many foods is compared once
  if (w.length < 4) return -1;
  const max = w.length >= 7 ? 2 : 1; let best = max + 1;
  for (const x of wordsOf(f)) {
    if (x[0] !== w[0] || Math.abs(x.length - w.length) > max + 4) continue;
    let d = cache && cache.get(x);
    if (d === undefined) { d = editDist(w, x, max); if (x.length > w.length) d = Math.min(d, editDist(w, x.slice(0, w.length), max)); if (cache) cache.set(x, d); }
    if (d < best) best = d; if (best === 0) break;
  }
  return best <= max ? best : -1;
}
/* Regional spellings and translations: a query word also matches these (slightly lower score than the word itself).
   Groups are symmetric; keep each word in only one group. */
const SYN_GROUPS = [
  'begun|baingan|baigan|brinjal|eggplant|aubergine', 'doi|dahi|curd|yogurt|yoghurt', 'chingri|prawn|shrimp|jhinga', 'chawal|chaval|rice|bhaat|bhat',
  'mung|moong|moog|mug', 'roti|chapati|chapathi|chappati|chapatti|phulka|fulka', 'paneer|panner|paner|chhena|chena', 'mach|maach|machh|macher|machher|fish|meen|meen',
  'aloo|alu|potato', 'gobi|gobhi|cauliflower|phulkopi', 'bhindi|okra|dherosh|bhendi|vendakkai', 'palak|spinach|palong', 'matar|mattar|mutter|peas',
  'dal|daal|dhal|dahl|paruppu|pappu', 'chana|channa|chole|cholar|chickpea|chickpeas|garbanzo|kabuli', 'rajma|kidney beans|kidney bean', 'murgh|murg|chicken|kozhi',
  'gosht|mutton|mangsho|mangso|goat', 'anda|egg|eggs|dim|motte|mutta', 'lauki|lau|dudhi|ghiya|sorakaya', 'kaddu|kumro|pumpkin|kaddoo', 'posto|poppy|khus',
  'sarson|shorshe|sorshe|mustard', 'ilish|hilsa|hilsha', 'rui|rohu|ruhi', 'bhetki|barramundi', 'luchi|poori|puri', 'sabzi|sabji|subzi|torkari|tarkari|curry',
  'shukto|shukto', 'kheer|payesh|payasam|payasa', 'besan|gram flour|chickpea flour', 'atta|wheat flour', 'maida|all purpose flour|refined flour',
  'ghee|clarified butter', 'jeera|cumin', 'haldi|turmeric', 'imli|tamarind', 'nariyal|coconut|narkel|thengai', 'idli|idly', 'dosa|dosai|dose',
  'sambar|sambhar|saambar', 'upma|uppittu', 'poha|chivda|aval|chira|chire', 'khichdi|khichri|khichuri|kichadi', 'biryani|biriyani|briyani|biriani',
  'pulao|pulav|pilaf|polao', 'raita|raitha', 'lassi', 'chai|tea', 'makhana|fox nut|lotus seed', 'soya|soy|nutrela|meal maker'
];
const SYN = Object.create(null); // no inherited keys: a search for "constructor" must not find Object
SYN_GROUPS.forEach(g => { const ws = [...new Set(g.split('|'))]; ws.forEach(w => { SYN[w] = ws.filter(x => x !== w); }); });
const nameQ = f => f._n || (f._n = (f.name + ' ' + (f.al || '')).toLowerCase());
const squash = x => x.toLowerCase().replace(/[^a-z0-9]+/g, '');
// words of everyday foods (not packs): a typed word that is one of these is a food, not the start of a brand name
let BASEWORDS = null, BASECOUNT = 0;
function baseWords() {
  const n = FOODS.length - Object.values(PACKS).reduce((a, p) => a + p.count, 0); // rebuilt when everyday or custom foods change
  if (BASEWORDS && BASECOUNT === n) return BASEWORDS;
  BASEWORDS = new Set(); for (const f of FOODS) if (!f.pack) for (const w of f.q.split(/[^a-z0-9]+/)) if (w.length >= 3) BASEWORDS.add(w);
  BASECOUNT = n; return BASEWORDS;
}
// chain menu items that USDA also lists under the chain's name ("Big Mac (McDonalds)", "Whopper (Burger King)"): typing one asks for that item
let CHB = null;
function chainItemNames() {
  if (CHB) return CHB; const chains = new Set(window.RESTAURANTS.map(R => squash(R.name))); CHB = new Set();
  for (const f of FOODS) { if (f.rest || f.pack) continue; const m = /^(.+?) \(([^)]+)\)$/.exec(f.name); if (m && chains.has(squash(m[2]))) CHB.add(normName(m[1])); }
  return CHB;
}
function search(q, limit = 60, src = 'all', recipe = false) {
  const ql = q.toLowerCase().trim(), t = ql.split(/\s+/).filter(Boolean); if (!t.length) return [];
  const sing = w => w.length > 3 && w.endsWith('s') && !w.endsWith('ies') && !w.endsWith('ss') ? w.slice(0, -1) : null; // fries, glass: no singular by dropping the s
  const alts = t.map(w => SYN[w] || (sing(w) && SYN[sing(w)]) || []);
  const qs = squash(ql), qOne = t.length === 1 ? [t[0], t[0].replace(/s$/, ''), ...alts[0]] : [ql, ql.replace(/s$/, '')];
  const wb = c => ' (/,-'.includes(c);
  const at = (f, w) => { const i = f.q.indexOf(w); return i < 0 ? -1 : (i === 0 || wb(f.q[i - 1])) ? 3 : 1; };
  const atName = (f, w) => { const s = nameQ(f), i = s.indexOf(w); return i < 0 ? -1 : (i === 0 || wb(s[i - 1])) ? 3 : 1; }; // regional spellings match the name and aliases, not the category
  const restQ = {}; // restaurant asked for by name ("chick fil a", "chipotle")
  window.RESTAURANTS.forEach(R => { const n = squash(R.name); if ((n.length > 3 && qs.includes(n)) || t.includes(n) || (R.id.length > 1 && t.includes(R.id))) restQ[R.id] = 1; });
  const anyRest = Object.keys(restQ).length > 0;
  const FAV = new Set(S.fav), fzc = t.map(() => new Map());
  const pref = recipe ? null : t.length === 1 ? (EVERYDAY[t[0]] || EVERYDAY[t[0].replace(/s$/, '')] || null) : EVERYDAY[t.join(' ')] || null; const prefF = pref && pref.map(id => byId[id]); // a one-word search: the version most people mean first
  // a packaged brand asked for by name: whole typed words spell it ("trader joes", "chobani"), or a word of 5+ letters starts it ("kirkland" -> Kirkland Signature).
  // Never a match inside a word: "aloo posto" must not find the brand Post.
  const brandQ = new Set();
  if (BRANDQ.size) {
    const sq = t.map(squash).filter(Boolean);
    for (const ws of [sq, sq.filter(w => w !== 'and' && w !== 'n')]) // "good and gather" spells Good & Gather
      for (let i = 0; i < ws.length; i++) for (let j = i, g = ''; j < Math.min(ws.length, i + 4); j++) { g += ws[j]; if (BRANDQ.has(g)) brandQ.add(g); if (BRANDQ.has(g + 's')) brandQ.add(g + 's'); }
    for (const w of sq) if (w.length >= 5 && !baseWords().has(w)) for (const b of BRANDQ) if (b.length > w.length && b.startsWith(w)) brandQ.add(b);
  }
  const packTypos = f => src === 'brand' || brandQ.has(f.bq); // typo matching across thousands of packaged products only in the Brands filter or within a named brand
  const packHas = f => { const nb = brandQ.has(f.bq), q = nb ? f.q : f.qn; return t.every((w, k) => q.includes(w) || (nb && (f.bq.includes(squash(w)) || ((w === 'and' || w === 'n') && /&/.test(f.brand)))) || (w.length > 3 && w.endsWith('s') && !w.endsWith('ies') && q.includes(w.slice(0, -1))) || alts[k].some(a => q.includes(a))); };
  const score = (f, fuzzy) => {
    if (f.pack && (fuzzy ? !packTypos(f) : !packHas(f))) return -1; // fast skip: a packaged product must contain every word
    let sc = 0, miss = 0, viaSyn = 0;
    const nb = f.pack && brandQ.has(f.bq), isBrandWord = w => nb && (f.bq.includes(squash(w)) || ((w === 'and' || w === 'n') && /&/.test(f.brand))); // words that spell the named brand count for the brand, not the product name
    if (anyRest && f.rest && restQ[f.rest]) { if (fuzzy) return -1; // the restaurant itself matched: score the remaining words against the item
      const rn = squash(f.src); const rest = t.filter(w => !rn.includes(squash(w))); let ok = true;
      for (const w of rest) { const m = at(f, w); if (m < 0) { ok = false; break; } sc += m; }
      if (ok) return sc + 20 + (rest.length ? 0 : (f.tags || '').includes('m') ? 1 : 0);
      return -1;
    }
    for (let k = 0; k < t.length; k++) {
      const w = t[k];
      let m = isBrandWord(w) ? 3 : at(f, w);
      if (m < 0 && sing(w)) m = at(f, sing(w));
      if (m < 0) { let b = -1; for (const a of alts[k]) { const x = atName(f, a); if (x > b) b = x; } if (b > 0) { m = b - 0.5; viaSyn++; } } // a regional spelling: just below the word itself
      if (m < 0) { const fd = fuzzy ? fuzzyDist(f, w, fzc[k]) : -1; if (fd >= 0) { miss++; sc += 3 - fd; continue; } return -1; }
      sc += m;
    }
    if (fuzzy && !miss) return -1; // already found by the exact pass
    if (viaSyn) sc -= 1.5 * viaSyn;
    const ln = f.name.toLowerCase();
    const own = qOne.indexOf(ln); // the typed word scores higher than a regional spelling of it
    if (own >= 0) sc += own < 2 ? 4 : 1.5;
    else if (recipe ? f.ingr : !f.ingr || /\b(dry|raw|uncooked)\b/.test(ql)) { const base = ln.split(/ \(|, | \/ /)[0], ob = qOne.indexOf(base); if (ob >= 0) sc += ob < 2 ? 3 : 1.5; }
    const k0 = nb ? t.findIndex(w => !isBrandWord(w)) : 0; // "blue diamond almonds": the product word is almonds; none when only the brand was typed
    if (k0 >= 0) { if (ln.startsWith(t[k0])) sc += 2; else if (alts[k0].some(a => ln.startsWith(a))) sc += 1.5; }
    if (nb && k0 >= 0) { const cw = f.qn.slice(f.name.length + 1).split(/[^a-z0-9]+/); if (t.every(w => isBrandWord(w) || cw.includes(w) || cw.includes(w + 's') || cw.includes(w.replace(/s$/, '')))) sc += 2; } // "great value milk": the Milk shelf before milk chocolate
    if (t.every((w, k) => isBrandWord(w) || ln.includes(w) || alts[k].some(a => ln.includes(a)))) sc += 1; // matched the name itself, not just an alias
    if (t.length === 1) { const pl = ln.match(/\b(plain|cooked|boiled|steamed|regular|homemade|home)\b/g); if (pl && !recipe && t[0] === ln.split(/[ ,(]/)[0] && (ln.split(',').length <= 2 || /\bboiled\b/.test(ln))) sc += 0.5; } // one-word search: everyday versions first (cooked rice, boiled egg)
    if (isPart(f)) sc -= 1; if (!f.usda && !f.pack && !f.sr) sc += 1; if (f.ingr) sc += recipe ? 6 : /\b(dry|raw|uncooked|flour)\b/.test(ql) ? 0 : -2; // logging a meal: cooked dishes before raw ingredients
    if (f.rest && !recipe && !(normName(f.name) === normName(ql) && chainItemNames().has(normName(ql)))) sc -= 4; // a restaurant's version only when you ask for that restaurant, type its exact item name ("big mac"), or nothing else fits
    if (f.pack && brandQ.has(f.bq)) sc += 6; // a packaged product whose brand was named comes first
    if (prefF) { const i = prefF.indexOf(f); if (i >= 0) sc += 5.5 - i * 0.5; }
    if (S.recent.includes(f.id)) sc += 2;
    if (FAV.has(f.id)) sc += 2.5; // starred foods
    return sc;
  };
  // packaged products that have a word starting like the most selective typed word (or its regional spellings); none for 1-2 letter searches
  let cand = null;
  if (PACKIDX.size) {
    for (let k = 0; k < t.length; k++) {
      const forms = [t[k], ...(t[k].length > 3 && t[k].endsWith('s') ? [t[k].slice(0, -1)] : []), ...alts[k]];
      const keys = forms.map(wordKeys); if (keys.some(ks => !ks.size)) continue; // a 1-2 letter word (or form) can't narrow the search
      const c = new Set(); for (const ks of keys) for (const key of ks) for (const f of PACKIDX.get(key) || []) c.add(f);
      if (!cand || c.size < cand.size) cand = c;
    }
    if (!cand) cand = new Set();
    for (const b of brandQ) for (const f of BRANDFOODS.get(b) || []) cand.add(f); // "v8", "m&m's": a named brand's products are always considered
  }
  const pool = src === 'all' ? FOODS : FOODS.filter(f => srcOk(f, src) && (!f.pack || !cand || cand.has(f) || src === 'brand'));
  const out = [];
  // packaged products whose brand wasn't named still show, but after everyday foods (even one named just "Eggs"); not in the Brands filter
  const later = f => f.pack && src !== 'brand' && !brandQ.has(f.bq) ? 7 : 0;
  for (const f of pool) { if (f.pack && cand && !cand.has(f)) continue; const sc = score(f, false); if (sc > 0) out.push([sc - later(f), f]); }
  if (out.length < 3) for (const f of pool) { const sc = score(f, true); if (sc > 0) out.push([sc - 3 - later(f), f]); } // spelling mistakes: "croisant", "panner", "biriyani"
  return out.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length).slice(0, limit).map(x => x[1]);
}

/* ---------- logging ---------- */
// an entry stores one unit's numbers; per gram they are small (0.93 kcal), so they keep 4 decimals, or 300 g would lose its fat and carbs to rounding
const rU = (v, u) => u === 'g' ? Math.round((+v || 0) * 1e4) / 1e4 : r1(+v || 0);
function logFood(f, qty = 1, meal, oil = 0, date) {
  const d = date || U.date;
  (S.logs[d] = S.logs[d] || []).push({ id: uid(), t: Date.now(), meal: meal || mealNow(), fid: f.id || null, name: f.pack && f.brand && !f.name.toLowerCase().startsWith(f.brand.toLowerCase()) ? f.brand + ' ' + f.name : f.name, s: f.s || '', src: f.src || '', k: rU(f.k, f.u), p: rU(f.p, f.u), c: rU(f.c, f.u), f: rU(f.f, f.u), qty: +qty || 1, oil: +oil || 0, tags: f.tags || '', ...(f.u !== undefined && f.per ? { u: f.u, g: f.u === 'g' ? 1 : unitOf(f, f.u)[1] } : {}), ...(missingMacros(f).length ? { mm: missingMacros(f) } : {}) });
  if (f.id) S.recent = [f.id, ...S.recent.filter(x => x !== f.id)].slice(0, 40);
  save();
}
function findEntry(id) { for (const d in S.logs) { const i = S.logs[d].findIndex(e => e.id === id); if (i >= 0) return { d, i, e: S.logs[d][i] }; } return null; }
function newCustom(o) {
  const c = { id: 'cu-' + uid(), name: o.name, s: o.s || '1 serving', k: +o.k || 0, p: +o.p || 0, c: +o.c || 0, f: +o.f || 0, tags: '', al: '' };
  S.custom.push(c); save(); return addFood(Object.assign({}, c, { src: 'My foods' }));
}
const qtyLabel = e => e.u === 'g' ? `${r0(e.qty)} ${e.s === '1 ml' ? 'ml' : 'g'}` : `${r1(e.qty)} × ${esc(e.s)}`;
const macroLine = x => `${fmt(x.k)} kcal · <span class="p-col">${r0(x.p)}g P</span> · ${r0(x.c)}g C · ${r0(x.f)}g F`;
function foodItem(f, act = 'pickFood', sub) {
  return `<ion-item button detail="false" data-act="${act}" data-id="${esc(f.id)}"><ion-label><div class="it-t">${esc(f.name)}</div><div class="it-s">${esc(f.s)} · ${esc(sub || f.src)}</div></ion-label><div slot="end" class="it-r">${fmt(f.k)}<div class="p-col">${missingMacros(f).includes('protein') ? '?' : r0(f.p) + 'g'} P</div></div></ion-item>`;
}

/* recent foods: one tap re-adds the amount you logged last time */
function lastUses() { const m = {}; Object.keys(S.logs).sort().forEach(d => S.logs[d].forEach(e => { if (e.fid) m[e.fid] = e; })); for (const id in m) m[id] = freshEntry(m[id]); return m; }
// a custom food edited since it was last logged: re-adding uses its current numbers, keeping your amount, oil and meal
function freshEntry(e) { const f = byId[e.fid]; if (!f || f.src !== 'My foods' || f.per) return e; return { ...e, name: f.name, s: f.s, k: f.k, p: f.p, c: f.c, f: f.f }; }
/* afternoon/evening and well behind on protein: the most protein-dense foods you already eat, one tap to add */
function proteinNudge(T, t, left) {
  const need = T.protein - t.p;
  if (new Date().getHours() < 15 || need < 30 || (!T.minor && left < 150) || U.protHide === ymd()) return '';
  const lu = lastUses();
  const c = S.recent.map(id => byId[id] && lu[id] ? { f: byId[id], e: lu[id], x: etot(lu[id]) } : null)
    .filter(o => o && o.x.p >= 12 && o.x.p / Math.max(o.x.k, 1) >= 0.05 && (T.minor || o.x.k <= left + 50)).sort((a, b) => b.x.p / b.x.k - a.x.p / a.x.k).slice(0, 3);
  if (!c.length) return '';
  return `<div class="card pnudge"><div class="pn-h"><span><b class="p-col">${r0(need)}g protein</b> to go${T.minor ? ' today' : ` with ${fmt(left)} kcal left`}</span><button class="xbtn" data-act="protHide" aria-label="Hide for today">${ic('close', 'sm')}</button></div>
    ${c.map(o => `<div class="pn-r"><div style="flex:1;min-width:0"><div class="it-t">${esc(o.f.name)}</div><div class="it-s">${qtyLabel(o.e)} · ${fmt(o.x.k)} kcal</div></div><span class="p-col b">${r0(o.x.p)}g</span><button class="relog" data-act="relog" data-id="${esc(o.f.id)}" aria-label="Add">${ic('add')}</button></div>`).join('')}
    <div class="muted xs">Your own foods with the most protein per calorie. + adds your usual amount to ${mealNow()}.</div></div>`;
}
ACT.protHide = () => { U.protHide = ymd(); refresh(); };
function recentItem(f, e) {
  if (!e) return foodItem(f);
  const x = etot(e);
  return `<ion-item button detail="false" data-act="pickFood" data-id="${esc(f.id)}"><ion-label><div class="it-t">${esc(f.name)}</div><div class="it-s">last: ${qtyLabel(e)}${e.oil ? ` · oil ${e.oil > 0 ? '+' : ''}${e.oil} tsp` : ''}</div></ion-label><div slot="end" class="it-r">${fmt(x.k)}<div class="p-col">${r0(x.p)}g P</div></div><button slot="end" class="relog" data-act="relog" data-id="${esc(f.id)}" aria-label="Add again">${ic('add')}</button></ion-item>`;
}
ACT.relog = el => {
  const e = lastUses()[el.dataset.id]; if (!e) return;
  const am = PM(el), meal = am && am._st ? am._st.meal : mealNow(), d = U.date;
  const n = { ...e, id: uid(), t: Date.now(), meal };
  (S.logs[d] = S.logs[d] || []).push(n); S.recent = [e.fid, ...S.recent.filter(x => x !== e.fid)].slice(0, 40);
  haptic(); save(); refresh();
  undoToast(`Added ${e.name} · ${fmt(etot(n).k)} kcal to ${meal}`, () => { S.logs[d] = (S.logs[d] || []).filter(q => q.id !== n.id); });
};

/* backup nudge: at most once every 2 weeks, only once there is real data to lose */
function needsBackup() {
  const last = [S.lastBackup, S.backupLater].filter(Boolean).sort().pop();
  return Object.keys(S.logs).length + S.workouts.length >= 14 && (!last || daysBetween(last, ymd()) >= 14);
}
ACT.backupLater = () => { S.backupLater = ymd(); save(); refresh(); };

/* ---------- Today ---------- */
function ring(eaten, target, neutral) {
  const pct = Math.min(1, eaten / Math.max(1, target)), R = 56, C = 2 * Math.PI * R;
  return `<svg viewBox="0 0 132 132" aria-hidden="true"><circle cx="66" cy="66" r="${R}" class="ring-bg"/><circle cx="66" cy="66" r="${R}" class="ring-fg ${eaten > target && !neutral ? 'over' : ''}" stroke-dasharray="${C * pct} ${C}" ${pct === 0 ? 'opacity="0"' : ''} transform="rotate(-90 66 66)"/></svg>`;
}
const mbar = (l, v, t, col) => `<div class="mb"><div class="mb-top"><span>${l}</span><span>${r0(v)} / ${r0(t)}g</span></div><div class="mb-track"><div class="mb-fill" style="width:${Math.min(100, v / Math.max(1, t) * 100)}%;background:${col}"></div></div></div>`;
function todayPage() {
  return makePage({
    title: 'Today', end: `<ion-button data-act="openAdd" aria-label="Add food">${ic('add', 'lg')}</ion-button>`,
    render: el => {
      el._title(relDay(U.date));
      const T = targets(); if (!T) return '';
      const t = dayTotals(U.date), list = S.logs[U.date] || [], left = T.kcal - t.k, isToday = U.date === ymd();
      let h = `<div class="datenav"><ion-button fill="clear" data-act="day" data-n="-1" aria-label="Previous day">${ic('left')}</ion-button><ion-button fill="clear" color="medium" data-act="dayToday" class="dl">${fmtDate(U.date, { weekday: 'long', month: 'long', day: 'numeric' })}</ion-button><ion-button fill="clear" data-act="day" data-n="1" aria-label="Next day" ${isToday ? 'disabled' : ''}>${ic('right')}</ion-button></div>
      <div class="card sum"><div class="ring-wrap">${ring(t.k, T.kcal, T.minor)}<div class="ring-txt">${T.minor ? `<div class="big">${fmt(t.k)}</div><div class="muted sm">kcal eaten</div>` : `<div class="big">${fmt(Math.abs(left))}</div><div class="muted sm">${left >= 0 ? 'kcal left' : 'kcal over'}</div>`}</div></div>
      <div class="macros"><div class="muted sm">${T.minor ? `typical for you ~${fmt(T.kcal)} kcal` : `${fmt(t.k)} eaten · goal ${fmt(T.kcal)}`}</div>${mbar('Protein', t.p, T.protein, 'var(--fp-p)')}${mbar('Carbs', t.c, T.carbs, 'var(--fp-c)')}${mbar('Fat', t.f, T.fat, 'var(--fp-f)')}</div></div>`;
      if (isToday && !S.weights.some(x => x.d === U.date)) { const lw = sortedWeights().pop(); h += `<div class="card wcard tap" data-act="logWeight"><span class="wci">${ic('scale')}</span><div style="flex:1;min-width:0"><div class="b">Log today's weight</div><div class="muted xs">${lw ? `Last: ${r1(lw.lb)} lb, ${relDay(lw.d).replace(/^(Today|Yesterday)$/, m => m.toLowerCase())}` : (isMinor() ? 'Optional. Weigh-ins only show your trend' : 'Weigh in each morning so FitPlate can learn your real burn')}</div></div>${ic('right', 'sm muted')}</div>`; }
      if (isToday) h += proteinNudge(T, t, left);
      if (isToday && needsBackup()) h += `<div class="card wcard"><span class="wci" style="background:#3a2a00;color:#ffd60a">${ic('download')}</span><div style="flex:1;min-width:0" class="tap" data-act="exportData"><div class="b">Back up your data</div><div class="muted xs">${S.lastBackup ? `Last backup ${daysBetween(S.lastBackup, ymd())} days ago` : 'Everything lives only on this phone'}. Tap to save a copy to Files.</div></div><button class="xbtn" data-act="backupLater" aria-label="Later">${ic('close', 'sm')}</button></div>`;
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
          h += `<ion-item-sliding><ion-item button detail="false" data-act="editEntry" data-id="${e.id}"><ion-label><div class="it-t">${esc(e.name)}</div><div class="it-s">${qtyLabel(e)}${e.oil ? ` · oil ${e.oil > 0 ? '+' : ''}${e.oil} tsp` : ''}</div></ion-label><div slot="end" class="it-r">${fmt(x.k)}<div class="p-col">${(e.mm || []).includes('protein') ? '?' : r0(x.p) + 'g'} P</div></div></ion-item>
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
function removeEntry(id) { const fe = findEntry(id); if (!fe) return; S.logs[fe.d].splice(fe.i, 1); save(); undoToast(`Removed ${fe.e.name}`, () => { if (!findEntry(fe.e.id)) (S.logs[fe.d] = S.logs[fe.d] || []).splice(fe.i, 0, fe.e); }); }
ACT.delEntry = el => { removeEntry(el.dataset.id); refresh(); };
ACT.copyDay = () => { const d = U.date, y = S.logs[addDays(d, -1)] || [], add = y.map(e => ({ ...e, id: uid(), t: Date.now() })), ids = new Set(add.map(e => e.id)); S.logs[d] = (S.logs[d] || []).concat(add); save(); refresh(); undoToast(`Copied ${plural(add.length, 'item')} from yesterday`, () => { S.logs[d] = (S.logs[d] || []).filter(e => !ids.has(e.id)); }); };
ACT.saveMeal = async el => {
  const es = (S.logs[U.date] || []).filter(e => e.meal === el.dataset.meal); if (!es.length) return;
  const name = await promptBox('Save as a meal', { value: es.map(e => e.name.split(' (')[0]).slice(0, 3).join(' + '), message: 'Log it again later in one tap.' });
  if (!name) return;
  S.meals.unshift({ id: uid(), name, items: es.map(e => ({ ...e, id: undefined })) }); save(); toast('Saved to My meals');
};
// editing starts from the numbers the entry was logged with: a food changed since (a recipe edited, an ingredient documented) never rewrites past days
// per 100 g from the grams the entry was logged with (not today's katori size)
function entryFood(base, e) { const g = e.u === 'g' ? 1 : e.g || unitOf(base, e.u)[1], m = 100 / g; return { ...base, per: [e.k * m, e.p * m, e.c * m, e.f * m], miss: base.miss || base.per }; }
ACT.editEntry = el => { const fe = findEntry(el.dataset.id); if (!fe) return; const base = byId[fe.e.fid]; if (base && base.per && fe.e.u !== undefined) { portionSheet(entryFood(base, fe.e), { entry: fe.e, date: fe.d }); return; } const mm = fe.e.mm || []; portionSheet({ id: fe.e.fid, name: fe.e.name, s: fe.e.s, src: fe.e.src, k: fe.e.k, p: fe.e.p, c: fe.e.c, f: fe.e.f, tags: fe.e.tags || byId[fe.e.fid]?.tags || '', ...(mm.length ? { miss: [fe.e.k, mm.includes('protein') ? null : fe.e.p, mm.includes('carbs') ? null : fe.e.c, mm.includes('fat') ? null : fe.e.f] } : {}) }, { entry: fe.e, date: fe.d }); };

/* ---------- portion sheet ---------- */
// mm: nutrients the source does not publish, shown as "?" rather than 0
const totInner = (x, mm = []) => { const v = (n, val) => mm.includes(n) ? '?' : r0(val) + 'g'; return `<div><div class="v">${fmt(x.k)}</div><div class="l">kcal</div></div><div><div class="v p-col">${v('protein', x.p)}</div><div class="l">protein</div></div><div><div class="v c-col">${v('carbs', x.c)}</div><div class="l">carbs</div></div><div><div class="v f-col">${v('fat', x.f)}</div><div class="l">fat</div></div>`; };
const pTot = m => { const st = m._st, fu = withUnit(m._f, st.u); return etot({ k: fu.k, p: fu.p, c: fu.c, f: fu.f, qty: st.qty, oil: st.oil }); };
function pSync(m) { const i = $('#pqIn', m); if (i && +i.value > 0) m._st.qty = +i.value; }
async function portionSheet(f, { entry, meal, date, onDone } = {}) {
  const st = { date: date || U.date, qty: entry ? entry.qty : 1, oil: entry ? entry.oil || 0 : 0, meal: entry ? entry.meal : meal || mealNow(), u: f.per ? (entry && entry.u !== undefined ? entry.u : f.du) : undefined };
  const m = await openModal({
    sheet: true, bp: [0, 0.82, 1], init: 0.82, noHeader: true, props: { _st: st, _f: f, _entry: entry, _date: date, _done: onDone },
    footer: `<div class="btn-row pfoot">${entry ? `<ion-button class="big" color="danger" fill="outline" data-act="pdel">Delete</ion-button><ion-button class="big" data-act="psave">Save</ion-button>` : `<ion-button class="big" expand="block" data-act="padd">Add</ion-button>`}</div>`,
    render: m => {
      const fu = withUnit(f, st.u), grams = st.u === 'g';
      const x = etot({ k: fu.k, p: fu.p, c: fu.c, f: fu.f, qty: st.qty, oil: st.oil });
      const pb = m && m.querySelector('[data-act=padd]'); if (pb) pb.textContent = `Add · ${fmt(x.k)} kcal`;
      const hasOil = (f.tags || '').includes('oil');
      const pv = provenance(f), mm = missingMacros(f);
      const canFav = f.id && byId[f.id], fav = canFav && S.fav.includes(f.id);
      return `<div class="sheet-pad"><div class="sh-row"><div class="sh-title" style="flex:1;min-width:0">${esc(f.name)}</div>${canFav ? `<button class="xbtn favbtn" data-act="pfav" aria-label="${fav ? 'Remove from favorites' : 'Add to favorites'}" aria-pressed="${fav}">${ic('star', fav ? 'fill' : '')}</button>` : ''}</div><div class="muted sm">${grams ? (f.ml ? 'by volume' : 'by weight') : esc(fu.s)} · ${esc(f.src)}</div>${pv ? `<div class="muted xs prov">${esc(pv)}</div>` : ''}${f.doc ? docDetails(f.doc) : ''}${mm.length ? `<div class="xs" style="color:#ffd60a">Not published by the source: ${mm.join(', ')}. Shown as ?, and counted as 0 in day totals.</div>` : ''}
      <div class="totbox">${totInner(x, mm)}</div>${!entry && f.id && S.custom.some(c => c.id === f.id) ? `<div class="chips mineops">${['Edit', 'Copy', 'Delete'].map(o => `<button class="chip" data-act="mineOp" data-op="${o}" data-id="${esc(f.id)}">${o}</button>`).join('')}</div>` : ''}
      ${f.per ? `<div class="lbl">Unit</div><div class="chips wrap">${f.portions.map((_, i) => { const [d, g] = unitOf(f, i); return `<button class="chip ${st.u === i ? 'on' : ''}" data-act="punit" data-v="${i}">${esc(d)}${/\d\s*(g|ml)\b/i.test(d) ? '' : ` <span class="muted">${g}${uom(f)}</span>`}</button>`; }).join('')}<button class="chip ${st.u === -1 ? 'on' : ''}" data-act="punit" data-v="-1">100 ${uom(f)}</button><button class="chip ${grams ? 'on' : ''}" data-act="punit" data-v="g">${f.ml ? 'ml' : 'grams'}</button></div>` : ''}
      <div class="lbl">${grams ? 'Grams' : 'Servings'}</div>
      <div class="stepper"><button data-act="pq" data-n="${grams ? -10 : -0.5}">−</button><input id="pqIn" type="number" inputmode="decimal" step="${grams ? 1 : 0.25}" value="${st.qty}" data-inp="pqIn"><button data-act="pq" data-n="${grams ? 10 : 0.5}">+</button></div>
      <div class="chips wrap" style="justify-content:center">${(grams ? [50, 100, 150, 200, 250, 300] : [0.5, 1, 1.5, 2, 3, 4]).map(v => `<button class="chip ${st.qty === v ? 'on' : ''}" data-act="pqs" data-v="${v}">${v}${grams ? uom(f) : ''}</button>`).join('')}</div>
      ${hasOil ? `<div class="lbl">Oil / ghee per serving</div><ion-segment value="${st.oil}" data-chg="poil">${OIL_OPTS.map(([v, l]) => `<ion-segment-button value="${v}"><ion-label>${l}</ion-label></ion-segment-button>`).join('')}</ion-segment>` : ''}
      <div class="lbl">Meal</div><ion-segment value="${st.meal}" data-chg="pmeal">${MEALS.map(x => `<ion-segment-button value="${x}"><ion-label>${x}</ion-label></ion-segment-button>`).join('')}</ion-segment>
      <div class="lbl">Date</div><input type="date" class="datein" data-chg="pdate" max="${ymd()}" value="${st.date}" aria-label="Date">${entry && st.date !== date ? `<div class="muted xs">Moves this entry to ${esc(relDay(st.date))}.</div>` : ''}
      </div>`;
    }
  });
  return m;
}
const PM = el => el.closest('ion-modal');
ACT.pq = el => { const m = PM(el); pSync(m); const g = m._st.u === 'g', v = m._st.qty + +el.dataset.n; m._st.qty = g ? Math.max(1, Math.round(v)) : Math.max(0.25, Math.round(v * 4) / 4); m._render(); };
ACT.punit = el => {
  const m = PM(el), st = m._st, v = el.dataset.v === 'g' ? 'g' : +el.dataset.v;
  pSync(m); const grams = unitOf(m._f, st.u)[1] * st.qty;
  const ug = v === 'g' ? 1 : unitOf(m._f, v)[1]; st.qty = v === 'g' ? Math.max(1, Math.round(grams)) : ug > 0 && grams > 0 ? Math.max(0.25, Math.round(grams / ug * 4) / 4) : 1; // a 0 g unit ("1 tablet") starts at 1
  st.u = v; m._render();
};
ACT.pqs = el => { const m = PM(el); m._st.qty = +el.dataset.v; m._render(); };
INP.pqIn = el => {
  const m = PM(el), v = +el.value; if (!(v > 0)) return; m._st.qty = v;
  const x = pTot(m), tb = $('.totbox', m); if (tb) tb.innerHTML = totInner(x, missingMacros(m._f));
  const b = $('[data-act=padd]', m); if (b) b.textContent = `Add · ${fmt(x.k)} kcal`;
  $$('[data-act=pqs]', m).forEach(c => c.classList.toggle('on', +c.dataset.v === v));
};
CHG.poil = el => { const m = PM(el); m._st.oil = +el.value; m._render(); };
CHG.pmeal = el => { const m = PM(el); m._st.meal = el.value; m._render(); };
CHG.pdate = el => { const m = PM(el); if (/^\d{4}-\d{2}-\d{2}$/.test(el.value) && el.value <= ymd()) m._st.date = el.value; else el.value = m._st.date; m._render(); };
ACT.pfav = el => { const m = PM(el), id = m._f.id; pSync(m); S.fav = S.fav.includes(id) ? S.fav.filter(x => x !== id) : [id, ...S.fav]; save(); haptic(); m._render(); refresh(); };
ACT.padd = el => { const m = PM(el); pSync(m); haptic(); const st = m._st, fu = withUnit(m._f, st.u); logFood(fu, st.qty, st.meal, st.oil, st.date); toast(`Added ${m._f.name} · ${fmt(etot({ ...fu, qty: st.qty, oil: st.oil }).k)} kcal${st.date !== ymd() ? ` to ${relDay(st.date)}` : ''}`, 'success'); m.dismiss(); refresh(); m._done && m._done(); };
ACT.psave = el => {
  const m = PM(el); pSync(m); const st = m._st, e = m._entry; Object.assign(e, { qty: st.qty, oil: st.oil, meal: st.meal });
  if (m._f.per) { const fu = withUnit(m._f, st.u); Object.assign(e, { k: rU(fu.k, st.u), p: rU(fu.p, st.u), c: rU(fu.c, st.u), f: rU(fu.f, st.u), s: fu.s, u: st.u, g: st.u === 'g' ? 1 : unitOf(m._f, st.u)[1] }); }
  const fe = findEntry(e.id); if (fe && fe.d !== st.date) { S.logs[fe.d].splice(fe.i, 1); if (!S.logs[fe.d].length) delete S.logs[fe.d]; (S.logs[st.date] = S.logs[st.date] || []).push(e); toast(`Moved to ${relDay(st.date)}`); }
  save(); m.dismiss(); refresh();
};
ACT.pdel = el => { const m = PM(el); removeEntry(m._entry.id); m.dismiss(); refresh(); };

/* ---------- Add food sheet ---------- */
ACT.openAdd = async el => {
  const st = { meal: el.dataset.meal || (U.date === ymd() ? mealNow() : 'Lunch'), q: '', seg: 'recent', src: 'all' };
  const m = await openModal({
    title: 'Add Food', end: `<ion-button strong="true" data-act="closeTop">Done</ion-button>`, props: { _st: st, _live: true },
    search: `<ion-toolbar><ion-searchbar data-inp="addQ" placeholder="Search ${fmt(FOODS.length)} foods" debounce="100" show-clear-button="focus"></ion-searchbar></ion-toolbar>
      <ion-toolbar><ion-segment value="${st.meal}" data-chg="addMeal">${MEALS.map(x => `<ion-segment-button value="${x}"><ion-label>${x}</ion-label></ion-segment-button>`).join('')}</ion-segment></ion-toolbar>`,
    render: () => {
      if (st.q.trim()) {
        if (st.src === 'brand' && !Object.keys(PACKS).length) st.src = 'all'; // the pack was removed
        const r = search(st.q, 60, st.src), ql = st.q.trim().toLowerCase(), mls = st.src === 'all' || st.src === 'mine' ? S.meals.filter(ml => ml.name.toLowerCase().includes(ql)).slice(0, 5) : [];
        return `<div class="chips">${SRC_FILTERS.filter(([k]) => k !== 'brand' || Object.keys(PACKS).length).map(([k, l]) => `<button class="chip ${st.src === k ? 'on' : ''}" data-act="addSrc" data-v="${k}">${l}</button>`).join('')}</div><ion-list inset="true" class="inset">${mls.map(ml => { const t = ml.items.reduce((a, e) => a + etot(e).k, 0); return `<ion-item button detail="false" data-act="logMeal" data-id="${ml.id}"><ion-label><div class="it-t">${esc(ml.name)}</div><div class="it-s">saved meal · ${plural(ml.items.length, 'item')}</div></ion-label><div slot="end" class="it-r">${fmt(t)}</div></ion-item>`; }).join('')}${r.map(f => foodItem(f)).join('')}<ion-item button detail="false" data-act="newFood" data-name="${esc(st.q)}"><ion-label class="addrow">${ic('plusbox', 'sm')} Create “${esc(st.q)}”</ion-label></ion-item><ion-item button detail="false" data-act="newRecipe" data-name="${esc(st.q)}"><ion-label class="addrow">${ic('list', 'sm')} Build it as a recipe</ion-label></ion-item>${isMissing(st.q) ? `<ion-item lines="none"><ion-label class="muted sm">Noted as a missing food. See Profile › Foods not found.</ion-label></ion-item>` : `<ion-item button detail="false" data-act="noteMissing" data-name="${esc(st.q)}"><ion-label class="addrow muted">${ic('bookmark', 'sm')} Not the right food? Note “${esc(st.q)}” as missing</ion-label></ion-item>`}</ion-list>${r.length ? (r.length >= 60 ? '<div class="muted xs center" style="margin-bottom:16px">Top 60 shown. Add another word to narrow it down (e.g. "chicken breast grilled").</div>' : '') : `<div class="empty">No match${st.src !== 'all' ? ' in this filter. Try <b>All</b>' : ''}. Or tap Create above to add it with its label numbers.</div>`}`;
      }
      let h = `<div class="grid2" style="margin-top:12px"><ion-button fill="outline" data-act="quickAdd">${ic('bolt', 'sm')}&nbsp;Quick calories</ion-button><ion-button fill="outline" data-act="newFood">${ic('plusbox', 'sm')}&nbsp;New food</ion-button></div>
      <div class="chips">${[['recent', 'Recent'], ['fav', 'Favorites'], ['freq', 'Frequent'], ['meals', 'My meals'], ['indian', 'Indian'], ['mine', 'My foods']].map(([k, l]) => `<button class="chip ${st.seg === k ? 'on' : ''}" data-act="addSeg" data-v="${k}">${l}</button>`).join('')}</div>`;
      if (st.seg === 'recent') {
        const r = S.recent.map(id => byId[id]).filter(Boolean), lu = lastUses();
        h += r.length ? `<ion-list inset="true" class="inset">${r.map(f => recentItem(f, lu[f.id])).join('')}</ion-list><div class="muted xs center">Tap <b>+</b> to add the same amount as last time, or tap the name to change it.</div>` : `<div class="empty">${ic('history')}<br>Foods you log show up here for one-tap re-adding.</div>`;
      } else if (st.seg === 'fav') {
        const r = S.fav.map(id => byId[id]).filter(Boolean), lu = lastUses();
        h += r.length ? `<ion-list inset="true" class="inset">${r.map(f => recentItem(f, lu[f.id])).join('')}</ion-list>` : `<div class="empty">${ic('star')}<br>Tap the star on any food to keep it here.</div>`;
      } else if (st.seg === 'freq') {
        const r = frequentFoods(), lu = lastUses();
        h += r.length ? `<ion-list inset="true" class="inset">${r.map(([f]) => recentItem(f, lu[f.id])).join('')}</ion-list><div class="muted xs center">Foods you logged most in the last 60 days.</div>` : `<div class="empty">${ic('history')}<br>Foods you log often in the last 60 days show up here.</div>`;
      } else if (st.seg === 'meals') {
        h += S.meals.length ? `<ion-list inset="true" class="inset">${[...S.meals].sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0)).map(ml => { const t = ml.items.reduce((a, e) => { const x = etot(e); a.k += x.k; a.p += x.p; return a; }, { k: 0, p: 0 }); return `<ion-item-sliding><ion-item button detail="false" data-act="logMeal" data-id="${ml.id}"><ion-label><div class="it-t">${ml.fav ? ic('star', 'sm fill') + ' ' : ''}${esc(ml.name)}</div><div class="it-s">${ml.items.map(e => esc(e.name)).join(', ')}</div></ion-label><div slot="end" class="it-r">${fmt(t.k)}<div class="p-col">${r0(t.p)}g P</div></div></ion-item><ion-item-options side="end"><ion-item-option color="danger" data-act="delMeal" data-id="${ml.id}">${ic('trash')}</ion-item-option></ion-item-options></ion-item-sliding>`; }).join('')}</ion-list><div class="muted xs center">Tap a meal to check the items, amounts, meal and date before adding it.</div>` : `<div class="empty">${ic('bookmark')}<br>On Today, tap <b>Save</b> under a meal (for example your usual dal-roti-sabzi). It then shows up here.</div>`;
      } else if (st.seg === 'indian') {
        const cats = Object.keys(window.INDIAN), cat = cats.includes(st.cat) ? st.cat : cats[0];
        h += `<div class="chips">${cats.map(c => `<button class="chip ${c === cat ? 'on' : ''}" data-act="addCat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div><ion-list inset="true" class="inset">${FOODS.filter(f => f.cat === cat || f.cat2 === cat).map(f => foodItem(f)).join('')}</ion-list>`;
      } else {
        const mine = FOODS.filter(f => f.src === 'My foods');
        h += `<ion-button class="rc-new" expand="block" fill="outline" data-act="newRecipe">${ic('plusbox', 'sm')}&nbsp;Build a recipe (home-cooked dish)</ion-button>`;
        h += mine.length ? `<ion-list inset="true" class="inset">${mine.map(f => `<ion-item-sliding>${foodItem(f, 'pickFood', f.rec ? `recipe · ${f.rec.n} servings` : 'My foods')}<ion-item-options side="end"><ion-item-option color="medium" data-act="dupMine" data-id="${esc(f.id)}">Copy</ion-item-option><ion-item-option data-act="editMine" data-id="${esc(f.id)}">Edit</ion-item-option><ion-item-option color="danger" data-act="delMine" data-id="${esc(f.id)}">${ic('trash')}</ion-item-option></ion-item-options></ion-item-sliding>`).join('')}</ion-list><div class="muted xs center">Tap a food for Edit, Copy and Delete, or swipe left on it.</div>` : `<div class="empty">Foods you create are saved here.<br>A <b>recipe</b> adds up the ingredients of a dish you cook (dal, sabzi, curry) and splits it into servings.</div>`;
      }
      return h;
    }
  });
};
ACT.closeTop = el => closeModal(el);
INP.addQ = el => { const m = PM(el); m._st.q = el.value || ''; m._render(); };
CHG.addMeal = el => { const m = PM(el); m._st.meal = el.value; m._render(); };
ACT.addSrc = el => { const m = PM(el); m._st.src = el.dataset.v; m._render(); };
ACT.addCat = el => { const m = PM(el); m._st.cat = el.dataset.v; m._render(); const c = $('.mbody .chips + .chips .chip.on', m); c && c.scrollIntoView({ inline: 'center', block: 'nearest' }); };
ACT.addSeg = el => { const m = PM(el); m._st.seg = el.dataset.v; m._render(); };
ACT.pickFood = el => { const f = byId[el.dataset.id], am = PM(el); if (am && am._st) portionSheet(f, { meal: am._st.meal, date: U.date }); else portionSheet(f, { date: el.closest('.fp-eat') ? ymd() : U.date }); };
function frequentFoods(n = 20) {
  const c = {}, from = addDays(ymd(), -60);
  for (const d in S.logs) if (d >= from) for (const e of S.logs[d]) if (e.fid && byId[e.fid]) c[e.fid] = (c[e.fid] || 0) + 1;
  return Object.entries(c).filter(([, v]) => v >= 2).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, v]) => [byId[id], v]);
}
/* saved meals: check the items and amounts, pick the meal and date, then add; rename, duplicate, star or delete from the same sheet */
const mlItems = st => st.ml.items.map((e, i) => st.on[i] && +st.q[i] > 0 ? { ...e, qty: +st.q[i] } : null).filter(Boolean);
const mlTot = st => mlItems(st).reduce((a, e) => { const x = etot(e); a.k += x.k; a.p += x.p; a.c += x.c; a.f += x.f; return a; }, { k: 0, p: 0, c: 0, f: 0 });
async function mealSheet(ml, meal) {
  const st = { ml, meal: meal || mealNow(), date: U.date, on: ml.items.map(() => true), q: ml.items.map(e => e.qty || 1) };
  await openModal({
    sheet: true, bp: [0, 0.92, 1], init: 0.92, noHeader: true, props: { _st: st },
    render: () => {
      const t = mlTot(st);
      return `<div class="sheet-pad mlsheet"><div class="sh-row"><div class="sh-title" style="flex:1;min-width:0">${esc(ml.name)}</div><button class="xbtn favbtn" data-act="mlFav" aria-label="${ml.fav ? 'Unstar this meal' : 'Star this meal'}" aria-pressed="${!!ml.fav}">${ic('star', ml.fav ? 'fill' : '')}</button></div>
      <div class="totbox">${totInner(t)}</div>
      ${ml.items.map((e, i) => `<div class="ml-row ${st.on[i] ? '' : 'off'}"><input type="checkbox" data-chg="mlOn" data-i="${i}" ${st.on[i] ? 'checked' : ''} aria-label="Include ${esc(e.name)}"><div style="flex:1;min-width:0"><div class="it-t">${esc(e.name)}</div><div class="it-s">${e.u === 'g' ? (e.s === '1 ml' ? 'ml' : 'grams') : '× ' + esc(e.s)}</div></div><input class="field ml-q" type="number" inputmode="decimal" min="0" step="any" data-inp="mlQ" data-i="${i}" value="${esc(String(st.q[i]))}" aria-label="Amount of ${esc(e.name)}"></div>`).join('')}
      <div class="lbl">Meal</div><ion-segment value="${st.meal}" data-chg="mlMeal">${MEALS.map(x => `<ion-segment-button value="${x}"><ion-label>${x}</ion-label></ion-segment-button>`).join('')}</ion-segment>
      <div class="lbl">Date</div><input type="date" class="datein" data-chg="mlDate" max="${ymd()}" value="${st.date}" aria-label="Date">
      <ion-button class="big" expand="block" data-act="mlLog">Add to ${st.meal}${st.date !== ymd() ? ', ' + esc(relDay(st.date)) : ''} · ${fmt(t.k)} kcal</ion-button>
      <div class="grid2"><ion-button fill="outline" data-act="mlKeep">Keep these amounts</ion-button><ion-button fill="outline" data-act="mlRename">Rename</ion-button></div>
      <div class="grid2"><ion-button fill="outline" data-act="mlCopy">Duplicate</ion-button><ion-button fill="outline" color="danger" data-act="mlDel">Delete</ion-button></div></div>`;
    }
  });
}
ACT.logMeal = el => { const m = PM(el), ml = S.meals.find(x => x.id === el.dataset.id); if (ml) mealSheet(ml, m && m._st && m._st.meal); };
CHG.mlOn = el => { const m = PM(el); m._st.on[+el.dataset.i] = el.checked; m._render(); };
INP.mlQ = el => { const m = PM(el), st = m._st; st.q[+el.dataset.i] = el.value; const t = mlTot(st), tb = $('.totbox', m); if (tb) tb.innerHTML = totInner(t); const b = $('[data-act=mlLog]', m); if (b) b.textContent = `Add to ${st.meal}${st.date !== ymd() ? ', ' + relDay(st.date) : ''} · ${fmt(t.k)} kcal`; };
CHG.mlMeal = el => { const m = PM(el); m._st.meal = el.value; m._render(); };
CHG.mlDate = el => { const m = PM(el); if (/^\d{4}-\d{2}-\d{2}$/.test(el.value) && el.value <= ymd()) m._st.date = el.value; else el.value = m._st.date; m._render(); };
ACT.mlLog = el => {
  const m = PM(el), st = m._st, d = st.date, add = mlItems(st).map(e => ({ ...e, id: uid(), t: Date.now(), meal: st.meal }));
  if (!add.length) { toast('Pick at least one item', 'warning'); return; }
  (S.logs[d] = S.logs[d] || []).push(...add); add.forEach(e => { if (e.fid) S.recent = [e.fid, ...S.recent.filter(x => x !== e.fid)].slice(0, 40); });
  haptic(); save(); m.dismiss(); refresh();
  const ids = new Set(add.map(e => e.id));
  undoToast(`Added ${st.ml.name} to ${st.meal}${d !== ymd() ? ', ' + relDay(d) : ''}`, () => { S.logs[d] = (S.logs[d] || []).filter(e => !ids.has(e.id)); });
};
ACT.mlKeep = el => { const m = PM(el), st = m._st, it = mlItems(st); if (!it.length) { toast('Pick at least one item', 'warning'); return; } st.ml.items = it; st.on = it.map(() => true); st.q = it.map(e => e.qty); save(); toast('Saved meal updated'); m._render(); refresh(); };
ACT.mlRename = async el => { const m = PM(el), ml = m._st.ml, v = await promptBox('Rename meal', { value: ml.name }); if (v && v.trim()) { ml.name = v.trim().slice(0, 80); save(); m._render(); refresh(); } };
ACT.mlCopy = el => { const m = PM(el), ml = m._st.ml, c = { ...JSON.parse(JSON.stringify(ml)), id: uid(), name: ml.name + ' (copy)', fav: false }; S.meals.splice(S.meals.indexOf(ml) + 1, 0, c); save(); toast(`Made ${c.name}`); m.dismiss(); refresh(); };
ACT.mlFav = el => { const m = PM(el); m._st.ml.fav = !m._st.ml.fav; save(); haptic(); m._render(); refresh(); };
ACT.mlDel = async el => { const m = PM(el), ml = m._st.ml; if (!(await confirmBox('Delete saved meal?', 'Days you already logged keep their entries.', 'Delete', true))) return; const i = S.meals.indexOf(ml); S.meals.splice(i, 1); save(); m.dismiss(); refresh(); undoToast(`Deleted ${ml.name}`, () => { if (!S.meals.includes(ml)) S.meals.splice(i, 0, ml); }); };
ACT.delMeal = async el => { if (await confirmBox('Delete saved meal?', '', 'Delete', true)) { S.meals = S.meals.filter(x => x.id !== el.dataset.id); save(); refresh(); } };

/* quick add / new food form */
async function foodForm({ title, name = '', save: saveDefault = false, edit }) {
  const am = topModal(); const meal = am && am._st ? am._st.meal : mealNow();
  const e = edit || {}, val = x => x === undefined || x === '' ? '' : esc(String(x));
  const m = await openModal({
    sheet: true, bp: [0, 0.92], init: 0.92, noHeader: true, props: { _meal: meal, _edit: edit },
    render: () => `<div class="sheet-pad"><div class="sh-title">${esc(title)}</div>
      <div class="formgrid" style="margin-top:12px"><label class="span2">Name<input class="field" id="nfName" value="${esc(edit ? e.name : name)}" placeholder="e.g. Mom's aloo matar"></label>
      <label class="span2">Serving<input class="field" id="nfServ" value="${esc(edit ? e.s : '1 serving')}"></label>
      <label>Calories<input class="field" id="nfK" type="number" inputmode="decimal" value="${val(e.k)}"></label><label>Protein (g)<input class="field" id="nfP" type="number" inputmode="decimal" value="${val(e.p)}"></label>
      <label>Carbs (g)<input class="field" id="nfC" type="number" inputmode="decimal" value="${val(e.c)}"></label><label>Fat (g)<input class="field" id="nfF" type="number" inputmode="decimal" value="${val(e.f)}"></label></div>
      ${edit ? `<div class="muted xs" style="margin-top:10px">Changes apply to future logs. Days you already logged keep their numbers.</div><ion-button class="big" expand="block" data-act="nfSaveEdit">Save changes</ion-button>`
      : `<ion-item lines="none" style="--background:transparent;--padding-start:0;margin-top:8px"><ion-toggle id="nfSave" ${saveDefault ? 'checked' : ''}>Save to My foods</ion-toggle></ion-item>
      <ion-button class="big" expand="block" data-act="nfLog">Add to ${meal}</ion-button>`}</div>`
  });
  if (edit) return;
  setTimeout(() => { const i = $(saveDefault ? '#nfK' : '#nfK', m); if (i && !name) $('#nfName', m).focus(); else if (i) i.focus(); }, 400);
}
ACT.quickAdd = () => foodForm({ title: 'Quick add calories' });
ACT.newFood = el => { if (el.dataset.name) noteMissing(el.dataset.name, true); foodForm({ title: 'New food', name: el.dataset.name || '', save: true }); };
/* foods you searched for and didn't find: kept only on this phone, so you can export the list to guide database additions */
const isMissing = q => S.missing.some(x => x.q === q.trim().toLowerCase());
function noteMissing(q, quiet) {
  q = q.trim().toLowerCase().slice(0, 80); if (q.length < 2) return;
  const x = S.missing.find(m => m.q === q);
  if (x) { x.n++; x.t = ymd(); } else S.missing.unshift({ q, n: 1, t: ymd() });
  S.missing = S.missing.slice(0, 200); save();
  if (!quiet) { haptic(); toast(`Noted “${q}” as missing`); refresh(); }
}
ACT.noteMissing = el => noteMissing(el.dataset.name);
ACT.nfSaveEdit = el => {
  const m = PM(el), v = id => $(id, m).value.trim();
  const o = { name: v('#nfName'), s: v('#nfServ') || '1 serving', k: +v('#nfK'), p: +v('#nfP') || 0, c: +v('#nfC') || 0, f: +v('#nfF') || 0 };
  if (!o.name) { toast('Enter a name', 'warning'); return; }
  if (!(o.k > 0)) { toast('Enter calories', 'warning'); return; }
  updateCustom(m._edit.id, o); haptic(); toast('Saved', 'success'); m.dismiss(); refresh();
};
/* custom foods: edit + delete keep S.custom and the in-memory FOODS index in step */
function updateCustom(id, o) {
  const c = S.custom.find(x => x.id === id); if (!c) return;
  Object.assign(c, o); save();
  if (!o.per) ['per', 'portions', 'du'].forEach(k => delete c[k]);
  const f = byId[id]; if (f) { if (!o.per) ['per', 'portions', 'du', 'u'].forEach(k => delete f[k]); Object.assign(f, o); if (f.per) Object.assign(f, withUnit(f, 0)); f.q = (f.name + ' ' + (f.al || '') + ' ' + f.src).toLowerCase(); delete f._w; delete f._n; }
}
ACT.editMine = el => { const c = S.custom.find(x => x.id === el.dataset.id); if (!c) return; closeSliding(el); if (c.rec) openRecipe(c); else foodForm({ title: 'Edit food', edit: c }); };
ACT.delMine = async el => {
  const id = el.dataset.id, i = S.custom.findIndex(x => x.id === id); if (i < 0) return; const c = S.custom[i];
  closeSliding(el);
  S.custom.splice(i, 1); const fi = FOODS.findIndex(x => x.id === id), f = byId[id]; if (fi >= 0) FOODS.splice(fi, 1); delete byId[id];
  save(); refresh();
  undoToast(`Deleted ${c.name}`, () => { if (S.custom.some(x => x.id === id)) return; S.custom.splice(i, 0, c); if (f) { FOODS.push(f); byId[id] = f; } });
};
ACT.dupMine = el => { const c = S.custom.find(x => x.id === el.dataset.id); if (!c) return; closeSliding(el); const n = { ...JSON.parse(JSON.stringify(c)), id: 'cu-' + uid(), name: c.name + ' (copy)' }; S.custom.push(n); addFood(mineFood(n)); save(); toast(`Made ${n.name}. Swipe it to edit.`); refresh(); };
const closeSliding = el => { const s = el.closest('ion-item-sliding'); if (s) s.close(); };
// the same Edit / Copy / Delete as the swipe on My foods, from the food's own sheet (no swipe needed)
ACT.mineOp = async el => { const id = el.dataset.id, op = el.dataset.op, m = PM(el); if (m) await m.dismiss(); const tgt = { dataset: { id }, closest: () => null }; if (op === 'Edit') ACT.editMine(tgt); else if (op === 'Copy') ACT.dupMine(tgt); else ACT.delMine(tgt); };

/* ---------- recipe builder: add ingredients, split into servings, save as one of My foods ---------- */
const rcLine = it => { const q = +it.qty || 0; return { k: it.k * q, p: it.p * q, c: it.c * q, f: it.f * q }; };
const rcSum = items => items.reduce((a, it) => { const x = rcLine(it); a.k += x.k; a.p += x.p; a.c += x.c; a.f += x.f; return a; }, { k: 0, p: 0, c: 0, f: 0 });
function rcSnap(f, u) { const fu = withUnit(f, u); return { fid: f.id, name: f.name, u, s: fu.s, k: fu.k, p: fu.p, c: fu.c, f: fu.f }; }
async function openRecipe(edit) {
  let rm = null;
  const draft = edit && edit.draftName; if (draft) edit = undefined;
  const st = edit ? { name: edit.name, n: edit.rec.n, serv: edit.rec.serv || edit.s, y: edit.rec.y || '', items: edit.rec.items.map(x => ({ ...x })), q: '' } : { name: draft ? draft.replace(/^./, c => c.toUpperCase()) : '', n: 4, serv: '1 katori (bowl)', y: '', items: [], q: '' };
  await openModal({
    title: edit ? 'Edit recipe' : 'New recipe', start: `<ion-button data-act="closeTop">Cancel</ion-button>`, end: `<ion-button strong="true" data-act="rcSave">Save</ion-button>`, props: { _rc: st, _edit: edit, _saved: false },
    onCreate: x => { rm = x; }, canDismiss: async () => { const m = rm; if (!m || m._saved || !(st.items.length || st.name.trim())) return true; if (edit && JSON.stringify(st.items) === JSON.stringify(edit.rec.items) && st.name === edit.name && +st.n === edit.rec.n && st.serv === (edit.rec.serv || edit.s) && +st.y === +(edit.rec.y || 0)) return true; return confirmBox('Discard this recipe?', 'Your ingredients and amounts will be lost.', 'Discard', true); },
    search: `<ion-toolbar><ion-searchbar data-inp="rcQ" placeholder="Add an ingredient (atta, toor dal, ghee…)" debounce="120" show-clear-button="always"></ion-searchbar></ion-toolbar>`,
    render: m => {
      if (st.q.trim()) {
        const r = search(st.q, 25, 'all', true).filter(f => !f.preset && !f.rec && !f.rest); // raw ingredients ranked first
        return `<ion-list inset="true" class="inset">${r.map(f => foodItem(f, 'rcAdd')).join('')}</ion-list>${r.length ? '' : '<div class="empty">No match. Try a simpler word (e.g. "dal", "onion", "oil").</div>'}`;
      }
      const t = rcSum(st.items), n = Math.max(1, +st.n || 1);
      return `<div class="formgrid" style="margin:14px 16px 0"><label class="span2">Dish name<input class="field" data-inp="rcName" value="${esc(st.name)}" placeholder="e.g. Mom's rajma"></label>
        <label>Makes (servings)<input class="field" data-inp="rcN" type="number" inputmode="numeric" min="1" value="${esc(String(st.n))}"></label>
        <label>One serving is<input class="field" data-inp="rcServ" value="${esc(st.serv)}"></label>
        <label class="span2">Cooked weight of the whole pot, grams (optional)<input class="field" data-inp="rcY" type="number" inputmode="decimal" min="0" value="${esc(String(st.y || ''))}" placeholder="weigh the food, not the pot"></label></div>
        <div class="muted xs" style="margin:4px 20px 0">With the cooked weight you can log this dish by grams or as a share of the pot, which is more exact than servings.</div>
        <div class="rc-tot">${rcTotHtml(t, n, +st.y)}</div>${rcMissing(st.items)}
        <div class="lbl" style="margin:14px 20px 6px">Ingredients (${st.items.length})</div>
        ${st.items.length ? `<ion-list inset="true" class="inset">${st.items.map((it, i) => {
          const f = byId[it.fid], x = rcLine(it);
          const unit = f && f.per ? `<select class="rc-u" data-chg="rcU" data-i="${i}">${f.portions.map(([d, g], j) => `<option value="${j}" ${it.u === j ? 'selected' : ''}>${esc(d)}</option>`).join('')}<option value="-1" ${it.u === -1 ? 'selected' : ''}>100 g</option><option value="g" ${it.u === 'g' ? 'selected' : ''}>grams</option></select>` : `<span class="rc-s">× ${esc(it.s)}</span>`;
          return `<ion-item lines="full"><div class="rc-row"><div class="rc-n">${esc(it.name)}</div><div class="rc-c"><input class="field rc-q" data-inp="rcQty" data-i="${i}" type="number" inputmode="decimal" value="${esc(String(it.qty))}">${unit}<span class="rc-k" data-k="${i}">${fmt(x.k)}</span><button class="xbtn" data-act="rcDel" data-i="${i}" aria-label="Remove">✕</button></div></div></ion-item>`;
        }).join('')}</ion-list>` : `<div class="empty">Search above for each ingredient in the whole pot (flour, dal, vegetables, oil or ghee, paneer…).<br>Then set how many servings it makes.</div>`}
        <div class="muted xs center" style="margin:4px 20px 24px">Tip: oil and ghee are most of the calories in many home dishes. Measure them for the whole pot.</div>`;
    }
  });
}
function rcTotHtml(t, n, y) { return `<div class="rc-big">${fmt(t.k / n)} <span>kcal per serving</span></div><div class="muted sm">${r0(t.p / n)}g protein · ${r0(t.c / n)}g carbs · ${r0(t.f / n)}g fat &nbsp;·&nbsp; whole pot ${fmt(t.k)} kcal${y > 0 ? ` · ${fmt(t.k / y * 100)} kcal per 100 g, ${fmt(y / n)} g per serving` : ''}</div>`; }
// an ingredient whose source has no value for a nutrient: say so, so a recipe total is never mistaken for a complete one
function rcMissing(items) { const ms = new Set(); items.forEach(it => { const f = byId[it.fid]; if (f) missingMacros(f).forEach(x => ms.add(x)); }); return ms.size ? `<div class="xs" style="color:#ffd60a;margin:6px 20px 0">Some ingredients have no ${[...ms].join(' or ')} value from their source, so those totals may be low.</div>` : ''; }
function rcRetotal(m) { const st = m._rc, b = $('.rc-tot', m); if (b) b.innerHTML = rcTotHtml(rcSum(st.items), Math.max(1, +st.n || 1), +st.y); st.items.forEach((it, i) => { const k = $(`[data-k="${i}"]`, m); if (k) k.textContent = fmt(rcLine(it).k); }); }
INP.rcQ = el => { const m = PM(el); m._rc.q = el.value || ''; m._render(); };
INP.rcName = el => { PM(el)._rc.name = el.value; };
INP.rcServ = el => { PM(el)._rc.serv = el.value; };
INP.rcY = el => { const m = PM(el); m._rc.y = el.value; rcRetotal(m); };
INP.rcN = el => { const m = PM(el); m._rc.n = el.value; rcRetotal(m); };
INP.rcQty = el => { const m = PM(el); m._rc.items[+el.dataset.i].qty = el.value; rcRetotal(m); };
CHG.rcU = el => { const m = PM(el), it = m._rc.items[+el.dataset.i], f = byId[it.fid]; if (!f) return; const u = el.value === 'g' ? 'g' : +el.value; const grams = unitOf(f, it.u)[1] * (+it.qty || 0); const qty = grams > 0 ? (u === 'g' ? Math.round(grams) : Math.max(0.25, Math.round(grams / unitOf(f, u)[1] * 4) / 4)) : (u === 'g' ? 100 : 1); Object.assign(it, rcSnap(f, u), { qty }); m._render(); }; // keeps the same amount: 2 cups → 240 g
ACT.rcAdd = el => {
  const m = PM(el), f = byId[el.dataset.id]; if (!f) return;
  m._rc.items.push({ ...rcSnap(f, f.per ? f.du : undefined), qty: 1 }); m._rc.q = '';
  const sb = $('ion-searchbar', m); if (sb) sb.value = ''; haptic(); m._render();
};
ACT.rcDel = el => { const m = PM(el); m._rc.items.splice(+el.dataset.i, 1); m._render(); };
ACT.rcSave = el => {
  const m = PM(el), st = m._rc, n = Math.max(1, Math.round(+st.n || 0));
  if (!st.name.trim()) { toast('Give the dish a name', 'warning'); return; }
  if (!st.items.length) { toast('Add at least one ingredient', 'warning'); return; }
  if (!(+st.n >= 1)) { toast('Enter how many servings it makes', 'warning'); return; }
  const t = rcSum(st.items), r1x = v => Math.round(v * 10) / 10;
  if (!(t.k > 0)) { toast('Enter the amount of each ingredient', 'warning'); return; }
  const y = +st.y > 0 ? Math.round(+st.y) : 0, serv = st.serv.trim() || '1 serving';
  const o = { name: st.name.trim(), s: serv, k: Math.round(t.k / n), p: r1x(t.p / n), c: r1x(t.c / n), f: r1x(t.f / n), rec: { n, serv, y: y || undefined, items: st.items.map(it => ({ ...it, qty: +it.qty || 0 })) } };
  if (y) { const g = v => Math.round(v * 10) / 10; Object.assign(o, { per: [t.k / y * 100, t.p / y * 100, t.c / y * 100, t.f / y * 100].map(v => Math.round(v * 100) / 100), portions: [[serv, g(y / n)], ['whole pot', y], ['½ of the pot', g(y / 2)], ['⅓ of the pot', g(y / 3)], ['¼ of the pot', g(y / 4)]], du: 0 }); }
  if (m._edit) { updateCustom(m._edit.id, o); toast('Recipe updated', 'success'); }
  else { const c = { id: 'cu-' + uid(), ...o, tags: '', al: '' }; S.custom.push(c); save(); addFood(mineFood(c)); toast(`Saved ${o.name}: ${o.k} kcal per serving`, 'success'); }
  haptic(); m._saved = true; m.dismiss(); refresh();
};
ACT.newRecipe = el => { if (el && el.dataset && el.dataset.name) noteMissing(el.dataset.name, true); openRecipe(el && el.dataset && el.dataset.name ? { draftName: el.dataset.name } : undefined); };

ACT.nfLog = el => {
  const m = PM(el), v = id => $(id, m).value.trim();
  const o = { name: v('#nfName') || 'Quick add', s: v('#nfServ') || '1 serving', k: +v('#nfK'), p: +v('#nfP') || 0, c: +v('#nfC') || 0, f: +v('#nfF') || 0 };
  if (!(o.k > 0)) { toast('Enter calories', 'warning'); return; }
  const f = $('#nfSave', m).checked ? newCustom(o) : { ...o, src: 'Quick add' };
  logFood(f, 1, m._meal); toast(`Added ${o.name}`, 'success'); m.dismiss(); refresh();
};

/* ---------- Eat Out ---------- */
function remainingToday() { const T = targets(), t = dayTotals(ymd()); return { k: T.kcal - t.k, p: T.protein - t.p, T }; }
// sizes meant for a group (30 nuggets, family meals, catering) are never suggested as one person's order
const SHARE = /\b([2-9]\d|\d{3,})\s*-?\s*(ct|count|pc|pcs|piece|pieces)\b|\b(family|party|catering|tray|gallon|bucket|sharing|shareable|serves [2-9]|feast|dozen|for [2-9]\b)/i;
const KIDS = /\bkids?'?\b|\bcub meal\b|\bmini sub\b|\bhappy meal\b|\bjunior\b/i;
const COMBO_STOP = new Set(['chicken', 'grilled', 'crispy', 'classic', 'spicy', 'with', 'and', 'regular', 'small', 'medium', 'large', 'original', 'style', 'sandwich', 'piece', 'pieces', 'half', 'whole', 'inch', 'protein', 'fresh', 'signature']);
const keyWords = f => f._kw || (f._kw = new Set(f.name.toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 4 && !COMBO_STOP.has(w))));
const COMBO_CACHE = new Map();
function combos(R, budget, pT, n = 5) {
  const key = `${R.id}|${budget}|${Math.round(pT)}|${n}|${S.recent.length}`; if (COMBO_CACHE.has(key)) return COMBO_CACHE.get(key);
  if (COMBO_CACHE.size > 300) COMBO_CACHE.clear();
  const out = combosCalc(R, budget, pT, n); COMBO_CACHE.set(key, out); return out;
}
function combosCalc(R, budget, pT, n) {
  const dens = f => f.p / Math.max(f.k, 1);
  const pool = R.foods.filter(f => !isPart(f) && !f.miss && !SHARE.test(f.name + ' ' + f.s) && !KIDS.test(f.name + ' ' + (f.rcat || '')) && (f.tags.includes('m') || f.tags.includes('s') || f.tags.includes('r')) && f.k <= budget);
  const mains = pool.filter(f => !f.tags.includes('s')).sort((a, b) => dens(b) - dens(a)).slice(0, 20), sides = pool.filter(f => f.tags.includes('s')).sort((a, b) => a.k - b.k).slice(0, 8); // the most protein-dense mains, the lightest sides
  const res = [], seen = new Set(), small = f => f.k <= 200 && /^1\b/.test(f.s) && /finger|taco|nugget|tender|strip|slider|wing|piece|egg|roti|idli/i.test(f.name);
  const consider = arr => {
    const k = arr.reduce((a, f) => a + f.k, 0); if (k > budget || k === 0) return;
    const key = arr.map(f => f.id).sort().join('|'); if (seen.has(key)) return; seen.add(key);
    const cnt = {}, base = {};
    for (const f of arr) { cnt[f.id] = (cnt[f.id] || 0) + 1; if (cnt[f.id] > (small(f) ? 3 : 1)) return; const b = f.name.split(/ \(|, /)[0]; if (cnt[f.id] === 1 && base[b]) return; base[b] = 1; }
    const p = arr.reduce((a, f) => a + f.p, 0), c = arr.reduce((a, f) => a + f.c, 0), fat = arr.reduce((a, f) => a + f.f, 0);
    res.push({ arr, k, p, c, f: fat, score: Math.min(p, pT) + 0.2 * Math.max(0, p - pT) + 0.008 * k - 0.05 * fat });
  };
  for (let i = 0; i < mains.length; i++) {
    consider([mains[i]]); sides.forEach(s => consider([mains[i], s]));
    for (let j = i; j < mains.length; j++) {
      if (Math.min(mains[i].k, mains[j].k) > 250) continue; // a second entrée only as a light add-on (a few nuggets, a taco), never two full meals
      if (i !== j && [...keyWords(mains[i])].some(w => keyWords(mains[j]).has(w))) continue; // not the same dish twice (two sirloins, two nugget counts, two salads)
      consider([mains[i], mains[j]]); sides.forEach(s => consider([mains[i], mains[j], s]));
      if (small(mains[i]) && small(mains[j])) for (let l = j; l < mains.length; l++) if (small(mains[l])) consider([mains[i], mains[j], mains[l]]);
    }
  }
  return res.sort((a, b) => b.score - a.score).slice(0, n);
}
const comboLabel = arr => { const m = new Map(); arr.forEach(f => m.set(f, (m.get(f) || 0) + 1)); return [...m].map(([f, c]) => (c > 1 ? c + '× ' : '') + f.name).join(' + '); };
const comboRow = (cb, R) => `<div class="combo"><div style="flex:1;min-width:0">${R ? `<div class="cr">${esc(R.name)}</div>` : ''}<div class="ct">${esc(comboLabel(cb.arr))}</div><div class="cm">${macroLine(cb)}</div></div><ion-button size="small" data-act="logCombo" data-ids="${cb.arr.map(f => f.id).join(',')}">Log</ion-button></div>`;
function eatBudget() { const rm = remainingToday(), h = new Date().getHours(), left = h < 11 ? 3 : h < 16 ? 2 : 1; /* split what's left over the main meals still ahead */ const def = rm.T.minor ? clamp(Math.round(rm.T.kcal / 3 / 50) * 50, 400, 1200) : clamp(Math.round((rm.k > 250 ? rm.k / left : 600) / 50) * 50, 300, 1500); return { rm, budget: U.budget || def, pT: Math.max(30, Math.min(rm.p, (U.budget || def) / rm.T.kcal * rm.T.protein * 1.2)) }; }
function budgetCard() {
  const { rm, budget } = eatBudget();
  return `<div class="card"><div class="muted sm">${rm.T.minor ? `Eaten today: <b style="color:#fff">${fmt(rm.T.kcal - rm.k)} kcal</b> · <b class="p-col">${r0(rm.T.protein - rm.p)}g protein</b>` : `Left today: <b style="color:#fff">${fmt(Math.max(0, rm.k))} kcal</b> · <b class="p-col">${r0(Math.max(0, rm.p))}g protein</b>`}</div>
  <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:10px"><span class="muted sm">${rm.T.minor ? 'Meal size to compare' : `Budget for this meal${U.budget ? '' : ' <span class="xs">(today\'s calories left ÷ meals left)</span>'}`}</span><span><span class="budget-v" id="bv">${budget}</span> <span class="muted">kcal</span></span></div>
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
      const fav = window.RESTAURANTS.filter(R => S.favRest.includes(R.id)), rec = recentRests().filter(R => !S.favRest.includes(R.id)), orders = S.meals.filter(m => m.rest);
      const best = (fav.length ? fav : window.RESTAURANTS).map(R => ({ R, cb: combos(R, budget, pT, 1)[0] })).filter(x => x.cb).sort((a, b) => b.cb.score - a.cb.score).slice(0, 8);
      const row = R => `<ion-item button data-act="openRest" data-id="${R.id}" data-name="${esc(R.name.toLowerCase())}"><ion-label><div class="it-t">${S.favRest.includes(R.id) ? ic('star', 'sm fill') + ' ' : ''}${esc(R.name)}</div><div class="it-s">${R.foods.filter(f => !isPart(f)).length} items${R.bsteps && R.bsteps.length ? ' · build your own' : ''}${R.off ? '' : ' · older list, no source'}</div></ion-label></ion-item>`;
      return `${budgetCard()}<ion-searchbar class="restq" data-inp="restQ" placeholder="Find a restaurant" debounce="80" show-clear-button="focus"></ion-searchbar>
      <div class="rest-list"><ion-list inset="true" class="inset">${window.RESTAURANTS.map(row).join('')}</ion-list></div>
      <div class="rest-home">${orders.length ? `<div class="sec-title">Saved orders</div><ion-list inset="true" class="inset">${orders.map(ml => `<ion-item button detail="false" data-act="logMeal" data-id="${ml.id}"><ion-label><div class="it-t">${ml.fav ? ic('star', 'sm fill') + ' ' : ''}${esc(ml.name)}</div><div class="it-s">${esc((window.RESTAURANTS.find(R => R.id === ml.rest) || {}).name || '')} · ${plural(ml.items.length, 'item')}</div></ion-label><div slot="end" class="it-r">${fmt(ml.items.reduce((a, e) => a + etot(e).k, 0))}</div></ion-item>`).join('')}</ion-list>` : ''}
      ${fav.length ? `<div class="sec-title">Favorites</div><ion-list inset="true" class="inset">${fav.map(row).join('')}</ion-list>` : ''}
      ${rec.length ? `<div class="sec-title">Recent</div><ion-list inset="true" class="inset">${rec.map(row).join('')}</ion-list>` : ''}
      <div class="sec-title">Best order ${fav.length ? 'at your favorites' : 'at each place'}</div><div class="card">${best.map(({ R, cb }) => comboRow(cb, R)).join('') || '<div class="muted">Nothing fits. Raise the budget.</div>'}</div>
      <div class="sec-title">All restaurants</div><ion-list inset="true" class="inset">${window.RESTAURANTS.map(row).join('')}</ion-list></div>
      <div class="muted xs center pad">Menus come from each chain's own US nutrition information, with the source and the date it was checked on each restaurant's page. Customizing an order changes the numbers.</div>`;
    }
  });
}
U.bld = {};
ACT.openRest = el => {
  const R = window.RESTAURANTS.find(r => r.id === el.dataset.id);
  push(el, makePage({
    title: R.name, back: true, large: false, cls: 'fp-eat',
    render: () => {
      const { budget, pT } = eatBudget();
      const cbs = combos(R, budget, pT, 6);
      const fav = S.favRest.includes(R.id), orders = S.meals.filter(m => m.rest === R.id);
      let h = `<div class="card"><div class="sh-row"><div style="flex:1;min-width:0">${restSource(R)}</div><button class="xbtn favbtn" data-act="restFav" data-id="${R.id}" aria-label="${fav ? 'Remove from favorite restaurants' : 'Add to favorite restaurants'}" aria-pressed="${fav}">${ic('star', fav ? 'fill' : '')}</button></div></div>
      ${budgetCard()}${restTip(R)}<div class="sec-title">Top orders for ${budget} kcal</div><div class="card">${cbs.length ? cbs.map(cb => comboRow(cb)).join('') : `<div class="muted">${R.bsteps && !combos(R, 3000, pT, 1).length ? 'This menu is built from parts: build your order below.' : 'Nothing fits. Raise the budget.'}</div>`}</div>`;
      if (orders.length) h += `<div class="sec-title">Your saved orders</div><ion-list inset="true" class="inset">${orders.map(ml => `<ion-item button detail="false" data-act="logMeal" data-id="${ml.id}"><ion-label><div class="it-t">${esc(ml.name)}</div><div class="it-s">${ml.items.map(e => esc(e.name)).join(', ')}</div></ion-label><div slot="end" class="it-r">${fmt(ml.items.reduce((a, e) => a + etot(e).k, 0))}</div></ion-item>`).join('')}</ion-list>`;
      if (R.bsteps && R.bsteps.length) h += builderHtml(R);
      const menu = R.foods.filter(f => !isPart(f)).sort((a, b) => b.p / Math.max(b.k, 1) - a.p / Math.max(a.k, 1));
      h += `<div class="sec-title">Menu <span class="muted sm" style="font-weight:400">${menu.length} items, most protein per calorie first</span></div><ion-list inset="true" class="inset">${menu.map(f => foodItem(f, 'pickFood', f.rcat || f.src)).join('')}</ion-list>`;
      return h;
    }
  }));
};
ACT.logCombo = el => { const meal = mealNow(); el.dataset.ids.split(',').forEach(id => logFood(byId[id], 1, meal, 0, ymd())); toast('Logged to today', 'success'); refresh(); };
/* restaurants you starred, and the ones you logged from in the last 30 days (newest first) */
function recentRests() {
  const last = {}, from = addDays(ymd(), -30);
  for (const d in S.logs) if (d >= from) for (const e of S.logs[d]) { const R = window.RESTAURANTS.find(x => x.name === e.src); if (R && (!last[R.id] || last[R.id] < d)) last[R.id] = d; }
  return Object.keys(last).sort((a, b) => last[b].localeCompare(last[a])).slice(0, 5).map(id => window.RESTAURANTS.find(R => R.id === id));
}
function restSource(R) {
  if (!R.off) return `<div class="b">${esc(R.name)}</div><div class="muted xs">${R.id === 'indian' ? 'Typical values for a dish at an Indian restaurant; kitchens vary a lot.' : "An older hand-copied list with no per-item source. Check the chain's own nutrition page when it matters."}</div>`;
  const s = R.off.src, old = daysBetween(s.checked, ymd()) > 365;
  return `<div class="b">${esc(R.name)}</div><div class="muted xs">From ${esc(R.name)}'s official US nutrition information${s.published ? ` (${esc(s.published)})` : ''}, checked ${esc(fmtDate(s.checked, { month: 'short', day: 'numeric', year: 'numeric' }))}. <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">Source</a></div>${old ? '<div class="xs" style="color:#ffd60a">Checked over a year ago. Menus change, so check the source for anything new.</div>' : ''}${R.off.notes ? `<div class="muted xs">${esc(R.off.notes)}</div>` : ''}`;
}
function restTip(R) {
  if (!R.off) return R.tip ? `<div class="card tip">${ic('bolt', 'sm')} ${esc(R.tip)}</div>` : '';
  const m = R.foods.filter(f => !isPart(f) && !f.miss && f.tags.includes('m') && f.k >= 250).sort((a, b) => b.p / b.k - a.p / a.k)[0];
  return m ? `<div class="card tip">${ic('bolt', 'sm')} Most protein per calorie among full meals here: ${esc(m.name)} (${fmt(m.k)} kcal, ${r0(m.p)} g protein).</div>` : '';
}
ACT.restFav = el => { const id = el.dataset.id; S.favRest = S.favRest.includes(id) ? S.favRest.filter(x => x !== id) : [id, ...S.favRest]; save(); haptic(); refresh(); };
INP.restQ = el => {
  const q = (el.value || '').trim().toLowerCase(), pg = el.closest('.pg') || document, list = $('.rest-list', pg), home = $('.rest-home', pg);
  if (list) list.style.display = q ? 'block' : 'none'; if (home) home.style.display = q ? 'none' : '';
  if (list) $$('ion-item', list).forEach(it => { it.style.display = !q || it.dataset.name.includes(q) || it.dataset.name.replace(/[^a-z0-9]/g, '').includes(q.replace(/[^a-z0-9]/g, '')) ? '' : 'none'; });
};
/* the general meal builder: each step is "choose one" or "choose any" (with an optional limit); a component the chain sells as a double can be doubled */
function bTot(R) { const b = U.bld[R.id] || {}; const t = { k: 0, p: 0, c: 0, f: 0, miss: false, mp: false, mc: false, mf: false, parts: [] }; R.bsteps.forEach(st => st.items.forEach(([f]) => { const n = b[f.id] || 0; if (!n) return; t.k += f.k * n; t.p += f.p * n; t.c += f.c * n; t.f += f.f * n; if (f.miss) { t.miss = true; if (f.miss[1] == null) t.mp = true; if (f.miss[2] == null) t.mc = true; if (f.miss[3] == null) t.mf = true; } t.parts.push((n > 1 ? n + '× ' : '') + f.name); })); return t; }
function builderHtml(R) {
  const b = U.bld[R.id] || (U.bld[R.id] = {}), t = bTot(R);
  return `<div class="bwrap"><div class="sec-title">${esc(R.off.builder.name)}</div>${R.bsteps.map((st, si) => {
    const rule = st.pick === 'one' ? 'choose one' : st.max ? `up to ${st.max}` : 'choose any';
    return `<div class="bstep-h">${esc(st.name)} <span class="muted xs">${rule}</span></div><ion-list inset="true" class="inset">${st.items.map(([f, dbl]) => { const n = b[f.id] || 0;
      return `<ion-item class="${n ? 'bon' : ''}"><ion-label><div class="it-t">${esc(f.name)}</div><div class="it-s">${esc(f.s)} · ${fmt(f.k)} kcal · ${f.miss && f.miss[1] == null ? '?' : r0(f.p) + 'g'} P${dbl ? ' · can double' : ''}</div></ion-label><div slot="end" class="bctl">${n ? `<button class="bbtn" data-act="bpick" data-r="${R.id}" data-s="${si}" data-id="${esc(f.id)}" data-n="-1" aria-label="Less ${esc(f.name)}">−</button><b>${n > 1 ? n + '×' : ic('check', 'sm')}</b>` : ''}${n < (dbl ? 2 : 1) ? `<button class="bbtn" data-act="bpick" data-r="${R.id}" data-s="${si}" data-id="${esc(f.id)}" data-n="1" aria-label="${n ? 'Double' : 'Add'} ${esc(f.name)}">+</button>` : ''}</div></ion-item>`; }).join('')}</ion-list>`;
  }).join('')}<div class="card bsum${t.parts.length ? ' stick' : ''}"><div class="b">Your order</div><div class="muted xs">${t.parts.length ? esc(t.parts.join(', ')) : 'Nothing picked yet'}</div><div class="cm sm" style="margin-top:6px">${macroLine(t)}</div>${t.miss ? '<div class="xs" style="color:#ffd60a">Some picks have no published protein, carbs or fat; those count as 0.</div>' : ''}
  <div class="grid2" style="margin-top:10px"><ion-button data-act="bLog" data-r="${R.id}" ${t.k ? '' : 'disabled'}>Log</ion-button><ion-button fill="outline" data-act="bSave" data-r="${R.id}" ${t.k ? '' : 'disabled'}>Save order</ion-button></div>${t.parts.length ? `<ion-button fill="clear" size="small" expand="block" data-act="bClear" data-r="${R.id}">Clear</ion-button>` : ''}</div></div>`;
}
ACT.bpick = el => {
  const R = window.RESTAURANTS.find(r => r.id === el.dataset.r), st = R.bsteps[+el.dataset.s], b = U.bld[R.id], id = el.dataset.id, d = +el.dataset.n, n = b[id] || 0;
  const it = st.items.find(([f]) => f.id === id), max = it && it[1] ? 2 : 1;
  if (d > 0 && !n) {
    if (st.pick === 'one') st.items.forEach(([f]) => { delete b[f.id]; });
    else if (st.max && st.items.filter(([f]) => b[f.id]).length >= st.max) { toast(`Up to ${st.max} for ${st.name}`, 'warning'); return; }
  }
  const v = clamp(n + d, 0, max); if (v) b[id] = v; else delete b[id]; haptic(); refresh();
};
ACT.bClear = el => { U.bld[el.dataset.r] = {}; refresh(); };
const bFood = R => { const t = bTot(R); return { name: `${R.name}: ${t.parts.slice(0, 3).join(', ')}${t.parts.length > 3 ? '…' : ''}`, s: t.parts.join(', '), src: R.name, tags: '', k: t.k, p: t.p, c: t.c, f: t.f, ...(t.miss ? { miss: [t.k, t.mp ? null : t.p, t.mc ? null : t.c, t.mf ? null : t.f] } : {}) }; };
ACT.bLog = el => { const R = window.RESTAURANTS.find(r => r.id === el.dataset.r); portionSheet(bFood(R), { date: ymd(), onDone: () => { U.bld[R.id] = {}; refresh(); } }); };
ACT.bSave = async el => {
  const R = window.RESTAURANTS.find(r => r.id === el.dataset.r), f = bFood(R), name = await promptBox('Save this order', { value: f.name.slice(0, 60), message: 'It shows on this restaurant and in Add Food › My meals.' });
  if (!name) return;
  S.meals.unshift({ id: uid(), name: name.trim().slice(0, 80), rest: R.id, items: [{ fid: null, name: f.name, s: f.s, src: f.src, k: r1(f.k), p: r1(f.p), c: r1(f.c), f: r1(f.f), qty: 1, oil: 0, tags: '' }] });
  save(); toast('Order saved'); refresh();
};

/* ---------- Progress (weight + nutrition) ---------- */
U.wRange = '3M';
function weeklyRows(n = 8) {
  const rows = [], today = ymd(); let ws = weekStart(today);
  for (let i = 0; i < n; i++) {
    const we = addDays(ws, 6), days = []; for (let j = 0; j < 7; j++) { const d = addDays(ws, j); if (d <= today) days.push(d); }
    const lg = days.map(d => dayTotals(d)).filter(t => t.n > 0), wts = S.weights.filter(w => w.d >= ws && w.d <= we).map(w => w.lb);
    rows.push({ ws, we, cur: i === 0, n: lg.length, k: lg.length ? lg.reduce((a, t) => a + t.k, 0) / lg.length : 0, p: lg.length ? lg.reduce((a, t) => a + t.p, 0) / lg.length : 0, wt: wts.length ? wts.reduce((a, b) => a + b, 0) / wts.length : null });
    ws = addDays(ws, -7);
  }
  return rows;
}
function weeklyHtml(T) {
  const rows = weeklyRows(8), shown = rows.filter((r, i) => r.n || r.wt != null || i === 0);
  if (!shown.some(r => r.n)) return '';
  const maxK = Math.max(T.kcal * 1.25, ...rows.map(r => r.k));
  const cur = rows[0], prev = rows.slice(1).find(r => r.n);
  const lbl = r => `${fmtDate(r.ws, { month: 'short', day: 'numeric' })}`;
  return `<div class="sec-title">Weekly averages</div>
  <div class="card"><div class="grid2b"><div><div class="muted xs">This week · kcal/day</div><div class="kpi ${T.minor ? '' : cur.n && Math.abs(cur.k - T.kcal) <= T.kcal * 0.08 ? 'up' : cur.k > T.kcal ? 'down' : ''}">${cur.n ? fmt(cur.k) : '–'}</div><div class="muted xs">${T.minor ? 'reference' : 'target'} ${fmt(T.kcal)}${prev ? ` · last wk ${fmt(prev.k)}` : ''}</div></div>
    <div><div class="muted xs">This week · protein/day</div><div class="kpi ${cur.n && cur.p >= T.protein * 0.9 ? 'up' : ''}">${cur.n ? r0(cur.p) + 'g' : '–'}</div><div class="muted xs">target ${T.protein}g${prev ? ` · last wk ${r0(prev.p)}g` : ''}</div></div></div>
  <div class="wkbars">${[...rows].reverse().map(r => `<div class="wkb ${r.cur ? 'cur' : ''}"><div class="col"><i style="height:${r.n ? Math.max(3, r.k / maxK * 100) : 0}%" class="${r.k > T.kcal * 1.08 && !T.minor ? 'hi' : ''}"></i><b style="bottom:${T.kcal / maxK * 100}%"></b></div><span>${parseD(r.ws).getMonth() + 1}/${parseD(r.ws).getDate()}</span></div>`).join('')}</div>
  <table class="tbl" style="margin-top:10px"><tr><th>Week of</th><th class="r">kcal/day</th><th class="r">protein</th><th class="r">days</th><th class="r">avg wt</th></tr>
  ${shown.map((r, i) => { const nx = shown[i + 1], dw = r.wt != null && nx && nx.wt != null ? r.wt - nx.wt : null; return `<tr><td>${lbl(r)}${r.cur ? ' <span class="muted xs">now</span>' : ''}</td><td class="r ${!r.n ? 'muted' : T.minor ? '' : Math.abs(r.k - T.kcal) <= T.kcal * 0.08 ? 'up' : r.k > T.kcal ? 'down' : ''}">${r.n ? fmt(r.k) : '–'}</td><td class="r ${r.n && r.p >= T.protein * 0.9 ? 'up' : ''}">${r.n ? r0(r.p) + 'g' : '–'}</td><td class="r">${r.n}/7</td><td class="r">${r.wt != null ? r1(r.wt) : '–'}${dw != null ? `<div class="xs ${T.minor ? 'muted' : dw <= 0 ? 'up' : 'down'}">${dw > 0 ? '+' : ''}${dw.toFixed(1)}</div>` : ''}</td></tr>`; }).join('')}</table>
  <div class="muted xs" style="margin-top:8px">Averages count only the days you logged food. ${T.minor ? 'Green protein is at least 90% of the reference.' : 'Green calories are within 8% of target; green protein is at least 90% of target.'}</div></div>`;
}
function progressPage() {
  return makePage({
    title: 'Progress', end: `<ion-button data-act="logWeight" aria-label="Log weight">${ic('add', 'lg')}</ion-button>`,
    render: () => {
      const T = targets(); if (!T) return '';
      const p = S.profile, w = sortedWeights(), cw = curWeight(), tr = trendSeries();
      const trendNow = tr.length ? tr[tr.length - 1].y : cw;
      const startLb = p.startLb || p.lb, lost = startLb - trendNow;
      const rangeDays = { '1M': 30, '3M': 91, '6M': 182, 'All': 9999 }[U.wRange];
      const x0 = U.wRange === 'All' ? (w[0] ? w[0].d : ymd()) : [addDays(ymd(), -rangeDays), w[0] ? w[0].d : ymd(), addDays(ymd(), -14)].sort()[1];
      const goal = hasGoal(p), x1 = goal && U.wRange === 'All' && p.goalDate > ymd() ? p.goalDate : ymd();
      const plan = (X, Y, a, b) => { if (!goal) return '';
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
      const needRate = goal ? -(Math.max(0, trendNow - p.goalLb)) / (Math.max(14, daysBetween(ymd(), p.goalDate)) / 7) : 0;
      let proj = '–';
      if (!goal) proj = '–';
      else if (rate && rate < -0.05 && trendNow > p.goalLb) proj = fmtDate(addDays(ymd(), Math.round((trendNow - p.goalLb) / -rate * 7)), { month: 'short', day: 'numeric' });
      else if (trendNow <= p.goalLb) proj = 'Reached!';
      // nutrition, last 14 days
      const days = []; for (let i = 13; i >= 0; i--) { const d = addDays(ymd(), -i); days.push({ d, t: dayTotals(d) }); }
      const maxK = Math.max(T.kcal * 1.3, ...days.map(x => x.t.k));
      const logged = d => d.t.n > 0;
      const l7 = days.slice(-8, -1).filter(logged), l7avg = l7.length ? l7.reduce((a, x) => a + x.t.k, 0) / l7.length : 0;
      const pHit = l7.filter(x => x.t.p >= T.protein * 0.9).length;
      const daysLogged = days.filter(logged).length;
      return `<div class="card"><div class="chart-head"><div><div class="muted sm">Trend weight</div><div class="big">${r1(trendNow)} <span class="muted" style="font-size:17px;font-weight:500">lb</span></div><div class="sm ${goal ? (lost >= 0 ? 'up' : 'down') : 'muted'}">${Math.abs(lost) < 0.05 ? 'no change' : `${lost >= 0 ? '−' : '+'}${r1(Math.abs(lost))} lb`} since start</div></div>${goal ? `<div style="text-align:right"><div class="muted sm">Goal</div><div class="kpi">${p.goalLb}</div><div class="muted xs">by ${fmtDate(p.goalDate, { month: 'short', day: 'numeric' })}</div></div>` : ''}</div>
        ${chart}<div class="legend"><span><i style="background:#30d158"></i>trend</span><span><i style="background:#636366;height:6px;width:6px;border-radius:50%"></i>weigh-ins</span>${goal ? '<span><i style="background:#ffd60a"></i>plan</span>' : ''}</div>
        <div class="chips" style="padding:10px 0 0;justify-content:center">${['1M', '3M', '6M', 'All'].map(r => `<button class="chip ${U.wRange === r ? 'on' : ''}" data-act="wRange" data-v="${r}">${r}</button>`).join('')}</div></div>
      ${T.minor ? '' : `<div class="card">${goal ? `<div class="grid4" style="margin-bottom:12px"><div class="stat"><div class="v">${rate != null ? (rate > 0 ? '+' : '') + r1(rate) : '–'}</div><div class="l">lb/wk now</div></div><div class="stat"><div class="v">${r1(needRate)}</div><div class="l">lb/wk needed</div></div><div class="stat"><div class="v">${r1(Math.max(0, trendNow - p.goalLb))}</div><div class="l">lb to go</div></div><div class="stat"><div class="v" style="font-size:16px">${proj}</div><div class="l">projected</div></div></div>` : ''}
        <p class="muted sm" style="margin:0">Burn (TDEE) <b style="color:#fff">${fmt(T.tdee)}</b> kcal/day. ${ad ? `${r0(ad.wt * 100)}% of that comes from your own data (${ad.days} logged days), and the rest from the formula.` : 'This is a formula estimate. After about 2 weeks of daily weigh-ins and logging, FitPlate learns your real burn and adjusts your target.'}</p></div>`}
      <div class="sec-title">Calories, last 14 days</div>
      <div class="card"><div class="bars">${days.map((x, i) => { const v = x.t.k, pct = v / maxK * 100, cls = !logged(x) ? '' : v > T.kcal * 1.1 && !T.minor ? 'hi' : 'ok'; return `<div class="bar ${cls} ${i === 13 ? 'today' : ''}" style="height:${Math.max(1.5, pct)}%"></div>`; }).join('')}<div class="tline" style="bottom:${T.kcal / maxK * 100}%"></div></div>
        <div class="bar-lbls">${days.map((x, i) => `<span>${i % 2 === 1 ? parseD(x.d).toLocaleDateString(undefined, { weekday: 'narrow' }) : ''}</span>`).join('')}</div>
        <div class="grid4" style="margin-top:12px"><div class="stat"><div class="v">${l7avg ? fmt(l7avg) : '–'}</div><div class="l">7-day avg</div></div><div class="stat"><div class="v">${fmt(T.kcal)}</div><div class="l">${T.minor ? 'reference' : 'target'}</div></div><div class="stat"><div class="v">${pHit}/${l7.length || 7}</div><div class="l">protein hit</div></div><div class="stat"><div class="v">${daysLogged}/14</div><div class="l">days logged</div></div></div></div>
      ${weeklyHtml(T)}
      <div class="sec-title">Weigh-ins</div>
      ${w.length ? `<ion-list inset="true" class="inset">${w.slice(-(U.wAll ? w.length : 10) - 1).reverse().slice(0, U.wAll ? w.length : 10).map((x, i) => { const prev = w[w.length - 2 - i]; const d = prev ? x.lb - prev.lb : 0; return `<ion-item-sliding><ion-item><ion-label><div class="it-t">${r1(x.lb)} lb</div><div class="it-s">${fmtDate(x.d)}</div></ion-label><div slot="end" class="sm ${T.minor ? 'muted' : d > 0 ? 'down' : d < 0 ? 'up' : 'muted'}">${prev ? (d > 0 ? '+' : '') + r1(d) : ''}</div></ion-item><ion-item-options side="end"><ion-item-option color="danger" data-act="delW" data-d="${x.d}">${ic('trash')}</ion-item-option></ion-item-options></ion-item-sliding>`; }).join('')}</ion-list>${w.length > 10 ? `<div class="center"><ion-button fill="clear" size="small" data-act="wAll">${U.wAll ? 'Show fewer' : `Show all ${w.length}`}</ion-button></div>` : ''}` : ''}
      <div class="muted xs center pad">${T.minor ? 'Weighing in is optional. If you do, the same time of day (morning, before eating) keeps it consistent.' : 'Weigh in every morning after the bathroom, before eating. The trend line evens out water swings.'}</div>`;
    }
  });
}
ACT.wRange = el => { U.wRange = el.dataset.v; refresh(); };
ACT.wAll = () => { U.wAll = !U.wAll; refresh(); };
ACT.delW = el => { const old = S.weights.find(x => x.d === el.dataset.d); S.weights = S.weights.filter(x => x.d !== el.dataset.d); save(); refresh(); if (old) undoToast(`Removed ${r1(old.lb)} lb on ${fmtDate(old.d, { month: 'short', day: 'numeric' })}`, () => { if (!S.weights.some(x => x.d === old.d)) S.weights.push(old); }); };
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
/* entries logged by grams before v3.0.0 kept 1 decimal per gram (0.9 kcal for 0.93), so 300 g lost its carbs and fat.
   Where the stored number is exactly that rounding of the food's current values, put back the full value; anything else is left as logged. */
(function repairGramEntries() {
  let n = 0;
  for (const es of Object.values(S.logs)) for (const e of es) {
    const f = e.u === 'g' && byId[e.fid]; if (!f || !f.per) continue;
    const per = f.per.map(v => v / 100), keys = ['k', 'p', 'c', 'f'];
    if (keys.every((k, i) => Math.abs(e[k] - r1(per[i])) < 1e-9) && keys.some((k, i) => Math.abs(e[k] - per[i]) > 1e-6)) { keys.forEach((k, i) => { e[k] = rU(per[i], 'g'); }); e.g = 1; n++; }
  }
  if (n) save();
})();
