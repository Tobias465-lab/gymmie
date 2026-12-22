// Gymmie-Server auf Cloudflare Workers mit D1. Zuständig nur für /api/*, die App selbst sind statische Dateien.
// Das Passwort verlässt das Gerät nie: Die App schickt einen daraus abgeleiteten Schlüssel (PBKDF2, siehe social.js).

export const FIELDS = ['rank', 'streak', 'training', 'bests', 'muscles', 'sleep', 'protein', 'weight'];
// Fotos liegen in einer eigenen Tabelle, die Freigabe läuft aber über dieselben Einstellungen.
const VIS = [...FIELDS, 'photo', 'food'];
const TABLE = { gym: 'photos', food: 'meals' }, kindOf = b => b.kind === 'food' ? 'food' : 'gym';
const DEFAULT_VIS = { rank: true, streak: true, training: false, bests: false, muscles: false, sleep: false, protein: false, weight: false, photo: true, food: true };
// Neue Konten der aktuellen App: alles vorausgewählt. Die App zeigt die Liste vor jeder Anfrage und jeder Annahme.
const OPEN_VIS = Object.fromEntries(VIS.map(f => [f, true]));
const NAME = /^[\p{L}\p{N}_.-]{3,20}$/u, AUTH = /^[A-Za-z0-9_-]{43}$/, ID = /^[a-f0-9]{24}$/, DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86400000, SESSION = 180 * DAY, MAX_FRIENDS = 100;
// Fotos: base64-JPEG, klein gerechnet von der App. 7 Tage sichtbar, danach löscht sie der stündliche Lauf.
const KEEP = 7 * DAY, MAX_PHOTO = 300000, MAX_PHOTOS = 1500, MAX_AVATAR = 40000, MAX_PLAN = 24000, PLAN_KEEP = 30 * DAY, JPEG = /^\/9j\/[A-Za-z0-9+/]+={0,2}$/;

class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new Fail(status, msg); };

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hash TEXT NOT NULL, rec TEXT NOT NULL, vis TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, created INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL, used INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user)',
  // Eine Freundschaft sind zwei Zeilen. vis in der Zeile (owner, friend) sagt, was friend von owner sieht.
  "CREATE TABLE IF NOT EXISTS links (owner TEXT NOT NULL, friend TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('asked','ok','blocked')), vis TEXT NOT NULL DEFAULT '{}', PRIMARY KEY (owner, friend))",
  'CREATE INDEX IF NOT EXISTS links_friend ON links (friend)',
  'CREATE TABLE IF NOT EXISTS photos (owner TEXT NOT NULL, date TEXT NOT NULL, created INTEGER NOT NULL, img TEXT NOT NULL, PRIMARY KEY (owner, date))',
  'CREATE INDEX IF NOT EXISTS photos_created ON photos (created)',
  'CREATE TABLE IF NOT EXISTS meals (owner TEXT NOT NULL, date TEXT NOT NULL, created INTEGER NOT NULL, img TEXT NOT NULL, PRIMARY KEY (owner, date))',
  'CREATE INDEX IF NOT EXISTS meals_created ON meals (created)',
  // Profilbild: freiwillig, eins pro Konto, nur für angenommene Freunde. Bleibt, bis man es löscht.
  'CREATE TABLE IF NOT EXISTS avatars (owner TEXT PRIMARY KEY, at INTEGER NOT NULL, img TEXT NOT NULL)',
  // Geschickter Trainingsplan: nur Tage und Übungen, einer pro Absender und Empfänger, höchstens 30 Tage.
  'CREATE TABLE IF NOT EXISTS plans (owner TEXT NOT NULL, friend TEXT NOT NULL, created INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (owner, friend))',
  'CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)'
];
let ready = null;
const init = db => ready || (ready = db.batch(SCHEMA.map(s => db.prepare(s))).catch(e => { ready = null; throw e; }));

