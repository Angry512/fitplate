'use strict';
/* FitPlate main: profile tab, onboarding, install guide, boot. */
const APP_VERSION = '2.5.1';
const ACTS = [[1.2, 'Mostly sitting'], [1.375, 'Light (1-3 workouts/wk)'], [1.55, 'Moderate (3-5 workouts/wk)'], [1.725, 'Very active (6-7 hard/wk)']];

function profileForm(p) {
  p = p || { sex: 'm', ft: 6, inch: 0, act: 1.55, goalDate: addDays(ymd(), 91) };
  const inp = (id, label, val, ph = '', type = 'number', mode = 'decimal') => `<ion-item><ion-input class="r" id="${id}" label="${label}" type="${type}" inputmode="${mode}" value="${esc(val ?? '')}" placeholder="${ph}"></ion-input></ion-item>`;
  return `<ion-list inset="true" class="inset">
    <ion-item><ion-select id="pf-sex" label="Sex" interface="action-sheet" value="${p.sex || 'm'}"><ion-select-option value="m">Male</ion-select-option><ion-select-option value="f">Female</ion-select-option></ion-select></ion-item>
    ${inp('pf-age', 'Age', p.age, 'years', 'number', 'numeric')}
    ${inp('pf-ft', 'Height (ft)', p.ft, 'ft', 'number', 'numeric')}
    ${inp('pf-in', 'Height (in)', p.inch ?? 0, 'in', 'number', 'numeric')}
    ${inp('pf-lb', S.profile ? 'Starting weight (lb)' : 'Weight now (lb)', S.profile ? p.startLb || p.lb : p.lb, 'lb')}
    ${inp('pf-goal', 'Goal weight (lb)', p.goalLb, 'lb')}
    <ion-item><ion-input class="r" id="pf-date" label="Reach goal by" type="date" value="${p.goalDate}"></ion-input></ion-item>
    <ion-item><ion-select id="pf-act" label="Activity" interface="action-sheet" value="${p.act}">${ACTS.map(([v, l]) => `<ion-select-option value="${v}">${l}</ion-select-option>`).join('')}</ion-select></ion-item>
  </ion-list>`;
}
function readProfile(root) {
  const v = id => { const e = $('#' + id, root); return e ? e.value : ''; };
  const p = { ...(S.profile || {}), sex: v('pf-sex') || 'm', age: +v('pf-age'), ft: +v('pf-ft'), inch: +v('pf-in') || 0, goalLb: +v('pf-goal'), goalDate: v('pf-date'), act: +v('pf-act') || 1.55 };
  const lb = +v('pf-lb');
  if (!(p.age >= 12 && p.age < 100 && p.ft >= 4 && p.ft <= 7 && lb > 70 && p.goalLb > 70 && p.goalDate)) { toast('Fill in age, height, weight, goal and date', 'warning'); return null; }
  if (S.profile) p.startLb = lb; else { p.lb = lb; p.startLb = lb; p.startDate = ymd(); }
  if (!p.lb) p.lb = lb;
  return p;
}

