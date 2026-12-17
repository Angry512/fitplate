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
  const files = { 'core.js': 'core-NEW', 'index.html': '<html>NEW</html>' };
  const net = { handler: url => { const f = url.replace(ORIGIN, '') || './'; if (net.offline) return 'offline'; if (net.broken && f === net.broken) return new Response('nope', { status: 404 }); return new Response(files[f] || ('file:' + f), { status: 200 }); } };
  // a phone with the previous version cached
  const E = makeEnv(net);
  const oldC = E.stores; const CDNU = 'https://cdn.jsdelivr.net/npm/@ionic/core@8.8.21/';
  // v2.5.3 kept app files AND Ionic files (core + lazily loaded parts) in one cache
  oldC.set('fitplate-v2.5.3', new Map([[ORIGIN + 'core.js', new Response('core-OLD')], [CDNU + 'dist/ionic/p-lazy.js', new Response('lazy-chunk')], [CDNU + 'dist/ionic/ionic.esm.js', new Response('ionic-core-OLD-CACHE')], [CDNU + 'css/ionic.bundle.css', new Response('css')], [CDNU + 'css/palettes/dark.always.css', new Response('dark')]]));

  // 0. CDN unreachable and no cached copy anywhere: install must fail (otherwise an offline launch would be blank)
  {
    const net0 = { handler: url => url.includes('cdn.jsdelivr') ? 'offline' : new Response('x', { status: 200 }) };
    const E0 = makeEnv(net0); let f0 = false; try { await E0.run('install'); } catch { f0 = true; }
    ok(f0, 'install fails when the Ionic core cannot be fetched or carried over');
  }
  // 0b. CDN unreachable but v2.5.3 cached Ionic: install succeeds using the carried-over copy
  {
    const net1 = { handler: url => url.includes('cdn.jsdelivr') ? 'offline' : new Response('x', { status: 200 }) };
    const E1 = makeEnv(net1); const C = 'https://cdn.jsdelivr.net/npm/@ionic/core@8.8.21/';
    E1.stores.set('fitplate-v2.5.3', new Map([[C + 'dist/ionic/ionic.esm.js', new Response('a')], [C + 'css/ionic.bundle.css', new Response('b')], [C + 'css/palettes/dark.always.css', new Response('c')]]));
    let f1 = false; try { await E1.run('install'); } catch { f1 = true; }
    ok(!f1, 'install works offline-from-CDN when an older version had cached Ionic');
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
  ok(E.stores.get('ionic-8.8.21').size >= 4, 'Ionic library files cached in the shared library cache');
  ok(await body(await E.stores.get('ionic-8.8.21').get(CDNU + 'dist/ionic/ionic.esm.js')) === 'ionic-core-OLD-CACHE', 'Ionic core carried over from the v2.5.3 cache, not re-downloaded');

  // 3. waiting → page sends skipWaiting at a safe moment
  await E.run('message', { data: 'skipWaiting' }); ok(E.skipped(), 'skipWaiting message activates the waiting version');
  await E.run('activate');
  ok(!E.stores.has('fitplate-v2.5.3'), 'old app cache deleted on activate');
  ok(E.stores.has('ionic-8.8.21') && E.stores.get('ionic-8.8.21').has('https://cdn.jsdelivr.net/npm/@ionic/core@8.8.21/dist/ionic/p-lazy.js'), 'lazily cached Ionic parts survive the app update');

  // 4. app files come from this version's cache only, even if the network has something else
  files['core.js'] = 'core-NEWER-ON-SERVER';
  ok(await body(await E.get('core.js')) === 'core-NEW', 'served files never mix versions (cache, not network)');

  // 5. offline
  net.offline = true;
  ok((await body(await E.get('index.html?checkin=1', 'navigate'))).includes('NEW'), 'offline: navigation with a query string opens the cached app');
  ok((await body(await E.get('food.js'))).startsWith('file:food.js'), 'offline: food database served from cache');
  ok(await body(await E.get('https://cdn.jsdelivr.net/npm/@ionic/core@8.8.21/dist/ionic/p-lazy.js')) === 'lazy-chunk', 'offline: cached Ionic component served');
  let threw = false; try { await E.get('https://cdn.jsdelivr.net/npm/@ionic/core@8.8.21/dist/ionic/p-never-used.js'); } catch { threw = true; }
  ok(threw, 'offline: a never-used Ionic part cannot load (known limit; warm-up at startup reduces this)');

  console.log(`\nsw-sim: ${pass} passed, ${fail} failed (simulation only; real iPhone behaviour still needs checking)`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