const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const ALPHA = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const newCode = () => { let s = ''; while (s.length < 20) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 240 && s.length < 20) s += ALPHA[b % 30]; return s.match(/.{5}/g).join('-'); };
const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const nameKey = n => n.normalize('NFKC').toLowerCase();
const readName = v => { const n = String(v == null ? '' : v).normalize('NFKC').trim(); if (!NAME.test(n)) fail(400, 'Der Name braucht 3 bis 20 Zeichen: Buchstaben, Zahlen, Punkt, Strich oder Unterstrich.'); return n; };
const readAuth = v => typeof v === 'string' && AUTH.test(v) ? v : fail(400, 'Ungültige Anfrage.');
const readId = v => typeof v === 'string' && ID.test(v) ? v : fail(400, 'Ungültige Anfrage.');

/* ---------- Begrenzung gegen Durchprobieren und Massenanfragen ---------- */
async function limit(db, key, max, ms) {
  const now = Date.now(), k = await sha(key);
  const r = await db.prepare('INSERT INTO hits (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT (k) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING n').bind(k, now + ms, now).first();
  if (r.n > max) fail(429, 'Zu viele Versuche. Probier es später noch einmal.');
}

/* ---------- Prüfen, was die App schickt ---------- */
const num = (v, min, max) => typeof v === 'number' && isFinite(v) && v >= min && v <= max ? Math.round(v * 100) / 100 : null;
const day = v => typeof v === 'string' && DATE.test(v) ? v : null;
const text = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n) : '';
// Muskelränge: m = Stufe je Muskel von 0 bis 7, a = nur geschätzt
const MUSCLE = /^[a-z]{2,12}$/;
const READ = {
  rank: d => { const total = num(d.total, 0, 1e7), week = num(d.week, 0, 1e5), start = day(d.start); const prev = num(d.prev, 0, 1e5); return total != null && week != null && start ? { total, week, start, ...(prev != null ? { prev } : {}) } : null; },
  streak: d => { const n = num(d.n, 0, 1e5), date = day(d.date); return n != null && date ? { n, date } : null; },
  training: d => { const n = num(d.n, 0, 7), start = day(d.start), last = day(d.last); return n != null && start ? { n, start, last } : null; },
  bests: d => { const l = Array.isArray(d) ? d.slice(0, 20).map(b => b && ({ name: text(b.name, 60), v: text(b.v, 40) })).filter(b => b && b.name && b.v) : []; return l.length ? l : null; },
  muscles: d => { const m = {}; for (const k of Object.keys(d.m && typeof d.m === 'object' ? d.m : {}).slice(0, 30)) { const v = num(d.m[k], 0, 7); if (MUSCLE.test(k) && v != null) m[k] = v; } return Object.keys(m).length ? { m, a: (Array.isArray(d.a) ? d.a : []).filter(k => typeof k === 'string' && Object.hasOwn(m, k)).slice(0, 30) } : null; },
  sleep: d => { const avg = num(d.avg, 0, 24); return avg != null ? { avg } : null; },
  protein: d => { const avg = num(d.avg, 0, 1000); return avg != null ? { avg } : null; },
  weight: d => { const kg = num(d.kg, 20, 400); return kg != null ? { kg } : null; }
};
export const readData = d => {
  const o = {}; if (!d || typeof d !== 'object') return o;
  for (const f of FIELDS) if (d[f] && typeof d[f] === 'object') { const v = READ[f](d[f]); if (v) o[f] = v; }
  return o;
};
const readVis = (v, all) => {
  const o = {}; if (!v || typeof v !== 'object') return all ? { ...DEFAULT_VIS } : o;
  for (const f of VIS) if (typeof v[f] === 'boolean') o[f] = v[f]; else if (all) o[f] = f === 'photo' || (f === 'food' && o.photo);
  return o;
};
// Auswahl für einen neuen Freund: Abgewähltes bleibt fest abgewählt, alles andere folgt den allgemeinen Einstellungen, wo sie schon passen.
const pickVis = (v, vis) => {
  const own = readVis(v, false), all = withFood({ photo: true, ...vis }), o = {};
  for (const f of VIS) if (typeof own[f] === 'boolean' && (!own[f] || all[f] !== true || (f === 'food' && own.photo === false))) o[f] = own[f];
  return JSON.stringify(o);
};
const json = s => { try { return JSON.parse(s) || {}; } catch (e) { return {}; } };
export const filter = (data, vis, own) => { const o = {}; for (const f of FIELDS) if ((typeof own[f] === 'boolean' ? own[f] : vis[f]) === true && data[f]) o[f] = data[f]; return o; };
// Essensfotos: Ohne eigene Einstellung gilt, was für Gym-Fotos eingestellt ist.
const withFood = v => typeof v.food === 'boolean' || typeof v.photo !== 'boolean' ? v : { ...v, food: v.photo };
const ownFood = v => typeof v.food !== 'boolean' && v.photo === false ? { ...v, food: false } : v;
const sees = (kind, vis, own) => { const f = kind === 'food' ? 'food' : 'photo', o = ownFood(own); return typeof o[f] === 'boolean' ? o[f] : withFood(vis)[f] !== false; };

