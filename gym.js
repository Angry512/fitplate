'use strict';
/* FitPlate gym: location check-in, Apple Health workout import, gym calendar, plate calculator. */
Object.assign(ICONS, {
  pin: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  heart: '<path d="M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z"/>',
  plates: '<rect x="2" y="10.5" width="20" height="3" rx="1"/><rect x="5" y="5" width="3" height="14" rx="1"/><rect x="16" y="5" width="3" height="14" rx="1"/><rect x="9" y="7" width="2" height="10" rx="1"/><rect x="13" y="7" width="2" height="10" rx="1"/>',
  cal: '<rect x="3" y="4.5" width="18" height="17" rx="3"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>'
});
S.visits = S.visits || []; S.health = S.health || []; S.gym = S.gym || null; S.plates = S.plates || { bar: 45, have: [45, 35, 25, 10, 5, 2.5] };

/* ---------- activity per day (FitPlate workouts + gym check-ins + Apple Health workouts) ---------- */
function dayActivity(d) {
  return {
    lifts: S.workouts.filter(w => w.date === d),
    visit: S.visits.find(v => v.d === d),
    health: S.health.filter(h => h.d === d)
  };
}
function activeDays(from, to) {
  const set = new Set();
  S.workouts.forEach(w => w.date >= from && w.date <= to && set.add(w.date));
  S.visits.forEach(v => v.d >= from && v.d <= to && set.add(v.d));
  S.health.forEach(h => h.d >= from && h.d <= to && (GYM_TYPES.test(h.type) || /planet/i.test(h.src || '')) && set.add(h.d));
  return set;
}
const weekStart = d => addDays(d, -((parseD(d).getDay() + 6) % 7));

/* ---------- location check-in ---------- */
function distM(a, b) { const R = 6371000, r = x => x * Math.PI / 180, dl = r(b.lat - a.lat), dn = r(b.lon - a.lon); const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
const getPos = (maxAge = 120000) => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), no, { enableHighAccuracy: true, timeout: 12000, maximumAge: maxAge }) : no(new Error('no geolocation')));
function checkIn(src) {
  const d = ymd();
  if (S.visits.some(v => v.d === d)) return false;
  S.visits.push({ d, t: Date.now(), src }); save(); haptic();
  const name = S.gym ? S.gym.name : 'the gym';
  if (S.gym && S.gym.auto && !S.active && !S.workouts.some(w => w.date === d)) { toast(`Checked in at ${name}. Workout started.`, 'success'); startWorkout({ name }); }
  else toast(`Checked in at ${name}`, 'success');
  refresh(); return true;
}
let lastGymCheck = 0;
async function checkGym() {
  if (!S.gym || !S.profile || Date.now() - lastGymCheck < 10 * 60000 || S.visits.some(v => v.d === ymd())) return;
  lastGymCheck = Date.now();
  try {
    // never pop a location prompt on launch: auto check-in only runs once location is already allowed
    const p = navigator.permissions ? await navigator.permissions.query({ name: 'geolocation' }).catch(() => null) : null;
    if (!p || p.state !== 'granted' || S.gym.auto === false) return;
    const pos = await getPos();
    if (distM(pos, S.gym) <= Math.max(200, Math.min(pos.acc || 0, 500))) checkIn('location');
  } catch { }
}
window.checkGym = checkGym;
ACT.setGym = async () => {
  toast('Finding your location…');
  try {
    const pos = await getPos(0);
    const name = S.gym ? S.gym.name : await promptBox('Name this gym', { value: 'Planet Fitness' });
    if (name == null) return;
    S.gym = { lat: pos.lat, lon: pos.lon, name: name.trim() || 'Gym', auto: S.gym ? S.gym.auto : true };
    save(); refresh(); toast(`Saved ${S.gym.name}. You're checked in automatically when you open FitPlate there.`, 'success');
    if (!S.visits.some(v => v.d === ymd()) && await confirmBox('Check in now?', `Log today as a gym visit at ${S.gym.name}?`, 'Check in')) checkIn('manual');
  } catch (e) { toast(e && e.code === 1 ? 'Location is blocked. Allow it in Settings › Privacy › Location Services › Safari Websites.' : 'Could not get your location. Try again outdoors or near a window.', 'danger'); }
};
CHG.gymAuto = el => { if (S.gym) { S.gym.auto = el.checked; save(); } };
ACT.gymRename = async () => { const v = await promptBox('Gym name', { value: S.gym.name }); if (v) { S.gym.name = v.trim(); save(); refresh(); } };
ACT.gymRemove = async () => { if (await confirmBox('Remove gym?', 'Automatic check-ins stop. Past visits stay.', 'Remove', true)) { S.gym = null; save(); refresh(); } };
ACT.checkInNow = () => { if (!checkIn('manual')) toast('Already checked in today'); };
function gymSettingsHtml() {
  return `<div class="sec-title">Gym check-in</div>
  <ion-list inset="true" class="inset">${S.gym ? `
    <ion-item button data-act="gymRename"><span slot="start">${ic('pin')}</span><ion-label>${esc(S.gym.name)}<div class="it-s">Checks you in when you open FitPlate within about 200 m of the saved spot</div></ion-label></ion-item>
    <ion-item><ion-toggle data-chg="gymAuto" ${S.gym.auto ? 'checked' : ''}>Start a workout on check-in</ion-toggle></ion-item>
    <ion-item button data-act="setGym"><ion-label>Update location (stand inside the gym)</ion-label></ion-item>
    <ion-item button data-act="gymRemove"><ion-label color="danger">Remove gym</ion-label></ion-item>` :
    `<ion-item button data-act="setGym"><span slot="start">${ic('pin')}</span><ion-label>Save my gym's location<div class="it-s">Do this once while you're inside Planet Fitness</div></ion-label></ion-item>`}
  </ion-list>
  <ion-list inset="true" class="inset"><ion-item button data-act="pfHelp"><span slot="start">${ic('upload')}</span><ion-label>Planet Fitness check-ins<div class="it-s">${S.visits.length ? `${plural(S.visits.length, 'gym day')} recorded · ` : ''}add past visits or import a check-in file</div></ion-label></ion-item></ion-list>
  <div class="muted xs pad">Planet Fitness doesn't share check-ins with other apps, so FitPlate uses your phone's location while FitPlate is open. Nothing leaves your phone.</div>`;
}

