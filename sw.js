// Bump VERSION whenever you change app files so phones pick up the update.
const VERSION = 'fitplate-v2.7.0';
const IONIC = 'ionic-8.8.21'; // library cache, kept across app updates (its lazily loaded parts are cached as they are used)
const CDN = 'https://cdn.jsdelivr.net/npm/@ionic/core@8.8.21/';
const LOCAL = ['./', 'index.html', 'styles.css', 'core.js', 'food.js', 'lifts.js', 'gym.js', 'main.js', 'data.js', 'foods-usda.js', 'foods-recipes.js', 'foods-ingredients.js', 'restaurants.js', 'exercises.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const LIBS = [CDN + 'css/ionic.bundle.css', CDN + 'css/palettes/dark.always.css', CDN + 'dist/ionic/ionic.esm.js'];
/* Updates are atomic: a new version downloads every app file into its own cache. If any file fails, the install fails and
   the current version keeps running. The new version then waits, and the page switches to it only at a safe moment
   (at launch or when reopened, never during a workout), so old and new files are never mixed. */
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(LOCAL.map(u => new Request(u, { cache: 'reload' })));
    const lib = await caches.open(IONIC);
    // carry over Ionic files cached by older versions (v2.5.3 kept them, and the lazily loaded parts, in its app cache)
    for (const k of await caches.keys()) {
      if (k === IONIC || !k.startsWith('fitplate-')) continue;
      const old = await caches.open(k);
      for (const req of await old.keys()) if (req.url.startsWith(CDN) && !(await lib.match(req))) { const r = await old.match(req); if (r) await lib.put(req, r); }
    }
    // the core Ionic files are required: if they can't be fetched or carried over, the install fails and the current version stays
    await Promise.all(LIBS.map(u => lib.match(u).then(r => r || lib.add(u))));
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== IONIC && (k.startsWith('fitplate-') || k.startsWith('ionic-'))).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); else if (e.data === 'version' && e.source) e.source.postMessage({ version: VERSION }); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.href.startsWith(CDN)) { // versioned library: cache-first
    e.respondWith(caches.open(IONIC).then(c => c.match(req).then(r => r || fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  if (u.origin !== location.origin) return;
  const nav = req.mode === 'navigate';
  // app files: always from this version's cache, so a page never mixes versions; anything not precached goes to the network
  e.respondWith(caches.open(VERSION).then(c => c.match(req, { ignoreSearch: nav }).then(r => r || (nav ? c.match('index.html') : null)).then(r => r || fetch(req))));
});
