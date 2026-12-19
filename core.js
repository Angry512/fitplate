'use strict';
/* FitPlate core: state, helpers, icons, native-style UI primitives (Ionic), charts, event wiring. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r0 = n => Math.round(n || 0);
const r1 = n => Math.round((n || 0) * 10) / 10;
const fmt = n => r0(n).toLocaleString();
const DAY = 864e5;
const KEY = 'fitplate.v1';
const ymd = (d = new Date()) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
const parseD = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => ymd(new Date(parseD(s).getTime() + n * DAY));
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / DAY);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fmtDate = (d, o) => parseD(d).toLocaleDateString(undefined, o || { weekday: 'short', month: 'short', day: 'numeric' });
const relDay = d => d === ymd() ? 'Today' : d === addDays(ymd(), -1) ? 'Yesterday' : fmtDate(d);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- state ---------- */
function blank() { return { v: 2, profile: null, logs: {}, weights: [], meals: [], custom: [], recent: [], workouts: [], routines: [], customEx: [], keyLifts: [], active: null, visits: [], health: [], gym: null, exRange: {}, missing: [], packs: {}, fav: [], favRest: [], measures: {} }; }
let S;
let LOAD_ERR = '', SAVE_BLOCKED = false;
try { const raw = localStorage.getItem(KEY), j = raw ? JSON.parse(raw) : {}; if (!j || typeof j !== 'object' || Array.isArray(j)) throw 0; S = Object.assign(blank(), j); }
catch {
  // unreadable saved data: keep the raw text under another key before anything can overwrite it
  S = blank(); try { const raw = localStorage.getItem(KEY); if (raw) { localStorage.setItem(KEY + '.unreadable-' + Date.now(), raw); LOAD_ERR = 'Saved data could not be read. A copy was kept; restore a backup in Profile.'; } } catch { SAVE_BLOCKED = true; LOAD_ERR = 'Saved data could not be read, and there is no room to keep a copy. Changes will not be saved until you import a backup in Profile.'; }
}
delete S._meta;
delete S.settings; S.v = 2;
['logs', 'measures'].forEach(k => { if (!S[k] || typeof S[k] !== 'object') S[k] = {}; });
['weights', 'meals', 'custom', 'recent', 'workouts', 'routines', 'customEx', 'keyLifts', 'missing', 'fav', 'favRest', 'visits', 'health'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
/* records the pages read: anything that is not the right shape is left out, so one damaged record (a hand-edited backup, an old bug) can never stop the app from opening */
function cleanRecords(d) {
  let n = 0; const obj = x => x && typeof x === 'object' && !Array.isArray(x), isD = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
  const keep = (a, ok) => { if (!Array.isArray(a)) return a; const out = a.filter(x => { try { return ok(x); } catch { return false; } }); n += a.length - out.length; return out; };
  const exOk = x => obj(x) && typeof x.eid === 'string';
  const cleanEx = ex => keep(ex, exOk).map(x => Array.isArray(x.sets) ? { ...x, sets: keep(x.sets, obj) } : x);
  d.workouts = keep(d.workouts, w => obj(w) && typeof w.id === 'string' && isD(w.date) && Array.isArray(w.ex));
  if (Array.isArray(d.workouts)) d.workouts = d.workouts.map(w => ({ ...w, ex: cleanEx(w.ex).filter(x => Array.isArray(x.sets)) }));
  d.routines = keep(d.routines, r => obj(r) && typeof r.id === 'string' && Array.isArray(r.ex));
  if (Array.isArray(d.routines)) d.routines = d.routines.map(r => ({ ...r, ex: cleanEx(r.ex) }));
  d.meals = keep(d.meals, m => obj(m) && Array.isArray(m.items) && m.items.every(obj));
  d.customEx = keep(d.customEx, x => obj(x) && typeof x.id === 'string' && typeof x.name === 'string');
  d.visits = keep(d.visits, v => obj(v) && isD(v.d));
  d.health = keep(d.health, h => obj(h) && isD(h.d));
  ['recent', 'keyLifts', 'fav', 'favRest'].forEach(k => { d[k] = keep(d[k], x => typeof x === 'string'); });
  if (d.active != null && !(obj(d.active) && Array.isArray(d.active.ex))) { d.active = null; n++; }
  if (d.active) d.active = { ...d.active, ex: cleanEx(d.active.ex).filter(x => Array.isArray(x.sets)) };
  if (d.logs && typeof d.logs === 'object') for (const k of Object.keys(d.logs)) { if (!Array.isArray(d.logs[k])) { delete d.logs[k]; n++; continue; } d.logs[k] = keep(d.logs[k], e => obj(e) && typeof e.name === 'string'); }
  return n;
}
cleanRecords(S);
let FULL_AT = 0;
function save() {
  if (SAVE_BLOCKED) return; const body = JSON.stringify(S);
  try { localStorage.setItem(KEY, body); return; } catch { }
  // full: the import recovery copy is a whole second copy of the data; give its room back and try again
  try { if (localStorage.getItem(KEY + '.preimport')) { localStorage.removeItem(KEY + '.preimport'); localStorage.removeItem(KEY + '.preimport.at'); localStorage.setItem(KEY, body); toast('Storage was full, so the copy kept from before your last import was removed.', 'warning'); return; } } catch { }
  if (Date.now() - FULL_AT > 20000) { FULL_AT = Date.now(); toast('Storage is full: this change was not saved. Export a backup in Profile.', 'danger'); } // once, not on every keystroke
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
// FitPlate open in two tabs (or the Home Screen app and a browser tab): when the other one saves, take its data instead of writing an older copy over it
window.addEventListener('storage', e => { if (e.key === KEY && e.newValue && e.newValue !== JSON.stringify(S)) { SAVE_BLOCKED = true; location.reload(); } });
const U = { date: ymd() }; // ui state (not persisted)

/* ---------- icons (inline SVG, offline) ---------- */
const ICONS = {
  today: '<rect x="3" y="4.5" width="18" height="17" rx="3"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor"/>',
  eat: '<path d="M4 3v7a3 3 0 0 0 3 3v8M10 3v7a3 3 0 0 1-3 3M7 3v6"/><path d="M20 15V3c-2.5 1-4 4-4 8v4h4zm0 0v6"/>',
  lifts: '<path d="M2.5 12h19"/><rect x="5" y="7" width="3" height="10" rx="1"/><rect x="16" y="7" width="3" height="10" rx="1"/><path d="M3 9.5v5M21 9.5v5"/>',
  progress: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  add: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>', timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>', trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  flame: '<path d="M12 22c4 0 7-3 7-7 0-5-5-8-6-12-2 3-3 5-3 7-1-1-2-2-2-4-2 2-3 5-3 9 0 4 3 7 7 7z"/>', play: '<path d="M7 4.5v15l12-7.5z"/>',
  more: '<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', scale: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 11a5 5 0 0 1 10 0z"/><path d="m12 11 2-3"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  text: '<path d="M4 7V5h16v2M9 19h6M12 5v14"/>', bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  share: '<path d="M12 3v13M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', plusbox: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
  download: '<path d="M12 3v13M7 11l5 5 5-5M5 21h14"/>', upload: '<path d="M12 21V8M7 13l5-5 5 5M5 3h14"/>', minimize: '<path d="m6 9 6 6 6-6"/>',
  repeat: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>', note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'
};
const ic = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* ---------- native-style primitives ---------- */
/* Haptic tick. iPhone Safari has no vibrate API, but iOS 18+ plays a system haptic when a native switch toggles, so tap a hidden one. */
let HAP = null;
function haptic() {
  try {
    if (navigator.vibrate) { navigator.vibrate(12); return; }
    if (!HAP) { HAP = document.createElement('label'); HAP.setAttribute('aria-hidden', 'true'); HAP.style.display = 'none'; HAP.innerHTML = '<input type="checkbox" switch>'; document.body.appendChild(HAP); }
    const a = document.activeElement; HAP.click(); if (a && a !== document.activeElement && a.focus) a.focus({ preventScroll: true });
  } catch { }
}
function toast(message, color) {
  const t = document.createElement('ion-toast');
  Object.assign(t, { message, duration: 1700, position: 'top', color: color || 'dark', cssClass: 'fp-toast' });
  document.body.appendChild(t); t.present(); t.addEventListener('didDismiss', () => setTimeout(() => t.remove(), 0));
}
let UNDO_T = null;
function undoToast(message, undo) {
  if (UNDO_T) UNDO_T.dismiss(); // only the latest action can be undone, so restores never run out of order
  const t = document.createElement('ion-toast'); let used = false; UNDO_T = t;
  Object.assign(t, { message, duration: 4500, position: 'bottom', positionAnchor: 'tabbar', color: 'dark', cssClass: 'fp-toast', buttons: [{ text: 'Undo', role: 'undo', handler: () => { if (used) return; used = true; undo(); save(); refresh(); } }] });
  document.body.appendChild(t); t.present(); t.addEventListener('didDismiss', () => { setTimeout(() => t.remove(), 0); if (UNDO_T === t) UNDO_T = null; });
}
async function confirmBox(header, message, ok = 'OK', destructive = false) {
  const a = document.createElement('ion-alert');
  Object.assign(a, { header, message, buttons: [{ text: 'Cancel', role: 'cancel' }, { text: ok, role: destructive ? 'destructive' : 'confirm', cssClass: destructive ? 'alert-danger' : '' }] });
  document.body.appendChild(a); await a.present(); const r = await a.onDidDismiss(); a.remove();
  return r.role === 'confirm' || r.role === 'destructive';
}
async function promptBox(header, { value = '', placeholder = '', type = 'text', message, ok = 'Save' } = {}) {
  const a = document.createElement('ion-alert');
  Object.assign(a, { header, message, inputs: [{ name: 'v', type, value, placeholder, attributes: type === 'number' ? { inputmode: 'decimal', step: 'any' } : { autocapitalize: 'sentences' } }], buttons: [{ text: 'Cancel', role: 'cancel' }, { text: ok, role: 'confirm' }] });
  document.body.appendChild(a); await a.present();
  setTimeout(() => { const i = a.querySelector('input'); if (i) { i.focus(); i.select && i.select(); } }, 350);
  const r = await a.onDidDismiss(); a.remove();
  return r.role === 'confirm' ? r.data.values.v : null;
}
async function actionSheet(header, buttons) {
  const s = document.createElement('ion-action-sheet');
  Object.assign(s, { header, buttons: [...buttons.map(b => ({ text: b.text, role: b.danger ? 'destructive' : undefined, data: b.data ?? b.text })), { text: 'Cancel', role: 'cancel' }] });
  document.body.appendChild(s); await s.present(); const r = await s.onDidDismiss(); s.remove();
  return r.role === 'cancel' || r.role === 'backdrop' ? null : r.data;
}
/* Modal: sheet (draggable, breakpoints) or full card. Content gets rendered by render(modal). */
async function openModal({ render, sheet = false, bp = [0, 0.6, 1], init = 0.6, title = '', start = '', end = '', cls = '', search = '', footer = '', noHeader = false, canDismiss, props, onCreate }) {
  const m = document.createElement('ion-modal');
  if (sheet) { m.breakpoints = bp; m.initialBreakpoint = init; m.handle = true; m.handleBehavior = 'cycle'; if (footer) m.expandToScroll = false; } // a sheet's footer buttons stay on screen at every height
  else { const pe = $('ion-tabs'); if (pe) m.presentingElement = pe; }
  if (canDismiss) m.canDismiss = canDismiss;
  m.className = 'fp-modal ' + cls;
  m.innerHTML = `${noHeader ? '' : `<ion-header><ion-toolbar><ion-buttons slot="start">${start}</ion-buttons><ion-title class="mt">${esc(title)}</ion-title><ion-buttons slot="end">${end}</ion-buttons></ion-toolbar>${search}</ion-header>`}<ion-content><div class="mbody"></div></ion-content>${footer ? `<ion-footer class="mfoot">${footer}</ion-footer>` : ''}`;
  m._render = () => { $('.mbody', m).innerHTML = render(m); m._after && m._after(); };
  m._title = t => { const e = $('.mt', m); if (e) e.textContent = t; };
  // state the tap handlers need is attached before the sheet animates in, so a quick tap or keystroke during the animation still works
  if (props) Object.assign(m, props);
  if (onCreate) onCreate(m);
  m._render();
  document.body.appendChild(m);
  m.addEventListener('didDismiss', () => { setTimeout(() => m.remove(), 0); m._onClose && m._onClose(); }); // after Ionic has put the closed modal back where it came from, or every closed sheet stays in the page
  await m.present();
  return m;
}
const closeModal = el => { const m = el.closest('ion-modal'); if (m) m.dismiss(); };
const topModal = () => { const ms = $$('ion-modal.fp-modal'); return ms[ms.length - 1]; };

/* Pages inside tab navs. Each page re-renders from state via refresh(). */
function makePage({ title, back = false, end = '', render, large = true, cls = '' }) {
  const el = document.createElement('div');
  el.className = 'ion-page fp-page ' + cls;
  el.innerHTML = `<ion-header translucent="true"><ion-toolbar>${back ? '<ion-buttons slot="start"><ion-back-button text="Back"></ion-back-button></ion-buttons>' : ''}<ion-title class="pt">${esc(title)}</ion-title><ion-buttons slot="end" class="pe">${end}</ion-buttons></ion-toolbar></ion-header>
  <ion-content fullscreen="true">${large ? `<ion-header collapse="condense"><ion-toolbar><ion-title size="large" class="pt">${esc(title)}</ion-title></ion-toolbar></ion-header>` : ''}<div class="pg"></div></ion-content>`;
  el._render = () => { const h = render(el); if (h !== null) $('.pg', el).innerHTML = h; el._after && el._after(); };
  el._title = t => $$('.pt', el).forEach(x => x.textContent = t);
  el._render();
  return el;
}
const navOf = el => el.closest('ion-nav');
async function push(fromEl, page) { const nav = fromEl.closest ? fromEl.closest('ion-nav') : fromEl; await nav.push(page); }
function refresh() {
  $$('.fp-page').forEach(p => p._render());
  $$('ion-modal.fp-modal').forEach(m => m._live && m._render());
  if (window.updateWorkoutBar) updateWorkoutBar();
}

/* ---------- charts (SVG with touch scrubbing) ---------- */
const CHARTS = {};
function lineChart(id, series, opt = {}) {
  // series: [{pts:[{x:ymd,y}], color, area, dots, label, fmt}], opt: {goal, x0, x1, h, yfmt, minSpan}
  const W = 340, H = opt.h || 170, L = 34, R = 8, T = 16, B = 20;
  const all = series.flatMap(s => s.pts);
  if (!all.length) return `<div class="empty">${opt.empty || 'No data yet.'}</div>`;
  const xs = all.map(p => parseD(p.x).getTime());
  let x0 = opt.x0 ? parseD(opt.x0).getTime() : Math.min(...xs), x1 = opt.x1 ? parseD(opt.x1).getTime() : Math.max(...xs);
  if (x1 - x0 < DAY * 6) { const mid = (x0 + x1) / 2; x0 = mid - DAY * 3; x1 = mid + DAY * 3; }
  let ys = all.map(p => p.y); if (opt.goal != null) ys.push(opt.goal);
  let lo = Math.min(...ys), hi = Math.max(...ys); const span = Math.max(hi - lo, opt.minSpan || 4); const padY = span * 0.12;
  lo = lo - padY; hi = lo + span + padY * 2;
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  let g = '';
  for (let i = 0; i <= 3; i++) { const v = lo + (hi - lo) * i / 3; g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 5}" y="${Y(v) + 3}" text-anchor="end">${(opt.yfmt || r0)(v)}</text>`; }
  const d0 = ymd(new Date(x0)), d1 = ymd(new Date(x1)), dm = ymd(new Date((x0 + x1) / 2));
  const xl = d => parseD(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  g += `<text class="ax" x="${L}" y="${H - 4}">${xl(d0)}</text><text class="ax" x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">${xl(dm)}</text><text class="ax" x="${W - R}" y="${H - 4}" text-anchor="end">${xl(d1)}</text>`;
  if (opt.goal != null) g += `<line class="goal" x1="${L}" x2="${W - R}" y1="${Y(opt.goal)}" y2="${Y(opt.goal)}"/>`;
  if (opt.extra) g += opt.extra(X, Y, x0, x1);
  const flat = [];
  series.forEach((s, si) => {
    const p = [...s.pts].sort((a, b) => a.x < b.x ? -1 : 1).map(q => ({ ...q, px: X(parseD(q.x).getTime()), py: Y(q.y) }));
    if (!p.length) return;
    if (s.area && p.length > 1) g += `<path class="area" fill="${s.color}" d="M${p[0].px},${H - B} ${p.map(q => `L${q.px},${q.py}`).join(' ')} L${p[p.length - 1].px},${H - B}Z"/>`;
    if (p.length > 1 && s.line !== false) g += `<polyline class="line" stroke="${s.color}" points="${p.map(q => q.px + ',' + q.py).join(' ')}"/>`;
    if (s.dots !== false) g += p.map(q => `<circle class="dot" cx="${q.px}" cy="${q.py}" r="${s.r || 3}" fill="${s.dotColor || s.color}"/>`).join('');
    if (s.scrub !== false) p.forEach(q => flat.push({ ...q, s: si, label: s.label, fmt: s.fmt }));
  });
  CHARTS[id] = { flat, W, H, T, B };
  return `<div class="chart-wrap" data-chart="${id}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${g}<line class="cursor" x1="0" x2="0" y1="${T}" y2="${H - B}" style="display:none"/></svg><div class="chart-tip" style="display:none"></div></div>`;
}
function spark(pts, color = '#30d158') {
  if (pts.length < 2) return '<svg class="spark"></svg>';
  const ys = pts.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys) || 1, n = pts.length;
  const P = pts.map((p, i) => `${(i / (n - 1)) * 100},${30 - ((p.y - lo) / Math.max(hi - lo, 1e-9)) * 26}`).join(' ');
  return `<svg class="spark" viewBox="0 0 100 34" preserveAspectRatio="none"><polyline fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" points="${P}"/></svg>`;
}
function chartScrub(ev) {
  const wrap = ev.target.closest && ev.target.closest('.chart-wrap'); if (!wrap) return;
  const C = CHARTS[wrap.dataset.chart]; if (!C || !C.flat.length) return;
  const svg = $('svg', wrap), rect = svg.getBoundingClientRect(), x = (ev.clientX - rect.left) / rect.width * C.W;
  let best = null; for (const p of C.flat) if (!best || Math.abs(p.px - x) < Math.abs(best.px - x)) best = p;
  const cur = $('.cursor', wrap), tip = $('.chart-tip', wrap);
  cur.setAttribute('x1', best.px); cur.setAttribute('x2', best.px); cur.style.display = '';
  const same = C.flat.filter(p => p.x === best.x);
  tip.innerHTML = `${same.map(p => esc((p.fmt || r1)(p.y)) + (same.length > 1 && p.label ? ` <span class="muted">${esc(p.label)}</span>` : '')).join(' · ')} <span class="muted">${parseD(best.x).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>`;
  tip.style.display = ''; tip.style.left = clamp(best.px / C.W * rect.width, 50, rect.width - 50) + 'px';
}
document.addEventListener('pointerdown', chartScrub);
document.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') chartScrub(e); });
document.addEventListener('pointerup', e => { const w = e.target.closest && e.target.closest('.chart-wrap'); if (w) setTimeout(() => { const c = $('.cursor', w), t = $('.chart-tip', w); if (c) c.style.display = 'none'; if (t) t.style.display = 'none'; }, 1600); });

/* ---------- event wiring (delegated) ---------- */
const ACT = {}, CHG = {}, INP = {};
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]'); if (!el || el.disabled) return;
  const f = ACT[el.dataset.act]; if (f) { ev.preventDefault(); f(el, ev); }
});
document.addEventListener('ionChange', ev => { const el = ev.target.closest('[data-chg]'); if (el && CHG[el.dataset.chg]) CHG[el.dataset.chg](el, ev); });
document.addEventListener('ionInput', ev => { const el = ev.target.closest('[data-inp]'); if (el && INP[el.dataset.inp]) INP[el.dataset.inp](el, ev); });
document.addEventListener('input', ev => { const el = ev.target.closest('[data-inp]'); if (el && el.tagName !== 'ION-SEARCHBAR' && el.tagName !== 'ION-RANGE' && INP[el.dataset.inp]) INP[el.dataset.inp](el, ev); });
document.addEventListener('change', ev => { const el = ev.target.closest('[data-chg]'); if (el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && CHG[el.dataset.chg]) CHG[el.dataset.chg](el, ev); });
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });

