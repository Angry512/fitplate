// Bump VERSION whenever you change app files so phones pick up the update.
const VERSION = 'fitplate-v2.2';
const CDN = 'https://cdn.jsdelivr.net/npm/@ionic/core@8.8.21/';
const SHELL = ['./', 'index.html', 'styles.css', 'core.js', 'food.js', 'lifts.js', 'gym.js', 'main.js', 'data.js', 'foods-usda.js', 'exercises.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  CDN + 'css/ionic.bundle.css', CDN + 'css/palettes/dark.always.css', CDN + 'dist/ionic/ionic.esm.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.href.startsWith(CDN)) { // versioned library files never change: cache-first
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return res; })));
    return;
  }
  if (u.origin !== location.origin) return;
  // app files: network-first so updates land fast, cache fallback offline
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
