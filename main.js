'use strict';
/* FitPlate main: profile tab, onboarding, install guide, boot. */
const APP_VERSION = '3.0.0';
const ACTS = [[1.2, 'Mostly sitting'], [1.375, 'Light (1-3 workouts/wk)'], [1.55, 'Moderate (3-5 workouts/wk)'], [1.725, 'Very active (6-7 hard/wk)']];

function profileForm(p) {
  p = p || { sex: 'm', act: 1.55 }; // no prefilled height: typing into a prefilled field appended digits ("6" + "5" = 65)
  const inp = (id, label, val, ph = '', type = 'number', mode = 'decimal', extra = '') => `<ion-item><ion-input class="r" id="${id}" label="${label}" type="${type}" inputmode="${mode}" value="${esc(val ?? '')}" placeholder="${ph}" ${extra}></ion-input></ion-item>`;
  const minor = p.age ? isMinor(p) : false;
  return `<ion-list inset="true" class="inset">
    <ion-item><ion-select id="pf-sex" label="Sex" interface="action-sheet" value="${p.sex || 'm'}"><ion-select-option value="m">Male</ion-select-option><ion-select-option value="f">Female</ion-select-option></ion-select></ion-item>
    ${inp('pf-age', 'Age', p.age ? ageNow(p) : '', 'years', 'number', 'numeric', 'data-inp="pfAge"')}
    ${inp('pf-ft', 'Height (ft)', p.ft, 'ft', 'number', 'numeric')}
    ${inp('pf-in', 'Height (in)', p.inch ?? '', '0', 'number', 'numeric')}
    ${inp('pf-lb', S.profile ? 'Starting weight (lb)' : 'Weight now (lb)', S.profile ? p.startLb || p.lb : p.lb, 'lb')}
    <ion-item><ion-select id="pf-act" label="Activity" interface="action-sheet" value="${p.act}">${ACTS.map(([v, l]) => `<ion-select-option value="${v}">${l}</ion-select-option>`).join('')}</ion-select></ion-item>
  </ion-list>
  <div id="pf-goalbox" ${minor ? 'hidden' : ''}><div class="sec-title" style="font-size:17px">Weight goal <span class="muted sm" style="font-weight:400">optional · leave blank to maintain</span></div>
  <ion-list inset="true" class="inset">
    ${inp('pf-goal', 'Goal weight (lb)', p.goalLb || '', 'none')}
    <ion-item><ion-input class="r" id="pf-date" label="Reach goal by" type="date" value="${p.goalDate || ''}"></ion-input></ion-item>
  </ion-list></div>
  <div id="pf-teen" class="muted sm pad" ${minor ? '' : 'hidden'} style="line-height:1.5">Under 18, FitPlate tracks what you eat without weight-loss goals or calorie cuts. Your body is still growing, so calories are shown as a typical range for your age, not a limit. For a personal plan, ask a doctor or registered dietitian.</div>`;
}
INP.pfAge = el => { const a = +el.value, root = el.closest('ion-modal, .fp-page'); if (!root) return; const teen = a > 0 && a < 18; const g = $('#pf-goalbox', root), t = $('#pf-teen', root); if (g) g.hidden = teen; if (t) t.hidden = !teen; };
function readProfile(root) {
  const v = id => { const e = $('#' + id, root); return e ? e.value : ''; };
  const p = { ...(S.profile || {}), sex: v('pf-sex') || 'm', age: +v('pf-age'), ageOn: ymd(), ft: +v('pf-ft'), inch: +v('pf-in') || 0, act: +v('pf-act') || 1.55 };
  const lb = +v('pf-lb');
  if (!(p.age >= 12 && p.age < 100 && p.ft >= 4 && p.ft <= 7 && lb > 70)) { toast(p.age > 0 && p.age < 12 ? 'FitPlate is made for ages 12 and up' : 'Fill in age, height and weight', 'warning'); return null; }
  if (p.age < 18) { p.goalLb = 0; p.goalDate = ''; }
  else {
    const g = +v('pf-goal'), d = v('pf-date');
    if (g && !(g > 70)) { toast('Enter a goal weight in lb, or leave it blank', 'warning'); return null; }
    if (g && !d) { toast('Pick a date for your goal, or clear the goal weight', 'warning'); return null; }
    p.goalLb = g || 0; p.goalDate = g ? d : '';
  }
  if (S.profile) p.startLb = lb; else { p.lb = lb; p.startLb = lb; p.startDate = ymd(); }
  if (!p.lb) p.lb = lb;
  return p;
}

