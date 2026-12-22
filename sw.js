const VERSION = 4; // Bei jeder Änderung an der App um 1 erhöhen, sonst behalten Handys die alte Fassung.
const PREFIX = 'gymmie-app-';
const CACHE = PREFIX + VERSION;
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'data.js', 'app.js', 'manifest.webmanifest',
  'barlow-600.woff2', 'barlow-700.woff2', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  'rang-1-bronze.png', 'rang-2-silber.png', 'rang-3-gold.png', 'rang-4-platin.png', 'rang-5-diamant.png', 'rang-6-master.png', 'rang-7-gymmie.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(e.request); }
    catch (err) { if (e.request.mode === 'navigate') return c.match('index.html'); throw err; }
  }));
});
