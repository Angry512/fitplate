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

  /* ---------- upgrade from v2.7.0: every food id a phone may hold still resolves ---------- */
  {
    const old = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'food-ids-v2.7.0.json'), 'utf8')).ids;
    const state = { v: 2, profile: prof({}), logs: { '2026-12-10': [{ id: 'e1', fid: 'mcd-big-mac', name: 'Big Mac', k: 590, p: 25, c: 46, f: 34, qty: 1, meal: 'Lunch' }, { id: 'e2', fid: old.find(i => i.startsWith('in-')), name: 'Old dish', k: 200, p: 8, c: 25, f: 7, qty: 1, meal: 'Dinner' }] },
      custom: [{ id: 'cu-x', name: 'My shake', k: 300, p: 40, c: 20, f: 5, s: '1 glass' }], routines: [{ id: 'r1', name: 'Push', ex: [{ eid: 'bench-press-barbell', sets: 3 }] }],
      meals: [{ id: 'm1', name: 'Usual lunch', items: [{ fid: 'cfa-grilled-nuggets-12-ct', name: 'Grilled Nuggets (12 ct)', k: 200, p: 38, c: 2, f: 4.5, qty: 1 }] }], fav: old.slice(0, 50), packs: { 'us-brands': 'v1' } };
    const fp = load({ state });
    const lost = old.filter(id => !fp.byId[id]);
    ok(!lost.length, `all ${old.length} non-USDA food ids from v2.7.0 still open a food`, lost.slice(0, 10));
    const S = fp.S, t = fp.dayTotals('2026-12-10');
    ok(S.logs['2026-12-10'].length === 2 && Math.round(t.k) === 790, 'logged days keep their snapshot numbers after the upgrade', t.k);
    ok(S.custom.length === 1 && S.routines.length === 1 && S.meals.length === 1 && S.fav.length === 50 && S.packs['us-brands'] === 'v1', 'custom foods, routines, saved meals, favorites and pack references survive');
    const legacy = old.map(id => fp.byId[id]).filter(f => f && f.legacy);
    ok(legacy.every(f => /older hand-copied value/.test(fp.ctx.provenance(f))) && !fp.search('grilled nuggets 12', 20).some(f => f.legacy), 'old restaurant items not on the official menu are labelled and kept out of search', legacy.length);
  }

  /* ---------- logging by grams keeps every macro ---------- */
  {
    const fp = load({ state: { v: 2, profile: prof({}), logs: {} } });
    const f = fp.byId['sr-173424']; // hard-boiled egg: about 1.55 kcal, 0.13 g protein, 0.011 g carbs, 0.11 g fat per gram
    fp.logFood(fp.withUnit(f, 'g'), 300, 'Lunch', 0, '2026-12-01');
    const t = fp.dayTotals('2026-12-01'), want = f.per.map(v => v * 3);
    ok(Math.abs(t.k - want[0]) < 0.5 && Math.abs(t.c - want[2]) < 0.1 && Math.abs(t.f - want[3]) < 0.1, '300 g logged by weight counts its calories, carbs and fat in full', [t, want]);
    const per = f.per.map(v => v / 100), r1 = v => Math.round(v * 10) / 10;
    const old = { id: 'o', fid: 'sr-173424', name: f.name, k: r1(per[0]), p: r1(per[1]), c: r1(per[2]), f: r1(per[3]), qty: 300, u: 'g', meal: 'Lunch' };
    const snap = { id: 's', fid: 'sr-173424', name: f.name, k: 2, p: 0.2, c: 0, f: 0.2, qty: 100, u: 'g', meal: 'Lunch' };
    const fo = load({ state: { v: 2, profile: prof({}), logs: { '2026-12-02': [old, snap] } } });
    const [eo, es] = fo.S.logs['2026-12-02'];
    ok(Math.abs(eo.k - per[0]) < 1e-3 && Math.abs(eo.f - per[3]) < 1e-3 && es.k === 2 && es.f === 0.2, 'gram entries rounded by older versions get their full numbers back; other logged numbers stay as logged', [eo, es]);
  }

  /* ---------- merge import and CSV export ---------- */
  {
    const fp = load({ state: { v: 2, profile: prof({}), logs: { '2026-12-01': [{ id: 'a', name: 'Dal', k: 150, p: 9, c: 20, f: 4, qty: 1, meal: 'Lunch' }] }, weights: [{ d: '2026-12-01', lb: 150 }], workouts: [{ id: 'w1', date: '2026-12-01', name: 'Push', start: 1, ex: [] }], custom: [], fav: ['x'] }, files: ALL });
    const c = fp.ctx;
    const inc = { logs: { '2026-12-01': [{ id: 'a', name: 'Dal', k: 150, p: 9, c: 20, f: 4, qty: 1, meal: 'Lunch' }, { id: 'z', name: 'Roti', k: 120, p: 3, c: 20, f: 3, qty: 2, meal: 'Lunch' }], '2026-12-03': [{ id: 'q', name: 'Egg', k: 70, p: 6, c: 0, f: 5, qty: 1, meal: 'Breakfast' }] },
      weights: [{ d: '2026-12-01', lb: 999 }, { d: '2026-12-02', lb: 149 }], workouts: [{ id: 'w1', date: '2026-12-01', name: 'Changed', start: 1, ex: [] }, { id: 'w2', date: '2026-11-30', name: 'Legs', start: 0, ex: [] }], custom: [{ id: 'cu-1', name: 'Mine', k: 1 }], fav: ['y'] };
    const m = c.mergeState(fp.S, inc), st = m.state;
    ok(st.logs['2026-12-01'].length === 2 && st.logs['2026-12-03'].length === 1, 'merge adds missing entries and days, no duplicates', st.logs);
    ok(st.weights.find(w => w.d === '2026-12-01').lb === 150 && st.weights.length === 2, 'merge keeps this phone\'s weigh-in when both have the same day');
    ok(st.workouts.length === 2 && st.workouts.find(w => w.id === 'w1').name === 'Push' && st.workouts[0].id === 'w2', 'merge adds new workouts, keeps existing ones as they are, in date order');
    ok(st.custom.length === 1 && st.fav.join() === 'x,y', 'merge adds custom foods and favorites');
    ok(m.added.entries === 2 && m.added.days === 1 && m.added.workouts === 1 && m.added.weights === 1, 'merge counts what it adds', m.added);
    ok(fp.S.logs['2026-12-01'].length === 1, 'merge does not touch the live state until confirmed');
    ok(c.countsLine(m.added).includes('2 entries') && c.countsLine({ days: 0, entries: 1 }) === '1 food entry', 'the merge preview counts entries added to days already on the phone', c.countsLine(m.added));
    const mv = c.mergeState(fp.S, { logs: { '2026-12-02': [{ id: 'a', name: 'Dal', k: 150, p: 9, c: 20, f: 4, qty: 1, meal: 'Dinner' }] } });
    ok(!mv.state.logs['2026-12-02'] && mv.added.entries === 0, 'merge: an entry moved to another day on this phone is not added back on its old day', mv.state.logs);
    // records of the wrong shape never reach the pages (they would stop the app from opening)
    const dmg = { logs: { '2026-12-01': [{ name: 'ok', k: 50 }] }, routines: [{}, null, { id: 'r', name: 'R', ex: [null, { eid: 'x', sets: 3 }] }], visits: [null, { d: '2026-12-01' }], health: [null, 5], customEx: [{}],
      workouts: [{ id: 'w', date: '2026-12-01', ex: [{ eid: 'x', sets: [null, { w: '45', r: '5', done: true }] }, null] }], active: { ex: [null, { eid: 'x', sets: [null] }] } };
    const vd = c.validateBackup(JSON.parse(JSON.stringify(dmg)));
    ok(!vd.errors.length && vd.data.routines.length === 1 && vd.data.routines[0].ex.length === 1 && vd.data.visits.length === 1 && !vd.data.health.length && vd.data.workouts[0].ex.length === 1 && vd.data.workouts[0].ex[0].sets.length === 1 && vd.data.active.ex[0].sets.length === 0 && vd.warnings.some(w => /left out/.test(w)), 'damaged workouts, routines, gym days and Health records are left out on import', vd.data);
    const fl = load({ state: { v: 2, profile: prof({}), ...JSON.parse(JSON.stringify(dmg)) } });
    ok(fl.S.routines.length === 1 && fl.S.visits.length === 1 && !fl.S.health.length && fl.S.workouts[0].ex[0].sets.length === 1 && fl.S.active.ex.length === 1, 'damaged records already on the phone are left out when the app opens');
    ok(c.validateBackup({ workouts: [null, { id: 'w' }] }).errors.length > 0, 'a backup with nothing usable left is refused');
    // CSV
    const csv = c.csvText([['a', '=HYPERLINK("http://x")', '+1', '-2', '@SUM(A1)', 'x,y', 'q"t', 3, -4]]);
    ok(csv === `a,"'=HYPERLINK(""http://x"")",1,-2,'@SUM(A1),"x,y","q""t",3,-4\r\n`, 'CSV text cells cannot run as formulas; numbers stay numbers', csv);
    fp.S.logs['2026-12-01'].push({ id: 'e', name: '=cmd|calc', k: 10, p: 0, c: 0, f: 0, qty: 1, meal: 'Snacks' });
    const rows = c.csvRows('food');
    ok(rows[0][0] === 'date' && rows.length === 3 && c.csvText(rows).includes("'=cmd|calc"), 'food log CSV has a header and escapes food names', rows.length);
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
    c.confirmBox = async () => true; c.noticeBox = async () => {}; c.toast = () => {}; c.actionSheet = async () => c._pick || 'replace';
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
    // the merge choice adds the backup's new day and keeps everything here
    c._pick = 'merge'; ok(await c.importBackupText(JSON.stringify(other)) === true, 'a backup can be added (merged) instead of replacing');
    const mm = JSON.parse(fp.store.get('fitplate.v1')); ok(mm.logs['2026-12-03'] && JSON.stringify(mm.logs['2026-12-01']) === JSON.stringify(JSON.parse(before).logs['2026-12-01']), 'merged import: new day added, existing days unchanged');
    await fp.ACT.undoImport(); c._pick = null;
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
    ok(/^Green peas/.test(fp.search('peas', 1)[0].name) && !fp.search('peas', 3).some(f => /matar mushroom/i.test(f.name)), '"peas": peas themselves lead; dishes matched only through "matar" do not', fp.search('peas', 3).map(f => f.name));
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

  /* ---------- official restaurant data (restaurants.js) ---------- */
  {
    const fp = load(), c = fp.ctx, O = c.window.REST_OFFICIAL, RS = c.window.RESTAURANTS;
    ok(O.length >= 15 && O.every(o => /^https:\/\//.test(o.src.url) && /^\d{4}-\d{2}-\d{2}$/.test(o.src.checked) && o.market === 'US'), 'every official chain has an https source and a check date', O.map(o => o.id));
    const off = fp.FOODS.filter(f => f.rest && f.rest !== 'indian' && RS.find(R => R.id === f.rest).off);
    ok(off.length >= 1000, 'at least 1,000 official restaurant records', off.length);
    ok(off.every(f => /official US nutrition/.test(c.provenance(f)) && /checked \d{4}-\d{2}-\d{2}/.test(c.provenance(f))), 'each official item names its source and the date it was checked');
    ok(off.every(f => !f.est), 'official items are not labelled estimates');
    const miss = off.filter(f => f.miss);
    ok(miss.length && miss.every(f => fp.missingMacros(f).length > 0), 'an unpublished protein, carb or fat stays missing (not shown as 0)', miss.length);
    // old ids from earlier releases still resolve (favorites, recent items)
    ok(fp.byId['mcd-big-mac'] && /Big Mac/.test(fp.byId['mcd-big-mac'].name) && !fp.byId['mcd-big-mac'].est, 'an old restaurant id resolves to the official item', fp.byId['mcd-big-mac'] && fp.byId['mcd-big-mac'].name);
    // breakfast items are not treated as builder parts
    ok(!off.some(f => f.tags.includes('b') && !RS.find(R => R.id === f.rest).bsteps.some(st => st.items.some(([g]) => g === f))), 'only builder components are tagged as parts');
    // the builder: Chipotle bowl with double chicken and black beans
    const ch = RS.find(R => R.id === 'chipotle'), comp = (st, n) => ch.bsteps.find(x => x.name === st).items.find(([f]) => f.name === n)[0];
    fp.U.bld.chipotle = { [comp('Protein', 'Chicken').id]: 2, [comp('Beans', 'Black Beans').id]: 1 };
    const t = c.bTot(ch);
    ok(t.k === 490 && t.p === 72 && t.parts.includes('2× Chicken'), 'builder totals add the published parts (2× chicken + black beans = 490 kcal, 72 g protein)', [t.k, t.p, t.parts]);
    const el = (r, s, id, n) => ({ dataset: { r, s: String(s), id, n: String(n) } });
    const ps = ch.bsteps.findIndex(x => x.name === 'Protein'), steak = comp('Protein', 'Steak');
    fp.ACT.bpick(el('chipotle', ps, steak.id, 1));
    ok(fp.U.bld.chipotle[steak.id] === 1 && !fp.U.bld.chipotle[comp('Protein', 'Chicken').id], '"choose one" steps swap the pick');
    fp.ACT.bpick(el('chipotle', ps, steak.id, 1)); fp.ACT.bpick(el('chipotle', ps, steak.id, 1));
    ok(fp.U.bld.chipotle[steak.id] === 2, 'a double is capped at 2');
    // suggestions: one person's order, never a family size or two of the same entree
    const bad = RS.flatMap(R => [600, 1000, 1500].flatMap(b => c.combos(R, b, 40, 3))).filter(cb => cb.arr.some(f => fp.SHARE.test(f.name + ' ' + f.s) || fp.KIDS.test(f.name)) || cb.arr.some(f => f.miss));
    ok(!bad.length, 'order suggestions skip shareable, kids and incomplete items', bad.slice(0, 3).map(cb => cb.arr.map(f => f.name).join(' + ')));
    const t0 = Date.now(); RS.forEach(R => c.combos(R, 777, 41, 5)); const ms = Date.now() - t0;
    ok(ms < 1500, 'order suggestions for every chain stay fast', ms + ' ms');
    ok(fp.search('big mac', 1)[0].rest === 'mcd' && fp.search('chipotle chicken', 3).some(f => f.rest === 'chipotle'), 'official items are searchable');
  }

  /* ---------- documented regional recipes (foods-recipes.js) ---------- */
  {
    const fp = load(); const rx = fp.FOODS.filter(f => f.doc);
    ok(rx.length >= 64, 'documented recipe dishes loaded', rx.length);
    ok(rx.every(f => /^(ir|in)-/.test(f.id) && f.src.startsWith('Indian · ') && f.per.every(Number.isFinite) && f.portions.length), 'recipe dishes have stable ids, per-100 g values and portions');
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
      ['moong dal bengali', 'Bhaja moong dal (Bengali)'], ['puttu', 'Puttu'], ['khichu', 'Khichu'], ['dal dhokli', 'Dal dhokli'],
      ['kadala curry', 'Kadala curry'], ['kerala fish curry', 'Meen curry (Kerala fish curry)'], ['meen curry', 'Meen curry (Kerala fish curry)'], ['olan', 'Olan'],
      ['egg roast', 'Kerala egg roast'], ['mutta roast', 'Kerala egg roast'], ['pithla', 'Pithla'], ['zunka', 'Zunka'], ['varan bhaat', 'Varan (Maharashtrian dal)'],
      ['thalipeeth', 'Thalipeeth'], ['sev tamatar', 'Sev tameta nu shaak'], ['dalma', 'Dalma'], ['pakhala', 'Pakhala bhata'], ['panta bhat', 'Pakhala bhata'],
      ['santula', 'Santula'], ['chenna poda', 'Chhena poda'], ['masor tenga', 'Masor tenga'], ['alu pitika', 'Aloo pitika'], ['chicken xacuti', 'Chicken xacuti'],
      ['litti chokha', 'Litti chokha'], ['sattu drink', 'Sattu sharbat (salted)'], ['ghugni', 'Ghugni'], ['doi mach', 'Doi maach'], ['chanar dalna', 'Chhanar dalna'],
      ['narkel naru', 'Narkel naru'], ['coconut ladoo', 'Narkel naru'], ['pork bamboo shoot', 'Pork with bamboo shoot (Naga style)'],
      ['gongura mutton', 'Gongura mutton'], ['tomato pappu', 'Tomato pappu (Andhra dal)'], ['gutti vankaya', 'Gutti vankaya'], ['bagara baingan', 'Bagara baingan'],
      ['mirchi ka salan', 'Mirchi ka salan'], ['chepala pulusu', 'Chepala pulusu'], ['kara kuzhambu', 'Vatha kuzhambu (kara kuzhambu)'], ['vathal kulambu', 'Vatha kuzhambu (kara kuzhambu)'],
      ['mor kuzhambu', 'Mor kuzhambu'], ['majjige huli', 'Mor kuzhambu'], ['keerai masiyal', 'Keerai masiyal'], ['erissery', 'Erissery'], ['kothu parotta', 'Kothu parotta (egg)'],
      ['kothu paratha', 'Kothu parotta (egg)'], ['meen gassi', 'Meen gassi (Mangalorean fish)'], ['ragi mudde', 'Ragi mudde'], ['ragi ball', 'Ragi mudde'], ['akki rotti', 'Akki rotti'],
      ['akki roti', 'Akki rotti'], ['kosambari', 'Kosambari'], ['kadhi pakora', 'Kadhi pakora (Punjabi)'], ['laal maas', 'Laal maas'], ['lal maas', 'Laal maas'],
      ['dal baati', 'Baati (Rajasthani)'], ['churma', 'Churma'], ['ker sangri', 'Ker sangri'], ['haak', 'Haak (Kashmiri greens)'], ['kashmiri dum aloo', 'Dum aloo (Kashmiri)'],
      ['nadru yakhni', 'Nadru yakhni'], ['mutton yakhni', 'Mutton yakhni (Kashmiri)']];
    const miss = q.filter(([s, n]) => !fp.search(s, 10).slice(0, 3).some(f => f.name === n)).map(([s]) => `${s} → ${fp.search(s, 3).map(f => f.name).join(' | ')}`);
    ok(!miss.length, `regional dish names find the dish in the top 3 (${q.length - miss.length}/${q.length})`, miss);
    const iu = fp.FOODS.filter(f => f.id.startsWith('iu-'));
    ok(iu.length >= 16 && iu.every(f => f.ingr && Number.isInteger(f.fdc) && f.per.every(Number.isFinite)), 'new raw ingredients carry USDA SR Legacy ids', iu.length);
    ok(/USDA SR Legacy · FDC 173696 .*shad/.test(fp.ctx.provenance(fp.byId['iu-hilsa-ilish-raw'])), 'a stand-in ingredient says what it stands in for');
    ok(['mustard oil', 'poppy', 'green banana'].every(s => fp.search(s, 1, 'all', true)[0].id.startsWith('iu-')), 'recipe builder finds mustard oil, poppy seeds and green banana first');
    // logs keep their snapshot when a recipe's numbers change in a later release
    const f = fp.byId['ir-cholar-dal'], fu = fp.ctx.withUnit(f, 0); fp.ctx.logFood(fu, 1, 'Lunch');
    const e = Object.values(fp.S.logs).flat().find(x => x.fid === 'ir-cholar-dal'), k0 = e.k; f.per[0] *= 2;
    ok(e.k === k0 && Math.abs(k0 - 182.1) < 0.2, 'a logged recipe dish keeps its snapshot (182.1 kcal per katori) when the recipe changes', [k0, e.k]);
  }

  /* ---------- one-word searches: the everyday version first ---------- */
  {
    const fp = load();
    const E = fp.EVERYDAY;
    ok(Object.values(E).flat().every(id => fp.byId[id]), 'every everyday-default id exists', Object.values(E).flat().filter(id => !fp.byId[id]));
    for (const [q, re] of [['chicken', /^Chicken breast/], ['coffee', /^Coffee, brewed$/], ['tuna', /tuna, canned/], ['peas', /^Green peas/], ['bread', /^Bread, (white|whole wheat)$/], ['salmon', /salmon, baked/]])
      ok(re.test(fp.search(q, 1)[0].name), `"${q}" lists the everyday version first`, fp.search(q, 3).map(f => f.name));
    ok(fp.search('tea', 2).some(f => f.id === 'in-chai-no-sugar'), '"tea" shows chai in the top 2');
    ok(fp.search('chicken curry', 1)[0].name === 'Chicken curry', 'longer searches are unaffected');
  }

  /* ---------- food packs: loader behaviour on a small made-up pack (always runs) ---------- */
  {
    const fp = load(), c = fp.ctx, before = fp.FOODS.length;
    const pk = { id: 'test-pack', version: 'v1', brands: ['Testbrandco', 'Fizzco'], cats: ['Yogurt', 'Soda'], rows: [
      ['Greek yogurt, vanilla', 0, 0, 80, 9, 7, 1.5, 0, 150, '1 container (150 g)', '1001', 11],
      ['Eggs', 0, 0, 143, 12.6, 0.7, 9.5, 0, 50, '1 egg', '1002', 12],
      ['Cola', 1, 1, 42, 0, 10.6, 0, 1, 355, '1 can (355 ml)', '1003', 13],
      ['Mystery bar', 0, 0, 400, null, 50, 18, 0, 0, '', '1004', 14],
      ['No calories listed', 0, 0, null, 1, 1, 1, 0, 30, '', '1005', 15],
      ['Proto', 0, 0, 100, 1, 1, 1, 0, 30, '', '1006', 16]] };
    ok(c.addPack(pk, 'abc') === 5 && fp.FOODS.length === before + 5, 'a pack loads; a row without kcal is skipped (kcal is never assumed)');
    const y = fp.byId['ub-1001'], cola = fp.byId['ub-1003'], bar = fp.byId['ub-1004'];
    ok(y.s === '1 container (150 g)' && !/\(\d+ g\) \(/.test(y.s), 'a serving label that already has grams is not doubled', y.s);
    ok(cola.s === '1 can (355 ml)' && fp.ctx.withUnit(cola, 'g').s === '1 ml' && fp.ctx.withUnit(cola, -1).s === '100 ml', 'drinks are measured in ml', [cola.s, fp.ctx.withUnit(cola, -1).s]);
    ok(Math.abs(fp.ctx.withUnit(cola, 0).k - 42 * 3.55) < 0.01, 'a 355 ml can has 3.55 × the per-100 ml calories');
    ok(bar.du === -1 && bar.s === '100 g' && fp.missingMacros(bar).join() === 'protein', 'no serving: logged per 100 g; a missing protein is flagged, not 0', [bar.s, fp.missingMacros(bar)]);
    ok(fp.missingMacros(y).length === 0 && !y.miss, 'complete labels have nothing flagged');
    ok(fp.search('eggs', 3).every(f => !f.pack), 'a store product named just "Eggs" does not outrank everyday eggs', fp.search('eggs', 3).map(f => f.name));
    ok(fp.search('testbrandco eggs', 1)[0] === fp.byId['ub-1002'], 'naming the brand puts its product first');
    ok(fp.search('cola', 60, 'brand').length === 1 && fp.search('cola', 60, 'brand')[0] === cola, 'the Brands filter shows only packaged products');
    ok(fp.search('yogurt', 60, 'brand')[0] === y && fp.search('greek yogurt vanilla', 60).includes(y), 'packaged products are found without their brand name (Brands filter and All)');
    let threw = ''; try { for (const q of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) fp.search(q, 5); } catch (e) { threw = e.message; }
    ok(!threw, 'searching for JavaScript property names does not crash', threw);
    ok(c.addPack(pk) === 0, 'the same pack is not added twice');
    c.dropPack('test-pack');
    ok(fp.FOODS.length === before && !fp.byId['ub-1001'] && !fp.BRANDQ.size, 'removing a pack removes its foods and brand names');
    const v = load({ files: ALL }).ctx.validateBackup({ logs: {}, packs: ['x'] });
    ok(v.errors.length === 0 && v.warnings.some(w => /food packs/.test(w)) && !v.warnings.some(w => /negative/.test(w)), 'a damaged pack list in a backup gets its own warning', v.warnings);
  }

  /* ---------- optional US brands pack (packs/) ---------- */
  if (require('fs').existsSync(require('path').join(__dirname, '..', 'packs', 'manifest.json'))) {
    const fs = require('fs'), path = require('path'), crypto = require('crypto');
    const dir = path.join(__dirname, '..', 'packs'), man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const m = man.packs.find(p => p.id === 'us-brands'), text = fs.readFileSync(path.join(dir, m.file), 'utf8');
    ok(crypto.createHash('sha256').update(text, 'utf8').digest('hex') === m.sha256 && Buffer.byteLength(text) === m.bytes, 'pack file matches its manifest checksum and size');
    const fp = load(), before = fp.FOODS.length, pk = JSON.parse(text);
    const n = fp.ctx.addPack(pk);
    ok(n === m.count && fp.FOODS.length === before + n, 'every pack product loads', [n, m.count]);
    ok(fp.ctx.addPack(pk) === 0 && fp.FOODS.length === before + n, 'loading the same pack twice adds nothing');
    const ub = fp.FOODS.filter(f => f.pack);
    ok(new Set(fp.FOODS.map(f => f.id)).size === fp.FOODS.length, 'no duplicate food ids with the pack');
    ok(ub.every(f => /^ub-\d+$/.test(f.id) && Number.isInteger(f.fdc) && f.per.every(Number.isFinite) && (f.portions.length ? f.du === 0 && f.portions[0][1] > 0 : f.du === -1)), 'pack products: barcode ids, FDC ids, numeric values, a serving or per 100 g');
    const withMiss = ub.find(f => f.miss);
    ok(!withMiss || fp.missingMacros(withMiss).length > 0, 'a macro missing on the label is reported as missing, not 0');
    ok(/label, via USDA FoodData Central Branded Foods · FDC \d+/.test(fp.ctx.provenance(ub[0])), 'pack products show their source');
    const brandTop = q => fp.search(q, 5).map(f => f.pack ? f.brand : '(generic) ' + f.name);
    ok(fp.search('chobani', 5).every(f => f.pack && /chobani/i.test(f.brand)), '"chobani" lists Chobani products', brandTop('chobani'));
    ok(fp.search('fairlife', 3).every(f => f.pack && /fairlife/i.test(f.brand)), '"fairlife" lists Fairlife products', brandTop('fairlife'));
    for (const q of ['greek yogurt', 'yogurt', 'rice', 'chicken breast', 'dal', 'protein bar', 'bread'])
      ok(!fp.search(q, 3).every(f => f.pack), `"${q}" is not taken over by packaged products`, brandTop(q));
    ok(fp.search('kirkland', 3).length && fp.search('kirkland', 3).every(f => f.pack), '"kirkland" finds Kirkland Signature products', brandTop('kirkland'));
    ok(fp.search('haldiram', 3).some(f => f.pack), '"haldiram" lists Haldiram\'s packaged products in the top 3 (the Indian list has some too)', brandTop('haldiram'));
    const qs = ['dal', 'rice', 'chicken', 'paneer', 'greek yogurt', 'protein bar', 'chobani vanilla', 'roti', 'egg', 'banana', 'oats', 'chips', 'pizza', 'coke', 'milk', 'aloo posto', 'big mac', 'panner', 'biriyani', 'quest bar'];
    const t = qs.map(q => { const t0 = process.hrtime.bigint(); fp.search(q, 60); return Number(process.hrtime.bigint() - t0) / 1e6; }).sort((a, b) => a - b);
    console.log(`search with the pack (${fp.FOODS.length} foods): median ${t[10].toFixed(1)} ms, slowest ${t[19].toFixed(1)} ms (Node on this laptop, not an iPhone)`);
    const typo = ['pizzza', 'protien bar', 'chiken breast', 'croisant', 'yogrt'].map(q => { const t0 = process.hrtime.bigint(); fp.search(q, 60); return [q, Number(process.hrtime.bigint() - t0) / 1e6]; });
    console.log('typo searches with the pack: ' + typo.map(([q, ms]) => `${q} ${ms.toFixed(0)} ms`).join(', '));
    ok(typo.every(([, ms]) => ms < 400), 'typo searches stay fast with the pack (Node, generous limit)', typo);
    for (const q of ['eggs', 'bagels', 'tortillas', 'granola', 'tofu', 'naan', 'roti', 'dal', 'cookies', 'salad'])
      ok(!fp.search(q, 1)[0].pack, `"${q}": an everyday food comes first, not a packaged product`, fp.search(q, 3).map(f => (f.pack ? f.brand + ': ' : '') + f.name));
    // a food word that also starts a brand name is a food, not the brand ("chicken" is not Chicken of the Sea, "chips" is not Chips Ahoy!)
    for (const q of ['chicken', 'chips', 'wheat', 'coffee', 'honey', 'pepper', 'fresh', 'fiber'])
      ok(!fp.search(q, 3).some(f => f.pack), `"${q}": no packaged product in the top 3`, brandTop(q));
    const firstBrand = q => (fp.search(q, 1)[0] || {}).brand;
    ok(firstBrand('mms') === "M&M's" && firstBrand("m&m's") === "M&M's", 'brands typed without punctuation are found ("mms")', [brandTop('mms'), brandTop("m&m's")]);
    ok(firstBrand('v8') === 'V8' && firstBrand('good and gather') === 'Good & Gather', 'short brands and "and" for "&" are found', [brandTop('v8'), brandTop('good and gather')]);
    ok(/milk/i.test(fp.search('great value milk', 1)[0].name) && !/chocolate/i.test(fp.search('great value milk', 1)[0].name), '"great value milk" shows milk, not milk chocolate', brandTop('great value milk'));
    ok(/almond/i.test(fp.search('blue diamond almonds', 1)[0].name) && !/^blueberry/i.test(fp.search('blue diamond almonds', 1)[0].name), 'words that spell the brand do not match the product name ("blue" is not blueberry)', brandTop('blue diamond almonds'));
    ok(fp.search('great value eggs', 3).some(f => /\beggs?\b/i.test(f.name) && /egg/i.test(f.cat || f.qn)), 'store brands keep their staples under the per-brand cap ("great value eggs")', brandTop('great value eggs'));
    ok(!ub.some(f => f.ml && f.per[0] > 110 && /\b(tea|water|soda|cola)\b/i.test(f.name) && !/concentrat|mix|syrup|powder/i.test(f.name)), 'no ready-to-drink tea, water or soda over 110 kcal per 100 ml (label entry errors)');
    const B = new Set(ub.map(f => f.brand)), bkey = b => b.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '');
    ok(new Set([...B].map(bkey)).size === B.size, 'one display name per brand (no "Angies" beside "Angie\'s")');
    fp.ctx.dropPack('us-brands');
    ok(fp.FOODS.length === before && !fp.FOODS.some(f => f.pack) && !fp.byId[ub[0].id], 'removing the pack takes its foods out of search');
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('FAILED:\n  ' + failures.join('\n  ')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
