'use strict';
/* FitPlate logic tests. Run: node tests/run.js   (no dependencies; loads the app's own scripts into a Node VM) */
const load = require('./harness');
const ALL = ['data.js', 'foods-usda.js', 'exercises.js', 'core.js', 'food.js', 'lifts.js', 'gym.js', 'main.js'];
let pass = 0, fail = 0; const failures = [];
const ok = (cond, name, info) => { if (cond) pass++; else { fail++; failures.push(name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); } };
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const shift = (d, n) => new Date(new Date(d + 'T12:00:00').getTime() + n * 864e5).toISOString().slice(0, 10);
const prof = o => ({ sex: 'm', age: 30, ft: 5, inch: 10, lb: 180, startLb: 180, startDate: shift(today(), -30), act: 1.55, goalLb: 0, goalDate: '', ...o });

(async () => {
  /* ---------- age-appropriate targets ---------- */
  {
    const fp = load({ state: { v: 2, profile: prof({ age: 15, goalLb: 140, goalDate: shift(today(), 60) }), weights: [] } });
    const T = fp.targets();
    ok(T.minor === true, 'age 15 is treated as a minor');
    ok(T.kcal === 2600, 'age 15 male moderately active uses DGA Table A2-2 (2,600)', T.kcal);
    ok(T.deficit === 0 && T.perWeek === 0 && T.toLose === 0, 'no deficit, pace or weight-loss target under 18', T);
    ok(T.protein === 52, 'protein = RDA for a 14-18 male (52 g)', T.protein);
    ok(!fp.hasGoal(), 'a goal saved on a minor profile is ignored');
    ok(T.fat * 9 / T.kcal > 0.25 && T.fat * 9 / T.kcal < 0.35, 'fat within the 25-35% AMDR', T.fat);
  }
  {
    const fp = load({ state: { v: 2, profile: prof({ age: 12, sex: 'f', act: 1.2 }) } });
    const T = fp.targets(); ok(T.minor && T.kcal === 1600 && T.protein === 34, 'age 12 female sedentary: 1,600 kcal, 34 g protein', [T.kcal, T.protein]);
  }
  {
    const fp = load({ state: { v: 2, profile: prof({ age: 17, ageOn: shift(today(), -400) }) } });
    ok(fp.ageNow() === 18 && !fp.isMinor(), 'a 17-year-old profile entered 400 days ago counts as 18', fp.ageNow());
    const fp2 = load({ state: { v: 2, profile: prof({ age: 17, ageOn: shift(today(), -300) }) } });
    ok(fp2.isMinor(), 'a 17-year-old profile entered 300 days ago is still a minor');
  }
  {
    const fp = load({ state: { v: 2, profile: prof({ age: 30, okcal: 2100, sex: 'f' }) } });
    ok(fp.targets().kcal === 2100, 'adult manual calorie override still works');
    const fp2 = load({ state: { v: 2, profile: prof({ age: 16, okcal: 2900 }) } });
    ok(fp2.targets().kcal === 2900 && fp2.targets().deficit === 0, 'minor can enter numbers from a doctor/dietitian (override)');
  }
  {
    const fp = load({ state: { v: 2, profile: prof({ age: 30, goalLb: 0, goalDate: '' }) } });
    const T = fp.targets();
    ok(T.deficit === 0 && Number.isFinite(T.kcal) && Number.isFinite(T.protein), 'adult with no goal: maintenance, no NaN', T);
    const fp2 = load({ state: { v: 2, profile: prof({ age: 30, goalLb: 170, goalDate: shift(today(), 70) }) } });
    const T2 = fp2.targets(); ok(T2.deficit > 0 && T2.kcal >= 1500 && T2.perWeek > 0, 'adult with a goal keeps the existing deficit logic', T2);
    // older profiles have no ageOn: age counts from startDate
    const fp3 = load({ state: { v: 2, profile: prof({ age: 25, startDate: shift(today(), -800) }) } });
    ok(fp3.ageNow() === 27, 'ageNow falls back to startDate for old profiles', fp3.ageNow());
  }

  {
    // a goal saved on a teen profile before v2.6 is cleared, so it can't return on the 18th birthday
    const fp = load({ state: { v: 2, profile: prof({ age: 17, ageOn: undefined, startDate: shift(today(), -200), goalLb: 150, goalDate: shift(today(), 200) }) } });
    ok(!fp.S.profile.goalLb && !fp.S.profile.goalDate && !JSON.parse(fp.store.get('fitplate.v1')).profile.goalLb, 'old teen goal cleared and saved');
    const fp2 = load({ state: { v: 2, profile: prof({ age: 15, okcal: 800 }) } });
    ok(fp2.targets().kcal === 2200 && fp2.targets().floored, 'teen override below the sedentary reference is floored (2,200 for age 15 male)', fp2.targets().kcal);
  }

  /* ---------- unreadable saved data is never overwritten ---------- */
  {
    const fp = load({ state: '{"v":2,"logs":{"2026-01-01":[{"name":"x"' });
    const keys = [...fp.store.keys()];
    ok(keys.some(k => k.startsWith('fitplate.v1.unreadable-')), 'corrupt saved data is copied aside before anything else', keys);
    ok(fp.store.get('fitplate.v1').startsWith('{"v":2,"logs"'), 'corrupt original left in place');
  }

  /* ---------- backups ---------- */
  {
    const state = { v: 2, profile: prof({}), logs: { '2026-12-01': [{ id: 'a', name: 'Dal', k: 150, p: 9, c: 20, f: 4, qty: 1, meal: 'Lunch' }], '2026-12-02': [{ id: 'b', name: 'Rice', k: 200, p: 4, c: 44, f: 0.4, qty: 1.5, meal: 'Lunch' }] }, workouts: [{ id: 'w1', date: '2026-12-02', name: 'Push', ex: [{ eid: 'bench-press-barbell', sets: [{ w: 135, r: 8, done: true, kind: 'n' }] }] }], weights: [{ d: '2026-12-01', lb: 180 }], custom: [{ id: 'cu-1', name: 'Mom dal', k: 210, p: 11, c: 25, f: 7, s: '1 katori' }] };
    const fp = load({ state, files: ALL });
    const c = fp.ctx;
    ok(typeof c.validateBackup === 'function', 'validateBackup exists');
    const good = c.validateBackup(JSON.parse(JSON.stringify(state)));
    ok(good.errors.length === 0, 'a valid backup passes', good.errors);
    ok(c.validateBackup({ logs: { '2026-12-01': [{ name: 'x', k: '200', p: '10' }] } }).errors.length === 0, 'numeric text from older data is accepted');
    ok(good.counts.days === 2 && good.counts.entries === 2 && good.counts.workouts === 1 && good.counts.custom === 1, 'preview counts are right', good.counts);
    const bad = [
      ['not an object', [1, 2]],
      ['no data at all', { hello: 1 }],
      ['logs as an array', { logs: [] }],
      ['bad log date', { logs: { 'Dec 1': [] } }],
      ['workouts not an array', { logs: {}, workouts: {} }],
      ['workout without exercises', { workouts: [{ id: 'w', date: '2026-01-01' }] }],
      ['newer data version', { v: 9, logs: {} }],
      ['profile without age', { logs: {}, profile: { sex: 'm' } }]
    ];
    bad.forEach(([n, j]) => ok(c.validateBackup(j).errors.length > 0, 'rejects backup: ' + n));
    // single bad records are repaired or set aside, with a warning, instead of blocking the restore
    const rp = c.validateBackup({ logs: { '2026-12-01': [{ name: 'neg', k: 100, p: -5 }, { name: 'words', k: 'lots' }, { name: 'ok', k: 50 }] }, weights: [{ d: 'x', lb: 180 }, { d: '2026-12-01', lb: 180 }] });
    ok(rp.errors.length === 0 && rp.data.logs['2026-12-01'].length === 2 && rp.data.logs['2026-12-01'][0].p === 0 && rp.data.weights.length === 1, 'bad numbers repaired, damaged records left out', rp);
    ok(rp.warnings.some(w => /set to 0/.test(w)) && rp.warnings.some(w => /left out/.test(w)), 'repairs are listed in the preview', rp.warnings);

    // export then import round trip, with checksum
    c.confirmBox = async () => true; c.noticeBox = async () => {}; c.toast = () => {};
    const data = JSON.parse(JSON.stringify(fp.S)); delete data._meta;
    const body = JSON.stringify(data), sha = await c.sha256(body);
    ok(sha.length === 64, 'sha256 works');
    const file = JSON.stringify({ ...data, _meta: { app: 'FitPlate', format: 1, appVersion: '2.6.0', created: new Date().toISOString(), sha256: sha } }, null, 1);
    const before = fp.store.get('fitplate.v1');
    // tampered file is refused and nothing changes
    const tampered = file.replace('"Dal"', '"Dal!"');
    ok(await c.importBackupText(tampered) === false && fp.store.get('fitplate.v1') === before, 'checksum mismatch: refused, data unchanged');
    ok(await c.importBackupText('{"logs": {"Dec 1": []}}') === false && fp.store.get('fitplate.v1') === before, 'invalid backup: refused, data unchanged');
    ok(await c.importBackupText('not json') === false && fp.store.get('fitplate.v1') === before, 'non-JSON: refused, data unchanged');
    // a valid but different backup replaces data and keeps a recovery copy
    const other = JSON.parse(file); other.logs['2026-12-03'] = [{ id: 'c', name: 'Egg', k: 78, p: 6, c: 0.6, f: 5, qty: 2 }]; delete other._meta;
    ok(await c.importBackupText(JSON.stringify(other)) === true, 'valid older-style backup (no checksum) imports');
    const now = JSON.parse(fp.store.get('fitplate.v1'));
    ok(now.logs['2026-12-03'] && now.logs['2026-12-03'][0].name === 'Egg', 'imported data is in place');
    ok(fp.store.get('fitplate.v1.preimport') === before && fp.store.has('fitplate.v1.preimport.at'), 'recovery copy of the previous data was kept (raw, not re-encoded)');
    // undo import
    await fp.ACT.undoImport();
    ok(fp.store.get('fitplate.v1') === before && !fp.store.has('fitplate.v1.preimport') && !fp.store.has('fitplate.v1.preimport.at'), 'Undo last import restores the previous data exactly');
    // recovery copies expire after 14 days
    fp.store.set('fitplate.v1.preimport', before); fp.store.set('fitplate.v1.preimport.at', new Date(Date.now() - 15 * 864e5).toISOString());
    c.pruneRecovery(); ok(!fp.store.has('fitplate.v1.preimport'), 'a recovery copy older than 14 days is removed');
    // erase removes recovery and unreadable copies too
    fp.store.set('fitplate.v1.preimport', before); fp.store.set('fitplate.v1.preimport.at', new Date().toISOString()); fp.store.set('fitplate.v1.unreadable-1', 'x'); fp.store.set('other.app', 'keep');
    await fp.ACT.eraseAll(); ok(![...fp.store.keys()].some(k => k.startsWith('fitplate.v1')) && fp.store.has('other.app'), 'Erase removes every FitPlate key, including recovery copies, and nothing else', [...fp.store.keys()]);
    fp.store.set('fitplate.v1', before);
    // signed file round trip
    ok(await c.importBackupText(file) === true, 'checksummed export imports');
  }

  /* ---------- search: accuracy (useful result in top 3) and speed ---------- */
  {
    const fp = load();
    const cases = [
      ['paneer', /^paneer/i], ['panner', /paneer/i], ['chapathi', /roti|chapati/i], ['chapati', /roti|chapati/i], ['phulka', /phulka|roti/i],
      ['macher jhol', /machher jhol/i], ['mach', /machher|fish/i], ['rice', /^rice, cooked|^rice\b/i], ['begun', /eggplant|brinjal|baingan/i],
      ['baingan', /baingan|brinjal/i], ['doi', /dahi|curd|yogurt|doi/i], ['dahi', /dahi|curd/i], ['chawal', /chawal|rice/i], ['mung', /moong|mung/i],
      ['moong dal', /moong dal/i], ['chingri', /prawn|shrimp/i], ['luchi', /luchi/i], ['dim curry', /egg curry/i], ['dal', /\bdal\b/i],
      ['toor dal', /toor/i], ['chicken biryani', /chicken biryani/i], ['biriyani', /biryani/i], ['idli', /idli/i], ['dosa', /dosa/i],
      ['masala dosa', /masala dosa/i], ['sambar', /sambar/i], ['poha', /poha/i], ['upma', /upma/i], ['thepla', /thepla/i], ['handvo', /handvo/i],
      ['pesarattu', /pesarattu/i], ['khichdi', /khichdi|khichuri/i], ['rajma', /rajma/i], ['chole', /chole|chana/i], ['aloo paratha', /aloo paratha/i],
      ['palak paneer', /palak paneer/i], ['egg', /^egg/i], ['boiled egg', /egg.*boiled|boiled egg/i], ['banana', /banana/i], ['oats', /oat/i],
      ['greek yogurt', /greek/i], ['peanut butter', /peanut butter/i], ['milk', /^milk/i], ['big mac', /big mac/i], ['chick fil a', /./],
      ['chickfila nuggets', /nuggets/i], ['chipotle bowl', /bowl/i], ['mcdonalds fries', /fries/i], ['starbucks', /./], ['whey', /whey|protein/i],
      ['croisant', /croissant/i], ['brocoli', /broccoli/i], ['ghee', /ghee/i], ['atta', /atta|wheat flour/i], ['basmati', /basmati/i]
    ];
    const restIds = { 'chick fil a': 'cfa', 'chickfila nuggets': 'cfa', 'chipotle bowl': 'chipotle', 'mcdonalds fries': 'mcd', 'big mac': 'mcd', starbucks: 'sbux' };
    let hit = 0; const misses = [], times = [];
    for (const [q, re] of cases) {
      const t0 = process.hrtime.bigint(); const r = fp.search(q, 60); times.push(Number(process.hrtime.bigint() - t0) / 1e6);
      const top = r.slice(0, 3);
      const good = top.some(f => re.test(f.name) && (!restIds[q] || f.rest === restIds[q]));
      if (good) hit++; else misses.push(`${q} → ${top.map(f => f.name).join(' | ') || '(nothing)'}`);
    }
    times.sort((a, b) => a - b);
    const acc = hit / cases.length, p50 = times[Math.floor(times.length / 2)], p95 = times[Math.floor(times.length * 0.95)];
    console.log(`search: ${hit}/${cases.length} useful in top 3 (${(acc * 100).toFixed(1)}%), median ${p50.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms (Node on this laptop, not an iPhone)`);
    if (misses.length) console.log('  misses:\n   ' + misses.join('\n   '));
    ok(acc >= 0.95, 'search benchmark: at least 95% useful top-3 results', acc);
    // regressions this release fixed
    ok(!/formula/i.test((fp.search('begun', 3)[0] || {}).name || ''), '"begun" no longer returns infant formula');
    ok(fp.search('chick', 5).some(f => !f.rest), '"chick" (typing "chicken") is not taken over by Chick-fil-A');
    ok(fp.search('burger', 5).some(f => !f.rest), '"burger" is not only Burger King');
    ok(fp.search('kfc', 3).every(f => f.rest === 'kfc'), '"kfc" finds KFC');
    ok(!fp.search('peas', 3).some(f => /matar (paneer|mushroom)/i.test(f.name)), '"peas": dishes matched only through "matar" no longer lead', fp.search('peas', 3).map(f => f.name));
    const dup = fp.search('mcdonalds fries', 10).map(f => f.id); ok(new Set(dup).size === dup.length, 'no duplicate results for restaurant searches', dup);
    ok(fp.search('raw rice', 3, 'all', true)[0].ingr, 'recipe builder: "raw rice" ranks a raw ingredient first');
  }

  /* ---------- food data provenance ---------- */
  {
    const fp = load(); const us = fp.FOODS.filter(f => f.usda);
    ok(us.length === 5285, 'USDA foods loaded', us.length);
    ok(us.every(f => Number.isInteger(f.fdc)), 'every USDA food keeps its FoodData Central id');
    ok(us.every(f => f.per.every(v => v !== null && Number.isFinite(v))), 'no USDA macro is missing (none were turned into 0)');
    ok(fp.byId['us-rice-cooked'] && fp.byId['us-rice-cooked'].name === 'Rice, cooked', 'existing USDA ids are unchanged (logs keep their links)');
    const pv = fp.ctx.provenance;
    ok(/USDA FoodData Central · FDC \d+/.test(pv(fp.byId['us-rice-cooked'])), 'USDA source label');
    ok(/estimate/i.test(pv(fp.FOODS.find(f => f.src.startsWith('Indian ·') && !f.ingr))), 'Indian dishes are labelled as estimates');
  }

  /* ---------- documented regional recipes (foods-recipes.js) ---------- */
  {
    const fp = load(); const rx = fp.FOODS.filter(f => f.doc);
    ok(rx.length >= 17, 'documented recipe dishes loaded', rx.length);
    ok(rx.every(f => f.id.startsWith('ir-') && f.src.startsWith('Indian · ') && f.per.every(Number.isFinite) && f.portions.length), 'recipe dishes have stable ids, per-100 g values and portions');
    ok(rx.every(f => f.doc.ing.every(([n, g, id]) => g > 0 && (id > 0 || /^water/i.test(n)))), 'every recipe ingredient except water has a USDA id');
    ok(new Set(fp.FOODS.map(f => f.id)).size === fp.FOODS.length, 'no duplicate food ids after adding recipes');
    ok(/Recipe estimate · \d+ USDA ingredients/.test(fp.ctx.provenance(fp.byId['ir-aloo-posto'])), 'recipe dishes are labelled as recipe estimates');
    ok(fp.ctx.window.INDIAN.Bengali && fp.FOODS.filter(f => f.cat === 'Bengali').length >= 13, 'Bengali category is browsable');
    // transliterations and misspellings a user would type (kept separate from the benchmark above)
    const q = [['shukto', 'Shukto'], ['sukto', 'Shukto'], ['aloo posto', 'Aloo posto'], ['alu posto', 'Aloo posto'], ['potato poppy seed', 'Aloo posto'],
      ['cholar dal', 'Cholar dal'], ['lau ghonto', 'Lau ghonto'], ['lauki ghonto', 'Lau ghonto'], ['begun bhaja', 'Begun bhaja'], ['baingan bhaja', 'Begun bhaja'],
      ['dhokar dalna', 'Dhokar dalna'], ['chingri malai curry', 'Chingri malai curry'], ['prawn malai curry', 'Chingri malai curry'], ['kosha mangsho', 'Kosha mangsho'],
      ['kosha mangso', 'Kosha mangsho'], ['mutton kosha', 'Kosha mangsho'], ['bhapa ilish', 'Bhapa ilish'], ['hilsa', 'Bhapa ilish'], ['bhetki paturi', 'Bhetki paturi'],
      ['fish fry', 'Bhetki fish fry (Kolkata)'], ['rui kalia', 'Rui kalia'], ['rohu curry', 'Rui kalia'], ['labra', 'Labra (Bengali mixed vegetables)'],
      ['moong dal bengali', 'Bhaja moong dal (Bengali)'], ['puttu', 'Puttu'], ['khichu', 'Khichu'], ['dal dhokli', 'Dal dhokli']];
    const miss = q.filter(([s, n]) => !fp.search(s, 10).slice(0, 3).some(f => f.name === n)).map(([s]) => `${s} → ${fp.search(s, 3).map(f => f.name).join(' | ')}`);
    ok(!miss.length, `regional dish names find the dish in the top 3 (${q.length - miss.length}/${q.length})`, miss);
    const iu = fp.FOODS.filter(f => f.id.startsWith('iu-'));
    ok(iu.length >= 12 && iu.every(f => f.ingr && Number.isInteger(f.fdc) && f.per.every(Number.isFinite)), 'new raw ingredients carry USDA SR Legacy ids', iu.length);
    ok(/USDA SR Legacy · FDC 173696 .*shad/.test(fp.ctx.provenance(fp.byId['iu-hilsa-ilish-raw'])), 'a stand-in ingredient says what it stands in for');
    ok(['mustard oil', 'poppy', 'green banana'].every(s => fp.search(s, 1, 'all', true)[0].id.startsWith('iu-')), 'recipe builder finds mustard oil, poppy seeds and green banana first');
    // logs keep their snapshot when a recipe's numbers change in a later release
    const f = fp.byId['ir-cholar-dal'], fu = fp.ctx.withUnit(f, 0); fp.ctx.logFood(fu, 1, 'Lunch');
    const e = Object.values(fp.S.logs).flat().find(x => x.fid === 'ir-cholar-dal'), k0 = e.k; f.per[0] *= 2;
    ok(e.k === k0 && Math.abs(k0 - 182.1) < 0.2, 'a logged recipe dish keeps its snapshot (182.1 kcal per katori) when the recipe changes', [k0, e.k]);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('FAILED:\n  ' + failures.join('\n  ')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