/* ---------- Apple Health import (export.zip from the Health app, or export.xml) ---------- */
const HK_NAMES = { TraditionalStrengthTraining: 'Strength training', FunctionalStrengthTraining: 'Functional strength', HighIntensityIntervalTraining: 'HIIT', Elliptical: 'Elliptical', StairClimbing: 'Stair climbing', Stairs: 'Stairs', Walking: 'Walk', Running: 'Run', Cycling: 'Cycling', Rowing: 'Rowing', CoreTraining: 'Core training', Flexibility: 'Flexibility', MixedCardio: 'Mixed cardio', Yoga: 'Yoga', Swimming: 'Swim', Other: 'Workout', CrossTraining: 'Cross training', Cooldown: 'Cooldown', Basketball: 'Basketball', Soccer: 'Soccer', Hiking: 'Hike' };
const hkName = t => { t = (t || '').replace('HKWorkoutActivityType', ''); return HK_NAMES[t] || t.replace(/([a-z])([A-Z])/g, '$1 $2'); };
const GYM_TYPES = /Strength|HIIT|Elliptical|Stair|Core|Cross|Mixed cardio|Rowing|Functional/i;
const attr = (tag, n) => { const m = tag.match(new RegExp('\\s' + n + '="([^"]*)"')); return m ? m[1] : ''; };
const WO_RE = /<Workout[\s>]/;
function hkDate(s) { const m = s.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/); return m ? new Date(`${m[1]}T${m[2]}${m[3]}:${m[4]}`) : new Date(s); }
function parseWorkoutBlock(b) {
  const tag = b.slice(0, b.indexOf('>') + 1), st = hkDate(attr(tag, 'startDate')), en = hkDate(attr(tag, 'endDate'));
  if (isNaN(st)) return null;
  let kcal = +attr(tag, 'totalEnergyBurned') || 0;
  const es = b.match(/type="HKQuantityTypeIdentifierActiveEnergyBurned"[^>]*sum="([\d.]+)"/) || b.match(/sum="([\d.]+)"[^>]*type="HKQuantityTypeIdentifierActiveEnergyBurned"/);
  if (es) kcal = +es[1];
  const dur = +attr(tag, 'duration') || (en - st) / 60000, unit = attr(tag, 'durationUnit');
  const min = unit === 's' ? dur / 60 : unit === 'hr' ? dur * 60 : dur;
  const loc = new Date(st.getTime()); const d = `${loc.getFullYear()}-${String(loc.getMonth() + 1).padStart(2, '0')}-${String(loc.getDate()).padStart(2, '0')}`;
  return { k: attr(tag, 'startDate') + '|' + attr(tag, 'sourceName'), d, t: st.getTime(), type: hkName(attr(tag, 'workoutActivityType')), min: Math.round(min), kcal: Math.round(kcal), src: attr(tag, 'sourceName').replace(/&amp;/g, '&').replace(/&apos;/g, "'").replace(/&#x2019;/g, '’') };
}
async function zipEntryStream(file, want) {
  const tailLen = Math.min(file.size, 65557 + 20), tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let eo = -1; for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eo = i; break; }
  if (eo < 0) throw new Error('Not a zip file');
  let n = tail.getUint16(eo + 10, true), cdSize = tail.getUint32(eo + 12, true), cdOff = tail.getUint32(eo + 16, true);
  if (cdOff === 0xFFFFFFFF || n === 0xFFFF) { // zip64
    const loc = eo - 20; if (loc >= 0 && tail.getUint32(loc, true) === 0x07064b50) { const z64 = Number(tail.getBigUint64(loc + 8, true)); const zv = new DataView(await file.slice(z64, z64 + 56).arrayBuffer()); n = Number(zv.getBigUint64(32, true)); cdSize = Number(zv.getBigUint64(40, true)); cdOff = Number(zv.getBigUint64(48, true)); }
  }
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer()), dec = new TextDecoder();
  for (let p = 0, i = 0; i < n && p < cd.byteLength; i++) {
    const method = cd.getUint16(p + 10, true), nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true);
    let csize = cd.getUint32(p + 20, true), usize = cd.getUint32(p + 24, true), off = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl));
    if (csize === 0xFFFFFFFF || usize === 0xFFFFFFFF || off === 0xFFFFFFFF) { // zip64 extra field
      let x = p + 46 + nl; const xe = x + xl;
      while (x < xe) { const id = cd.getUint16(x, true), sz = cd.getUint16(x + 2, true); if (id === 1) { let q = x + 4; if (usize === 0xFFFFFFFF) { usize = Number(cd.getBigUint64(q, true)); q += 8; } if (csize === 0xFFFFFFFF) { csize = Number(cd.getBigUint64(q, true)); q += 8; } if (off === 0xFFFFFFFF) off = Number(cd.getBigUint64(q, true)); } x += 4 + sz; }
    }
    if (want(name)) {
      const lh = new DataView(await file.slice(off, off + 30).arrayBuffer()), start = off + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
      let s = file.slice(start, start + csize).stream();
      if (method === 8) s = s.pipeThrough(new DecompressionStream('deflate-raw')); else if (method !== 0) throw new Error('Unsupported zip compression');
      return { stream: s, size: usize || csize };
    }
    p += 46 + nl + xl + cl;
  }
  throw new Error('export.xml not found in the zip');
}
async function importHealth(file, onProgress) {
  if (!('DecompressionStream' in window) && /\.zip$/i.test(file.name)) throw new Error('This iPhone is too old to open the zip here (needs iOS 16.4+). Update iOS, or unzip it in Files and pick export.xml instead.');
  let src;
  if (/\.zip$/i.test(file.name) || file.type.includes('zip')) src = await zipEntryStream(file, n => /(^|\/)export\.xml$/.test(n));
  else src = { stream: file.stream(), size: file.size };
  const reader = src.stream.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '', read = 0, found = [], lastTick = 0;
  for (; ;) {
    const { value, done } = await reader.read();
    if (value) { buf += value; read += value.length; }
    let i;
    while ((i = buf.search(WO_RE)) >= 0) {
      const tagEnd = buf.indexOf('>', i); if (tagEnd < 0) break;
      let end;
      if (buf[tagEnd - 1] === '/') end = tagEnd + 1;
      else { const c = buf.indexOf('</Workout>', tagEnd); if (c < 0) break; end = c + 10; }
      const w = parseWorkoutBlock(buf.slice(i, end)); if (w) found.push(w);
      buf = buf.slice(end);
    }
    if (buf.search(WO_RE) < 0) buf = buf.slice(-12); // keep a tail in case a tag is split across chunks
    if (onProgress && Date.now() - lastTick > 250) { lastTick = Date.now(); onProgress(Math.min(0.99, read / Math.max(1, src.size)), found.length); }
    if (done) break;
  }
  const have = new Set(S.health.map(h => h.k)); let added = 0;
  found.forEach(w => { if (!have.has(w.k)) { S.health.push(w); have.add(w.k); added++; } });
  S.health.sort((a, b) => a.t - b.t); save();
  return { total: found.length, added };
}
ACT.healthImport = () => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.zip,.xml,application/zip,text/xml';
  i.onchange = async () => {
    const f = i.files[0]; if (!f) return;
    const m = await openModal({ sheet: true, bp: [0, 0.4], init: 0.4, noHeader: true, props: { _busy: true }, canDismiss: async () => !m._busy, render: () => `<div class="sheet-pad center"><div class="sh-title">Reading Apple Health…</div><div class="muted sm" id="hkp">Starting</div><div class="rp" style="margin:16px 0"><div id="hkbar" style="width:0%"></div></div><div class="muted xs">Big exports can take a minute. Keep FitPlate open.</div></div>` });
    m._busy = true;
    try {
      const r = await importHealth(f, (p, n) => { const b = $('#hkbar', m), t = $('#hkp', m); if (b) b.style.width = r0(p * 100) + '%'; if (t) t.textContent = `${r0(p * 100)}% · ${n} workouts found`; });
      m._busy = false; m.dismiss(); refresh();
      const gym = S.health.filter(h => GYM_TYPES.test(h.type) || /planet/i.test(h.src)).length;
      toast(`Imported ${r.added} new workouts (${r.total} in the file, ${gym} gym-type in total)`, 'success');
    } catch (e) { m._busy = false; m.dismiss(); toast('Import failed: ' + (e.message || e), 'danger'); }
  };
  i.click();
};
ACT.healthHelp = () => openModal({
  sheet: true, bp: [0, 0.85, 1], init: 0.85, noHeader: true,
  render: () => `<div class="sheet-pad"><div class="sh-title">Bring in workouts from Apple Health</div>
  <div class="steps" style="margin-top:12px"><div><span class="n">1</span><span>Open the <b>Health</b> app and tap your picture (top right)</span></div><div><span class="n">2</span><span>Tap <b>Export All Health Data</b>, then <b>Export</b>. Wait for it to finish</span></div><div><span class="n">3</span><span>Choose <b>Save to Files</b> and save <b>export.zip</b></span></div><div><span class="n">4</span><span>Back here, tap <b>Import Health export</b> and pick export.zip</span></div></div>
  <p class="muted sm">FitPlate reads only workouts (type, date, minutes, calories, which app recorded them) and skips everything else. Apple Watch workouts and anything the Planet Fitness app saves to Health show up on your gym calendar. Re-import any time: duplicates are skipped.</p>
  <ion-button expand="block" class="big" data-act="healthImport">Import Health export</ion-button></div>`
});
function healthSettingsHtml() {
  const last = S.health.length ? S.health[S.health.length - 1] : null;
  return `<div class="sec-title">Apple Health</div><ion-list inset="true" class="inset">
    <ion-item button data-act="healthHelp"><span slot="start" style="color:#ff375f">${ic('heart')}</span><ion-label>Import workouts from Health<div class="it-s">${S.health.length ? `${plural(S.health.length, 'workout')} imported · latest ${fmtDate(last.d)}` : 'Past and future workouts from Apple Watch and other apps'}</div></ion-label></ion-item>
    ${S.health.length ? `<ion-item button data-act="healthClear"><ion-label color="danger">Remove imported Health workouts</ion-label></ion-item>` : ''}</ion-list>`;
}
ACT.healthClear = async () => { if (await confirmBox('Remove Health workouts?', 'Only the imported copies in FitPlate are removed.', 'Remove', true)) { S.health = []; save(); refresh(); } };

