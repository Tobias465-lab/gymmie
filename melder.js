/* Pausenende bei gesperrtem Handy. Freiwillig und nur für dieses Gerät: Der Server bekommt die Push-Adresse des Handys und wie lange die Pause noch dauert (server/melder.js). */
(function () {
  'use strict';
  const TAG = 'pause';
  window.Melder = { create({ key }) {
    let me = {}; try { me = JSON.parse(localStorage.getItem(key)) || {}; } catch (e) {}
    const store = () => { try { me.id ? localStorage.setItem(key, JSON.stringify(me)) : localStorage.removeItem(key); } catch (e) {} };
    const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && /^https?:$/.test(location.protocol) && !/\.github\.io$/.test(location.hostname);
    const on = () => can && !!me.sub && Notification.permission === 'granted';
    let last = null, seq = 0, pub = null;

    async function api(op, body, keepalive) {
      let r, j; try { r = await fetch('/api/' + op, { method: 'POST', keepalive: !!keepalive, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); j = await r.json(); } catch (e) { throw new Error('Keine Verbindung. Dafür brauchst du Internet.'); }
      if (!r.ok) throw new Error(j.error || 'Das hat nicht geklappt.'); return j;
    }
    const send = (ms, kind) => { seq = Math.max(Date.now(), seq + 1); return api('pause', { id: me.id, seq, ...(ms == null ? {} : { wait: Math.max(0, Math.round(ms)), kind, sub: me.sub }) }, true); };
    const loadKey = async () => pub || (pub = (await api('pushkey')).key);
    async function subscribe(fresh) {
      const reg = await navigator.serviceWorker.ready, k = await loadKey(), had = await reg.pushManager.getSubscription(); if (had && fresh) await had.unsubscribe();
      const bin = Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      const s = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bin })).toJSON();
      me = { id: me.id || [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join(''), sub: { endpoint: s.endpoint, keys: s.keys } }; store();
    }
    /* end: Ende der Pause als Uhrzeit am Gerät, null sagt sie ab. */
    function set(end) {
      if (!on() || end === last) return; last = end;
      send(end == null ? null : end - Date.now(), 'pause').then(async r => { if (r.gone && last === end) { await subscribe(true); if (last === end && end > Date.now()) await send(end - Date.now(), 'pause'); } }).catch(() => { if (last === end) last = undefined; });
    }
    return {
      can, on, set, blocked: () => can && Notification.permission === 'denied',
      prepare: () => { if (can) loadKey().catch(() => {}); },
      // Die Erlaubnis muss direkt nach dem Antippen kommen, sonst fragt das iPhone nicht.
      async enable() { const p = await Notification.requestPermission(); if (p !== 'granted') throw new Error('Dein Handy erlaubt Gymmie keine Mitteilungen. Du kannst das in den Einstellungen des Handys ändern.'); await subscribe(true); },
      async disable() { const old = me; if (old.id) send(null).catch(() => {}); me = {}; last = null; store(); try { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) await s.unsubscribe(); } catch (e) {} },
      async test() { let r = await send(10000, 'test'); if (r.gone) { await subscribe(true); r = await send(10000, 'test'); } },
      clear() { if (on()) navigator.serviceWorker.ready.then(r => r.getNotifications({ tag: TAG })).then(l => l.forEach(n => n.close())).catch(() => {}); }
    };
  } };
})();