/* Nur speichern, was zumindest ein Freund sehen darf. Offene eigene Anfragen zählen mit, die Auswahl dafür ist schon getroffen. */
async function prune(db, id, vis, data) {
  const { results } = await db.prepare("SELECT vis FROM links WHERE owner = ? AND state IN ('ok', 'asked')").bind(id).all();
  const own = results.map(r => json(r.vis)), o = {};
  for (const f of FIELDS) if (data[f] && own.some(v => (typeof v[f] === 'boolean' ? v[f] : vis[f]) === true)) o[f] = data[f];
  return o;
}

/* ---------- Anmeldung ---------- */
async function session(db, user) {
  const token = rand(32), now = Date.now();
  await db.batch([
    db.prepare('INSERT INTO sessions (hash, user, used) VALUES (?, ?, ?)').bind(await sha(token), user, now),
    db.prepare('DELETE FROM sessions WHERE user = ?1 AND hash NOT IN (SELECT hash FROM sessions WHERE user = ?1 ORDER BY used DESC LIMIT 10)').bind(user),
    db.prepare('DELETE FROM sessions WHERE used < ?').bind(now - SESSION),
    db.prepare('DELETE FROM hits WHERE until < ?').bind(now)
  ]);
  return token;
}
async function whoami(req, db) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('Authorization') || '');
  if (!m) fail(401, 'Bitte melde dich an.');
  const h = await sha(m[1]), now = Date.now();
  const u = await db.prepare('SELECT u.*, s.used FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.used > ?').bind(h, now - SESSION).first();
  if (!u) fail(401, 'Deine Anmeldung ist abgelaufen. Bitte melde dich neu an.');
  if (now - u.used > DAY) await db.prepare('UPDATE sessions SET used = ? WHERE hash = ?').bind(now, h).run();
  u.session = h; return u;
}
const pass = async (u, auth) => same(await sha(u.salt + auth), u.hash);

const expire = db => db.batch(Object.values(TABLE).map(t => db.prepare(`DELETE FROM ${t} WHERE created < ?`).bind(Date.now() - KEEP)));

