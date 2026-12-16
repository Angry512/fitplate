// Bump VERSION whenever you change app files so phones pick up the update.
const VERSION = 'fitplate-v2.4.1';
const CDN = 'https://cdn.jsdelivr.net/npm/@ionic/core@8.8.21/';
const LOCAL = ['./', 'index.html', 'styles.css', 'core.js', 'food.js', 'lifts.js', 'gym.js', 'main.js', 'data.js', 'foods-usda.js', 'exercises.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const LIBS = [CDN + 'css/ionic.bundle.css', CDN + 'css/palettes/dark.always.css', CDN + 'dist/ionic/ionic.esm.js'];
// If any app file fails to download, the install fails and the previous version keeps working.
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(LOCAL.map(u => new Request(u, { cache: 'reload' }))).then(() => Promise.all(LIBS.map(u => caches.match(u).then(r => r ? c.put(u, r) : c.add(u)).catch(() => {}))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const keep = (req, res) => { if (res && res.ok) { const c = res.clone(); caches.open(VERSION).then(x => x.put(req, c)); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.href.startsWith(CDN)) { e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => keep(req, res)))); return; } // versioned library: cache-first
  if (u.origin !== location.origin) return;
  const nav = req.mode === 'navigate';
  const cached = () => caches.match(req, { ignoreSearch: nav }).then(r => r || (nav ? caches.match('index.html') : undefined));
  // app files: network-first, but fall back to the cached copy after 3 s (weak gym signal) or on any error
  e.respondWith(new Promise(resolve => {
    let done = false; const finish = r => { if (!done && r) { done = true; resolve(r); } };
    const t = setTimeout(() => cached().then(finish), 3000);
    fetch(req).then(res => { if (res.ok) { clearTimeout(t); finish(keep(req, res)); } else cached().then(c => finish(c || res)); })
      .catch(() => cached().then(c => { clearTimeout(t); finish(c || Response.error()); }));
  }));
});