function mePage() {
  return makePage({
    title: 'Profile',
    render: el => {
      if (el && el._dirty) return null;
      const T = targets(); if (!T) return '';
      const p = S.profile;
      return `<div class="card"><div class="muted sm" style="margin-bottom:8px">Daily targets</div><div class="grid4"><div class="stat"><div class="v k-col">${fmt(T.kcal)}</div><div class="l">kcal</div></div><div class="stat"><div class="v p-col">${T.protein}g</div><div class="l">protein</div></div><div class="stat"><div class="v c-col">${T.carbs}g</div><div class="l">carbs</div></div><div class="stat"><div class="v f-col">${T.fat}g</div><div class="l">fat</div></div></div>
        <p class="muted sm" style="margin:12px 0 0;line-height:1.5">You burn about ${fmt(T.tdee)} kcal/day${T.ad ? ' (learned from your data)' : ''}. Eating ${fmt(T.kcal)} gives a ${fmt(T.deficit)} kcal deficit, about <b style="color:#fff">${r1(T.perWeek)} lb/week</b>. That covers ${r1(T.toLose)} lb in ${r0(T.daysLeft)} days. Protein is about 1 g per lb of goal weight, to keep muscle while you cut. Fat stays at 25% of calories or more, and carbs fill the rest. The deficit is capped at 25% of your burn.</p></div>
        <div class="sec-title">You</div>${profileForm(p)}
        <div class="sec-title" style="font-size:17px">Manual overrides <span class="muted sm" style="font-weight:400">optional</span></div>
        <ion-list inset="true" class="inset"><ion-item><ion-input class="r" id="pf-okcal" label="Calories" type="number" inputmode="numeric" value="${p.okcal || ''}" placeholder="auto"></ion-input></ion-item><ion-item><ion-input class="r" id="pf-oprot" label="Protein (g)" type="number" inputmode="numeric" value="${p.oprot || ''}" placeholder="auto"></ion-input></ion-item></ion-list>
        <div class="pad"><ion-button expand="block" class="big" data-act="saveProfile">Save</ion-button></div>
        ${gymSettingsHtml()}${healthSettingsHtml()}
        <div class="sec-title">Your data</div>
        <ion-list inset="true" class="inset">
          <ion-item button data-act="exportData"><span slot="start">${ic('download')}</span><ion-label>Export backup<div class="it-s">${S.lastBackup ? `Last backup ${relDay(S.lastBackup).replace(/^(Today|Yesterday)$/, x => x.toLowerCase())} · ` : 'Never backed up · '}save to Files or iCloud Drive</div></ion-label></ion-item>
          <ion-item button data-act="importData"><span slot="start">${ic('upload')}</span><ion-label>Import backup</ion-label></ion-item>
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
ACT.exportData = async () => {
  const data = JSON.stringify(S, null, 1), name = `fitplate-backup-${ymd()}.json`;
  const file = new File([data], name, { type: 'application/json' });
  const done = () => { S.lastBackup = ymd(); save(); refresh(); };
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'FitPlate backup' }); done(); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(file), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); done();
};
ACT.importData = () => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json';
  i.onchange = async () => {
    let j; try { j = JSON.parse(await i.files[0].text()); if (!j.logs && !j.workouts) throw 0; } catch { toast('That file is not a FitPlate backup', 'danger'); return; }
    try { if (!(await confirmBox('Replace data?', 'This replaces everything on this phone with the backup.', 'Import', true))) return; localStorage.setItem(KEY, JSON.stringify(j)); location.reload(); }
    catch (e) { toast(/quota/i.test(e && e.name + e.message) ? 'Not enough storage on this phone for that backup' : 'Import failed: ' + (e && e.message || e), 'danger'); }
  };
  i.click();
};
ACT.eraseAll = async () => { if (await confirmBox('Erase everything?', 'All food logs, weigh-ins and workouts on this phone will be deleted. Export a backup first if unsure.', 'Erase', true)) { localStorage.removeItem(KEY); location.reload(); } };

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
    render: () => `<div class="gate" style="padding-bottom:10px"><div class="logo"></div><h1>Welcome to FitPlate</h1><div class="muted">A one-time setup. FitPlate uses it to work out your calories, protein and goal pace.</div></div>${profileForm(null)}<div class="pad"><ion-button expand="block" class="big" data-act="finishSetup">Start</ion-button></div><div style="height:40px"></div>`
  });
  ACT.finishSetup = el => { const p = readProfile(m); if (!p) return; S.profile = p; S.weights = S.weights.filter(x => x.d !== ymd()).concat({ d: ymd(), lb: p.lb }); save(); ok = true; m.dismiss(); refresh(); toast('Your plan is ready', 'success'); };
}

/* ---------- boot ---------- */
(async function boot() {
  $$('.tb-ic').forEach(s => s.innerHTML = ic(s.dataset.ic));
  await Promise.all(['ion-nav', 'ion-tabs', 'ion-modal', 'ion-content'].map(t => customElements.whenDefined(t)));
  performance.mark('fp-defined');
  const roots = { today: todayPage, eat: eatPage, lifts: liftsPage, progress: progressPage, me: mePage };
  // build the Today tab first so it can show at once; the other tabs fill in alongside
  const settle = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
  const first = $('#nav-today').setRoot(todayPage(), null, { animated: false });
  const rest = Object.entries(roots).filter(([k]) => k !== 'today').map(([k, fn]) => $('#nav-' + k).setRoot(fn(), null, { animated: false }));
  const tabs = $('#tabs');
  tabs.addEventListener('ionTabsDidChange', () => refresh());
  await settle(first, 1500); performance.mark('fp-today');
  await settle(tabs.select('today'), 600); performance.mark('fp-select');
  setTimeout(() => $('#boot').classList.add('gone'), 120);
  setTimeout(() => $('#boot').remove(), 500);
  await settle(Promise.all(rest), 1500); performance.mark('fp-rest');
  updateWorkoutBar();
  if (!S.profile) await onboarding();
  else if (!isStandalone() && window.matchMedia('(pointer: coarse)').matches && !sessionStorage.getItem('fp.gate')) { sessionStorage.setItem('fp.gate', '1'); showInstall(true); }
  if (S.active && S.profile) openWorkout();
  if (S.profile) { handleLaunchParams(); checkGym(); }
  let lastDay = ymd();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (ymd() !== lastDay) { if (U.date === lastDay) U.date = ymd(); lastDay = ymd(); } refresh(); tickWorkout(); checkGym(); } });
  // warm up lazily loaded Ionic components so they are cached for offline use
  setTimeout(() => ['ion-alert', 'ion-action-sheet', 'ion-toast', 'ion-select', 'ion-select-option', 'ion-range', 'ion-segment', 'ion-segment-button', 'ion-checkbox', 'ion-toggle', 'ion-searchbar', 'ion-item-sliding', 'ion-item-options', 'ion-item-option', 'ion-note', 'ion-footer', 'ion-back-button', 'ion-input', 'ion-select-popover', 'ion-picker-legacy'].forEach(t => { const e = document.createElement(t); e.style.display = 'none'; document.body.appendChild(e); setTimeout(() => e.remove(), 3000); }), 2500);
})();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// mark the Profile page dirty while its form is being edited, so refresh() doesn't wipe it
document.addEventListener('ionInput', e => { const pg = e.target.closest && e.target.closest('.fp-page'); if (pg && pg.closest('#nav-me') && e.target.closest('ion-input')) pg._dirty = true; });
document.addEventListener('ionChange', e => { const pg = e.target.closest && e.target.closest('.fp-page'); if (pg && pg.closest('#nav-me') && e.target.closest('ion-select,ion-segment,ion-input,ion-datetime') && !e.target.closest('[data-chg]')) pg._dirty = true; });