// Beidseitige Freunde von ?1
const PLANS = "WITH pals AS (SELECT l.friend AS id FROM links l JOIN links r ON r.owner = l.friend AND r.friend = l.owner AND r.state = 'ok' WHERE l.owner = ?1 AND l.state = 'ok') ";
async function me(db, u) {
  const vis = withFood({ photo: true, ...json(u.vis) });
  const shots = t => db.prepare(`SELECT owner, date, created FROM ${t} WHERE created > ?1 AND (owner = ?2 OR owner IN (SELECT owner FROM links WHERE friend = ?2 AND state = 'ok')) ORDER BY created DESC`).bind(Date.now() - KEEP, u.id);
  const [mine, theirs, gym, food, faces, plans] = (await db.batch([
    db.prepare('SELECT l.friend AS id, l.state, l.vis, u.name FROM links l JOIN users u ON u.id = l.friend WHERE l.owner = ?').bind(u.id),
    db.prepare("SELECT l.owner AS id, l.state, l.vis, u.name, u.vis AS uvis, u.data, u.updated FROM links l JOIN users u ON u.id = l.owner WHERE l.friend = ? AND l.state != 'blocked'").bind(u.id),
    shots('photos'), shots('meals'),
    db.prepare("SELECT owner, at FROM avatars WHERE owner = ?1 OR owner IN (SELECT owner FROM links WHERE friend = ?1 AND state = 'ok')").bind(u.id),
    db.prepare(PLANS + 'SELECT p.owner AS id, p.created AS at FROM plans p JOIN pals ON pals.id = p.owner WHERE p.friend = ?1 AND p.created > ?2 ORDER BY p.created DESC').bind(u.id, Date.now() - PLAN_KEEP)
  ])).map(r => r.results);
  const by = Object.fromEntries(mine.map(m => [m.id, m]));
  const photos = (list, id) => list.filter(p => p.owner === id).map(p => ({ date: p.date, at: p.created }));
  const face = Object.fromEntries(faces.map(f => [f.owner, f.at]));
  const pick = l => l.map(({ id, name }) => ({ id, name }));
  return {
    id: u.id, name: u.name, vis, face: face[u.id] || null, photos: photos(gym, u.id), meals: photos(food, u.id),
    friends: theirs.filter(t => t.state === 'ok' && by[t.id] && by[t.id].state === 'ok').map(t => ({ id: t.id, name: t.name, face: face[t.id] || null, updated: t.updated, data: filter(json(t.data), json(t.uvis), json(t.vis)), vis: ownFood(json(by[t.id].vis)), photos: sees('gym', json(t.uvis), json(t.vis)) ? photos(gym, t.id) : [], meals: sees('food', json(t.uvis), json(t.vis)) ? photos(food, t.id) : [] })),
    plans, incoming: pick(theirs.filter(t => t.state === 'asked' && !(by[t.id] && by[t.id].state === 'blocked'))),
    outgoing: mine.filter(m => m.state === 'asked').map(m => ({ id: m.id, name: m.name, vis: ownFood(json(m.vis)) })), blocked: pick(mine.filter(m => m.state === 'blocked'))
  };
}
const accept = (db, a, b, vis) => db.batch([
  db.prepare("UPDATE links SET state = 'ok' WHERE owner = ? AND friend = ? AND state = 'asked'").bind(b, a),
  db.prepare("INSERT INTO links (owner, friend, state, vis) SELECT ?1, ?2, 'ok', ?3 WHERE EXISTS (SELECT 1 FROM links WHERE owner = ?2 AND friend = ?1 AND state = 'ok') ON CONFLICT (owner, friend) DO UPDATE SET state = 'ok', vis = CASE WHEN state = 'ok' THEN vis ELSE ?3 END").bind(a, b, vis)
]);
const friendCount = async (db, id) => (await db.prepare('SELECT COUNT(*) AS n FROM links WHERE owner = ?').bind(id).first()).n;

