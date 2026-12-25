// Pausenende bei gesperrtem Handy: Die App meldet den Beginn der Pause, ein Durable Object wartet und schickt dann eine Push-Nachricht.
// Der Server kennt dabei nur die Push-Adresse des Handys und den Zeitpunkt, kein Konto und keine Trainingsdaten. Nach dem Senden bleibt höchstens eine Stunde eine Nummer für die Reihenfolge.

const enc = new TextEncoder(), HOUR = 3600000;
export const MAX_WAIT = HOUR / 2;
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const join = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const EC = { name: 'ECDSA', namedCurve: 'P-256' }, DH = { name: 'ECDH', namedCurve: 'P-256' };

/* Nur die Push-Dienste der Browser. Sonst könnte jemand den Server beliebige Adressen aufrufen lassen. */
const HOSTS = /^(?:[a-z0-9-]+\.)*(?:push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export const readSub = s => {
  let u; try { u = new URL(s.endpoint); } catch (e) { return null; }
  const k = s.keys || {}, ok = (v, n) => typeof v === 'string' && v.length === n && /^[A-Za-z0-9_-]+$/.test(v);
  return u.protocol === 'https:' && !u.port && !u.username && HOSTS.test(u.hostname) && u.href.length < 1500 && ok(k.p256dh, 87) && ok(k.auth, 22) ? { endpoint: u.href, p256dh: k.p256dh, auth: k.auth } : null;
};

/* Der Schlüssel für Web Push entsteht beim ersten Mal und liegt nur in der Datenbank. */
let own = null;
export const vapid = db => own || (own = (async () => {
  const read = () => db.prepare("SELECT v FROM secrets WHERE k = 'vapid'").first();
  let r = await read();
  if (!r) {
    const jwk = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey(EC, true, ['sign', 'verify'])).privateKey);
    await db.prepare("INSERT INTO secrets (k, v) VALUES ('vapid', ?) ON CONFLICT (k) DO NOTHING").bind(JSON.stringify(jwk)).run();
    r = await read();
  }
  const jwk = JSON.parse(r.v);
  return { pub: b64(join(new Uint8Array([4]), unb64(jwk.x), unb64(jwk.y))), key: await crypto.subtle.importKey('jwk', jwk, EC, false, ['sign']) };
})().catch(e => { own = null; throw e; }));

const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
/* Nachricht verschlüsseln nach RFC 8291 (aes128gcm). */
export async function seal(sub, text) {
  const ua = unb64(sub.p256dh), me = await crypto.subtle.generateKey(DH, true, ['deriveBits']), pub = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, DH, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(unb64(sub.auth), shared, join(enc.encode('WebPush: info\0'), ua, pub), 32), salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  return join(salt, new Uint8Array([0, 0, 16, 0, pub.length]), pub, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(enc.encode(text), new Uint8Array([2])))));
}
/* Alles vorab fertig machen, damit am Ende der Pause nur noch gesendet wird. TTL: Kommt die Nachricht nicht binnen einer Minute an, ist sie wertlos. */
export async function letter(db, sub, text, site) {
  const v = await vapid(db), part = o => b64(enc.encode(JSON.stringify(o)));
  const head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: site });
  const sig = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, enc.encode(head)));
  return { url: sub.endpoint, body: await seal(sub, text), headers: { Authorization: `vapid t=${head}.${sig}, k=${v.pub}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '60', Urgency: 'high' } };
}

/* Ein Objekt je Handy, höchstens eine wartende Nachricht. seq: Überholt eine ältere Anfrage eine neuere, zählt sie nicht. */
export class Pause {
  constructor(ctx) { this.store = ctx.storage; }
  async set(seq, at, mail) {
    const old = await this.store.get('job') || {};
    if (old.seq >= seq) return {};
    if (mail && old.gone === mail.url) return { gone: true };
    await this.store.put('job', { seq, mail: mail || null });
    await this.store.setAlarm(mail ? at : Date.now() + HOUR);
    return {};
  }
  async fetch(req) {
    const h = req.headers, seq = +h.get('x-seq'), at = +h.get('x-at'), url = h.get('x-url');
    return Response.json(await this.set(seq, at, url ? { url, headers: JSON.parse(h.get('x-headers')), body: await req.arrayBuffer() } : null));
  }
  async alarm() {
    const job = await this.store.get('job');
    if (!job || !job.mail) return this.store.deleteAll();
    let gone = null;
    try {
      const r = await fetch(job.mail.url, { method: 'POST', headers: job.mail.headers, body: job.mail.body, signal: AbortSignal.timeout(10000) });
      if (r.status === 404 || r.status === 410) gone = job.mail.url;
      else if (!r.ok) console.error('Push', new URL(job.mail.url).hostname, r.status);
    } catch (e) { console.error('Push', String(e && e.name)); }
    // Kam inzwischen eine neue Pause dazu, gehört ihr der nächste Wecker.
    const now = await this.store.get('job');
    if (now && now.seq === job.seq) { await this.store.put('job', { seq: job.seq, gone }); await this.store.setAlarm(Date.now() + HOUR); }
  }
}