function targetsBlurb(T, p) {
  if (T.minor) return `For your age and activity, the US Dietary Guidelines estimate about <b style="color:#fff">${fmt(T.ref[0])}-${fmt(T.ref[2])} kcal/day</b> (inactive to very active)${T.floored ? `. Your own number is below the lowest reference for your age, so FitPlate shows ${fmt(T.kcal)}` : p.okcal ? '. You set your own number below' : `. FitPlate shows ${fmt(T.kcal)} as a reference for your activity level`}. Growing bodies need enough energy, so this is not a limit to stay under. Protein ${p.oprot ? 'is your own number' : `of at least ${T.protein} g is the recommended daily amount for your age`}. If a doctor or dietitian gave you numbers, enter them under Manual overrides.`;
  const base = `You burn about ${fmt(T.tdee)} kcal/day${T.ad ? ' (learned from your data)' : ''}.`;
  if (T.deficit >= 100 && !(T.toLose > 0)) return `${base} Your own target of ${fmt(T.kcal)} is about ${fmt(T.deficit)} kcal below that (about ${r1(T.perWeek)} lb/week). Protein is about 0.8-1 g per lb of body weight. Fat stays at 25% of calories or more, and carbs fill the rest.`;
  if (!(T.deficit >= 100)) return `${base} ${p.okcal ? 'Your target is your own number.' : 'Eating about that much keeps your weight steady.'} Protein is about 0.8-1 g per lb of body weight to build and keep muscle. Fat stays at 25% of calories or more, and carbs fill the rest.`;
  return `${base} Eating ${fmt(T.kcal)} gives a ${fmt(T.deficit)} kcal deficit, about <b style="color:#fff">${r1(T.perWeek)} lb/week</b>. That covers ${r1(T.toLose)} lb in ${r0(T.daysLeft)} days. Protein is about 1 g per lb of goal weight, to keep muscle while you cut. Fat stays at 25% of calories or more, and carbs fill the rest. The deficit is capped at 25% of your burn.`;
}
function mePage() {
  return makePage({
    title: 'Profile',
    render: el => {
      if (el && el._dirty) return null;
      const T = targets(); if (!T) return '';
      const p = S.profile;
      return `<div class="card"><div class="muted sm" style="margin-bottom:8px">${T.minor ? 'Daily reference' : 'Daily targets'}</div><div class="grid4"><div class="stat"><div class="v k-col">${fmt(T.kcal)}</div><div class="l">kcal</div></div><div class="stat"><div class="v p-col">${T.protein}g</div><div class="l">protein</div></div><div class="stat"><div class="v c-col">${T.carbs}g</div><div class="l">carbs</div></div><div class="stat"><div class="v f-col">${T.fat}g</div><div class="l">fat</div></div></div>
        <p class="muted sm" style="margin:12px 0 0;line-height:1.5">${targetsBlurb(T, p)}</p></div>
        <div class="sec-title">You</div>${profileForm(p)}
        <div class="sec-title" style="font-size:17px">Manual overrides <span class="muted sm" style="font-weight:400">optional${isMinor(p) ? ', e.g. from your doctor' : ''}</span></div>
        <ion-list inset="true" class="inset"><ion-item><ion-input class="r" id="pf-okcal" label="Calories" type="number" inputmode="numeric" value="${p.okcal || ''}" placeholder="auto"></ion-input></ion-item><ion-item><ion-input class="r" id="pf-oprot" label="Protein (g)" type="number" inputmode="numeric" value="${p.oprot || ''}" placeholder="auto"></ion-input></ion-item></ion-list>
        <div class="pad"><ion-button expand="block" class="big" data-act="saveProfile">Save</ion-button></div>
        ${gymSettingsHtml()}${healthSettingsHtml()}
        <div class="sec-title">Your data</div>
        <ion-list inset="true" class="inset">
          <ion-item button data-act="exportData"><span slot="start">${ic('download')}</span><ion-label>Export backup<div class="it-s">${S.lastBackup ? `Last backup ${relDay(S.lastBackup).replace(/^(Today|Yesterday)$/, x => x.toLowerCase())} · ` : 'Never backed up · '}save to Files or iCloud Drive</div></ion-label></ion-item>
          <ion-item button data-act="importData"><span slot="start">${ic('upload')}</span><ion-label>Import backup<div class="it-s">Checked first · add it to what is here, or replace everything</div></ion-label></ion-item>
          <ion-item button data-act="exportCsv"><span slot="start">${ic('share')}</span><ion-label>Export as spreadsheet (CSV)<div class="it-s">Food log, weigh-ins or workouts, to open in Numbers, Excel or Sheets</div></ion-label></ion-item>
          ${preImport() ? `<ion-item button data-act="undoImport"><span slot="start">${ic('history')}</span><ion-label>Undo last import<div class="it-s">Recovery copy from ${new Date(preImport().at).toLocaleDateString()} · kept ${PRE_DAYS} days or until your next export</div></ion-label></ion-item>` : ''}
          ${unreadableKeys().length ? `<ion-item button data-act="unreadable"><span slot="start" class="danger">${ic('note')}</span><ion-label>Unreadable data copy<div class="it-s">Kept when saved data could not be read · save or delete it</div></ion-label></ion-item>` : ''}
          <ion-item button data-act="showMissing"><span slot="start">${ic('search')}</span><ion-label>Foods not found<div class="it-s">${S.missing.length ? `${plural(S.missing.length, 'search')} you noted · export to request additions` : 'Searches you mark as missing are listed here'}</div></ion-label></ion-item>
          <ion-item button data-act="setKatori"><span slot="start">${ic('edit')}</span><ion-label>Household measures<div class="it-s">My katori holds ${S.measures.katori || KATORI_STD} g${S.measures.katori ? '' : ' (standard)'}. Changes future logs only</div></ion-label></ion-item>
          <ion-item button data-act="showPacks"><span slot="start">${ic('download')}</span><ion-label>Food packs<div class="it-s">${Object.keys(S.packs || {}).length ? Object.keys(S.packs).map(id => PACKS[id] ? `${fmt(PACKS[id].count)} packaged foods added` : 'Not downloaded on this phone yet').join(' · ') : 'Optional: US grocery brands, downloaded once, works offline'}</div></ion-label></ion-item>
          <ion-item button data-act="showInstall"><span slot="start">${ic('share')}</span><ion-label>Install on home screen</ion-label></ion-item>
          <ion-item button data-act="eraseAll"><span slot="start" class="danger">${ic('trash')}</span><ion-label color="danger">Erase all data</ion-label></ion-item>
        </ion-list>
        <div class="muted xs center pad" style="margin-top:12px">FitPlate ${APP_VERSION} · ${S.workouts.length} workouts · ${Object.keys(S.logs).length} days logged<br>Everything is stored on this phone. Nothing is sent anywhere.</div>`;
    }
  });
}
ACT.saveProfile = el => {
  const pg = el.closest('.fp-page'), p = readProfile(pg); if (!p) return;
  p.okcal = +($('#pf-okcal', pg).value) || 0; p.oprot = +($('#pf-oprot', pg).value) || 0;
  pg._dirty = false; S.profile = p; save(); refresh(); toast('Saved', 'success');
};
/* ---------- backups: versioned, checksummed, validated before anything is replaced ---------- */
const PRE_KEY = KEY + '.preimport', PRE_DAYS = 14;
async function sha256(str) { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch { return ''; } }
async function noticeBox(header, message) { const a = document.createElement('ion-alert'); Object.assign(a, { header, message, buttons: ['OK'] }); document.body.appendChild(a); await a.present(); await a.onDidDismiss(); a.remove(); }
function dataCounts(d) {
  const days = Object.keys(d.logs || {}).filter(k => (d.logs[k] || []).length).sort();
  return { days: days.length, entries: days.reduce((a, k) => a + d.logs[k].length, 0), from: days[0] || '', to: days[days.length - 1] || '', workouts: (d.workouts || []).length, weights: (d.weights || []).length, custom: (d.custom || []).length, meals: (d.meals || []).length, routines: (d.routines || []).length, visits: (d.visits || []).length + (d.health || []).length };
}
const isDay = k => /^\d{4}-\d{2}-\d{2}$/.test(k);
// a number, or numeric text (older data may hold "135")
const numLike = v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !isNaN(v))) && isFinite(+v);
const num = (v, max = 1e5) => numLike(v) && +v >= 0 && +v <= max;
/* Structure problems are errors (nothing is imported). Single bad numbers are repaired or set aside and reported,
   so one odd entry (e.g. a typed "-5 g protein") never blocks a whole restore. Returns { errors, warnings, counts, data, meta } */
