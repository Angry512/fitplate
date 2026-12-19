'use strict';
/* FitPlate lifts: exercise library, live workout logger, rest timer, routines, history, PRs, strength analytics. */

/* ---------- exercise library ---------- */
const EX = [], exById = {};
function regEx(o) { EX.push(o); exById[o.id] = o; return o; }
window.EXERCISES.forEach(([name, muscle, equip, type = 'wr']) => regEx({ id: slug(name + '-' + equip), name, muscle, equip, type }));
S.customEx.forEach(c => regEx({ ...c, custom: true }));
const exName = id => exById[id] ? exById[id].name : 'Deleted exercise';
const exSub = e => e.equip === 'Bodyweight' || e.equip === 'Other' ? e.muscle : `${e.equip} · ${e.muscle}`;
const exFull = id => { const e = exById[id]; return e ? (e.equip === 'Bodyweight' || e.equip === 'Other' ? e.name : `${e.name} (${e.equip})`) : 'Deleted exercise'; };

/* ---------- set math ---------- */
const isWork = s => s.done && s.kind !== 'w';
const e1rm = (w, r) => (!(w > 0) || !(r > 0)) ? 0 : r === 1 ? w : w * (1 + Math.min(r, 15) / 30);
const loadOf = (e, s, d) => e && e.type === 'bw' ? (weightOn(d) || 0) + (+s.w || 0) : +s.w || 0;
function sessStats(eid, sets, d) {
  const e = exById[eid], o = { best: 0, maxW: 0, vol: 0, reps: 0, maxReps: 0, n: 0, dur: 0, dist: 0, bestSet: null, maxAdd: 0 };
  sets.filter(isWork).forEach(s => {
    const L = loadOf(e, s, d), r = +s.r || 0, v = e1rm(L, r);
    if (v > o.best) { o.best = v; o.bestSet = s; }
    o.maxW = Math.max(o.maxW, L); o.vol += L * r; o.reps += r; o.maxReps = Math.max(o.maxReps, r); o.n++; o.dur += +s.t || 0; o.dist += +s.d || 0; o.maxAdd = Math.max(o.maxAdd, +s.w || 0);
  });
  return o;
}
const sortedWorkouts = () => [...S.workouts].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start);
function exHistory(eid, excludeId, cut) {
  const out = [];
  sortedWorkouts().forEach(w => { if (w.id === excludeId) return; if (cut && (w.date > cut.date || (w.date === cut.date && cut.start && w.start >= cut.start))) return; w.ex.forEach(x => { if (x.eid === eid && x.sets.some(isWork)) out.push({ date: w.date, wid: w.id, wname: w.name, sets: x.sets, st: sessStats(eid, x.sets, w.date) }); }); });
  return out;
}
function prevFor(prev, sets, j) { const warm = sets[j].kind === 'w'; const k = sets.slice(0, j).filter(s => (s.kind === 'w') === warm).length; return prev.filter(s => (s.kind === 'w') === warm)[k]; }
function prevSets(eid, excludeId, cut) { const h = exHistory(eid, excludeId, cut); return h.length ? h[h.length - 1].sets.filter(s => s.done) : []; }
function setText(e, s) {
  if (!e) return '';
  if (e.type === 'cardio') return `${+s.t || 0} min${+s.d ? ' · ' + s.d + ' mi' : ''}`;
  if (e.type === 'time') return `${+s.w ? s.w + ' lb × ' : ''}${+s.t || 0}s`;
  if (e.type === 'bw') return `${+s.w ? '+' + s.w + ' lb × ' : ''}${+s.r || 0}`;
  return `${+s.w || 0} × ${+s.r || 0}`;
}
const fmtDur = ms => { const m = Math.floor(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
const clock = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function restDefault(eid) { const e = exById[eid]; if (!e || e.type === 'cardio') return 0; if (['Abs', 'Calves', 'Forearms'].includes(e.muscle)) return 60; if (['Barbell', 'Trap Bar'].includes(e.equip) && ['Chest', 'Back', 'Quads', 'Hamstrings', 'Glutes', 'Shoulders'].includes(e.muscle)) return 150; return 90; }
const KINDN = { w: 'Warm-up set', d: 'Drop set', f: 'Failure set', n: 'Set' }, UNITN = { w: 'Weight', r: 'Reps', t: 'Seconds', d: 'Distance' };
// how a set is numbered everywhere: warm-ups are W, every other set counts 1, 2, 3 (as in the logger)
const normalNo = (sets, j) => sets.slice(0, j + 1).filter(q => !['w', 'd', 'f'].includes(q.kind)).length;
function setTag(sets, j) { const k = sets[j].kind; return k === 'w' ? 'W' : k === 'd' ? 'D' : k === 'f' ? 'F' : String(normalNo(sets, j)); }
const setName = (sets, j) => KINDN[sets[j].kind] && sets[j].kind !== 'n' ? KINDN[sets[j].kind] : `Set ${normalNo(sets, j)}`;
const blankSet = () => ({ w: '', r: '', t: '', d: '', done: false, kind: 'n' });
function newExEntry(eid, n) { const prev = prevSets(eid, S.active && S.active.editing, S.active); const sets = prev.length && (!n || n === prev.length) ? prev.map(p => ({ ...blankSet(), kind: p.kind === 'w' ? 'w' : 'n' })) : Array.from({ length: n || 3 }, blankSet); return { eid, rest: restDefault(eid), note: lastNote(eid), sets }; }
// machine settings carry over: a new session starts with the latest note you wrote for that exercise ("seat 4", "pin 7")
function lastNote(eid) { const ws = S.workouts.filter(w => w.ex.some(x => x.eid === eid && x.note)).sort((a, b) => (b.date + (b.start || 0)).localeCompare(a.date + (a.start || 0))); if (!ws.length) return ''; return ws[0].ex.find(x => x.eid === eid && x.note).note; }
function workoutVolume(w) { return w.ex.reduce((a, x) => a + sessStats(x.eid, x.sets, w.date).vol, 0); }
function workoutSets(w) { return w.ex.reduce((a, x) => a + x.sets.filter(isWork).length, 0); }

/* ---------- progressive overload coach (double progression) ---------- */
S.exRange = S.exRange || {};
function repRange(eid) {
  if (S.exRange[eid]) return S.exRange[eid];
  const e = exById[eid] || {};
  if (['Abs', 'Calves', 'Forearms'].includes(e.muscle)) return [10, 15];
  if (['Barbell', 'Trap Bar', 'Smith Machine'].includes(e.equip) && ['Chest', 'Back', 'Quads', 'Hamstrings', 'Glutes', 'Shoulders', 'Full Body'].includes(e.muscle)) return [5, 8];
  if (['Biceps', 'Triceps'].includes(e.muscle) || ['Cable', 'Machine'].includes(e.equip)) return [8, 12];
  return [6, 10];
}
function weightStep(eid) {
  const e = exById[eid] || {};
  if (['Barbell', 'Trap Bar', 'Smith Machine'].includes(e.equip)) return ['Quads', 'Hamstrings', 'Glutes', 'Full Body'].includes(e.muscle) || e.equip === 'Trap Bar' ? 10 : 5;
  return 5;
}
const repsStr = a => a.join(' · ');
function coach(eid, excludeId, cut) {
  const e = exById[eid]; if (!e || e.type === 'cardio') return null;
  const h = exHistory(eid, excludeId, cut);
  if (!h.length) return { kind: 'new', head: 'First time', text: 'Pick a weight you could do for 2-3 more reps than you log. Next session FitPlate gives you a target.' };
  const last = h[h.length - 1], work = last.sets.filter(s => s.done && s.kind !== 'w' && s.kind !== 'd');
  if (!work.length) return null;
  const [lo, hi] = repRange(eid);
  let stalled = false;
  if (h.length >= 4 && e.type === 'wr') { const b = h.slice(-4).map(x => x.st.best); stalled = Math.max(b[1], b[2], b[3]) <= b[0] + 0.01 && Math.min(b[1], b[2], b[3]) >= b[0] * 0.95; }
  if (e.type === 'time') { const t = Math.max(...work.map(s => +s.t || 0)); return { kind: 'reps', head: 'Beat last time', text: `Hold ${t + 5}s or more (last best ${t}s). Once you can do 60s, add weight or a harder variation.` }; }
  if (e.type === 'bw') {
    const reps = work.map(s => +s.r || 0), add = Math.max(...work.map(s => +s.w || 0));
    if (reps.every(r => r >= 15) && !add) return { kind: 'up', head: 'Make it harder', text: `You hit 15+ on every set. Add weight (a dumbbell or belt) or a harder variation, and aim for ${lo}-${hi} reps.` };
    return { kind: 'reps', head: 'Add reps', text: `${add ? `+${add} lb: ` : ''}last ${repsStr(reps)} → aim for ${repsStr(reps.map(r => r + 1))}.` };
  }
  const W = Math.max(...work.map(s => +s.w || 0)), atW = work.filter(s => +s.w === W), reps = atW.map(s => +s.r || 0), inc = weightStep(eid);
  if (stalled && !reps.every(r => r >= hi)) return { kind: 'hold', head: 'Stalled 3 sessions', text: `Do one lighter session at about ${Math.round(W * 0.9 / 5) * 5} lb (90%) with clean reps, then go back to ${W} lb. Check sleep and protein too.` };
  if (reps.every(r => r >= hi)) return { kind: 'up', head: 'Add weight', text: `You hit ${hi}+ reps on every set at ${W} lb, so you've earned a jump: ${W + inc} lb for ${lo}+ reps per set.`, w: W + inc };
  if (reps.some(r => r < lo)) return { kind: 'hold', head: 'Stay here', text: `Keep ${W} lb and build every set back to ${lo}+ reps (last ${repsStr(reps)}). Same depth and tempo each rep.` };
  const goal = reps.map(r => Math.min(hi, r + 1));
  return { kind: 'reps', head: 'Add a rep', text: `${W} lb: last ${repsStr(reps)} → aim for ${repsStr(goal)}. Hit ${hi} on every set and the weight goes up.` };
}
function coachHtml(eid, excludeId, cut, short) {
  const c = coach(eid, excludeId, cut); if (!c) return '';
  const [lo, hi] = repRange(eid), e = exById[eid];
  if (short && c.kind === 'new') return `<div class="coach new mini" data-act="coachInfo" data-id="${eid}"><b>First time</b> · leave 2-3 reps in the tank${e && e.type === 'wr' ? ` · <em>${lo}-${hi} reps</em>` : ''}</div>`;
  return `<div class="coach ${c.kind}" data-act="coachInfo" data-id="${eid}"><b>${c.head}</b><span>${esc(c.text)}</span>${e && e.type === 'wr' ? `<em>${lo}-${hi} reps</em>` : ''}</div>`;
}
ACT.coachInfo = el => openModal({
  sheet: true, bp: [0, 0.9, 1], init: 0.9, noHeader: true,
  render: () => `<div class="sheet-pad"><div class="sh-title">How progressive overload works</div>
  <p class="sm">Muscles grow and keep their size when you ask a little more of them over time. FitPlate uses <b>double progression</b>, the simplest reliable method:</p>
  <ol class="sm lh"><li><b>Pick a rep range</b> for each exercise (for example 5-8 for heavy barbell lifts, 8-12 for machines and arms).</li>
  <li><b>Add reps first.</b> Keep the weight and try to do one more rep on at least one set than last time.</li>
  <li><b>Add weight when you top the range.</b> Once every working set reaches the top of the range, go up the smallest step (+5 lb, or +10 lb on squats and deadlifts) and start again at the bottom.</li>
  <li><b>Form counts as progress.</b> A rep only counts if it looks like last time: same depth, full range, controlled lowering (about 2-3 seconds), no bouncing. Cleaner reps at the same weight are progress too.</li>
  <li><b>Leave 1-3 reps in the tank</b> on most sets. Grinding to failure every set slows recovery${cutting() ? ', especially on a cut' : ''}.</li>
  <li><b>Stalled 3 sessions?</b> Do one lighter session at about 90%, check sleep and protein, then build back up.</li></ol>
  ${cutting() ? `<p class="sm"><b>On a cut:</b> you eat less, so matching last week's numbers is a win and beating them is a bonus. Losing strength fast is a sign the deficit is too big or protein too low.</p>` : ''}
  ${el.dataset.id && exById[el.dataset.id] && exById[el.dataset.id].type === 'wr' ? `<div class="lbl">Rep range for ${esc(exName(el.dataset.id))}</div><div class="chips wrap">${[[3, 5], [5, 8], [6, 10], [8, 12], [10, 15], [12, 20]].map(([a, b]) => { const cur = repRange(el.dataset.id); return `<button class="chip ${cur[0] === a && cur[1] === b ? 'on' : ''}" data-act="setRange" data-id="${el.dataset.id}" data-v="${a}-${b}">${a}-${b}</button>`; }).join('')}</div>` : ''}</div>`
});
ACT.setRange = el => { const [a, b] = el.dataset.v.split('-').map(Number); S.exRange[el.dataset.id] = [a, b]; save(); PM(el)._render(); woRerender(); refresh(); };

/* ---------- workout lifecycle ---------- */
function defaultName() { const h = new Date().getHours(); return h < 11 ? 'Morning Workout' : h < 17 ? 'Afternoon Workout' : 'Evening Workout'; }
function startWorkout(o = {}) {
  if (S.active) { openWorkout(); toast('Finish or cancel the current workout first'); return; }
  const a = { id: uid(), name: o.name || defaultName(), date: o.date || ymd(), start: Date.now(), past: !!(o.date && o.date !== ymd()), ex: [], restEnd: null, restTotal: 0, routineId: o.routineId || null };
  (o.items || []).forEach(it => a.ex.push(newExEntry(it.eid, it.sets)));
  S.active = a; save(); updateWorkoutBar(); openWorkout();
}
let WM = null; // open workout modal
let AUDIO = null;
function flash() { document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 1400); }
function beep() { flash(); try { if (navigator.audioSession) navigator.audioSession.type = 'transient'; } catch { } try { AUDIO = AUDIO || new (window.AudioContext || window.webkitAudioContext)(); if (AUDIO.state !== 'running') AUDIO.resume(); [0, 0.22].forEach(t => { const o = AUDIO.createOscillator(), g = AUDIO.createGain(); o.frequency.value = 880; o.connect(g); g.connect(AUDIO.destination); g.gain.setValueAtTime(0.25, AUDIO.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, AUDIO.currentTime + t + 0.18); o.start(AUDIO.currentTime + t); o.stop(AUDIO.currentTime + t + 0.2); }); } catch { } if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
function unlockAudio() { try { AUDIO = AUDIO || new (window.AudioContext || window.webkitAudioContext)(); if (AUDIO.state === 'suspended') AUDIO.resume(); } catch { } }

function bestBefore(eid, excludeId, cut) { return exHistory(eid, excludeId, cut).reduce((m, h) => Math.max(m, h.st.best), 0); }
function renderWorkout() {
  const a = S.active; if (!a) return '';
  let h = `<div class="wo-head"><div class="wo-name" data-act="woRename">${esc(a.name)} <span class="muted">${ic('edit', 'sm')}</span></div>
    <div class="wo-meta"><span>${ic('timer', 'sm')} <span class="wo-el">${a.past ? 'past workout' : clock((Date.now() - a.start) / 1000)}</span></span><span data-act="woDate" style="color:var(--ion-color-primary)">${ic('today', 'sm')} ${relDay(a.date)}</span><span>${fmt(workoutVolume({ ...a, ex: a.ex }))} lb</span></div></div>`;
  if (!a.ex.length) {
    const lastW = sortedWorkouts().reverse().find(w => w.id !== a.editing);
    h += `<div class="empty" style="padding-bottom:8px">${ic('lifts')}<br>What are you training today?</div>`;
    if (S.routines.length || lastW) h += `<ion-list inset="true" class="inset">${S.routines.map(r => `<ion-item button data-act="woFill" data-r="${r.id}"><ion-label><div class="it-t">${esc(r.name)}</div><div class="it-s">${r.ex.map(x => esc(exName(x.eid))).join(', ')}</div></ion-label></ion-item>`).join('')}${lastW ? `<ion-item button data-act="woFill" data-w="${lastW.id}"><span slot="start">${ic('repeat')}</span><ion-label><div class="it-t">Repeat last workout</div><div class="it-s">${esc(lastW.name)} · ${relDay(lastW.date)} · ${lastW.ex.map(x => esc(exName(x.eid))).join(', ')}</div></ion-label></ion-item>` : ''}</ion-list>`;
  }
  let newShown = false; // the full first-time tip shows once per workout; later new exercises get a one-liner
  a.ex.forEach((x, i) => {
    const e = exById[x.eid] || { name: 'Deleted', type: 'wr', equip: '' }, prev = prevSets(x.eid, a.editing, a), pbest = bestBefore(x.eid, a.editing, a), prevR = e.type === 'bw' ? Math.max(0, ...exHistory(x.eid, a.editing || a.id, a).map(h => h.st.maxReps)) : 0; // bodyweight PRs are rep PRs, as on the finish screen
    const isNew = !prev.length && e.type !== 'cardio';
    const cols = e.type === 'cardio' ? ['min', 'mi'] : e.type === 'time' ? ['lb', 'sec'] : e.type === 'bw' ? ['+lb', 'reps'] : ['lb', 'reps'];
    const keys = e.type === 'cardio' ? ['t', 'd'] : e.type === 'time' ? ['w', 't'] : ['w', 'r'];
    let n = 0;
    h += `<div class="exc"><div class="exc-h"><div data-act="exInfo" data-id="${x.eid}"><div class="en">${esc(e.name)}</div><div class="muted xs">${esc(exSub(e))}${x.rest ? ` · rest ${clock(x.rest)}` : ''}</div></div><button data-act="exMenu" data-i="${i}" aria-label="Options for ${esc(e.name)}">${ic('more')}</button></div>
      ${coachHtml(x.eid, a.editing, a, isNew && newShown)}${(isNew && (newShown = true), '')}${x.note ? `<div class="exc-note">${ic('note', 'sm')} ${esc(x.note)}</div>` : ''}
      <table class="sets"><tr><th>Set</th><th>Previous</th><th>${cols[0]}</th><th>${cols[1]}</th><th>${ic('check', 'sm')}</th></tr>`;
    x.sets.forEach((s, j) => {
      const label = s.kind === 'w' ? 'W' : s.kind === 'd' ? 'D' : s.kind === 'f' ? 'F' : String(++n);
      const p = prevFor(prev, x.sets, j), pt = p ? setText(e, p) : '–', ph = p || (!s.done && x.sets.slice(0, j).reverse().find(q => q.done)) || null; // greyed hint = what ✓ will log
      const isPR = e.type === 'bw' ? isWork(s) && prevR > 0 && +s.r > prevR : e.type !== 'cardio' && e.type !== 'time' && isWork(s) && pbest > 0 && e1rm(loadOf(e, s, a.date), +s.r) > pbest + 0.01;
      h += `<tr class="${s.done ? 'done' : ''}"><td class="sn"><button class="${s.kind}" data-act="setKind" data-i="${i}" data-j="${j}" aria-label="${KINDN[s.kind] || 'Set'} ${s.kind === 'n' || !s.kind ? label : ''}, change set type">${label}</button></td>
        <td class="prev" data-act="usePrev" data-i="${i}" data-j="${j}">${esc(pt)}${isPR ? '<span class="pr-badge">PR</span>' : ''}</td>
        <td><input type="number" inputmode="decimal" step="any" value="${esc(s[keys[0]])}" placeholder="${ph ? esc(ph[keys[0]] ?? '') : ''}" aria-label="${UNITN[keys[0]]}, set ${label}" data-inp="setV" data-i="${i}" data-j="${j}" data-k="${keys[0]}"></td>
        <td><input type="number" inputmode="${keys[1] === 'd' ? 'decimal' : 'numeric'}" step="any" value="${esc(s[keys[1]])}" placeholder="${ph ? esc(ph[keys[1]] ?? '') : ''}" aria-label="${UNITN[keys[1]]}, set ${label}" data-inp="setV" data-i="${i}" data-j="${j}" data-k="${keys[1]}"></td>
        <td class="ck"><button data-act="setDone" data-i="${i}" data-j="${j}" aria-label="Set ${label} done" aria-pressed="${!!s.done}">${ic('check', 'sm')}</button></td></tr>`;
    });
    h += `</table><button class="addset" data-act="addSet" data-i="${i}">+ Add Set</button></div>`;
  });
  h += `<div class="pad" style="margin-top:14px"><ion-button expand="block" fill="outline" class="big" data-act="woAddEx">${ic('add', 'sm')}&nbsp; Add Exercises</ion-button>
    <ion-button expand="block" fill="clear" color="danger" data-act="woCancel" style="margin-top:8px">${a.editing ? 'Discard Changes' : 'Cancel Workout'}</ion-button></div><div style="height:90px"></div>`;
  return h;
}
async function openWorkout() {
  if (!S.active) return;
  if (WM && document.body.contains(WM)) return;
  await openModal({
    title: '', cls: 'wo-modal',
    start: `<ion-button data-act="woMin" aria-label="Minimize workout">${ic('down', 'lg')}</ion-button>`,
    end: `<ion-button strong="true" color="primary" fill="solid" data-act="woFinish" style="--border-radius:10px">${S.active.editing ? 'Save' : 'Finish'}</ion-button>`,
    footer: '<div id="restSlot"></div>', render: renderWorkout,
    onCreate: m => { WM = m; m._onClose = () => { if (WM === m) WM = null; updateWorkoutBar(); }; }
  });
  updateWorkoutBar(); tickWorkout();
}
const woRerender = () => { if (WM) WM._render(); };
function tickWorkout() {
  const a = S.active;
  if (WM && a) {
    const el = $('.wo-el', WM); if (el && !a.past) el.textContent = clock((Date.now() - a.start) / 1000);
    const slot = $('#restSlot', WM);
    if (slot) {
      if (a.restEnd) {
        const left = (a.restEnd - Date.now()) / 1000;
        if (left <= 0 && document.hidden) { /* finished while away: told on return */ } else if (left <= 0) { a.restEnd = null; save(); slot.innerHTML = ''; { if (left > -5) beep(); toast(left > -5 ? 'Rest over. Next set!' : 'Rest is over', 'success'); } }
        else {
          const rb = $('.restbar', slot), pct = `${100 - left / Math.max(1, a.restTotal) * 100}%`;
          if (rb) { $('.rt', rb).textContent = clock(left); $('.rp div', rb).style.width = pct; }
          else slot.innerHTML = `<div class="restbar"><span class="rt">${clock(left)}</span><div class="rp"><div style="width:${100 - left / Math.max(1, a.restTotal) * 100}%"></div></div><button data-act="restAdj" data-n="-15">−15</button><button data-act="restAdj" data-n="15">+15</button><button data-act="restSkip">Skip</button></div>`;
        }
      } else if (slot.innerHTML) slot.innerHTML = '';
    }
  }
  if (a && a.restEnd && a.restEnd < Date.now() && !WM) { const late = (Date.now() - a.restEnd) / 1000; a.restEnd = null; save(); if (!document.hidden) { if (late < 5) beep(); toast(late < 5 ? 'Rest over. Next set!' : 'Rest is over', 'success'); } }
  updateWorkoutBar();
}
setInterval(tickWorkout, 500);
function updateWorkoutBar() {
  const bar = $('#wbar'); if (!bar) return;
  const a = S.active;
  if (!a || WM) { bar.hidden = true; document.body.classList.remove('has-wbar'); return; }
  bar.hidden = false; document.body.classList.add('has-wbar');
  const rest = a.restEnd ? ` · rest ${clock((a.restEnd - Date.now()) / 1000)}` : '';
  if (!$('.wn-t', bar)) bar.innerHTML = `${ic('lifts')}<div class="wn"><span class="wn-t"></span><div class="muted xs wn-s"></div></div><ion-button size="small" data-act="woResume">Resume</ion-button>`;
  $('.wn-t', bar).textContent = a.name; $('.wn-s', bar).textContent = (a.past ? relDay(a.date) : clock((Date.now() - a.start) / 1000)) + rest;
}
window.updateWorkoutBar = updateWorkoutBar;

ACT.woResume = () => openWorkout();
ACT.woFill = el => {
  const a = S.active, r = el.dataset.r && S.routines.find(x => x.id === el.dataset.r), w = el.dataset.w && S.workouts.find(x => x.id === el.dataset.w);
  const items = r ? r.ex.map(x => ({ eid: x.eid, sets: x.sets })) : w ? w.ex.map(x => ({ eid: x.eid, sets: x.sets.length })) : [];
  items.forEach(it => a.ex.push(newExEntry(it.eid, it.sets))); if (r) a.routineId = r.id;
  if (r && /workout$/i.test(a.name) || r && S.gym && a.name === S.gym.name) a.name = r.name;
  save(); woRerender();
};
ACT.woMin = () => { if (WM) WM.dismiss(); };
ACT.woRename = async () => { const v = await promptBox('Workout name', { value: S.active.name }); if (v) { S.active.name = v.trim() || S.active.name; save(); woRerender(); } };
ACT.woDate = async () => {
  const a = document.createElement('ion-alert');
  Object.assign(a, { header: 'Workout date', inputs: [{ name: 'd', type: 'date', value: S.active.date, max: ymd() }], buttons: [{ text: 'Cancel', role: 'cancel' }, { text: 'Set', role: 'confirm' }] });
  document.body.appendChild(a); await a.present(); const r = await a.onDidDismiss(); a.remove();
  if (r.role === 'confirm' && r.data.values.d) { const a = S.active; a.date = r.data.values.d; if (a.past || a.date > ymd()) a.past = a.date !== ymd(); save(); woRerender(); } // a live workout moved to yesterday (after midnight) keeps its clock and rest timer
};
INP.setV = el => { const s = S.active.ex[+el.dataset.i].sets[+el.dataset.j]; s[el.dataset.k] = el.value; save(); };
ACT.setDone = el => {
  unlockAudio();
  const a = S.active, x = a.ex[+el.dataset.i], s = x.sets[+el.dataset.j], e = exById[x.eid] || { type: 'wr' };
  if (!s.done) {
    const prev = prevFor(prevSets(x.eid, a.editing, a), x.sets, +el.dataset.j), before = x.sets.slice(0, +el.dataset.j).reverse().find(q => q.done);
    const keys = e.type === 'cardio' ? ['t', 'd'] : e.type === 'time' ? ['w', 't'] : ['w', 'r'];
    keys.forEach(k => { if (s[k] === '' || s[k] == null) s[k] = (prev && prev[k] !== '' && prev[k] != null) ? prev[k] : before ? before[k] : ''; });
    const need = e.type === 'cardio' || e.type === 'time' ? 't' : 'r';
    if (!(+s[need] > 0)) { toast(e.type === 'wr' || e.type === 'bw' ? 'Enter reps first' : 'Enter a time first', 'warning'); woRerender(); return; }
    if (e.type === 'wr' && s.w === '') s.w = '0';
    s.done = true;
    if (x.rest > 0 && !a.past) { a.restEnd = Date.now() + x.rest * 1000; a.restTotal = x.rest; }
    haptic();
  } else s.done = false;
  save(); woRerender(); tickWorkout();
};
ACT.usePrev = el => { const a = S.active, x = a.ex[+el.dataset.i], p = prevFor(prevSets(x.eid, a.editing, a), x.sets, +el.dataset.j); if (!p) return; Object.assign(x.sets[+el.dataset.j], { w: p.w, r: p.r, t: p.t, d: p.d }); save(); woRerender(); };
ACT.addSet = el => { const x = S.active.ex[+el.dataset.i]; const last = x.sets[x.sets.length - 1]; x.sets.push({ ...blankSet(), w: last && last.done ? last.w : '' }); save(); woRerender(); };
ACT.setKind = async el => {
  const x = S.active.ex[+el.dataset.i], j = +el.dataset.j;
  const c = await actionSheet(setName(x.sets, j), [{ text: 'Warm-up set', data: 'w' }, { text: 'Normal set', data: 'n' }, { text: 'Drop set', data: 'd' }, { text: 'Failure set', data: 'f' }, { text: 'Delete set', data: 'del', danger: true }]);
  if (!c) return;
  if (c === 'del') { const gone = x.sets.splice(j, 1)[0]; save(); woRerender(); if (gone.done || gone.w || gone.r) undoToast('Set deleted', () => { x.sets.splice(j, 0, gone); save(); woRerender(); }); }
  else { x.sets[j].kind = c; save(); woRerender(); }
};
ACT.restAdj = el => { const a = S.active; if (!a.restEnd) return; a.restEnd += +el.dataset.n * 1000; a.restTotal = Math.max(a.restTotal + +el.dataset.n, 1); save(); tickWorkout(); };
ACT.restSkip = () => { S.active.restEnd = null; save(); tickWorkout(); };
ACT.exMenu = async el => {
  const a = S.active, i = +el.dataset.i, x = a.ex[i];
  const c = await actionSheet(exFull(x.eid), [{ text: 'History & records', data: 'hist' }, ...(['Barbell', 'Smith Machine', 'EZ Bar', 'Trap Bar', 'Landmine'].includes((exById[x.eid] || {}).equip) ? [{ text: 'Plate calculator', data: 'plates' }] : []), { text: 'Rep range & progression', data: 'range' }, { text: `Rest timer (${x.rest ? clock(x.rest) : 'off'})`, data: 'rest' }, { text: x.note ? 'Edit note' : 'Add note', data: 'note' }, { text: 'Replace exercise', data: 'rep' }, ...(i > 0 ? [{ text: 'Move up', data: 'up' }] : []), ...(i < a.ex.length - 1 ? [{ text: 'Move down', data: 'down' }] : []), { text: 'Remove exercise', data: 'rm', danger: true }]);
  if (c === 'hist') openExerciseModal(x.eid);
  else if (c === 'plates') { const nx = x.sets.find(s => !s.done) || x.sets[x.sets.length - 1]; const pv = prevFor(prevSets(x.eid, a.editing, a), x.sets, x.sets.indexOf(nx)); plateCalc((nx && nx.w) || (pv && pv.w) || ''); }
  else if (c === 'range') ACT.coachInfo({ dataset: { id: x.eid } });
  else if (c === 'rest') { const r = await actionSheet('Rest timer', [0, 30, 45, 60, 90, 120, 150, 180, 240, 300].map(v => ({ text: v ? clock(v) : 'Off', data: String(v) }))); if (r != null) { x.rest = +r; save(); woRerender(); } }
  else if (c === 'note') { const v = await promptBox('Note', { value: x.note, placeholder: 'e.g. seat 4, slow eccentric (carries over to next time)' }); if (v != null) { x.note = v; save(); woRerender(); } }
  // a substitute gets its own entry and its own history: sets already done stay with the exercise they were done on
  else if (c === 'rep') pickExercises({ multi: false, muscle: (exById[x.eid] && exById[x.eid].muscle) || 'All', onPick: ids => {
    const done = x.sets.filter(q => q.done), left = Math.max(1, x.sets.length - done.length), nx = newExEntry(ids[0], left);
    if (done.length) { x.sets = done; a.ex.splice(i + 1, 0, nx); toast(`Your ${done.length} done set${done.length > 1 ? 's stay' : ' stays'} on ${exFull(x.eid)}`); }
    else a.ex[i] = nx;
    save(); woRerender();
  } });
  else if (c === 'up' || c === 'down') { const k = c === 'up' ? i - 1 : i + 1;[a.ex[i], a.ex[k]] = [a.ex[k], a.ex[i]]; save(); woRerender(); }
  else if (c === 'rm') { if (!x.sets.some(s => s.done) || await confirmBox('Remove exercise?', 'Its logged sets will be removed.', 'Remove', true)) { a.ex.splice(i, 1); save(); woRerender(); } }
};
ACT.woAddEx = () => pickExercises({ multi: true, onPick: ids => { ids.forEach(id => S.active.ex.push(newExEntry(id))); save(); woRerender(); } });
ACT.exInfo = el => openExerciseModal(el.dataset.id);
ACT.woCancel = async () => {
  const a = S.active;
  if (a.ex.some(x => x.sets.some(s => s.done || s.w !== '' || s.r !== '' || s.t !== '' || s.d !== '')) && !(await confirmBox(a.editing ? 'Discard changes?' : 'Cancel workout?', a.editing ? 'The saved workout stays as it was.' : 'All sets logged in this workout will be deleted.', a.editing ? 'Discard' : 'Delete workout', true))) return;
  S.active = null; save(); if (WM) WM.dismiss(); refresh();
};
ACT.woFinish = async () => {
  const a = S.active;
  const done = a.ex.reduce((n, x) => n + x.sets.filter(s => s.done).length, 0);
  const open = a.ex.reduce((n, x) => n + x.sets.filter(s => !s.done && (s.w !== '' || s.r !== '' || s.t !== '')).length, 0);
  if (!done) { if (await confirmBox('No completed sets', a.editing ? 'Tick ✓ on the sets you did. Discard these changes? The saved workout stays as it was.' : 'Tick ✓ on the sets you did. Discard this workout?', 'Discard', true)) { S.active = null; save(); WM && WM.dismiss(); refresh(); } return; }
  if (open && !(await confirmBox('Unfinished sets', `${plural(open, 'set')} with numbers aren't ticked ✓ and will be dropped.`, 'Finish anyway'))) return;
  const w = { id: a.editing || a.id, name: a.name, date: a.date, start: a.start, end: a.editing ? a.end : a.past ? null : Date.now(), routineId: a.routineId, ex: a.ex.map(x => ({ eid: x.eid, rest: x.rest, note: x.note, sets: x.sets.filter(s => s.done) })).filter(x => x.sets.length) };
  // PRs vs everything before this workout
  const prs = [];
  w.ex.forEach(x => {
    const e = exById[x.eid]; if (!e || e.type === 'cardio' || e.type === 'time') return;
    const hist = exHistory(x.eid, w.id, w); if (!hist.length) return;
    const st = sessStats(x.eid, x.sets, w.date);
    const pb = Math.max(...hist.map(h => h.st.best)), pw = Math.max(...hist.map(h => h.st.maxW)), pv = Math.max(...hist.map(h => h.st.vol)), pr = Math.max(...hist.map(h => h.st.maxReps));
    if (e.type === 'bw') { if (st.maxReps > pr) prs.push(`${e.name}: most reps ${st.maxReps} (was ${pr})`); return; }
    if (st.best > pb + 0.01) prs.push(`${e.name}: est. 1RM ${r0(st.best)} lb (was ${r0(pb)})`);
    if (st.maxW > pw + 0.01) prs.push(`${e.name}: heaviest ${r1(st.maxW)} lb (was ${r1(pw)})`);
    if (st.vol > pv + 0.01) prs.push(`${e.name}: session volume ${fmt(st.vol)} lb`);
  });
  if (a.editing && S.workouts.some(o => o.id === a.editing)) S.workouts = S.workouts.map(o => o.id === a.editing ? w : o); else S.workouts.push(w);
  S.active = null; save(); if (WM) WM.dismiss(); refresh();
  setTimeout(() => window.offerUpdate && offerUpdate(), 4000); // an app update held back during the workout
  workoutSummary(w, prs, !!a.editing);
};
async function workoutSummary(w, prs, edited) {
  await openModal({
    sheet: true, bp: [0, 0.75, 1], init: 0.75, noHeader: true,
    render: () => `<div class="sheet-pad"><div class="center" style="margin-top:8px">${ic('trophy', 'lg')}</div><div class="sh-title center">${edited ? 'Workout updated' : 'Workout complete'}</div><div class="muted center sm">${esc(w.name)} · ${relDay(w.date)}</div>
      <div class="totbox"><div><div class="v">${w.end ? fmtDur(w.end - w.start) : '–'}</div><div class="l">time</div></div><div><div class="v">${fmt(workoutVolume(w))}</div><div class="l">lb volume</div></div><div><div class="v">${workoutSets(w)}</div><div class="l">sets</div></div><div><div class="v">${prs.length}</div><div class="l">PRs</div></div></div>
      ${prs.length ? prs.map(p => `<div class="summary-pr">${ic('trophy', 'sm')}<span>${esc(p)}</span></div>`).join('') : `<div class="muted center sm">No PRs this time.${cutting() ? ' Keeping your strength on a cut is a win.' : ' Showing up and matching your numbers still counts.'}</div>`}
      <div class="btn-row"><ion-button class="big" fill="outline" data-act="saveAsRoutine" data-id="${w.id}">Save as routine</ion-button><ion-button class="big" data-act="closeTop">Done</ion-button></div></div>`
  });
}

/* ---------- exercise picker ---------- */
async function pickExercises({ multi = true, onPick, muscle = 'All' }) {
  const st = { q: '', muscle, equip: 'All', sel: [] }; // a replacement opens on the same muscle group
  const recentIds = [...new Set(sortedWorkouts().reverse().flatMap(w => w.ex.map(x => x.eid)))].filter(id => exById[id]).slice(0, 10);
  const m = await openModal({
    title: multi ? 'Add Exercises' : 'Replace With', start: `<ion-button data-act="closeTop">Cancel</ion-button>`, props: { _pick: { st, multi, onPick } },
    end: multi ? `<ion-button strong="true" data-act="pickDone">Add</ion-button>` : '',
    search: `<ion-toolbar><ion-searchbar data-inp="exQ" placeholder="Search ${EX.length} exercises" debounce="80"></ion-searchbar></ion-toolbar>`,
    render: () => {
      const q = st.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
      let list = EX.filter(e => (st.muscle === 'All' || e.muscle === st.muscle) && (st.equip === 'All' || e.equip === st.equip) && q.every(w => (e.name + ' ' + e.equip + ' ' + e.muscle).toLowerCase().includes(w)));
      const row = e => { const p = prevSets(e.id); const on = st.sel.includes(e.id); return `<ion-item button detail="false" data-act="exTap" data-id="${e.id}"><ion-label><div class="it-t">${esc(e.name)}</div><div class="it-s">${esc(exSub(e))}${p.length ? ' · last ' + esc(setText(e, p[0])) : ''}</div></ion-label>${on ? `<span slot="end" class="pick-sel">${ic('check')}</span>` : ''}</ion-item>`; };
      let h = `<div class="chips">${['All', ...window.MUSCLES].map(x => `<button class="chip ${st.muscle === x ? 'on' : ''}" data-act="exMus" data-v="${x}">${x}</button>`).join('')}</div>
        <div class="chips sm-chips">${EQUIP_FILTERS.map(([v, l]) => `<button class="chip ${st.equip === v ? 'on' : ''}" data-act="exEquip" data-v="${v}">${l}</button>`).join('')}</div>`;
      if (!q.length && st.muscle === 'All' && st.equip === 'All' && recentIds.length) h += `<ion-list inset="true" class="inset"><ion-list-header class="mh">Recent</ion-list-header>${recentIds.map(id => row(exById[id])).join('')}</ion-list>`;
      const rank = e => { const n = e.name.toLowerCase(), qq = st.q.toLowerCase().trim(); return !qq ? 0 : n === qq ? -3 : n.startsWith(qq) ? -2 : n.split(/\W+/).some(w => w.startsWith(qq)) ? -1 : 0; };
      const groups = {}; list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).forEach(e => (groups[e.muscle] = groups[e.muscle] || []).push(e));
      h += window.MUSCLES.filter(mu => groups[mu]).map(mu => `<ion-list inset="true" class="inset"><ion-list-header class="mh">${mu}</ion-list-header>${groups[mu].map(row).join('')}</ion-list>`).join('');
      if (!list.length) h += `<div class="empty">${st.q.trim() ? `No exercise matches “${esc(st.q)}”.` : 'No exercises for these filters.'}</div>`;
      h += `<div class="pad"><ion-button expand="block" fill="clear" data-act="newEx" data-name="${esc(st.q)}">${ic('plusbox', 'sm')}&nbsp; Create custom exercise</ion-button></div>`;
      return h;
    },
    footer: multi ? '<div class="pad" style="padding:8px 16px calc(8px + env(safe-area-inset-bottom))"><ion-button expand="block" class="big pickbtn" data-act="pickDone" disabled>Select exercises</ion-button></div>' : ''
  });
  m._after = () => { const b = $('.pickbtn', m); if (b) { b.disabled = !st.sel.length; b.textContent = st.sel.length ? `Add ${plural(st.sel.length, 'exercise')}` : 'Select exercises'; } };
  m._after();
}
INP.exQ = el => { const m = PM(el); m._pick.st.q = el.value || ''; m._render(); };
ACT.exMus = el => { const m = PM(el); m._pick.st.muscle = el.dataset.v; m._render(); };
const EQUIP_FILTERS = [['All', 'Any equipment'], ['Machine', 'Machine'], ['Smith Machine', 'Smith'], ['Cable', 'Cable'], ['Dumbbell', 'Dumbbell'], ['Bodyweight', 'Bodyweight'], ['Barbell', 'Barbell']];
ACT.exEquip = el => { const m = PM(el); m._pick.st.equip = el.dataset.v; m._render(); };
ACT.exTap = el => {
  const m = PM(el), P = m._pick, id = el.dataset.id;
  if (!P.multi) { m.dismiss(); P.onPick([id]); return; }
  P.st.sel = P.st.sel.includes(id) ? P.st.sel.filter(x => x !== id) : [...P.st.sel, id]; m._render();
};
ACT.pickDone = el => { const m = PM(el), P = m._pick; if (!P.st.sel.length) return; m.dismiss(); P.onPick(P.st.sel); };
ACT.newEx = async el => {
  const m = await openModal({
    sheet: true, bp: [0, 0.8], init: 0.8, noHeader: true,
    render: () => `<div class="sheet-pad"><div class="sh-title">Custom exercise</div><div class="formgrid" style="margin-top:12px">
      <label class="span2">Name<input class="field" id="cxN" value="${esc(el.dataset.name || '')}" placeholder="e.g. Viking Press"></label>
      <label>Muscle<select class="field" id="cxM">${window.MUSCLES.map(x => `<option>${x}</option>`).join('')}</select></label>
      <label>Equipment<select class="field" id="cxE">${['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Smith Machine', 'EZ Bar', 'Plate', 'Band', 'Other'].map(x => `<option>${x}</option>`).join('')}</select></label>
      <label class="span2">Tracks<select class="field" id="cxT"><option value="wr">Weight × reps</option><option value="bw">Bodyweight reps (+ added weight)</option><option value="time">Time (+ optional weight)</option><option value="cardio">Cardio: minutes + miles</option></select></label></div>
      <ion-button class="big" expand="block" data-act="saveEx" style="margin-top:16px">Create</ion-button></div>`
  });
};
ACT.saveEx = el => {
  const m = PM(el), name = $('#cxN', m).value.trim(); if (!name) { toast('Name it first', 'warning'); return; }
  const o = { id: 'cx-' + uid(), name, muscle: $('#cxM', m).value, equip: $('#cxE', m).value, type: $('#cxT', m).value };
  S.customEx.push(o); regEx({ ...o, custom: true }); const pm = $$('ion-modal').filter(x => x._pick).pop(); save(); m.dismiss(); toast('Exercise created', 'success');
  if (pm && pm._pick) { pm._pick.st.q = name; pm._pick.st.muscle = 'All'; if (pm._pick.multi) pm._pick.st.sel.push(o.id); const sb = $('ion-searchbar', pm); if (sb) sb.value = name; pm._render(); }
};

/* ---------- routines ---------- */
async function routineEditor(r) {
  const st = r ? JSON.parse(JSON.stringify(r)) : { id: uid(), name: '', ex: [] };
  const m = await openModal({
    props: { _rt: st }, title: r ? 'Edit Routine' : 'New Routine', start: `<ion-button data-act="closeTop">Cancel</ion-button>`, end: `<ion-button strong="true" data-act="rtSave">Save</ion-button>`,
    render: () => `<div class="pad" style="margin-top:12px"><input class="field" id="rtN" value="${esc(st.name)}" placeholder="Routine name (e.g. Push Day)" data-inp="rtName"></div>
      ${st.ex.length ? `<ion-list inset="true" class="inset">${st.ex.map((x, i) => `<ion-item><ion-label><div class="it-t">${esc(exName(x.eid))}</div><div class="it-s">${esc(exById[x.eid] ? exSub(exById[x.eid]) : '')}</div></ion-label><div slot="end" class="stepper" style="margin:0;gap:6px"><button class="rtb" data-act="rtSets" data-i="${i}" data-n="-1" aria-label="One set fewer">−</button><b style="min-width:44px;text-align:center">${x.sets} sets</b><button class="rtb" data-act="rtSets" data-i="${i}" data-n="1" aria-label="One set more">+</button><button class="rtb rtrm" aria-label="Remove exercise" data-act="rtRm" data-i="${i}">${ic('close', 'sm')}</button></div></ion-item>`).join('')}</ion-list>` : '<div class="empty">Add the exercises for this routine.</div>'}
      <div class="pad"><ion-button expand="block" fill="outline" data-act="rtAdd">${ic('add', 'sm')}&nbsp; Add Exercises</ion-button></div>`
  });
}
INP.rtName = el => { PM(el)._rt.name = el.value; };
ACT.rtSets = el => { const m = PM(el), x = m._rt.ex[+el.dataset.i]; x.sets = clamp(x.sets + +el.dataset.n, 1, 10); m._render(); };
ACT.rtRm = el => { const m = PM(el); m._rt.ex.splice(+el.dataset.i, 1); m._render(); };
ACT.rtAdd = el => { const m = PM(el); pickExercises({ multi: true, onPick: ids => { ids.forEach(id => m._rt.ex.push({ eid: id, sets: Math.max(prevSets(id).length, 3) })); m._render(); } }); };
ACT.rtSave = el => {
  const m = PM(el), r = m._rt; r.name = ($('#rtN', m).value || '').trim();
  if (!r.name) { toast('Name the routine', 'warning'); return; } if (!r.ex.length) { toast('Add at least one exercise', 'warning'); return; }
  const i = S.routines.findIndex(x => x.id === r.id); if (i >= 0) S.routines[i] = r; else S.routines.push(r);
  save(); m.dismiss(); refresh(); toast('Routine saved', 'success');
};
ACT.newRoutine = () => routineEditor(null);
/* ready-made splits built from Planet Fitness-style equipment (Smith machine, selectorized machines, dumbbells, cables) */
const RT_TEMPLATES = {
  'Push / Pull / Legs': [
    ['Push', [['Bench Press', 'Smith Machine', 3], ['Incline Bench Press', 'Dumbbell', 3], ['Shoulder Press', 'Machine', 3], ['Lateral Raise', 'Dumbbell', 3], ['Pec Deck', 'Machine', 2], ['Triceps Pushdown (Rope)', 'Cable', 3]]],
    ['Pull', [['Lat Pulldown', 'Cable', 3], ['Row', 'Machine', 3], ['Single-Arm Row', 'Dumbbell', 3], ['Reverse Pec Deck', 'Machine', 2], ['Bicep Curl', 'Dumbbell', 3], ['Hammer Curl', 'Dumbbell', 2]]],
    ['Legs', [['Squat', 'Smith Machine', 3], ['Leg Press', 'Machine', 3], ['Romanian Deadlift', 'Dumbbell', 3], ['Seated Leg Curl', 'Machine', 3], ['Leg Extension', 'Machine', 2], ['Seated Calf Raise', 'Machine', 3]]]],
  'Upper / Lower': [
    ['Upper', [['Chest Press', 'Machine', 3], ['Lat Pulldown', 'Cable', 3], ['Shoulder Press', 'Dumbbell', 3], ['Row', 'Machine', 3], ['Bicep Curl', 'Dumbbell', 2], ['Triceps Pushdown (Rope)', 'Cable', 2]]],
    ['Lower', [['Leg Press', 'Machine', 3], ['Romanian Deadlift', 'Smith Machine', 3], ['Lying Leg Curl', 'Machine', 3], ['Bulgarian Split Squat', 'Dumbbell', 2], ['Calf Raise', 'Smith Machine', 3], ['Ab Crunch', 'Machine', 3]]]],
  'Full body': [
    ['Full Body', [['Chest Press', 'Machine', 3], ['Lat Pulldown', 'Cable', 3], ['Leg Press', 'Machine', 3], ['Shoulder Press', 'Machine', 2], ['Seated Leg Curl', 'Machine', 2], ['Ab Crunch', 'Machine', 2]]]]
};
ACT.rtTemplates = async () => {
  const pick = await actionSheet('Add a ready-made split (you can edit it after)', [
    { text: 'Push / Pull / Legs · 3 days a week', data: 'Push / Pull / Legs' }, { text: 'Upper / Lower · 2-4 days a week', data: 'Upper / Lower' }, { text: 'Full body · 2-3 days a week', data: 'Full body' }]);
  if (!pick) return;
  let added = 0;
  RT_TEMPLATES[pick].forEach(([name, list]) => {
    const ex = list.map(([n, e, sets]) => ({ eid: slug(n + '-' + e), sets })).filter(x => exById[x.eid]);
    let nm = name, k = 2; while (S.routines.some(r => r.name === nm)) nm = `${name} ${k++}`;
    S.routines.push({ id: uid(), name: nm, ex }); added++;
  });
  save(); haptic(); refresh(); toast(`Added ${added} routine${added > 1 ? 's' : ''}. Tap Start on one at the gym.`, 'success');
};
ACT.startRoutine = el => { const r = S.routines.find(x => x.id === el.dataset.id); startWorkout({ name: r.name, routineId: r.id, items: r.ex.map(x => ({ eid: x.eid, sets: x.sets })) }); };
ACT.rtMenu = async el => {
  const r = S.routines.find(x => x.id === el.dataset.id);
  const i = S.routines.indexOf(r);
  const c = await actionSheet(r.name, [{ text: 'Edit routine', data: 'edit' }, { text: 'Duplicate', data: 'dup' }, ...(i > 0 ? [{ text: 'Move up', data: 'up' }] : []), ...(i < S.routines.length - 1 ? [{ text: 'Move down', data: 'down' }] : []), { text: 'Delete routine', data: 'del', danger: true }]);
  if (c === 'edit') routineEditor(r);
  if (c === 'dup') { const d = JSON.parse(JSON.stringify(r)); d.id = uid(); d.name = (r.name + ' (copy)').slice(0, 60); S.routines.splice(i + 1, 0, d); save(); refresh(); toast('Routine duplicated'); }
  if (c === 'up' || c === 'down') { const k = c === 'up' ? i - 1 : i + 1;[S.routines[i], S.routines[k]] = [S.routines[k], S.routines[i]]; save(); refresh(); }
  if (c === 'del' && await confirmBox('Delete routine?', r.name, 'Delete', true)) { S.routines = S.routines.filter(x => x.id !== r.id); save(); refresh(); }
};
ACT.saveAsRoutine = async el => {
  const w = S.workouts.find(x => x.id === el.dataset.id); if (!w) return;
  const name = await promptBox('Save as routine', { value: w.name }); if (!name) return;
  S.routines.push({ id: uid(), name, ex: w.ex.map(x => ({ eid: x.eid, sets: x.sets.filter(s => s.kind !== 'w').length || x.sets.length })) }); save(); refresh(); toast('Routine saved', 'success');
};
ACT.startEmpty = () => startWorkout();
ACT.startPast = async () => {
  const a = document.createElement('ion-alert');
  Object.assign(a, { header: 'Log a past workout', message: 'Pick the day you trained.', inputs: [{ name: 'd', type: 'date', value: addDays(ymd(), -1), max: ymd() }], buttons: [{ text: 'Cancel', role: 'cancel' }, { text: 'Start', role: 'confirm' }] });
  document.body.appendChild(a); await a.present(); const r = await a.onDidDismiss(); a.remove();
  if (r.role === 'confirm' && r.data.values.d) startWorkout({ date: r.data.values.d, name: 'Workout' });
};

/* ---------- analytics helpers ---------- */
function keyLiftIds() {
  if (S.keyLifts.length) return S.keyLifts.filter(id => exById[id]);
  const cnt = {}; S.workouts.forEach(w => w.ex.forEach(x => { const e = exById[x.eid]; if (e && e.type === 'wr' && x.sets.some(isWork)) cnt[x.eid] = (cnt[x.eid] || 0) + 1; }));
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
}
// workouts and hard sets in each of the last 8 weeks (oldest first); a week off is just a short bar, never a broken streak
function weeksStrip() {
  const W = Array.from({ length: 8 }, (_, k) => weekStats(7 - k)); if (!W.some(w => w.n)) return '';
  const mx = Math.max(1, ...W.map(w => w.sets));
  return `<div class="wkstrip" role="img" aria-label="Sets per week, last 8 weeks: ${W.map(w => w.sets).join(', ')}">${W.map((w, k) => `<div><i style="height:${Math.max(2, w.sets / mx * 36)}px"></i><span>${w.n}</span></div>`).join('')}</div><div class="muted xs">Sets per week for 8 weeks; the number under each bar is workouts that week.</div>`;
}
function weekStats(offsetWeeks = 0) {
  const end = addDays(ymd(), -7 * offsetWeeks), start = addDays(end, -6);
  const ws = S.workouts.filter(w => w.date >= start && w.date <= end);
  return { n: ws.length, sets: ws.reduce((a, w) => a + workoutSets(w), 0), vol: ws.reduce((a, w) => a + workoutVolume(w), 0), time: ws.reduce((a, w) => a + (w.end ? w.end - w.start : 0), 0) };
}
function muscleSets(days = 7) {
  const start = addDays(ymd(), -(days - 1)), o = {};
  S.workouts.filter(w => w.date >= start).forEach(w => w.ex.forEach(x => { const e = exById[x.eid]; if (e && e.muscle !== 'Cardio') o[e.muscle] = (o[e.muscle] || 0) + x.sets.filter(isWork).length; }));
  return o;
}
function strengthNote(d) {
  if (!cutting()) return `<b>Strength since you started:</b> <span class="${d >= -0.5 ? 'up' : 'muted'}">${r1(100 + d)}%</span> of your starting best. Dips after a break or a lighter week are normal.`;
  return `<b>Strength on your cut:</b> ${d >= -0.5 ? `you're at <span class="up">${r1(100 + d)}%</span> of your strength at cut start. That's what you want while losing weight.` : `you're at <span class="down">${r1(100 + d)}%</span> of your cut-start strength. Check that protein is hitting ${targets() ? targets().protein : ''} g, and avoid cutting too fast.`}`;
}
function cutBase(hist, cutStart) { const before = hist.filter(x => x.date < cutStart && x.st.best > 0); return (before.length ? before[before.length - 1] : hist[0]).st.best; }
const delta = (v, base) => base ? (v - base) / base * 100 : 0;

/* ---------- Lifts tab ---------- */
function liftsPage() {
  return makePage({
    title: 'Lifts', end: `<ion-button data-act="openHistory" aria-label="Workout history">${ic('history', 'lg')}</ion-button>`,
    render: () => {
      const a = S.active, tw = weekStats(0), lw = weekStats(1);
      let h = a ? `<div class="card tap" data-act="woResume" style="background:#0f2416;border:1px solid #1f5130"><div class="b">${ic('lifts', 'sm')} ${esc(a.name)} in progress</div><div class="muted sm">${a.past ? relDay(a.date) : 'Started ' + clock((Date.now() - a.start) / 1000) + ' ago'} · ${workoutSets({ ...a, ex: a.ex })} sets done</div><ion-button expand="block" style="margin-top:10px">Resume Workout</ion-button></div>`
        : `<div class="hero-btn"><ion-button expand="block" class="big" data-act="startEmpty">${ic('play', 'sm')}&nbsp; Start Empty Workout</ion-button><ion-button expand="block" fill="clear" data-act="startPast">Log a past workout</ion-button></div>`;
      h += `<div class="sec-title">Routines <span class="act" data-act="newRoutine">${ic('add', 'sm')} New</span></div>`;
      h += S.routines.length ? S.routines.map(r => `<div class="card rt-card"><div class="rt-row"><div class="rt-n" style="flex:1">${esc(r.name)}</div><ion-button fill="clear" data-act="rtMenu" data-id="${r.id}" aria-label="Options for ${esc(r.name)}">${ic('more')}</ion-button></div><div class="rt-e">${r.ex.map(x => `${esc(exFull(x.eid))} ×${x.sets}`).join(' · ')}</div><ion-button expand="block" data-act="startRoutine" data-id="${r.id}" ${a ? 'disabled' : ''}>Start</ion-button></div>`).join('')
        : `<div class="card"><div class="muted sm">Make a routine for each training day. Starting it fills in every exercise and shows your previous weights.</div><ion-button expand="block" fill="outline" style="margin-top:10px" data-act="rtTemplates">${ic('lifts', 'sm')}&nbsp;Add a ready-made split</ion-button></div>`;
      if (S.routines.length) h += `<div class="center"><ion-button fill="clear" size="small" data-act="rtTemplates">Add a ready-made split</ion-button></div>`;
      h += `<div class="sec-title">Gym calendar</div>${calendarHtml()}`;
      h += `<div class="sec-title">Last 7 days</div><div class="card"><div class="grid4"><div class="stat"><div class="v">${tw.n}</div><div class="l">workouts</div></div><div class="stat"><div class="v">${tw.sets}</div><div class="l">sets</div></div><div class="stat"><div class="v">${tw.vol >= 10000 ? r1(tw.vol / 1000) + 'k' : fmt(tw.vol)}</div><div class="l">lb volume</div></div><div class="stat"><div class="v">${fmtDur(tw.time)}</div><div class="l">time</div></div></div>
        <div class="muted xs" style="margin-top:8px">Last 7 days vs the 7 before: ${tw.n - lw.n >= 0 ? '+' : ''}${tw.n - lw.n} workouts, ${tw.sets - lw.sets >= 0 ? '+' : ''}${tw.sets - lw.sets} sets</div>${weeksStrip()}</div>`;
      const ms = muscleSets(7), maxS = Math.max(20, ...Object.values(ms));
      h += `<div class="sec-title">Sets per muscle (7 days)</div><div class="card"><div class="musc">${window.MUSCLES.filter(m => m !== 'Cardio').map(m => `<span>${m}</span><div class="tr"><div class="band" style="left:${10 / maxS * 100}%;width:${10 / maxS * 100}%"></div><div class="fl" style="width:${(ms[m] || 0) / maxS * 100}%"></div></div><span class="n">${ms[m] || 0}</span>`).join('')}</div><div class="muted xs" style="margin-top:8px">The shaded band is 10-20 hard sets a week, a common range for building or keeping muscle.</div></div>`;
      const kl = keyLiftIds(), cutStart = S.profile ? S.profile.startDate || '0000' : '0000';
      h += `<div class="sec-title">Key lifts <span class="act" data-act="editKeyLifts">Edit</span></div>`;
      h += kl.length ? `<div class="kl">${kl.map(id => {
        const hist = exHistory(id); if (!hist.length) return `<div class="card tap" data-act="openEx" data-id="${id}"><div class="kn">${esc(exFull(id))}</div><div class="kv muted">–</div></div>`;
        const cur = hist[hist.length - 1].st.best, base = cutBase(hist, cutStart), d = delta(cur, base);
        return `<div class="card tap" data-act="openEx" data-id="${id}"><div class="kn">${esc(exFull(id))}</div><div class="kv">${r0(cur)} <span class="muted" style="font-size:13px;font-weight:500">e1RM</span></div><div class="kd ${d >= -0.5 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${r1(d)}% since ${cutting() ? 'cut start' : 'you started'}</div>${spark(hist.slice(-12).map(x => ({ y: x.st.best })))}</div>`;
      }).join('')}</div>` : `<div class="card muted sm">Finish a workout and your most-trained lifts show up here with estimated 1-rep max trends.</div>`;
      h += `<ion-list inset="true" class="inset" style="margin-top:18px"><ion-item button data-act="openHistory"><span slot="start">${ic('history')}</span><ion-label>Workout history</ion-label><ion-note slot="end">${S.workouts.length}</ion-note></ion-item><ion-item button data-act="openLibrary"><span slot="start">${ic('list')}</span><ion-label>Exercises & records</ion-label><ion-note slot="end">${EX.length}</ion-note></ion-item><ion-item button data-act="plateCalc"><span slot="start">${ic('plates')}</span><ion-label>Plate calculator</ion-label></ion-item><ion-item button data-act="coachInfo"><span slot="start">${ic('target')}</span><ion-label>How progressive overload works</ion-label></ion-item></ion-list>`;
      return h;
    }
  });
}
ACT.editKeyLifts = () => pickExercises({ multi: true, onPick: ids => { S.keyLifts = ids.slice(0, 6); save(); refresh(); } });

/* ---------- history ---------- */
ACT.openHistory = el => push(el.closest('ion-nav') ? el : $('#nav-lifts'), makePage({
  title: 'History', back: true,
  render: () => {
    const ws = sortedWorkouts().reverse();
    if (!ws.length) return `<div class="empty">${ic('history')}<br>No workouts yet. Start one from the Lifts tab, or log one you already did.<br><ion-button fill="clear" data-act="startPast">Log a past workout</ion-button></div>`;
    let h = '', month = '';
    ws.forEach(w => {
      const mo = parseD(w.date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      if (mo !== month) { if (month) h += '</ion-list>'; h += `<ion-list inset="true" class="inset"><ion-list-header class="mh">${mo}</ion-list-header>`; month = mo; }
      h += `<ion-item button data-act="openWorkout" data-id="${w.id}"><ion-label><div class="it-t">${esc(w.name)}</div><div class="it-s">${fmtDate(w.date)} · ${w.end ? fmtDur(w.end - w.start) + ' · ' : ''}${fmt(workoutVolume(w))} lb · ${plural(workoutSets(w), 'set')}</div><div class="it-s">${w.ex.map(x => esc(exName(x.eid))).join(', ')}</div></ion-label></ion-item>`;
    });
    return h + '</ion-list>';
  }
}));
ACT.openWorkout = el => {
  const id = el.dataset.id;
  push(el, makePage({
    title: 'Workout', back: true, large: false, end: `<ion-button data-act="woMenu" data-id="${id}" aria-label="Workout options">${ic('more', 'lg')}</ion-button>`,
    render: pg => {
      const w = S.workouts.find(x => x.id === id); if (!w) return '<div class="empty">Workout deleted.</div>';
      pg._title(w.name);
      return `<div class="pad" style="margin-top:12px"><div class="wo-name">${esc(w.name)}</div><div class="muted">${fmtDate(w.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</div></div>
        <div class="card"><div class="grid4"><div class="stat"><div class="v">${w.end ? fmtDur(w.end - w.start) : '–'}</div><div class="l">time</div></div><div class="stat"><div class="v">${fmt(workoutVolume(w))}</div><div class="l">lb volume</div></div><div class="stat"><div class="v">${workoutSets(w)}</div><div class="l">sets</div></div><div class="stat"><div class="v">${w.ex.length}</div><div class="l">exercises</div></div></div></div>
        ${w.ex.map(x => { const e = exById[x.eid], st = sessStats(x.eid, x.sets, w.date); return `<div class="card tap" data-act="openEx" data-id="${x.eid}"><div class="b" style="color:var(--ion-color-primary)">${esc(exFull(x.eid))}</div>${x.note ? `<div class="muted xs">${esc(x.note)}</div>` : ''}<div class="setlist" style="margin-top:6px">${x.sets.map((s, j) => `<div class="${s.kind === 'w' ? 'w' : ''}">${setTag(x.sets, j)}. ${esc(setText(e, s))}</div>`).join('')}</div>${st.best && e && e.type === 'wr' ? `<div class="muted xs" style="margin-top:4px">Best est. 1RM ${r0(st.best)} lb · volume ${fmt(st.vol)} lb</div>` : ''}</div>`; }).join('')}`;
    }
  }));
};
ACT.woMenu = async el => {
  const w = S.workouts.find(x => x.id === el.dataset.id); if (!w) return;
  const c = await actionSheet(w.name, [{ text: 'Edit workout', data: 'edit' }, { text: 'Repeat this workout', data: 'repeat' }, { text: 'Save as routine', data: 'rt' }, { text: 'Delete workout', data: 'del', danger: true }]);
  if (c === 'edit') { if (S.active) { toast('Finish the current workout first'); return; } S.active = { ...JSON.parse(JSON.stringify(w)), editing: w.id, restEnd: null, restTotal: 0, past: true }; S.active.ex.forEach(x => x.sets.forEach(s => s.done = true)); save(); openWorkout(); }
  if (c === 'repeat') startWorkout({ name: w.name, items: w.ex.map(x => ({ eid: x.eid, sets: x.sets.length })) });
  if (c === 'rt') ACT.saveAsRoutine({ dataset: { id: w.id } });
  if (c === 'del' && await confirmBox('Delete workout?', 'This cannot be undone.', 'Delete', true)) { S.workouts = S.workouts.filter(x => x.id !== w.id); save(); const nav = el.closest('ion-nav'); if (nav) nav.pop(); refresh(); }
};

/* ---------- exercise library + detail ---------- */
function libListHtml() {
  const q = (U.libQ || '').toLowerCase().split(/\s+/).filter(Boolean);
  const done = new Set(S.workouts.flatMap(w => w.ex.map(x => x.eid)));
  const list = EX.filter(e => (U.libM === 'All' || U.libM === 'Logged' && done.has(e.id) || e.muscle === U.libM) && q.every(w => (e.name + ' ' + e.equip + ' ' + e.muscle).toLowerCase().includes(w))).sort((a, b) => (done.has(b.id) - done.has(a.id)) || a.name.localeCompare(b.name));
  if (!list.length) return `<div class="empty">No exercises match.</div>`;
  return `<ion-list inset="true" class="inset">${list.slice(0, 250).map(e => { const hh = done.has(e.id) ? exHistory(e.id) : []; const best = hh.reduce((m, x) => Math.max(m, x.st.best), 0); return `<ion-item button data-act="openEx" data-id="${e.id}"><ion-label><div class="it-t">${esc(e.name)}</div><div class="it-s">${esc(exSub(e))}${hh.length ? ` · ${plural(hh.length, 'session')}` : ''}</div></ion-label>${best && e.type === 'wr' ? `<ion-note slot="end">${r0(best)} e1RM</ion-note>` : ''}</ion-item>`; }).join('')}</ion-list>`;
}
ACT.openLibrary = el => {
  U.libQ = ''; U.libM = 'All';
  const pg = makePage({
    title: 'Exercises', back: true,
    render: p => {
      if (p && p._built) { $('.libList', p).innerHTML = libListHtml(); $$('.libchip', p).forEach(c => c.classList.toggle('on', c.dataset.v === U.libM)); return null; }
      return `<ion-searchbar data-inp="libQ" placeholder="Search exercises" debounce="120"></ion-searchbar>
        <div class="chips">${['All', 'Logged', ...window.MUSCLES].map(x => `<button class="chip libchip ${U.libM === x ? 'on' : ''}" data-act="libM" data-v="${x}">${x}</button>`).join('')}</div>
        <div class="libList">${libListHtml()}</div>
        <div class="pad"><ion-button expand="block" fill="clear" data-act="newEx">${ic('plusbox', 'sm')}&nbsp; Create custom exercise</ion-button></div>`;
    }
  });
  pg._built = true;
  push(el, pg);
};
INP.libQ = el => { U.libQ = el.value || ''; el.closest('.fp-page')._render(); };
ACT.libM = el => { U.libM = el.dataset.v; refresh(); };

U.exd = {};
const METRICS = {
  wr: [['best', 'Est. 1RM'], ['maxW', 'Heaviest'], ['vol', 'Volume'], ['reps', 'Total reps']],
  bw: [['maxReps', 'Best set reps'], ['reps', 'Total reps'], ['maxAdd', 'Added weight']],
  time: [['dur', 'Total time (s)'], ['maxW', 'Weight']],
  cardio: [['dur', 'Minutes'], ['dist', 'Miles']]
};
function exDetailHtml(id) {
  const e = exById[id]; if (!e) return '<div class="empty">Exercise not found.</div>';
  const st = U.exd[id] || (U.exd[id] = { seg: 'chart', metric: METRICS[e.type][0][0], range: '3M' });
  const hist = exHistory(id);
  let h = `<div class="pad" style="margin-top:10px"><div class="wo-name">${esc(e.name)}</div><div class="muted">${esc(exSub(e))}</div></div>`;
  if (!hist.length) return h + `<div class="empty">${ic('lifts')}<br>No sets logged yet. Your charts, history and records appear after your first workout with this exercise.</div>`;
  const bestE = hist.reduce((m, x) => Math.max(m, x.st.best), 0), heavy = hist.reduce((m, x) => Math.max(m, x.st.maxW), 0), last = hist[hist.length - 1];
  const bw = curWeight();
  if (e.type === 'wr') h += `<div class="card"><div class="grid4"><div class="stat"><div class="v">${r0(last.st.best)}</div><div class="l">e1RM now</div></div><div class="stat"><div class="v">${r0(bestE)}</div><div class="l">best e1RM</div></div><div class="stat"><div class="v">${r1(heavy)}</div><div class="l">heaviest</div></div><div class="stat"><div class="v">${bw ? r1(last.st.best / bw) + '×' : '–'}</div><div class="l">bodyweight</div></div></div></div>`;
  else h += `<div class="card"><div class="grid4"><div class="stat"><div class="v">${hist.length}</div><div class="l">sessions</div></div><div class="stat"><div class="v">${hist.reduce((m, x) => Math.max(m, x.st.maxReps), 0) || '–'}</div><div class="l">best reps</div></div><div class="stat"><div class="v">${r1(hist.reduce((m, x) => Math.max(m, e.type === 'cardio' ? x.st.dist : x.st.maxAdd), 0)) || '–'}</div><div class="l">${e.type === 'cardio' ? 'best mi' : 'max +lb'}</div></div><div class="stat"><div class="v">${relDay(last.date).replace('Yesterday', 'Yest.')}</div><div class="l">last done</div></div></div></div>`;
  h += `<div class="pad" style="margin:8px 0"><ion-segment value="${st.seg}" data-chg="exSeg" data-id="${id}"><ion-segment-button value="chart"><ion-label>Chart</ion-label></ion-segment-button><ion-segment-button value="history"><ion-label>History</ion-label></ion-segment-button><ion-segment-button value="records"><ion-label>Records</ion-label></ion-segment-button></ion-segment></div>`;
  if (st.seg === 'chart') {
    { const ch = coachHtml(id); if (ch) h += `<div class="pad" style="margin-bottom:8px"><div class="lbl" style="margin-top:0">Next session</div>${ch}</div>`; }
    const days = { '1M': 30, '3M': 91, '6M': 182, '1Y': 365, 'All': 99999 }[st.range];
    const from = addDays(ymd(), -days), pts = hist.filter(x => x.date >= from).map(x => ({ x: x.date, y: x.st[st.metric] }));
    const unit = st.metric === 'reps' || st.metric === 'maxReps' ? '' : st.metric === 'dur' ? (e.type === 'cardio' ? ' min' : ' s') : st.metric === 'dist' ? ' mi' : ' lb';
    const ch = pts.length ? (pts[pts.length - 1].y - pts[0].y) : 0;
    h += `<div class="chips">${METRICS[e.type].map(([k, l]) => `<button class="chip ${st.metric === k ? 'on' : ''}" data-act="exMetric" data-id="${id}" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="card">${pts.length ? `<div class="chart-head"><div><div class="muted sm">${METRICS[e.type].find(m => m[0] === st.metric)[1]}</div><div class="kpi">${fmt(pts[pts.length - 1].y)}${unit}</div></div><div class="sm ${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '+' : ''}${fmt(ch)}${unit} <span class="muted">in ${st.range === 'All' ? 'total' : st.range}</span></div></div>` : ''}
      ${lineChart('ex-' + id, [{ pts, color: '#0a84ff', area: true, fmt: v => fmt(v) + unit }], { yfmt: r0, minSpan: st.metric === 'best' || st.metric === 'maxW' ? 10 : 4, empty: 'No sessions in this range.' })}
      <div class="chips" style="padding:10px 0 0;justify-content:center">${['1M', '3M', '6M', '1Y', 'All'].map(r => `<button class="chip ${st.range === r ? 'on' : ''}" data-act="exRange" data-id="${id}" data-v="${r}">${r}</button>`).join('')}</div></div>`;
    if (e.type === 'wr' && S.profile) {
      const cutStart = S.profile.startDate || hist[0].date, base = cutBase(hist, cutStart), d = delta(last.st.best, base);
      h += `<div class="card sm">${ic('target', 'sm')} ${strengthNote(d)}</div>`;
    }
  } else if (st.seg === 'history') {
    h += [...hist].reverse().map(x => `<div class="card"><div style="display:flex;justify-content:space-between"><div class="b">${fmtDate(x.date)}</div><div class="muted sm">${esc(x.wname)}</div></div><div class="setlist" style="margin-top:4px">${x.sets.map((s, j) => `<div class="${s.kind === 'w' ? 'w' : ''}">${setTag(x.sets, j)}. ${esc(setText(e, s))}${e.type === 'wr' && isWork(s) ? ` <span class="muted xs">· e1RM ${r0(e1rm(+s.w, +s.r))}</span>` : ''}</div>`).join('')}</div>${e.type === 'wr' ? `<div class="muted xs" style="margin-top:4px">Volume ${fmt(x.st.vol)} lb</div>` : ''}</div>`).join('');
  } else {
    const at = (k, fn) => { let b = null; hist.forEach(x => { const v = fn(x); if (v > 0 && (!b || v > b.v)) b = { v, d: x.date }; }); return b; };
    const recs = e.type === 'wr' ? [['Best est. 1RM', at('b', x => x.st.best), ' lb', r0], ['Heaviest weight', at('w', x => x.st.maxW), ' lb', r1], ['Best session volume', at('v', x => x.st.vol), ' lb', fmt], ['Most reps in a set', at('r', x => x.st.maxReps), '', r0]]
      : e.type === 'bw' ? [['Most reps in a set', at('r', x => x.st.maxReps), '', r0], ['Most total reps', at('t', x => x.st.reps), '', r0], ['Most added weight', at('a', x => x.st.maxAdd), ' lb', r1]]
        : e.type === 'time' ? [['Longest total time', at('d', x => x.st.dur), ' s', r0], ['Heaviest', at('w', x => x.st.maxW), ' lb', r1]]
          : [['Longest session', at('d', x => x.st.dur), ' min', r0], ['Farthest', at('di', x => x.st.dist), ' mi', r1]];
    h += `<div class="card"><div class="prs">${recs.map(([l, b, u, f]) => `<div class="stat"><div class="l">${l}</div><div class="v">${b ? f(b.v) + u : '–'}</div><div class="l">${b ? fmtDate(b.d, { month: 'short', day: 'numeric', year: '2-digit' }) : ''}</div></div>`).join('')}</div></div>`;
    if (e.type === 'wr') {
      const allSets = hist.flatMap(x => x.sets.filter(isWork).map(s => ({ w: +s.w, r: +s.r, d: x.date })));
      h += `<div class="sec-title">Rep maxes</div><div class="card"><table class="tbl"><tr><th>Reps</th><th>Best actual</th><th class="r">Estimated</th></tr>${[1, 2, 3, 4, 5, 6, 8, 10, 12].map(r => { const act = allSets.filter(s => s.r >= r).reduce((m, s) => s.w > m.w ? s : m, { w: 0 }); const est = r === 1 ? bestE : bestE / (1 + r / 30); return `<tr><td><b>${r}RM</b></td><td>${act.w ? `${r1(act.w)} lb <span class="muted xs">${fmtDate(act.d, { month: 'short', day: 'numeric' })}</span>` : '<span class="muted">–</span>'}</td><td class="r">${r0(est)} lb</td></tr>`; }).join('')}</table><div class="muted xs" style="margin-top:8px">Estimates use the Epley formula from your best set. Use them to pick working weights.</div></div>`;
    }
  }
  return h;
}
function exPage(id) { return makePage({ title: exName(id), back: true, large: false, render: () => exDetailHtml(id) }); }
ACT.openEx = el => { if (el.closest('ion-modal')) { openExerciseModal(el.dataset.id); return; } push(el.closest('ion-nav') ? el : $('#nav-lifts'), exPage(el.dataset.id)); };
async function openExerciseModal(id) { const m = await openModal({ title: exName(id), start: `<ion-button data-act="closeTop">Close</ion-button>`, render: () => exDetailHtml(id), props: { _live: true } }); }
CHG.exSeg = el => { U.exd[el.dataset.id].seg = el.value; refresh(); };
ACT.exMetric = el => { U.exd[el.dataset.id].metric = el.dataset.v; refresh(); };
ACT.exRange = el => { U.exd[el.dataset.id].range = el.dataset.v; refresh(); };