/* ---------- body + nutrition targets ---------- */
function sortedWeights() { return [...S.weights].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); }
function curWeight() { const w = sortedWeights(); return w.length ? w[w.length - 1].lb : (S.profile ? S.profile.lb : 0); }
function weightOn(d) { const w = sortedWeights(); let v = S.profile ? S.profile.lb : 0; for (const x of w) { if (x.d <= d) v = x.lb; else break; } return v; }
function trendSeries() { const w = sortedWeights(); let t = null; return w.map(x => { t = t === null ? x.lb : t + 0.2 * (x.lb - t); return { x: x.d, y: r1(t) }; }); }
const OIL_TSP = { k: 40, f: 4.5 };
function etot(e) { const q = e.qty || 1, oil = (e.oil || 0) * q; return { k: e.k * q + oil * OIL_TSP.k, p: e.p * q, c: e.c * q, f: e.f * q + oil * OIL_TSP.f }; }
function dayTotals(d) { const t = { k: 0, p: 0, c: 0, f: 0, n: 0 }; (S.logs[d] || []).forEach(e => { const x = etot(e); t.k += x.k; t.p += x.p; t.c += x.c; t.f += x.f; t.n++; }); return t; }
function formula() {
  const p = S.profile, lb = curWeight(), kg = lb * 0.45359, cm = (p.ft * 12 + (+p.inch || 0)) * 2.54;
  const bmr = 10 * kg + 6.25 * cm - 5 * p.age + (p.sex === 'f' ? -161 : 5);
  return { bmr, tdee: bmr * p.act };
}
function slopeOf(pts) { const n = pts.length; if (n < 2) return 0; const mx = pts.reduce((a, b) => a + b.x, 0) / n, my = pts.reduce((a, b) => a + b.y, 0) / n; let nu = 0, de = 0; pts.forEach(p => { nu += (p.x - mx) * (p.y - my); de += (p.x - mx) ** 2; }); return de ? nu / de : 0; }
function adaptive() {
  if (!S.profile || isMinor()) return null; // a growing teen's weight trend is not an energy-balance signal
  const end = addDays(ymd(), -1), start = addDays(end, -27);
  const w = sortedWeights().filter(x => x.d >= start && x.d <= ymd());
  if (w.length < 5) return null;
  const span = daysBetween(w[0].d, w[w.length - 1].d); if (span < 10) return null;
  let days = 0, sum = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) { const t = dayTotals(d).k; if (t >= 1000) { days++; sum += t; } }
  if (days < 7) return null;
  const slope = slopeOf(w.map(x => ({ x: daysBetween(w[0].d, x.d), y: x.lb })));
  const f = formula().tdee;
  const obs = clamp(sum / days - slope * 3500, f * 0.6, f * 1.4);
  const wt = Math.min(1, days / 21) * Math.min(1, span / 21);
  return { obs, wt, days, span, perWeek: slope * 7, avgIn: sum / days };
}
/* Under 18: no adult BMR formula, no deficit, no weight goal. Calories are a reference from the US Dietary Guidelines
   2020-2025, Table A2-2 (estimated needs by age, sex, activity: [sedentary, moderately active, active]).
   Protein is the RDA from Table A1-2 (a minimum, not a cap). Fat 30% of calories (AMDR 25-35% for ages 4-18). */