const OPEN = {
  async register(db, b, ip) {
    const name = readName(b.name), auth = readAuth(b.auth);
    await limit(db, 'reg:' + ip, 5, DAY);
    const id = rand(12), salt = rand(16), code = newCode(), now = Date.now();
    const r = await db.prepare('INSERT INTO users (id, name, key, salt, hash, rec, vis, data, updated, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (key) DO NOTHING')
      .bind(id, name, nameKey(name), salt, await sha(salt + auth), await sha(cleanCode(code)), JSON.stringify(b.all === true ? OPEN_VIS : DEFAULT_VIS), '{}', now, now).run();
    if (!r.meta.changes) fail(409, 'Diesen Namen gibt es schon. Nimm einen anderen.');
    return { token: await session(db, id), code, name };
  },
  async login(db, b, ip) {
    const key = nameKey(readName(b.name)), auth = readAuth(b.auth);
    await limit(db, 'ip:' + ip, 40, DAY / 96);
    await limit(db, 'login:' + ip + ':' + key, 8, DAY / 96);
    await limit(db, 'name:' + key, 60, DAY / 24);
    const u = await db.prepare('SELECT * FROM users WHERE key = ?').bind(key).first();
    if (!u || !(await pass(u, auth))) fail(403, 'Name oder Passwort stimmt nicht.');
    return { token: await session(db, u.id), name: u.name };
  },
  async reset(db, b, ip) {
    const key = nameKey(readName(b.name)), auth = readAuth(b.auth), given = cleanCode(b.code);
    await limit(db, 'reset:' + ip, 10, DAY / 24);
    const u = await db.prepare('SELECT * FROM users WHERE key = ?').bind(key).first();
    if (!u || !same(await sha(given), u.rec)) fail(403, 'Name oder Notfallcode stimmt nicht.');
    const salt = rand(16), code = newCode();
    await db.batch([
      db.prepare('UPDATE users SET salt = ?, hash = ?, rec = ? WHERE id = ?').bind(salt, await sha(salt + auth), await sha(cleanCode(code)), u.id),
      db.prepare('DELETE FROM sessions WHERE user = ?').bind(u.id)
    ]);
    return { token: await session(db, u.id), code, name: u.name };
  }
};

