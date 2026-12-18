'use strict';
/* Loads FitPlate's plain scripts into a Node VM with a minimal browser stub, so logic (search, targets, backups) can be tested
   without a browser. Usage: const fp = require('./harness')({ state }); fp.search('dal') */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
module.exports = function load({ state, files = ['data.js', 'foods-usda.js', 'foods-recipes.js', 'foods-ingredients.js', 'restaurants.js', 'exercises.js', 'core.js', 'food.js'], extra = '' } = {}) {
  const store = new Map(); if (state) store.set('fitplate.v1', typeof state === 'string' ? state : JSON.stringify(state));
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, appendChild() {}, addEventListener() {}, remove() {}, querySelector: () => null, querySelectorAll: () => [] });
  const ctx = {
    console, performance: { now: () => Date.now(), mark() {} }, setTimeout, clearTimeout, setInterval: () => 0, crypto: require('crypto').webcrypto, TextEncoder,
    // like the real one, Object.keys(localStorage) lists the stored keys
    localStorage: new Proxy({ getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), _store: store }, {
      ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: (t, k) => store.has(k) ? { enumerable: true, configurable: true, value: store.get(k) } : Reflect.getOwnPropertyDescriptor(t, k) }),
    navigator: {}, location: { protocol: 'http:', hostname: 'localhost', search: '', reload() { ctx.reloaded = true; } },
    document: { addEventListener() {}, querySelector: () => el(), querySelectorAll: () => [], createElement: el, body: el(), hidden: false },
    customElements: { whenDefined: () => new Promise(() => {}) }, matchMedia: () => ({ matches: false }), addEventListener() {}
  };
  ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
  const src = files.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n');
  // top-level const/let in classic scripts are not globals in a VM, so export what tests need
  vm.runInContext(src + `\n;${extra}\n;globalThis.__fp = { ACT, search, targets, isMinor, ageNow, hasGoal, FOODS, byId, get S() { return S; }, set S(v) { S = v; }, save, dayTotals, etot, blank, withUnit, logFood, KEY, ymd, addDays, missingMacros, PACKS, EVERYDAY, BRANDQ, typeof_validate: typeof validateBackup, get U() { return U; }, SHARE, KIDS };`, ctx, { filename: 'fitplate-bundle.js' });
  return Object.assign(ctx.__fp, { ctx, store });
};