const DGA_KCAL = {
  m: { 12: [1800, 2200, 2400], 13: [2000, 2200, 2600], 14: [2000, 2400, 2800], 15: [2200, 2600, 3000], 16: [2400, 2800, 3200], 17: [2400, 2800, 3200] },
  f: { 12: [1600, 2000, 2200], 13: [1600, 2000, 2200], 14: [1800, 2000, 2400], 15: [1800, 2000, 2400], 16: [1800, 2000, 2400], 17: [1800, 2000, 2400] }
};
const DGA_PROT = (age, sex) => age <= 13 ? 34 : sex === 'f' ? 46 : 52;
// age as typed, plus whole years since it was entered (so a 17-year-old's profile becomes adult on its own, never earlier)
function ageNow(p = S.profile) { if (!p || !p.age) return 0; const since = p.ageOn || p.startDate; return +p.age + (since ? Math.floor(Math.max(0, daysBetween(since, ymd())) / 365.25) : 0); }
const isMinor = (p = S.profile) => !!p && ageNow(p) < 18;
const hasGoal = (p = S.profile) => !!p && !isMinor(p) && +p.goalLb > 0 && !!p.goalDate;
function teenTargets(p) {
  const age = clamp(ageNow(p), 12, 17), row = DGA_KCAL[p.sex === 'f' ? 'f' : 'm'][age], lvl = p.act >= 1.7 ? 2 : p.act >= 1.3 ? 1 : 0;
  // an override (e.g. from a doctor) is used, but never below the lowest reference for the age, the sedentary level
  const kcal = p.okcal ? Math.max(+p.okcal, row[0]) : row[lvl], protein = +p.oprot || DGA_PROT(age, p.sex);
  const fat = Math.round(kcal * 0.3 / 9), carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { minor: true, kcal, protein, fat, carbs, ref: row, lvl, floored: !!p.okcal && +p.okcal < row[0], tdee: kcal, bmr: 0, formulaTdee: kcal, deficit: 0, ad: null, perWeek: 0, toLose: 0, daysLeft: 0 };
}
// a weight goal saved before v2.6 on an under-18 profile is cleared, so it can't come back on the 18th birthday unasked
if (S.profile && isMinor() && (S.profile.goalLb || S.profile.goalDate)) { S.profile.goalLb = 0; S.profile.goalDate = ''; save(); }
const cutting = () => { const T = targets(); return !!T && T.deficit >= 100; };
function targets() {
  const p = S.profile; if (!p) return null;
  if (isMinor(p)) return teenTargets(p);
  const fm = formula(), ad = adaptive();
  const tdee = ad ? ad.wt * ad.obs + (1 - ad.wt) * fm.tdee : fm.tdee;
  const lb = curWeight(), toLose = hasGoal(p) ? Math.max(0, lb - p.goalLb) : 0;
  const daysLeft = hasGoal(p) ? Math.max(14, daysBetween(ymd(), p.goalDate)) : 0;
  const deficit = toLose > 0 ? Math.min(toLose * 3500 / daysLeft, tdee * 0.25, 1000) : 0;
  let kcal = Math.round(Math.max(tdee - deficit, fm.bmr, p.sex === 'f' ? 1200 : 1500) / 10) * 10;
  let protein = Math.round(Math.min(lb, Math.max(+p.goalLb || lb, lb * 0.8)));
  if (p.okcal) kcal = +p.okcal;
  if (p.oprot) protein = +p.oprot;
  const fat = Math.round(Math.max(lb * 0.3, kcal * 0.25 / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, fat, carbs, tdee, bmr: fm.bmr, formulaTdee: fm.tdee, deficit: Math.abs(tdee - kcal) < 15 ? 0 : tdee - kcal, ad, perWeek: Math.abs(tdee - kcal) < 15 ? 0 : (tdee - kcal) * 7 / 3500, toLose, daysLeft };
}