function validateBackup(j) {
  const E = [], W = [];
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { errors: ['This is not a FitPlate backup.'], warnings: W };
  const { _meta, ...raw } = j, d = JSON.parse(JSON.stringify(raw));
  if (!d.logs && !d.workouts && !d.profile) E.push('No food logs, workouts or profile found.');
  if (d.v != null && d.v > 2) E.push(`It was made by a newer FitPlate (data version ${d.v}). Update the app first.`);
  let fixed = 0, dropped = 0;
  if (d.logs != null && (typeof d.logs !== 'object' || Array.isArray(d.logs))) E.push('Food logs are damaged.');
  else for (const [day, es] of Object.entries(d.logs || {})) {
    if (!isDay(day)) { E.push(`Food log has a bad date: "${String(day).slice(0, 20)}".`); break; }
    if (!Array.isArray(es)) { E.push(`Food log for ${day} is damaged.`); break; }
    d.logs[day] = es.filter(e => {
      if (!e || typeof e !== 'object' || typeof e.name !== 'string' || !numLike(e.k)) { dropped++; return false; }
      for (const m of ['k', 'p', 'c', 'f']) if (e[m] != null && !(numLike(e[m]) && +e[m] >= 0 && +e[m] <= 1e5)) { if (numLike(e[m])) { e[m] = clamp(+e[m], 0, 1e5); fixed++; } else { dropped++; return false; } }
      if (e.qty != null && !num(e.qty, 1e4)) { dropped++; return false; }
      return true;
    });
  }
  if (d.packs != null) { const ok = typeof d.packs === 'object' && !Array.isArray(d.packs); const clean = {}; if (ok) for (const [k, v] of Object.entries(d.packs)) if (typeof v === 'string' && /^[\w.-]{1,40}$/.test(k)) clean[k] = v; if (!ok || Object.keys(clean).length !== Object.keys(d.packs).length) W.push('The list of food packs was damaged and will be reset. Packs already on this phone stay.'); d.packs = clean; }
  const arr = ['weights', 'meals', 'custom', 'recent', 'workouts', 'routines', 'customEx', 'keyLifts', 'visits', 'health', 'missing', 'fav', 'favRest'];
  arr.forEach(k => { if (d[k] != null && !Array.isArray(d[k])) E.push(`"${k}" is damaged.`); });
  if (Array.isArray(d.weights)) { const n = d.weights.length; d.weights = d.weights.filter(w => w && isDay(w.d) && num(w.lb, 1500)); dropped += n - d.weights.length; }
  if (d.active != null && typeof d.active !== 'object') d.active = null;
  const bad = cleanRecords(d); dropped += bad; // workouts, routines, meals, gym days and the rest: only records of the right shape come in
  if (bad && !d.profile && !Object.values(d.logs || {}).some(es => es.length) && !(d.workouts || []).length && !(d.weights || []).length) E.push('Everything in it is damaged.');
  if (d.measures != null) { const ok = typeof d.measures === 'object' && !Array.isArray(d.measures), k = ok && +d.measures.katori; d.measures = ok && k >= 50 && k <= 600 ? { katori: k } : {}; if (!ok) W.push('Household measures were damaged and will be reset.'); }
  ['fav', 'favRest'].forEach(k => { if (Array.isArray(d[k])) d[k] = d[k].filter(x => typeof x === 'string').slice(0, 300); });
  if (Array.isArray(d.custom)) { const n = d.custom.length; d.custom = d.custom.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string' && numLike(c.k)); dropped += n - d.custom.length; }
  if (d.profile != null && (typeof d.profile !== 'object' || !(+d.profile.age > 0))) E.push('The profile is damaged.');
  if (fixed) W.push(`${plural(fixed, 'negative number')} will be set to 0.`);
  if (dropped) W.push(`${plural(dropped, 'damaged record')} will be left out.`);
  if (!_meta) W.push('This older backup has no checksum, so it cannot be checked for damage.');
  else if (!_meta.sha256) W.push('This backup has no checksum, so it cannot be checked for damage.');
  return { errors: E, warnings: W, counts: dataCounts(d), data: d, raw, meta: _meta };
}
ACT.exportData = async () => {
  const data = JSON.parse(JSON.stringify(S)); delete data._meta;
  const body = JSON.stringify(data), _meta = { app: 'FitPlate', format: 1, appVersion: APP_VERSION, dataVersion: S.v, created: new Date().toISOString(), counts: dataCounts(data), sha256: await sha256(body) };
  const out = JSON.stringify({ ...data, _meta }, null, 1), name = `fitplate-backup-${ymd()}.json`;
  const file = new File([out], name, { type: 'application/json' });
  const done = () => { S.lastBackup = ymd(); clearRecovery(); save(); refresh(); }; // a fresh backup replaces the on-phone recovery copy
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'FitPlate backup' }); done(); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(file), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  S.lastBackup = ymd(); save(); refresh(); // a download cannot report whether it was saved, so the import recovery copy (if any) is kept until it expires
};
function countsLine(c) { return [!c.days && c.entries && plural(c.entries, 'food entry').replace('entrys', 'entries'), c.days && `${plural(c.days, 'day')} of food (${plural(c.entries, 'entry').replace('entrys', 'entries')}${c.from ? `, ${fmtDate(c.from, { month: 'short', day: 'numeric', year: 'numeric' })} to ${fmtDate(c.to, { month: 'short', day: 'numeric', year: 'numeric' })}` : ''})`, c.workouts && plural(c.workouts, 'workout'), c.weights && plural(c.weights, 'weigh-in'), c.custom && plural(c.custom, 'custom food'), c.meals && plural(c.meals, 'saved meal'), c.routines && plural(c.routines, 'routine'), c.visits && plural(c.visits, 'gym visit')].filter(Boolean).join(', ') || 'no records'; }
// write the whole state and reload; nothing in memory may save over it afterwards (e.g. a rest timer tick)
function replaceAllAndReload(text) { SAVE_BLOCKED = true; try { localStorage.setItem(KEY, text); } catch (e) { SAVE_BLOCKED = false; throw e; } location.reload(); }
/* imports go through here: validate, preview, keep a recovery copy, then replace */
async function importBackupText(text) {
  let j; try { j = JSON.parse(text); } catch { await noticeBox('Backup not imported', 'That file is not a FitPlate backup (not valid JSON). Nothing on this phone was changed.'); return false; }
  const v = validateBackup(j);
  if (v.errors.length) { await noticeBox('Backup not imported', v.errors.slice(0, 3).join(' ') + ' Nothing on this phone was changed.'); return false; }
  if (v.meta && v.meta.sha256) { const h = await sha256(JSON.stringify(v.raw)); if (h && h !== v.meta.sha256) { await noticeBox('Backup not imported', 'The file was changed or damaged after it was exported (checksum mismatch). Nothing on this phone was changed.'); return false; } }
  const when = v.meta && v.meta.created ? ` Exported ${new Date(v.meta.created).toLocaleDateString()}${v.meta.appVersion ? ` from FitPlate ${v.meta.appVersion}` : ''}.` : '';
  const cur = dataCounts(S), empty = !cur.days && !cur.workouts && !cur.weights && !cur.custom;
  const how = empty ? 'replace' : await actionSheet(`The backup has ${countsLine(v.counts)}.${when}`, [{ text: 'Add to what is on this phone', data: 'merge' }, { text: 'Replace everything on this phone', data: 'replace', danger: true }]);
  if (!how) return false;
  const merged = how === 'merge' ? mergeState(S, v.data) : null;
  const msg = merged
    ? `Adds ${countsLine(merged.added) || 'nothing new'} from the backup. Nothing on this phone is changed or removed; where both have the same day's weigh-in or the same item, this phone's copy is kept.${v.warnings.length ? ' ' + v.warnings.join(' ') : ''} A recovery copy of the current data is kept for ${PRE_DAYS} days (or until your next export), so you can undo this from Profile.`
    : `The backup has ${countsLine(v.counts)}.${when}${v.warnings.length ? ' ' + v.warnings.join(' ') : ''} It replaces what is on this phone now (${countsLine(cur)}). A recovery copy of the current data is kept for ${PRE_DAYS} days (or until your next export), so you can undo this from Profile.`;
  if (!(await confirmBox(merged ? 'Add this backup to your data?' : 'Replace data with this backup?', msg, merged ? 'Add' : 'Import', !merged))) return false;
  const now = localStorage.getItem(KEY);
  try { clearRecovery(); if (now) { localStorage.setItem(PRE_KEY, now); localStorage.setItem(PRE_KEY + '.at', new Date().toISOString()); } }
  catch { clearRecovery(); if (!(await confirmBox('No room for a recovery copy', 'This phone has no space to keep a copy of the current data. Export a backup first if you might need it. Import anyway?', 'Import anyway', true))) return false; }
  let next;
  if (merged) next = merged.state;
  else {
    next = Object.assign(blank(), v.data); delete next._meta; delete next.active;
    if (v.data.active && typeof v.data.active === 'object' && Array.isArray(v.data.active.ex)) next.active = v.data.active;
  }
  try { replaceAllAndReload(JSON.stringify(next)); }
  catch (e) { clearRecovery(); if (now) try { localStorage.setItem(KEY, now); } catch { } toast(/quota/i.test(e && e.name + e.message) ? 'Not enough storage on this phone for that backup. Nothing was changed.' : 'Import failed: ' + (e && e.message || e), 'danger'); return false; }
  return true;
}
/* merge: everything on this phone stays as it is; the backup only adds what is not here yet.
   Food entries match by id (or by the same food, amount and meal on that day), workouts and foods by id, weigh-ins by day. */