const USER = {
  me: (db, u) => me(db, u),
  async logout(db, u) { await db.prepare('DELETE FROM sessions WHERE hash = ?').bind(u.session).run(); return {}; },
  async data(db, u, b) {
    const data = await prune(db, u.id, json(u.vis), readData(b.data));
    await db.prepare('UPDATE users SET data = ?, updated = ? WHERE id = ?').bind(JSON.stringify(data), Date.now(), u.id).run();
    return {};
  },
  async vis(db, u, b) {
    const vis = readVis(b.vis, true), old = json(u.vis);
    // Ältere App-Versionen kennen Essensfotos nicht: Dann bleibt die bisherige Einstellung.
    if (!(b.vis && typeof b.vis.food === 'boolean') && typeof old.food === 'boolean') vis.food = old.food;
    const data = await prune(db, u.id, vis, json(u.data));
    await db.prepare('UPDATE users SET vis = ?, data = ? WHERE id = ?').bind(JSON.stringify(vis), JSON.stringify(data), u.id).run();
    return me(db, { ...u, vis: JSON.stringify(vis) });
  },
  async friendvis(db, u, b) {
    const r = await db.prepare("UPDATE links SET vis = ? WHERE owner = ? AND friend = ? AND state = 'ok'").bind(JSON.stringify(readVis(b.vis, false)), u.id, readId(b.id)).run();
    if (!r.meta.changes) fail(404, 'Ihr seid nicht mehr befreundet.');
    const data = await prune(db, u.id, json(u.vis), json(u.data));
    await db.prepare('UPDATE users SET data = ? WHERE id = ?').bind(JSON.stringify(data), u.id).run();
    return me(db, u);
  },
  async ask(db, u, b) {
    const key = nameKey(readName(b.name));
    await limit(db, 'ask:' + u.id, 30, DAY);
    if (key === u.key) fail(400, 'Das bist du selbst.');
    const f = await db.prepare('SELECT id FROM users WHERE key = ?').bind(key).first();
    if (!f) fail(404, 'Diesen Namen gibt es nicht. Prüf die Schreibweise.');
    if (await friendCount(db, u.id) >= MAX_FRIENDS) fail(400, 'Du hast schon ' + MAX_FRIENDS + ' Freunde und Anfragen.');
    const [mine, back] = (await db.batch([
      db.prepare('SELECT state FROM links WHERE owner = ? AND friend = ?').bind(u.id, f.id),
      db.prepare('SELECT state FROM links WHERE owner = ? AND friend = ?').bind(f.id, u.id)
    ])).map(r => r.results[0]);
    if (mine && mine.state === 'blocked') fail(400, 'Du hast diese Person blockiert. Heb das zuerst auf.');
    if (mine) fail(400, mine.state === 'ok' ? 'Ihr seid schon befreundet.' : 'Deine Anfrage ist schon unterwegs.');
    if (back && back.state === 'asked') await accept(db, u.id, f.id, pickVis(b.vis, json(u.vis)));
    // Wer blockiert wurde, erfährt das nicht: Die Anfrage bleibt für die andere Person unsichtbar.
    else await db.prepare("INSERT INTO links (owner, friend, state, vis) VALUES (?, ?, 'asked', ?) ON CONFLICT DO NOTHING").bind(u.id, f.id, pickVis(b.vis, json(u.vis))).run();
    return me(db, u);
  },
  async accept(db, u, b) {
    const id = readId(b.id);
    if (await friendCount(db, u.id) >= MAX_FRIENDS) fail(400, 'Du hast schon ' + MAX_FRIENDS + ' Freunde und Anfragen.');
    await accept(db, u.id, id, pickVis(b.vis, json(u.vis))); return me(db, u);
  },
  // Ablehnen, zurückziehen und entfernen. Eine Blockade der anderen Seite bleibt dabei bestehen.
  async remove(db, u, b) {
    const id = readId(b.id);
    await db.prepare("DELETE FROM links WHERE (owner = ?1 AND friend = ?2) OR (owner = ?2 AND friend = ?1 AND state != 'blocked')").bind(u.id, id).run();
    await db.prepare('DELETE FROM plans WHERE (owner = ?1 AND friend = ?2) OR (owner = ?2 AND friend = ?1)').bind(u.id, id).run();
    await db.prepare('UPDATE users SET data = ? WHERE id = ?').bind(JSON.stringify(await prune(db, u.id, json(u.vis), json(u.data))), u.id).run();
    return me(db, u);
  },
  async block(db, u, b) {
    const id = readId(b.id);
    await db.batch([
      db.prepare("DELETE FROM links WHERE owner = ? AND friend = ? AND state = 'ok'").bind(id, u.id),
      db.prepare('DELETE FROM plans WHERE (owner = ?1 AND friend = ?2) OR (owner = ?2 AND friend = ?1)').bind(u.id, id),
      db.prepare("INSERT INTO links (owner, friend, state) SELECT ?1, id, 'blocked' FROM users WHERE id = ?2 AND id != ?1 ON CONFLICT (owner, friend) DO UPDATE SET state = 'blocked', vis = '{}'").bind(u.id, id)
    ]);
    return me(db, u);
  },
  // Pro Tag ein Gym-Foto und ein Essensfoto, ein neues ersetzt das alte. Der Zeitpunkt kommt vom Server, das Datum darf wegen der Zeitzone um einen Tag abweichen.
  async photo(db, u, b) {
    const date = day(b.date), now = Date.now();
    if (!date || !(Math.abs(Date.parse(date + 'T12:00:00Z') - now) < 1.6 * DAY)) fail(400, 'Das Foto muss von heute sein.');
    if (typeof b.img !== 'string' || b.img.length > MAX_PHOTO || !JPEG.test(b.img)) fail(400, 'Mit dem Foto stimmt etwas nicht. Nimm es noch einmal auf.');
    await limit(db, 'photo:' + u.id, 20, DAY);
    await expire(db);
    if ((await db.prepare('SELECT (SELECT COUNT(*) FROM photos) + (SELECT COUNT(*) FROM meals) AS n').first()).n >= MAX_PHOTOS) fail(503, 'Gerade ist kein Platz für neue Fotos. Probier es morgen noch einmal.');
    await db.prepare(`INSERT INTO ${TABLE[kindOf(b)]} (owner, date, created, img) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (owner, date) DO UPDATE SET created = ?3, img = ?4`).bind(u.id, date, now, b.img).run();
    return me(db, u);
  },
  async photoget(db, u, b) {
    const id = readId(b.id), date = day(b.date) || fail(400, 'Ungültige Anfrage.');
    if (id !== u.id) {
      const l = await db.prepare("SELECT l.vis, u.vis AS uvis FROM links l JOIN users u ON u.id = l.owner JOIN links r ON r.owner = l.friend AND r.friend = l.owner AND r.state = 'ok' WHERE l.owner = ? AND l.friend = ? AND l.state = 'ok'").bind(id, u.id).first();
      if (!l || !sees(kindOf(b), json(l.uvis), json(l.vis))) fail(404, 'Dieses Foto gibt es nicht mehr.');
    }
    const p = await db.prepare(`SELECT img FROM ${TABLE[kindOf(b)]} WHERE owner = ? AND date = ? AND created > ?`).bind(id, date, Date.now() - KEEP).first();
    return p || fail(404, 'Dieses Foto gibt es nicht mehr.');
  },
  async photodel(db, u, b) {
    await db.prepare(`DELETE FROM ${TABLE[kindOf(b)]} WHERE owner = ? AND date = ?`).bind(u.id, day(b.date) || fail(400, 'Ungültige Anfrage.')).run();
    return me(db, u);
  },
  async avatar(db, u, b) {
    await limit(db, 'avatar:' + u.id, 30, DAY);
    if (b.img === null) await db.prepare('DELETE FROM avatars WHERE owner = ?').bind(u.id).run();
    else {
      if (typeof b.img !== 'string' || b.img.length > MAX_AVATAR || !JPEG.test(b.img)) fail(400, 'Mit dem Bild stimmt etwas nicht. Nimm ein anderes.');
      await db.prepare('INSERT INTO avatars (owner, at, img) VALUES (?1, ?2, ?3) ON CONFLICT (owner) DO UPDATE SET at = ?2, img = ?3').bind(u.id, Date.now(), b.img).run();
    }
    return me(db, u);
  },
  async avatarget(db, u, b) {
    const id = readId(b.id);
    const p = await db.prepare("SELECT img FROM avatars WHERE owner = ?1 AND (?1 = ?2 OR EXISTS (SELECT 1 FROM links l JOIN links r ON r.owner = l.friend AND r.friend = l.owner AND r.state = 'ok' WHERE l.owner = ?1 AND l.friend = ?2 AND l.state = 'ok'))").bind(id, u.id).first();
    return p || fail(404, 'Dieses Bild gibt es nicht mehr.');
  },
  async plansend(db, u, b) {
    const id = readId(b.id), p = b.plan;
    if (!p || typeof p !== 'object' || !Array.isArray(p.days) || p.days.length !== 7 || !Array.isArray(p.ex) || p.ex.length > 100) fail(400, 'Mit dem Plan stimmt etwas nicht.');
    const data = JSON.stringify({ days: p.days, ex: p.ex }); if (data.length > MAX_PLAN) fail(400, 'Der Plan ist zu groß.');
    await limit(db, 'plan:' + u.id, 30, DAY);
    const r = await db.prepare(PLANS + 'INSERT INTO plans (owner, friend, created, data) SELECT ?1, id, ?3, ?4 FROM pals WHERE id = ?2 ON CONFLICT (owner, friend) DO UPDATE SET created = ?3, data = ?4').bind(u.id, id, Date.now(), data).run();
    if (!r.meta.changes) fail(404, 'Ihr seid nicht mehr befreundet.');
    await db.prepare('DELETE FROM plans WHERE created < ?').bind(Date.now() - PLAN_KEEP).run();
    return {};
  },
  async planget(db, u, b) {
    const p = await db.prepare(PLANS + 'SELECT p.data FROM plans p JOIN pals ON pals.id = p.owner WHERE p.friend = ?1 AND p.owner = ?2 AND p.created > ?3').bind(u.id, readId(b.id), Date.now() - PLAN_KEEP).first();
    return p ? { plan: json(p.data) } : fail(404, 'Diesen Plan gibt es nicht mehr.');
  },
  async plandel(db, u, b) { await db.prepare('DELETE FROM plans WHERE owner = ? AND friend = ?').bind(readId(b.id), u.id).run(); return me(db, u); },
  async password(db, u, b) {
    await limit(db, 'pw:' + u.id, 10, DAY / 24);
    if (!(await pass(u, readAuth(b.old)))) fail(403, 'Das bisherige Passwort stimmt nicht.');
    const salt = rand(16), auth = readAuth(b.auth), code = newCode();
    await db.batch([
      db.prepare('UPDATE users SET salt = ?, hash = ?, rec = ? WHERE id = ?').bind(salt, await sha(salt + auth), await sha(cleanCode(code)), u.id),
      db.prepare('DELETE FROM sessions WHERE user = ? AND hash != ?').bind(u.id, u.session)
    ]);
    return { code };
  },
  async delete(db, u, b) {
    await limit(db, 'pw:' + u.id, 10, DAY / 24);
    if (!(await pass(u, readAuth(b.auth)))) fail(403, 'Das Passwort stimmt nicht.');
    await db.batch([
      db.prepare('DELETE FROM photos WHERE owner = ?').bind(u.id),
      db.prepare('DELETE FROM meals WHERE owner = ?').bind(u.id),
      db.prepare('DELETE FROM avatars WHERE owner = ?').bind(u.id),
      db.prepare('DELETE FROM plans WHERE owner = ?1 OR friend = ?1').bind(u.id),
      db.prepare('DELETE FROM links WHERE owner = ?1 OR friend = ?1').bind(u.id),
      db.prepare('DELETE FROM sessions WHERE user = ?').bind(u.id),
      db.prepare('DELETE FROM users WHERE id = ?').bind(u.id)
    ]);
    return {};
  }
};

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