/* ---------- check-in file import ---------- */
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function parseCheckinText(txt) {
  const out = new Map(), today = ymd();
  const add = (y, mo, d, hh, mm, ap) => {
    y = +y; if (y < 100) y += 2000; mo = +mo; d = +d;
    if (!(y > 2000 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return;
    const ds = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (ds > today || isNaN(parseD(ds))) return;
    let h = hh != null ? +hh : 18; if (ap) { ap = ap.replace(/\./g, '').toUpperCase(); if (ap === 'PM' && h < 12) h += 12; if (ap === 'AM' && h === 12) h = 0; }
    let t = new Date(`${ds}T${String(h).padStart(2, '0')}:${String(mm != null ? +mm : 0).padStart(2, '0')}:00`).getTime();
    if (isNaN(t)) t = new Date(ds + 'T18:00:00').getTime();
    if (!out.has(ds) || t < out.get(ds)) out.set(ds, t);
  };
  const T = '(?:,?\\s*(?:at\\s*)?(\\d{1,2}):(\\d{2})(?::\\d{2})?\\s*([AaPp]\\.?[Mm]\\.?)?)?';
  txt = txt.replace(/(\d\s?[AaPp]\.?[Mm]\.?)(?=[A-Za-z])/g, '$1\n'); // entries appended without a line break: "6:30 PMDec 15"
  // full ISO timestamps with a zone (Z or +05:30) are converted to this phone's local day
  for (const m of txt.matchAll(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2}))/g)) { const z = new Date(m[1]); if (!isNaN(z)) add(z.getFullYear(), z.getMonth() + 1, z.getDate(), z.getHours(), z.getMinutes()); }
  txt = txt.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})/g, ' ');
  for (const m of txt.matchAll(new RegExp('(\\d{4})-(\\d{1,2})-(\\d{1,2})(?:[ T](\\d{1,2}):(\\d{2}))?', 'g'))) add(m[1], m[2], m[3], m[4], m[5]);
  for (const m of txt.matchAll(new RegExp('(?<!\\d)(\\d{1,2})/(\\d{1,2})/(\\d{2,4})' + T, 'g'))) add(m[3], m[1], m[2], m[4], m[5], m[6]);
  for (const m of txt.matchAll(new RegExp('(?<![a-z])(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})' + T, 'gi'))) add(m[3], MON[m[1].toLowerCase()], m[2], m[4], m[5], m[6]);
  for (const m of txt.matchAll(new RegExp('(?<!\\d)(\\d{1,2})\\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?,?\\s+(\\d{4})' + T, 'gi'))) add(m[3], MON[m[2].toLowerCase()], m[1], m[4], m[5], m[6]);
  return out;
}
function addVisits(map, src) {
  const have = new Set(S.visits.map(v => v.d)); let added = 0;
  for (const [d, t] of map) if (!have.has(d)) { S.visits.push({ d, t, src }); have.add(d); added++; }
  if (added) save();
  return added;
}
ACT.visitsImport = el => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.txt,.csv,.text,text/plain,text/csv';
  i.onchange = async () => {
    const f = i.files[0]; if (!f) return;
    try {
      const map = parseCheckinText(await f.text());
      if (!map.size) { toast('No dates found in that file', 'warning'); return; }
      const ds = [...map.keys()].sort(), added = addVisits(map, 'file');
      const m = el && el.closest && el.closest('ion-modal'); if (m) m.dismiss();
      if (ds.length) U.calM = ds[ds.length - 1].slice(0, 7);
      refresh(); toast(`${plural(added, 'new gym day')} added (${map.size} in the file, ${fmtDate(ds[0], { month: 'short', day: 'numeric' })} to ${fmtDate(ds[ds.length - 1], { month: 'short', day: 'numeric' })})`, 'success');
    } catch (e) { toast('Could not read that file: ' + (e.message || e), 'danger'); }
  };
  i.click();
};
ACT.pfHelp = () => openModal({
  sheet: true, bp: [0, 0.92, 1], init: 0.92, noHeader: true,
  render: () => `<div class="sheet-pad"><div class="sh-title">Planet Fitness check-ins</div>
  <p class="muted sm">Planet Fitness keeps check-ins inside its own app and doesn't send them to Apple Health. Three ways to get them into FitPlate:</p>
  <div class="lbl">1 · Past visits, by hand (fastest)</div>
  <p class="sm">Tap <b>Mark past days</b>, then tap each day you went. If your Planet Fitness app shows past check-ins, keep it open beside this as a guide.</p>
  <ion-button expand="block" fill="outline" data-act="pfMark">Mark past days</ion-button>
  <div class="lbl">2 · Every future visit, automatically</div>
  <p class="sm">Make an iPhone Shortcut that writes the date to a file each time you open the Planet Fitness app to scan in:</p>
  <div class="steps"><div><span class="n">1</span><span>Open <b>Shortcuts</b> › <b>Automation</b> › <b>+</b> › <b>App</b></span></div>
  <div><span class="n">2</span><span>Choose <b>Planet Fitness</b>, tick <b>Is Opened</b>, and pick <b>Run Immediately</b></span></div>
  <div><span class="n">3</span><span>Add the action <b>Append to Text File</b>. Set the text to <b>Current Date</b>, the file to <b>PF-checkins.txt</b> (iCloud Drive › Shortcuts), and leave <b>Make New Line</b> on</span></div>
  <div><span class="n">4</span><span>Now and then, tap <b>Import check-in file</b> below and pick PF-checkins.txt. Only new days are added</span></div></div>
  <div class="lbl">3 · Any list of dates</div>
  <p class="sm">The importer reads dates from any text file, such as a note you exported. It understands 2026-12-16, Dec 16, 2026 and US-order 12/16/2026 (month first). Each date counts as one gym day.</p>
  <ion-button expand="block" class="big" data-act="visitsImport">Import check-in file</ion-button>
  <p class="muted xs" style="margin-top:12px">Opening the Planet Fitness app on a rest day also counts as a visit. Remove it by tapping that day on the calendar.</p></div>`
});
ACT.pfMark = async el => { closeModal(el); U.calEdit = true; U.calEditKeep = (await $('#tabs').getSelected()) !== 'lifts'; $('#tabs').select('lifts').then(() => { refresh(); setTimeout(() => { const c = $('#nav-lifts .cal-editing'); c && c.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 350); }); };

/* ---------- gym calendar ---------- */
U.calM = U.calM || ymd().slice(0, 7);
function calendarHtml() {
  const [y, mo] = U.calM.split('-').map(Number), first = `${U.calM}-01`, days = new Date(y, mo, 0).getDate(), lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7, today = ymd();
  let cells = Array.from({ length: lead }, () => '<span></span>');
  for (let i = 1; i <= days; i++) {
    const d = `${U.calM}-${String(i).padStart(2, '0')}`, a = dayActivity(d);
    const cls = a.lifts.length ? 'lift' : a.visit ? 'visit' : a.health.length ? (a.health.some(h => GYM_TYPES.test(h.type) || /planet/i.test(h.src)) ? 'visit' : 'cardio') : '';
    const what = cls === 'lift' ? 'lifted' : cls === 'visit' ? 'gym visit' : cls === 'cardio' ? 'other workout' : 'no activity';
    cells.push(`<button class="cd ${cls} ${d === today ? 'now' : ''} ${d > today ? 'fut' : ''}" data-act="${U.calEdit ? 'calToggle' : 'calDay'}" data-d="${d}" aria-label="${fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' })}, ${what}" ${d > today ? 'disabled' : ''}>${i}${cls ? '<i class="cdot" aria-hidden="true"></i>' : ''}</button>`);
  }
  const mEnd = `${U.calM}-${String(days).padStart(2, '0')}`, inMonth = activeDays(first, mEnd).size;
  const wk = activeDays(weekStart(today), today).size;
  const w8 = activeDays(addDays(weekStart(today), -56), addDays(weekStart(today), -1)).size / 8;
  const title = new Date(y, mo - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return `<div class="card ${U.calEdit ? 'cal-editing' : ''}">${U.calEdit ? `<div class="cal-edit-h">${ic('edit', 'sm')} Tap each day you went to the gym. Tap again to clear it.</div>` : ''}<div class="cal-h"><button data-act="calNav" data-n="-1" aria-label="Previous month">${ic('left')}</button><b>${title}</b><button data-act="calNav" data-n="1" aria-label="Next month" ${U.calM >= today.slice(0, 7) ? 'disabled' : ''}>${ic('right')}</button></div>
    <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span class="dow">${x}</span>`).join('')}${cells.join('')}</div>
    <div class="legend" style="margin-top:10px"><span><i class="lg lift"></i>lifted</span><span><i class="lg visit"></i>gym visit</span><span><i class="lg cardio"></i>other workout</span></div>
    <div class="grid3" style="margin-top:12px"><div class="stat"><div class="v">${wk}</div><div class="l">${wk === 1 ? 'day' : 'days'} this week</div></div><div class="stat"><div class="v">${inMonth}</div><div class="l">${inMonth === 1 ? 'day' : 'days'} this month</div></div><div class="stat"><div class="v">${r1(w8)}</div><div class="l">per week (8 wk avg)</div></div></div>
    ${U.calEdit ? `<ion-button expand="block" class="big" data-act="calEdit" style="margin-top:12px">Done</ion-button>` : `<div class="cal-acts"><button data-act="calEdit">${ic('edit', 'sm')} Mark past days</button><button data-act="pfHelp">${ic('upload', 'sm')} Import check-ins</button></div>`}
    ${U.calEdit ? '' : S.gym ? `<ion-button expand="block" fill="clear" size="small" data-act="checkInNow" ${S.visits.some(v => v.d === today) ? 'disabled' : ''}>${ic('pin', 'sm')}&nbsp;${S.visits.some(v => v.d === today) ? 'Checked in today' : 'Check in now'}</ion-button>` : `<ion-button expand="block" fill="clear" size="small" data-act="goGymSetup">${ic('pin', 'sm')}&nbsp;Set up automatic gym check-in</ion-button>`}</div>`;
}
ACT.calEdit = () => { U.calEdit = !U.calEdit; if (!U.calEdit) toast(`${plural(activeDays(`${U.calM}-01`, `${U.calM}-31`).size, 'gym day')} in this month`); refresh(); };
ACT.calToggle = el => {
  const d = el.dataset.d; if (d > ymd()) return;
  const v = S.visits.find(x => x.d === d), a = dayActivity(d);
  if (!v && a.lifts.length) { toast('That day already counts: you logged a workout'); return; }
  if (!v && a.health.some(h => GYM_TYPES.test(h.type) || /planet/i.test(h.src || ''))) { toast('That day already counts: Apple Health has a gym workout'); return; }
  haptic();
  if (v) { S.visits = S.visits.filter(x => x !== v); save(); refresh(); undoToast(`Removed gym day ${fmtDate(d, { month: 'short', day: 'numeric' })}`, () => { if (!S.visits.some(x => x.d === d)) S.visits.push(v); }); }
  else { S.visits.push({ d, t: new Date(d + 'T18:00:00').getTime(), src: 'manual' }); save(); refresh(); }
};
$('#tabs').addEventListener('ionTabsDidChange', () => { if (U.calEdit && !U.calEditKeep) { U.calEdit = false; refresh(); } U.calEditKeep = false; });
ACT.calNav = el => { const [y, m] = U.calM.split('-').map(Number), d = new Date(y, m - 1 + +el.dataset.n, 1); U.calM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; refresh(); };
ACT.goGymSetup = async () => { await $('#tabs').select('me'); setTimeout(() => { const t = [...$$('.sec-title')].find(x => x.textContent.startsWith('Gym check-in')); t && t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 350); };
ACT.calDay = async el => {
  const d = el.dataset.d, a = dayActivity(d);
  const rows = [
    ...a.lifts.map(w => ({ text: `${w.name} · ${plural(workoutSets(w), 'set')}`, data: 'w:' + w.id })),
    ...(a.visit ? [{ text: `Checked in ${new Date(a.visit.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${a.visit.src === 'location' ? ' (location)' : ''}`, data: 'v' }] : []),
    ...a.health.map(h => ({ text: `${h.type} · ${h.min} min${h.kcal ? ` · ${h.kcal} kcal` : ''} · ${h.src}`, data: 'h' })),
    ...(a.visit ? [{ text: 'Remove check-in', data: 'rmv', danger: true }] : [{ text: 'Mark as gym day', data: 'addv' }]),
    ...(!a.lifts.length ? [{ text: 'Log a workout for this day', data: 'log' }] : [])
  ];
  const c = await actionSheet(fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric' }), rows);
  if (!c) return;
  if (c.startsWith('w:')) ACT.openWorkout({ dataset: { id: c.slice(2) }, closest: () => $('#nav-lifts') });
  else if (c === 'rmv') { S.visits = S.visits.filter(v => v.d !== d); save(); refresh(); }
  else if (c === 'addv') { S.visits.push({ d, t: new Date(d + 'T18:00:00').getTime(), src: 'manual' }); save(); refresh(); }
  else if (c === 'log') startWorkout({ date: d, name: S.gym ? S.gym.name : 'Workout' });
};

/* ---------- plate calculator ---------- */
const PLATE_COL = { 45: '#ff453a', 35: '#ffd60a', 25: '#30d158', 10: '#0a84ff', 5: '#e5e5ea', 2.5: '#8e8e93' };
function platesFor(total, bar, have) {
  let side = (total - bar) / 2; const out = [];
  if (side < 0) return { out, side: 0, made: bar };
  for (const p of [...have].sort((a, b) => b - a)) while (side >= p - 1e-9) { out.push(p); side -= p; }
  return { out, made: bar + out.reduce((a, b) => a + b, 0) * 2 };
}
async function plateCalc(start) {
  const st = { w: +start || Math.max(S.plates.bar, 135) };
  const m = await openModal({
    sheet: true, bp: [0, 0.8, 1], init: 0.8, noHeader: true, props: { _pc: st },
    render: () => {
      const { out, made } = platesFor(st.w, S.plates.bar, S.plates.have), off = r1(st.w - made);
      return `<div class="sheet-pad"><div class="sh-title">Plate calculator</div>
        <div class="stepper"><button data-act="pcStep" data-n="-5">−</button><input type="number" inputmode="decimal" value="${st.w}" data-inp="pcW"><button data-act="pcStep" data-n="5">+</button></div>
        <div class="center muted sm">lb total, including the bar</div>
        <div class="barviz"><span class="shaft"></span>${(() => { const pl = p => `<i style="background:${PLATE_COL[p] || '#aaa'};height:${30 + p * 1.6}px"><small>${p}</small></i>`; return `<div class="side">${[...out].reverse().map(pl).join('')}</div><span class="hub"></span><div class="side">${out.map(pl).join('')}</div>`; })()}</div>
        <div class="center" style="font-size:20px;font-weight:700;margin:6px 0">${out.length ? `Each side: ${out.join(' + ')}` : '–'}</div>
        ${Math.abs(off) > 0.01 ? `<div class="center sm danger">Can't make ${st.w} exactly. Closest: ${made} lb</div>` : ''}
        <div class="lbl">Bar weight (Olympic 45 · women's 35 · EZ/fixed 25 · Smith ~15)</div><ion-segment value="${S.plates.bar}" data-chg="pcBar">${[[45, '45'], [35, '35'], [25, '25'], [15, '15'], [0, 'None']].map(([v, l]) => `<ion-segment-button value="${v}"><ion-label>${l}</ion-label></ion-segment-button>`).join('')}</ion-segment>
        <div class="lbl">Plates at your gym</div><div class="chips wrap">${[45, 35, 25, 10, 5, 2.5].map(p => `<button class="chip ${S.plates.have.includes(p) ? 'on' : ''}" data-act="pcHave" data-v="${p}">${p}</button>`).join('')}</div></div>`;
    }
  });
}
window.plateCalc = plateCalc;
ACT.plateCalc = el => plateCalc(el.dataset.w);
ACT.pcStep = el => { const m = PM(el); m._pc.w = Math.max(0, m._pc.w + +el.dataset.n); m._render(); };
INP.pcW = el => { const m = PM(el), v = +el.value; if (!(v >= 0)) return; m._pc.w = v; clearTimeout(m._pct); m._pct = setTimeout(() => { const a = document.activeElement; m._render(); const i = $('[data-inp=pcW]', m); if (i && a && a.dataset && a.dataset.inp === 'pcW') { i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch { } } }, 600); };
CHG.pcBar = el => { S.plates.bar = +el.value; save(); PM(el)._render(); };
ACT.pcHave = el => { const v = +el.dataset.v, h = S.plates.have; S.plates.have = h.includes(v) ? h.filter(x => x !== v) : [...h, v]; save(); PM(el)._render(); };

/* ---------- open via shortcut link: …/fitplate/?checkin=1 ---------- */
window.handleLaunchParams = () => {
  const q = new URLSearchParams(location.search);
  if (q.has('checkin') && S.profile) { checkIn('link'); history.replaceState(null, '', location.pathname); }
};
