'use strict';
/* Service worker simulation: runs sw.js against an in-memory Cache Storage and a scripted network.
   This checks the update/caching logic only. It is NOT a substitute for testing on a real iPhone. Run: node tests/sw-sim.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const ORIGIN = 'https://angry512.github.io/fitplate/';
let pass = 0, fail = 0; const ok = (c, n, i) => { if (c) pass++; else { fail++; console.log('FAIL', n, i !== undefined ? JSON.stringify(i) : ''); } };

function makeEnv(net) {
  const stores = new Map();
  const keyOf = (r, ignoreSearch) => { const u = new URL(typeof r === 'string' ? r : r.url, ORIGIN); if (ignoreSearch) u.search = ''; return u.href; };
  const fetchFn = async r => { const url = keyOf(r); const h = net.handler(url); if (h === 'offline') throw new TypeError('offline'); return h; };
  const cacheObj = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      match: async (r, o = {}) => { const k = keyOf(r, o.ignoreSearch); if (m.has(k)) return m.get(k).clone(); if (o.ignoreSearch) for (const [kk, v] of m) { const u = new URL(kk); u.search = ''; if (u.href === k) return v.clone(); } return undefined; },
      put: async (r, res) => { m.set(keyOf(r), res.clone()); },
      add: async r => { const res = await fetchFn(r); if (!res.ok) throw new TypeError('bad status'); m.set(keyOf(r), res); },
      addAll: async rs => { const got = []; for (const r of rs) { const res = await fetchFn(r); if (!res.ok) throw new TypeError('bad status ' + keyOf(r)); got.push([keyOf(r), res]); } got.forEach(([k, v]) => m.set(k, v)); }, // atomic
      keys: async () => [...m.keys()].map(url => ({ url }))
    };
  };
  const caches = { open: async n => cacheObj(n), keys: async () => [...stores.keys()], delete: async n => stores.delete(n), match: async (r, o) => { for (const n of stores.keys()) { const x = await cacheObj(n).match(r, o); if (x) return x; } } };
  const L = {}; let skipped = false;
  const self = { addEventListener: (t, f) => { L[t] = f; }, skipWaiting: () => { skipped = true; }, clients: { claim: async () => {} }, location: new URL(ORIGIN) };
  const ctx = { self, caches, fetch: fetchFn, Request: class { constructor(u, o) { this.url = new URL(u, ORIGIN).href; this.o = o; } }, Response, URL, Promise, console, location: new URL(ORIGIN) };
  vm.createContext(ctx); vm.runInContext(SRC, ctx);
  const run = async (type, extra = {}) => { let p = null; const ev = { ...extra, waitUntil: x => { p = x; }, respondWith: x => { p = x; } }; L[type](ev); return p; };
  const get = async (url, mode = 'no-cors') => { const p = await run('fetch', { request: { method: 'GET', url: new URL(url, ORIGIN).href, mode } }); return p ? p : fetchFn(url); };
  return { stores, run, get, skipped: () => skipped, version: SRC.match(/VERSION = '([^']+)'/)[1] };
}
const body = async r => r ? await r.text() : null;

(async () => {
  const LIB = 'vendor/ionic-8.8.21/', LIST = ['dist/ionic/ionic.esm.js', 'dist/ionic/p-lazy.js', 'dist/ionic/p-rare.js', 'css/ionic.bundle.css', 'css/palettes/dark.always.css'];
  const files = { 'core.js': 'core-NEW', 'index.html': '<html>NEW</html>', [LIB + 'files.json']: JSON.stringify(LIST), [LIB + 'dist/ionic/p-lazy.js']: 'lazy-chunk' };
  const net = { handler: url => { const f = url.replace(ORIGIN, '') || './'; if (net.offline) return 'offline'; if (net.broken && f === net.broken) return new Response('nope', { status: 404 }); return new Response(files[f] || ('file:' + f), { status: 200 }); } };
  const libStore = E => E.stores.get('ionic-8.8.21-local');
  // a phone with the previous version cached (app cache + the Ionic copy it took from the CDN)
  const E = makeEnv(net); const CDNU = 'https://cdn.jsdelivr.net/npm/@ionic/core@8.8.21/';
  E.stores.set('fitplate-v2.7.0', new Map([[ORIGIN + 'core.js', new Response('core-OLD')]]));
  E.stores.set('ionic-8.8.21', new Map([[CDNU + 'dist/ionic/ionic.esm.js', new Response('cdn-core')]]));

  // 0. a library file cannot be fetched: install fails, so the current version keeps running
  {
    const n0 = { handler: url => url.endsWith('p-rare.js') ? new Response('nope', { status: 404 }) : new Response(url.endsWith('files.json') ? JSON.stringify(LIST) : 'x', { status: 200 }) };
    const E0 = makeEnv(n0); let f0 = false; try { await E0.run('install'); } catch { f0 = true; }
    ok(f0, 'install fails when any Ionic file cannot be fetched');
    ok(!libStore(E0) || !libStore(E0).has(ORIGIN + LIB + 'files.json'), 'a failed library download is not marked complete');
  }
  // 0b. the library was cached by an earlier version: an app update does not download it again
  {
    const seen = []; const n1 = { handler: url => { seen.push(url); return new Response('x', { status: 200 }); } };
    const E1 = makeEnv(n1); E1.stores.set('ionic-8.8.21-local', new Map([[ORIGIN + LIB + 'files.json', new Response('[]')]]));
    let f1 = false; try { await E1.run('install'); } catch { f1 = true; }
    ok(!f1 && !seen.some(u => u.includes(LIB)), 'app updates reuse the cached library (nothing re-downloaded)', seen.filter(u => u.includes(LIB)));
  }
  // 1. a failed download keeps the old version
  net.broken = 'lifts.js';
  let failed = false; try { await E.run('install'); } catch { failed = true; }
  ok(failed, 'install fails when any app file fails to download');
  const partial = E.stores.get(E.version); ok(!partial || partial.size === 0, 'a failed install caches none of the new files (atomic)', partial && partial.size);
  net.broken = null;

  // 2. successful install, no automatic skipWaiting
  await E.run('install');
  ok(E.stores.get(E.version).size >= 15, 'all app files cached for the new version', E.stores.get(E.version).size);
  ok(!E.skipped(), 'new version waits instead of taking over immediately');
  ok(libStore(E).size === LIST.length + 1 && LIST.every(f => libStore(E).has(ORIGIN + LIB + f)), 'every Ionic file is precached from this site, including lazily loaded parts', libStore(E) && libStore(E).size);

  // 3. waiting → page sends skipWaiting at a safe moment
  await E.run('message', { data: 'skipWaiting' }); ok(E.skipped(), 'skipWaiting message activates the waiting version');
  await E.run('activate');
  ok(!E.stores.has('fitplate-v2.7.0'), 'old app cache deleted on activate');
  ok(!E.stores.has('ionic-8.8.21') && E.stores.has('ionic-8.8.21-local'), 'the old CDN copy of Ionic is deleted; the local library cache stays');

  // 4. app files come from this version's cache only, even if the network has something else
  files['core.js'] = 'core-NEWER-ON-SERVER';
  ok(await body(await E.get('core.js')) === 'core-NEW', 'served files never mix versions (cache, not network)');
  ok(await E.run('fetch', { request: { method: 'GET', url: CDNU + 'dist/ionic/ionic.esm.js', mode: 'no-cors' } }) === null, 'requests to other sites are not handled (the app makes none)');

  // 5. offline
  net.offline = true;
  ok((await body(await E.get('index.html?checkin=1', 'navigate'))).includes('NEW'), 'offline: navigation with a query string opens the cached app');
  ok((await body(await E.get('food.js'))).startsWith('file:food.js'), 'offline: food database served from cache');
  ok(await body(await E.get(LIB + 'dist/ionic/p-lazy.js')) === 'lazy-chunk', 'offline: a cached Ionic component is served');
  ok(await body(await E.get(LIB + 'dist/ionic/p-rare.js')) === 'file:' + LIB + 'dist/ionic/p-rare.js', 'offline: even an Ionic part never used before is available');

  console.log(`\nsw-sim: ${pass} passed, ${fail} failed (simulation only; real iPhone behaviour still needs checking)`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
