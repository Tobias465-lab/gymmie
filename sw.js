const VERSION = 25; // Bei jeder Änderung an der App um 1 erhöhen, sonst behalten Handys die alte Fassung.
const PREFIX = 'gymmie-app-';
const CACHE = PREFIX + VERSION;
const FILES = ['./', 'style.css', 'logic.js', 'data.js', 'koerper.js', 'koerper-vorne.webp', 'koerper-hinten.webp', 'social.js', 'food.js', 'app.js', 'manifest.webmanifest',
  'barlow-600.woff2', 'barlow-700.woff2', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  'rang-1-bronze.png', 'rang-2-silber.png', 'rang-3-gold.png', 'rang-4-platin.png', 'rang-5-diamant.png', 'rang-6-master.png', 'rang-7-gymmie.png'];

// Prüfsummen, erzeugt mit: node server/pruefsummen.mjs
const HASH = { './': 'dceed83073d29c82', 'style.css': '5648ea778fccc1af', 'logic.js': '2dbee849898b3cc5', 'data.js': '63b1eadb07b6b8a6', 'koerper.js': '9c2342c2edf6f868', 'social.js': '75d5dc73e8119a38', 'food.js': 'a7ea8d7ea6ff2898', 'app.js': '6e4dc999b25d1955' };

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