export default {
  async scheduled(ev, env) { await init(env.DB); await expire(env.DB); },
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      const op = url.pathname.slice(5), open = Object.hasOwn(OPEN, op);
      if (!open && !Object.hasOwn(USER, op)) fail(404, 'Das gibt es nicht.');
      if (req.method !== 'POST' || !/^application\/json\b/.test(req.headers.get('Content-Type') || '')) fail(405, 'Ungültige Anfrage.');
      const raw = await req.text(); if (raw.length > (op === 'photo' ? MAX_PHOTO + 200 : op === 'avatar' ? MAX_AVATAR + 200 : op === 'plansend' ? MAX_PLAN * 2 : 10000)) fail(413, 'Zu viele Daten.');
      let b; try { b = JSON.parse(raw); } catch (e) { fail(400, 'Ungültige Anfrage.'); }
      if (!b || typeof b !== 'object' || Array.isArray(b)) fail(400, 'Ungültige Anfrage.');
      await init(env.DB);
      return reply(await (open ? OPEN[op](env.DB, b, req.headers.get('CF-Connecting-IP') || '-') : USER[op](env.DB, await whoami(req, env.DB), b)));
    } catch (e) {
      if (e instanceof Fail) return reply({ error: e.message }, e.status);
      console.error(e && e.stack);
      return reply({ error: 'Der Server hat gerade ein Problem. Probier es später noch einmal.' }, 500);
    }
  }
};
