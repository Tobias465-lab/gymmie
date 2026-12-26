const VERSION = 46; // Bei jeder Änderung an der App um 1 erhöhen, sonst behalten Handys die alte Fassung.
const PREFIX = 'gymmie-app-';
const CACHE = PREFIX + VERSION;
const FILES = ['./', 'style.css', 'logic.js', 'data.js', 'koerper.js', 'social.js', 'food.js', 'lebensmittel.js', 'marken.js', 'notizen.js', 'rueckblick.js', 'sicherung.js', 'melder.js', 'dehnbilder.js', 'dehnen.js', 'app.js', 'manifest.webmanifest',
  'barlow-600.woff2', 'barlow-700.woff2', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  'rang-1-bronze.png', 'rang-2-silber.png', 'rang-3-gold.png', 'rang-4-platin.png', 'rang-5-diamant.png', 'rang-6-master.png', 'rang-7-gymmie.png'];

// Prüfsummen, erzeugt mit: node server/pruefsummen.mjs
const HASH = { './': '3e58a0ac30955748', 'style.css': '845d69c9e3b93986', 'logic.js': 'ca42f7ff2b441924', 'data.js': 'f24979ff69eec302', 'koerper.js': 'a4b52386fe93980d', 'social.js': '7a9f469e5fca167d', 'food.js': 'a0c55ae2ba74c1ca', 'lebensmittel.js': 'e620bfd5a0430f88', 'marken.js': '2ca21a835b43f6f4', 'notizen.js': '417bc2efeb7273ff', 'rueckblick.js': '4cd194603557bad5', 'sicherung.js': '65fbe4a9da610e63', 'melder.js': '536a9f85a730de70', 'dehnbilder.js': '49042e1996e35639', 'dehnen.js': '5a7d02c134949365', 'app.js': '6a735aff6be7fd38' };

self.addEventListener('install', e => e.waitUntil(
  // Die Versionsnummer in der Adresse umgeht alte Kopien im Zwischenspeicher des Servers.
  caches.open(CACHE).then(c => Promise.all(FILES.map(async f => {
    const r = await fetch(f + '?v=' + VERSION, { cache: 'reload' });
    if (!r.ok) throw new Error(f + ': ' + r.status);
    // Direkt nach dem Veröffentlichen liefern manche Server noch alte Dateien. Dann bricht das Update ab und der Browser probiert es später noch einmal.
    if (HASH[f]) { const h = await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()); if ([...new Uint8Array(h)].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('') !== HASH[f]) throw new Error(f + ': alte Fassung'); }
    await c.put(f, r);
  })))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
// Pausenende, geschickt von server/melder.js. Das iPhone verlangt, dass jede Nachricht auch angezeigt wird.
self.addEventListener('push', e => { const test = e.data && e.data.text() === 'test'; e.waitUntil(self.registration.showNotification(test ? 'Es klappt' : 'Pause vorbei', { body: test ? 'So meldet sich Gymmie, wenn deine Pause vorbei ist.' : 'Zeit für den nächsten Satz.', tag: 'pause', renotify: true, icon: 'icon-192.png', vibrate: [200, 100, 200] })); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./'))); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    // Es gibt nur eine Seite. Cloudflare leitet index.html auf ./ um, deshalb bekommt jeder Seitenaufruf ./ aus dem Speicher.
    const hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  }));
});
