// Bump VERSION whenever you change app files so phones pick up the update.
const VERSION = 'fitplate-v3.0.0';
const LIBDIR = 'vendor/ionic-8.8.21/'; // Ionic, served from this site (no third-party CDN); see vendor/ionic-8.8.21/README.md
const IONIC = 'ionic-8.8.21-local'; // library cache: every Ionic file, downloaded once and kept across app updates
const LOCAL = ['./', 'index.html', 'styles.css', 'core.js', 'food.js', 'lifts.js', 'gym.js', 'main.js', 'data.js', 'foods-usda.js', 'foods-recipes.js', 'foods-ingredients.js', 'restaurants.js', 'exercises.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
/* Updates are atomic: a new version downloads every app file into its own cache. If any file fails, the install fails and
   the current version keeps running. The new version then waits, and the page switches to it only at a safe moment
   (at launch or when reopened, never during a workout), so old and new files are never mixed. */
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(LOCAL.map(u => new Request(u, { cache: 'reload' })));
    // the whole library is required, including the parts Ionic loads lazily, so every screen works offline from the first launch.
    // files.json is stored last: its presence means the library cache is complete
    const lib = await caches.open(IONIC);
    if (!(await lib.match(LIBDIR + 'files.json'))) {
      const r = await fetch(new Request(LIBDIR + 'files.json', { cache: 'reload' })); if (!r.ok) throw new TypeError('library list unavailable');
      const list = await r.clone().json();
      await lib.addAll(list.map(f => new Request(LIBDIR + f, { cache: 'reload' })));
      await lib.put(LIBDIR + 'files.json', r);
    }
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== IONIC && (k.startsWith('fitplate-') || k.startsWith('ionic-'))).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); else if (e.data === 'version' && e.source) e.source.postMessage({ version: VERSION }); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) return;
  if (u.pathname.includes('/' + LIBDIR)) { // versioned library: cache-first
    e.respondWith(caches.open(IONIC).then(c => c.match(req).then(r => r || fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  const nav = req.mode === 'navigate';
  // app files: always from this version's cache, so a page never mixes versions; anything not precached goes to the network
  e.respondWith(caches.open(VERSION).then(c => c.match(req, { ignoreSearch: nav }).then(r => r || (nav ? c.match('index.html') : null)).then(r => r || fetch(req))));
});