function mergeState(cur, inc) {
  const out = JSON.parse(JSON.stringify(cur)), added = { days: 0, entries: 0, workouts: 0, weights: 0, custom: 0 };
  delete out._meta;
  const sig = e => [e.fid || '', e.name, e.qty, e.meal, e.k].join('|');
  const ids = new Set(Object.values(out.logs).flat().map(e => e && e.id).filter(Boolean)); // across every day: an entry moved to another day keeps its id
  for (const d of Object.keys(inc.logs || {})) {
    const have = out.logs[d] || [], sigs = new Set(have.map(sig));
    const add = (inc.logs[d] || []).filter(e => !(e.id && ids.has(e.id)) && !sigs.has(sig(e)));
    add.forEach(e => e.id && ids.add(e.id));
    if (add.length) { if (!have.length) added.days++; out.logs[d] = [...have, ...add]; added.entries += add.length; }
  }
  const byKey = (k, key, cnt) => { const have = new Set((out[k] || []).map(key)); const add = (inc[k] || []).filter(x => x && !have.has(key(x))); if (add.length) { out[k] = [...(out[k] || []), ...add]; if (cnt) added[cnt] += add.length; } };
  byKey('workouts', w => w.id, 'workouts'); byKey('weights', w => w.d, 'weights'); byKey('custom', c => c.id, 'custom');
  byKey('routines', r => r.id); byKey('meals', m => m.id); byKey('customEx', x => x.id); byKey('visits', JSON.stringify); byKey('health', JSON.stringify);
  if (!out.gym && inc.gym) out.gym = inc.gym;
  out.weights.sort((a, b) => a.d.localeCompare(b.d)); out.workouts.sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  ['fav', 'favRest'].forEach(k => { out[k] = [...new Set([...(out[k] || []), ...(inc[k] || [])])].slice(0, 300); });
  if (!out.profile && inc.profile) out.profile = inc.profile;
  return { state: out, added };
}
/* CSV: every text cell that a spreadsheet could read as a formula (= + - @, tab, return) is prefixed with ' so it stays text */
// a number typed into a set field ("-40" on an assisted machine) is written as a number, not as text
function csvCell(v) { if (v == null) return ''; let t = String(v); if (typeof v === 'string' && /^[+-]?\d+(\.\d+)?$/.test(t.trim())) t = String(+t); else if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }
function csvText(rows) { return rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n'; }
function csvRows(kind) {
  if (kind === 'food') return [['date', 'meal', 'food', 'amount', 'servings', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'source'],
    ...Object.keys(S.logs).sort().flatMap(d => S.logs[d].map(e => { const t = etot(e); return [d, e.meal, e.name, e.s || '', e.qty || 1, r1(t.k), r1(t.p), r1(t.c), r1(t.f), e.src || '']; }))];
  if (kind === 'weight') return [['date', 'weight_lb'], ...S.weights.map(w => [w.d, w.lb])];
  return [['date', 'workout', 'exercise', 'set', 'kind', 'weight_lb', 'reps', 'seconds', 'distance', 'note'],
    ...S.workouts.flatMap(w => w.ex.flatMap(x => x.sets.filter(q => q.done).map((q, j) => [w.date, w.name, exFull(x.eid), j + 1, q.kind === 'w' ? 'warm-up' : q.kind === 'd' ? 'drop' : q.kind === 'f' ? 'failure' : 'working', q.w, q.r, q.t, q.d, x.note || ''])))];
}
ACT.exportCsv = async () => {
  const k = await actionSheet('Export as CSV', [{ text: 'Food log', data: 'food' }, { text: 'Weigh-ins', data: 'weight' }, { text: 'Workouts (done sets)', data: 'lifts' }]); if (!k) return;
  const rows = csvRows(k); if (rows.length < 2) { toast('Nothing to export yet'); return; }
  const name = `fitplate-${k === 'food' ? 'food-log' : k === 'weight' ? 'weigh-ins' : 'workouts'}-${ymd()}.csv`, file = new File([csvText(rows)], name, { type: 'text/csv' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(file), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000);
};
ACT.importData = () => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json';
  i.onchange = async () => { const f = i.files && i.files[0]; if (!f) return; if (f.size > 50e6) { toast('That file is too large to be a FitPlate backup', 'danger'); return; } importBackupText(await f.text()); };
  i.click();
};
function preImport() { const data = localStorage.getItem(PRE_KEY), at = localStorage.getItem(PRE_KEY + '.at'); return data && at ? { data, at } : null; }
function clearRecovery() { try { localStorage.removeItem(PRE_KEY); localStorage.removeItem(PRE_KEY + '.at'); } catch { } }
// recovery copies expire, so they never keep half of the phone's storage for good
function pruneRecovery() { const x = preImport(); if (x && (Date.now() - new Date(x.at).getTime()) / DAY > PRE_DAYS) clearRecovery(); }
pruneRecovery();
ACT.undoImport = async () => {
  const x = preImport(); if (!x) return;
  let c = ''; try { c = countsLine(dataCounts(JSON.parse(x.data))); } catch { }
  if (!(await confirmBox('Restore data from before the import?', `This puts back the data that was on this phone on ${new Date(x.at).toLocaleString()} (${c}). The imported data is replaced, and so is anything you logged or changed since the import.`, 'Restore', true))) return;
  try { const d = x.data; clearRecovery(); replaceAllAndReload(d); } catch (e) { toast('Restore failed: ' + (e && e.message || e), 'danger'); }
};
/* copies of saved data that could not be read at startup: never deleted automatically (they may be the only copy) */
const unreadableKeys = () => Object.keys(localStorage).filter(k => k.startsWith(KEY + '.unreadable-'));
ACT.unreadable = async () => {
  const k = unreadableKeys()[0]; if (!k) return;
  const raw = localStorage.getItem(k) || '', kb = Math.round(raw.length / 1024);
  const r = await actionSheet(`Unreadable data copy (${kb} KB, ${new Date(+k.split('-').pop()).toLocaleDateString()})`, [{ text: 'Save it as a file', data: 'save' }, { text: 'Delete it', data: 'del', danger: true }]);
  if (r === 'save') { const f = new File([raw], `fitplate-unreadable-${ymd()}.txt`, { type: 'text/plain' }); const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  if (r === 'del' && await confirmBox('Delete the copy?', 'It cannot be recovered afterwards.', 'Delete', true)) { localStorage.removeItem(k); refresh(); }
};
/* the user's own katori: scales every "katori" portion; logged days keep their numbers */
ACT.setKatori = async () => {
  const v = await promptBox('My katori', { type: 'number', value: String(S.measures.katori || KATORI_STD), message: `How many grams of dal or sabzi does your usual katori hold? FitPlate's standard katori is ${KATORI_STD} g. Fill it with water and weigh it if you are unsure (1 ml of water is 1 g).`, ok: 'Save' });
  if (v == null || v === '') return; const k = Math.round(+v);
  if (!(k >= 50 && k <= 600)) { toast('Enter between 50 and 600 g', 'warning'); return; }
  if (k === KATORI_STD) delete S.measures.katori; else S.measures.katori = k;
  FOODS.forEach(f => { if (f.per && f.u !== undefined && !f.pack) Object.assign(f, withUnit(f, f.u)); });
  save(); toast(`Katori set to ${k} g`); refresh();
};
ACT.showMissing = () => openModal({
  title: 'Foods not found', end: `<ion-button data-act="closeTop">Done</ion-button>`, props: { _live: true },
  render: () => S.missing.length ? `<ion-list inset="true" class="inset">${S.missing.map(x => `<ion-item-sliding><ion-item><ion-label><div class="it-t">${esc(x.q)}</div><div class="it-s">${x.n > 1 ? `${x.n} times · ` : ''}last ${relDay(x.t)}</div></ion-label></ion-item><ion-item-options side="end"><ion-item-option color="danger" data-act="delMissing" data-q="${esc(x.q)}">${ic('trash')}</ion-item-option></ion-item-options></ion-item-sliding>`).join('')}</ion-list>
    <div class="pad"><ion-button expand="block" data-act="exportMissing">${ic('share', 'sm')}&nbsp; Share the list</ion-button><ion-button expand="block" fill="clear" color="danger" data-act="clearMissing">Clear list</ion-button></div>
    <div class="muted xs center pad">This list stays on this phone. Share it only if you want these foods added to FitPlate. It contains just the search words.</div>`
    : `<div class="empty">${ic('search')}<br>Nothing noted yet. When a search doesn't find your food, tap <b>Note as missing</b> under the results.</div>`
});
ACT.delMissing = el => { S.missing = S.missing.filter(x => x.q !== el.dataset.q); save(); refresh(); };
ACT.clearMissing = async () => { if (await confirmBox('Clear the list?', '', 'Clear', true)) { S.missing = []; save(); refresh(); } };
ACT.exportMissing = async () => {
  const text = ['FitPlate: foods not found', ...S.missing.map(x => `${x.q}${x.n > 1 ? ` (${x.n}×)` : ''}`)].join(String.fromCharCode(10));
  if (navigator.share) { try { await navigator.share({ title: 'FitPlate: foods not found', text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast('Copied the list'); } catch { toast('Could not share the list', 'danger'); }
};
/* ---------- optional food packs ---------- */
const PACKUI = { man: null, err: '', busy: '', got: 0, total: 0, ctl: null };
async function fetchManifest() {
  try { const r = await fetch('packs/manifest.json', { cache: 'no-store' }); if (!r.ok) throw 0; const m = await r.json(); if (!m || !Array.isArray(m.packs)) throw 0; PACKUI.man = m; PACKUI.err = ''; }
  catch { PACKUI.err = navigator.onLine === false ? 'You are offline. Connect to the internet to download or update a pack.' : 'Could not reach the pack list. Try again later.'; }
  refresh();
}
async function sha256Bytes(buf) { const b = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function packsHtml() {
  const man = (PACKUI.man && PACKUI.man.packs) || [], ids = [...new Set([...man.map(p => p.id), ...Object.keys(S.packs || {}), ...Object.keys(PACKS)])];
  if (!ids.length) return `<div class="empty">${PACKUI.err ? esc(PACKUI.err) : 'Loading the list of packs…'}</div>`;
  return `<ion-list inset="true" class="inset">${ids.map(id => {
    const m = man.find(p => p.id === id), on = (S.packs || {})[id] || PACKS[id], got = PACKS[id], newer = !!(m && got && (m.sha256 !== got.sha || m.version !== got.version));
    const size = m ? `${(m.bytes / 1048576).toFixed(1)} MB download · ${fmt(m.count)} foods` : '';
    const pct = PACKUI.total ? Math.min(100, Math.round(PACKUI.got / PACKUI.total * 100)) : 0;
    const status = PACKUI.busy === id ? (PACKUI.got && PACKUI.got >= PACKUI.total ? 'Checking and saving…' : `Downloading… ${(PACKUI.got / 1048576).toFixed(1)} of ${(PACKUI.total / 1048576).toFixed(1)} MB`) : got ? `Added · ${fmt(got.count)} foods${newer ? ` · update available (${size})` : ''}` : on ? `Not downloaded on this phone yet${m ? ` · ${size}` : ''}` : size;
    const add = m && (!got || newer) ? `<ion-button slot="end" data-act="packAdd" data-id="${esc(id)}">${got ? 'Update' : on ? 'Download' : 'Add'}</ion-button>` : '';
    const rem = on ? `<ion-button slot="end" fill="clear" color="danger" data-act="packRemove" data-id="${esc(id)}">Remove</ion-button>` : '';
    return `<ion-item><ion-label class="ion-text-wrap"><div class="it-t">${esc(m ? m.title : id)}</div>${m ? `<div class="it-s">${esc(m.about)}</div>` : ''}<div class="it-s">${status}</div>${m ? `<div class="it-s">Source: ${esc(m.attribution)} · ${esc(m.license)}</div>` : ''}${PACKUI.busy === id ? `<div class="pbar" role="progressbar" aria-label="Download progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>` : ''}</ion-label>${PACKUI.busy ? (PACKUI.busy === id && PACKUI.ctl ? `<ion-button slot="end" fill="clear" data-act="packCancel">Cancel</ion-button>` : '') : add + rem}</ion-item>`;
  }).join('')}</ion-list>${PACKUI.err ? `<div class="muted xs center pad">${esc(PACKUI.err)}</div>` : ''}
  <div class="muted xs center pad">A pack is downloaded once and kept on this phone, so it works offline. It holds food data only, never your logs, and isn't part of backups. Foods you already logged keep their numbers if you remove a pack. Label values come from manufacturers; check the package when it matters.</div>`;
}
ACT.showPacks = () => { fetchManifest(); PACKS_READY.then(refresh); return openModal({ title: 'Food packs', end: `<ion-button data-act="closeTop">Done</ion-button>`, props: { _live: true }, render: packsHtml }); };
// streams the download so the sheet can show progress; Cancel aborts it and nothing is changed
async function packFetch(m) {
  const ctl = PACKUI.ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const r = await fetch('packs/' + encodeURIComponent(m.file), { cache: 'no-store', signal: ctl ? ctl.signal : undefined }); if (!r.ok) throw new Error(`The download failed (${r.status}). Nothing was changed.`);
  PACKUI.total = m.bytes || +r.headers.get('content-length') || 0; // the manifest size: Content-Length is the compressed size when the server gzips
  if (!r.body || !r.body.getReader) return r.arrayBuffer();
  const rd = r.body.getReader(), parts = []; let last = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    parts.push(value); PACKUI.got += value.length;
    if (Date.now() - last > 250) { last = Date.now(); refresh(); }
  }
  const buf = new Uint8Array(PACKUI.got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  PACKUI.ctl = null; PACKUI.got = PACKUI.total || PACKUI.got; refresh();
  return buf.buffer;
}
ACT.packCancel = () => { if (PACKUI.ctl) PACKUI.ctl.abort(); };
ACT.packAdd = async el => {
  const id = el.dataset.id, m = PACKUI.man && PACKUI.man.packs.find(p => p.id === id); if (!m || PACKUI.busy) return;
  PACKUI.busy = id; PACKUI.got = 0; PACKUI.total = m.bytes || 0; refresh(); let retry = false, stored = false;
  try {
    await PACKS_READY; // the copy on this phone may still be loading
    if (PACKS[id] && PACKS[id].sha === m.sha256) { toast('This pack is already on this phone'); return; }
    if (!(window.crypto && crypto.subtle)) throw new Error('This page can’t check downloads (it needs https). Nothing was changed.');
    const buf = await packFetch(m);
    if (await sha256Bytes(buf) !== m.sha256) throw new Error('The download was incomplete or damaged (checksum mismatch). Nothing was changed.');
    const text = new TextDecoder().decode(buf), pk = JSON.parse(text); if (pk.id !== id || !Array.isArray(pk.rows)) throw new Error('The pack file has unexpected contents. Nothing was changed.');
    await packPut(id, { version: pk.version, sha256: m.sha256, data: text }); // stored first; the foods switch over only after it is safely saved
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    stored = true; if (PACKS[id]) dropPack(id);
    const n = addPack(pk, m.sha256); (S.packs = S.packs || {})[id] = pk.version; save();
    toast(`Added ${fmt(n)} packaged foods`, 'success');
  } catch (e) {
    if (e && e.name === 'AbortError') toast('Download cancelled. Nothing was changed.');
    else {
      const msg = stored ? 'The pack was saved but could not be loaded' + (e && e.message ? ` (${e.message})` : '') + '. Try again, or reopen the app.' : e && e.name === 'TypeError' ? (navigator.onLine === false ? 'You are offline.' : 'The connection dropped.') + ' Nothing was changed.' : (e && e.message) || 'Storage failed. Nothing was changed.';
      PACKUI.busy = ''; refresh(); retry = await confirmBox('Could not add the pack', msg, 'Try again');
    }
  } finally { PACKUI.busy = ''; PACKUI.ctl = null; PACKUI.got = PACKUI.total = 0; refresh(); }
  if (retry) ACT.packAdd(el);
};
ACT.packRemove = async el => {
  const id = el.dataset.id; if (PACKUI.busy) return;
  if (!await confirmBox('Remove this pack?', 'Its foods leave search. Foods you already logged keep their numbers. You can add it again later.', 'Remove', true)) return;
  await PACKS_READY; // don't let a pack still loading come back after removal
  try { await packDel(id); } catch (e) { noticeBox('Could not remove the pack', ((e && e.message) || 'Storage failed.') + ' Nothing was changed. Try again.'); return; }
  dropPack(id); if (S.packs) delete S.packs[id]; save(); refresh();
};
ACT.eraseAll = async () => { if (await confirmBox('Erase everything?', 'All food logs, weigh-ins and workouts on this phone will be deleted, including recovery copies. Export a backup first if unsure.', 'Erase', true)) { SAVE_BLOCKED = true; Object.keys(localStorage).filter(k => k === KEY || k.startsWith(KEY + '.')).forEach(k => localStorage.removeItem(k)); try { await new Promise(res => { const q = indexedDB.deleteDatabase('fitplate-packs'); q.onsuccess = q.onerror = q.onblocked = res; setTimeout(res, 3000); }); } catch { } location.reload(); } };

/* ---------- install guide ---------- */
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let BIP = null; window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); BIP = e; });
async function showInstall(force) {
  const m = await openModal({
    noHeader: true, canDismiss: true,
    render: () => `<div class="gate"><div class="logo"></div><h1>Install FitPlate</h1><div class="muted">Open it from your home screen so it runs full-screen like a real app, works offline, and keeps your data safe.</div>
      ${isIOS() ? `<div class="steps"><div><span class="n">1</span><span>Tap the <b>Share</b> button ${ic('share', 'sm')} in Safari's toolbar</span></div><div><span class="n">2</span><span>Scroll down and tap <b>Add to Home Screen</b> ${ic('plusbox', 'sm')}</span></div><div><span class="n">3</span><span>Tap <b>Add</b>, then open <b>FitPlate</b> from your home screen</span></div></div>`
        : `<div class="steps"><div><span class="n">1</span><span>${BIP ? 'Tap <b>Install</b> below' : 'Tap the browser menu <b>⋮</b>'}</span></div><div><span class="n">2</span><span>${BIP ? 'Confirm' : 'Choose <b>Install app</b> or <b>Add to Home screen</b>'}</span></div><div><span class="n">3</span><span>Open <b>FitPlate</b> from your home screen</span></div></div>
        ${BIP ? `<ion-button expand="block" class="big" data-act="doInstall">Install</ion-button>` : ''}`}
      <ion-button expand="block" fill="clear" data-act="closeTop">${force ? 'Continue in browser' : 'Close'}</ion-button></div>`
  });
}
ACT.showInstall = () => showInstall(false);
ACT.doInstall = async el => { if (!BIP) return; BIP.prompt(); await BIP.userChoice; BIP = null; closeModal(el); };

/* ---------- onboarding ---------- */
async function onboarding() {
  let ok = false;
  const m = await openModal({
    noHeader: true, canDismiss: async () => ok,
    render: () => `<div class="gate" style="padding-bottom:10px"><div class="logo"></div><h1>Welcome to FitPlate</h1><div class="muted">A one-time setup. FitPlate uses it to estimate your calories and protein.</div></div>${profileForm(null)}<div class="pad"><ion-button expand="block" class="big" data-act="finishSetup">Start</ion-button></div><div style="height:40px"></div>`
  });
  ACT.finishSetup = el => { const p = readProfile(m); if (!p) return; S.profile = p; S.weights = S.weights.filter(x => x.d !== ymd()).concat({ d: ymd(), lb: p.lb }); save(); ok = true; m.dismiss(); refresh(); toast('All set', 'success'); };
}

/* ---------- boot ---------- */
(async function boot() {
  $$('.tb-ic').forEach(s => s.innerHTML = ic(s.dataset.ic));
  await Promise.all(['ion-nav', 'ion-tabs', 'ion-modal', 'ion-content'].map(t => customElements.whenDefined(t)));
  performance.mark('fp-defined');
  const roots = { today: todayPage, eat: eatPage, lifts: liftsPage, progress: progressPage, me: mePage };
  // build the Today tab first so it can show at once; the other tabs fill in alongside
  const settle = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
  const safePage = (k, fn) => { try { return fn(); } catch (e) { console.error(e); const d = document.createElement('div'); d.className = 'ion-padding'; d.textContent = 'This page could not be shown. Your data is kept; export a backup from Profile.'; return d; } };
  const first = $('#nav-today').setRoot(safePage('today', todayPage), null, { animated: false });
  const rest = Object.entries(roots).filter(([k]) => k !== 'today').map(([k, fn]) => $('#nav-' + k).setRoot(safePage(k, fn), null, { animated: false }));
  const tabs = $('#tabs');
  tabs.addEventListener('ionTabsDidChange', () => refresh());
  await settle(first, 1500); performance.mark('fp-today');
  await settle(tabs.select('today'), 600); performance.mark('fp-select');
  setTimeout(() => $('#boot').classList.add('gone'), 120);
  setTimeout(() => $('#boot').remove(), 500);
  await settle(Promise.all(rest), 1500); performance.mark('fp-rest');
  updateWorkoutBar();
  loadPacks().then(() => { if (Object.keys(PACKS).length) refresh(); }); // optional food packs, from this phone's storage
  if (LOAD_ERR) await noticeBox('Data problem', LOAD_ERR);
  if (!S.profile) await onboarding();
  else if (!isStandalone() && window.matchMedia('(pointer: coarse)').matches && !sessionStorage.getItem('fp.gate')) { sessionStorage.setItem('fp.gate', '1'); showInstall(true); }
  if (S.active && S.profile) openWorkout();
  if (S.profile) { handleLaunchParams(); checkGym(); }
  let lastDay = ymd();
  const dayRoll = () => { if (ymd() === lastDay) return false; if (U.date === lastDay) U.date = ymd(); lastDay = ymd(); return true; };
  setInterval(() => { if (!document.hidden && dayRoll()) refresh(); }, 60000); // open past midnight: new entries go to the new day
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { dayRoll(); refresh(); tickWorkout(); checkGym(); } });
  // warm up lazily loaded Ionic components so they are cached for offline use
  setTimeout(() => ['ion-alert', 'ion-action-sheet', 'ion-toast', 'ion-select', 'ion-select-option', 'ion-range', 'ion-segment', 'ion-segment-button', 'ion-checkbox', 'ion-toggle', 'ion-searchbar', 'ion-item-sliding', 'ion-item-options', 'ion-item-option', 'ion-note', 'ion-footer', 'ion-back-button', 'ion-input', 'ion-select-popover', 'ion-picker-legacy'].forEach(t => { const e = document.createElement(t); e.style.display = 'none'; document.body.appendChild(e); setTimeout(() => e.remove(), 3000); }), 2500);
})();
/* ---------- app updates: a downloaded update is switched in only at a safe moment ---------- */
const SW = { reg: null, reloading: false };
// safe = no workout in progress, no sheet or dialog open, nothing being typed
const updateSafe = () => !S.active && !$$('.fp-page').some(p => p._dirty) && !$$('ion-modal, ion-alert, ion-action-sheet').length && !(document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName));
function applyUpdate(force) {
  const w = SW.reg && SW.reg.waiting; if (!w || (!force && !updateSafe())) return false;
  w.postMessage('skipWaiting'); return true;
}
let UPD_SHOWN = false;
function offerUpdate() {
  if (!SW.reg || !SW.reg.waiting) return;
  if (applyUpdate()) return;
  if (UPD_SHOWN || S.active) return; // during a workout, wait until it is finished
  UPD_SHOWN = true;
  const t = document.createElement('ion-toast');
  Object.assign(t, { message: 'A FitPlate update is ready', duration: 0, position: 'top', color: 'dark', cssClass: 'fp-toast', buttons: [{ text: 'Update', handler: () => applyUpdate(true) }, { text: 'Later', role: 'cancel' }] });
  document.body.appendChild(t); t.present(); t.addEventListener('didDismiss', () => setTimeout(() => t.remove(), 0));
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || localStorage.getItem('fp.devsw'))) {
  // first install: the new worker takes control of an already-current page, no reload needed; later updates reload once
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!SW.hadController) { SW.hadController = true; return; } if (SW.reloading) return; SW.reloading = true; location.reload(); });
  SW.hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    SW.reg = reg;
    const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(); });
    if (reg.waiting) offerUpdate();
    watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
  }).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden && SW.reg) { if (SW.reg.waiting) offerUpdate(); else SW.reg.update().catch(() => {}); } });
}
window.offerUpdate = offerUpdate;

// mark the Profile page dirty while its form is being edited, so refresh() doesn't wipe it
document.addEventListener('ionInput', e => { const pg = e.target.closest && e.target.closest('.fp-page'); if (pg && pg.closest('#nav-me') && e.target.closest('ion-input')) pg._dirty = true; });
document.addEventListener('ionChange', e => { const pg = e.target.closest && e.target.closest('.fp-page'); if (pg && pg.closest('#nav-me') && e.target.closest('ion-select,ion-segment,ion-input,ion-datetime') && !e.target.closest('[data-chg]')) pg._dirty = true; });
