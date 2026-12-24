const VERSION = 38; // Bei jeder Änderung an der App um 1 erhöhen, sonst behalten Handys die alte Fassung.
const PREFIX = 'gymmie-app-';
const CACHE = PREFIX + VERSION;
const FILES = ['./', 'style.css', 'logic.js', 'data.js', 'koerper.js', 'social.js', 'food.js', 'lebensmittel.js', 'marken.js', 'notizen.js', 'rueckblick.js', 'sicherung.js', 'app.js', 'manifest.webmanifest',
  'barlow-600.woff2', 'barlow-700.woff2', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  'rang-1-bronze.png', 'rang-2-silber.png', 'rang-3-gold.png', 'rang-4-platin.png', 'rang-5-diamant.png', 'rang-6-master.png', 'rang-7-gymmie.png'];

// Prüfsummen, erzeugt mit: node server/pruefsummen.mjs
const HASH = { './': '07ab1a044334e55b', 'style.css': '1b0f346e337463fc', 'logic.js': '5cb12cd5bd9431d6', 'data.js': '26495b7117dd2767', 'koerper.js': 'a4b52386fe93980d', 'social.js': '9e636b2c3a251b4f', 'food.js': '942e4f158bec63a4', 'lebensmittel.js': 'e620bfd5a0430f88', 'marken.js': '2ca21a835b43f6f4', 'notizen.js': '417bc2efeb7273ff', 'rueckblick.js': 'ca9ca5443cf09ffe', 'sicherung.js': '65fbe4a9da610e63', 'app.js': '7dd05af8e81620a9' };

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
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    // Es gibt nur eine Seite. Cloudflare leitet index.html auf ./ um, deshalb bekommt jeder Seitenaufruf ./ aus dem Speicher.
    const hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  }));
});
