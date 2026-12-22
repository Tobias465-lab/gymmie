/* Konto, Freunde und Rangliste. Freiwillig: Ohne Konto wird nichts an den Server geschickt. */
(function () {
  'use strict';
  const KEY = 'gymmie.v1.konto', MIN = 10;
  // [Schlüssel, Name, Erklärung]
  const FIELDS = [
    ['rank', 'Rang und Punkte', 'Gesamt und diese Woche'], ['streak', 'Tagesserie', 'Wie viele Tage in Folge'], ['training', 'Trainingstage', 'Anzahl diese Woche und letztes Training'],
    ['bests', 'Bestwerte', 'Bester Satz je Übung, mit Übungsnamen'], ['sleep', 'Schlaf', 'Durchschnitt der letzten 7 Tage'], ['protein', 'Protein', 'Durchschnitt der letzten 7 Tage'], ['weight', 'Körpergewicht', 'Dein aktueller Eintrag']
  ];

  /* ---------- Was Freunde sehen können, aus den Daten am Gerät ---------- */
  function summary(st, today) {
    const start = L.weekStart(today), pts = L.points(st), o = {};
    const old = L.points({ ...st, sets: st.sets.filter(s => s.date < start), games: st.games.filter(g => g.date < start), days: Object.fromEntries(Object.entries(st.days).filter(([d]) => d < start)) });
    o.rank = { total: pts.total, week: Math.max(0, pts.total - old.total), start };
    o.streak = { n: L.dayStreak(st, today).n, date: today };
    const days = [...st.sets.filter(s => !s.warm).map(s => s.date), ...st.games.map(g => g.date)].filter(d => d <= today).sort();
    o.training = { n: pts.weeks[start] || 0, start, last: days[days.length - 1] || null };
    o.bests = st.exercises.filter(e => !e.archived).map(e => {
      let b = null, top = 0;
      for (const s of L.setsOf(st, e.id)) {
        const v = e.goal === 'jump' ? s.height || 0 : s.emom ? 0 : L.setLoad(e, s) * L.factor(s.reps);
        if (v > top) { top = v; b = s; }
      }
      return b && { name: e.name, v: e.goal === 'jump' ? L.nf(b.height) + ' cm' : L.kgx(e, b.weight) + ' × ' + b.reps, n: L.setsOf(st, e.id).length };
    }).filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 20).map(({ name, v }) => ({ name, v }));
    const avg = k => { const l = []; for (let i = 0; i < 7; i++) { const r = st.days[L.addDays(today, -i)]; if (r && r[k] != null) l.push(r[k]); } return l.length ? { avg: l.reduce((a, b) => a + b, 0) / l.length } : null; };
    o.sleep = avg('sleep'); o.protein = avg('protein'); o.weight = { kg: L.bwAt(st, today) };
    return o;
  }

  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // Aus Name und Passwort wird am Gerät ein Schlüssel. Nur der geht zum Server, nie das Passwort.
  async function derive(name, pw) {
    const enc = new TextEncoder(), k = await crypto.subtle.importKey('raw', enc.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('gymmie:' + name.normalize('NFKC').trim().toLowerCase()), iterations: 600000 }, k, 256));
  }

  function create(c) {
    const { $, esc, nf, head, openSheet, closeSheet, toast, rankImg, today, dlong, state, render } = c;
    let acc = null; try { acc = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    let board = 'total', busy = false, offline = false, timer = null, code = null, mode = 'new';
    const store = () => { try { acc ? localStorage.setItem(KEY, JSON.stringify(acc)) : localStorage.removeItem(KEY); } catch (e) {} };
    const out = () => { acc = null; store(); };

    async function api(op, body, open) {
      let r, j = null;
      try { r = await fetch('/api/' + op, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(open ? {} : { Authorization: 'Bearer ' + acc.token }) }, body: JSON.stringify(body || {}) }); j = await r.json(); }
      catch (e) { offline = true; throw new Error('Keine Verbindung. Dafür brauchst du Internet.'); }
      offline = false;
      if (!r.ok) { if (r.status === 401 && !open) { out(); render(); } throw new Error((j && j.error) || 'Das hat nicht geklappt.'); }
      return j;
    }
    const setMe = m => { if (!acc) return; acc.me = m; acc.at = Date.now(); store(); };
    const seen = f => acc.me && (acc.me.vis[f] || acc.me.friends.some(x => x.vis[f] === true));
    async function push(force) {
      if (!acc || !acc.me || !state().profile.weights.length) return;
      const all = summary(state(), today()), data = {};
      for (const [f] of FIELDS) if (seen(f) && all[f]) data[f] = all[f];
      const s = JSON.stringify(data); if (!force && s === acc.sent) return;
      await api('data', { data }); if (acc) { acc.sent = s; store(); }
    }
    async function refresh() {
      if (!acc) return;
      try { setMe(await api('me')); await push(); } catch (e) {}
      if (c.visible()) render();
    }
    const changed = () => { if (!acc) return; clearTimeout(timer); timer = setTimeout(() => push().catch(() => {}), 4000); };
    document.addEventListener('visibilitychange', () => { if (!acc) return; if (document.hidden) push().catch(() => {}); else if (!acc.at || Date.now() - acc.at > 60000) refresh(); });

    /* ---------- Ansichten ---------- */
    const field = (id, label, type, auto, extra) => `<label class="f"><span>${label}</span><input id="${id}" type="${type}" autocomplete="${auto}" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="${type === 'password' ? 200 : 30}" ${extra || ''}></label>`;
    const err = '<p class="err" id="s-err" role="alert" hidden></p>';
    const showErr = m => { const e = $('#s-err'); if (e) { e.textContent = m; e.hidden = false; } else toast(m); };
    const val = id => { const e = $('#' + id); return e ? e.value : ''; };

    function formSheet(m) {
      mode = m;
      openSheet(head({ new: 'Konto anlegen', in: 'Anmelden', reset: 'Neues Passwort' }[m]) + `<form id="s-form">
        ${field('s-name', m === 'new' ? 'Name, den Freunde sehen' : 'Name', 'text', 'username')}
        ${m === 'new' ? '<p class="small mute" style="margin-top:6px">Nimm am besten einen Spitznamen. Wer ihn kennt, kann dir eine Anfrage schicken.</p>' : ''}
        ${m === 'reset' ? field('s-code', 'Notfallcode', 'text', 'off') : ''}
        ${field('s-pw', m === 'in' ? 'Passwort' : 'Passwort, mindestens ' + MIN + ' Zeichen', 'password', m === 'in' ? 'current-password' : 'new-password')}
        ${err}<button class="btn pri" style="margin-top:16px" type="submit">${{ new: 'Konto anlegen', in: 'Anmelden', reset: 'Passwort ändern' }[m]}</button></form>
        ${m === 'new' ? '<p class="small mute" style="margin-top:12px">Am Server liegen dein Name, ein Prüfwert deines Passworts und nur die Werte, die du für Freunde freigibst. Unter 14 Jahren frag bitte deine Eltern.</p>' : ''}
        ${m === 'in' ? '<button class="txt" data-a="sform" data-v="reset">Passwort vergessen</button>' : ''}`);
    }
    async function submit() {
      if (busy) return;
      const name = val('s-name').trim(), pw = val('s-pw');
      if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(name.normalize('NFKC'))) return showErr('Der Name braucht 3 bis 20 Zeichen: Buchstaben, Zahlen, Punkt, Strich oder Unterstrich.');
      if (mode !== 'in' && pw.length < MIN) return showErr('Das Passwort braucht mindestens ' + MIN + ' Zeichen.');
      if (mode !== 'in' && pw.toLowerCase().includes(name.toLowerCase())) return showErr('Das Passwort darf deinen Namen nicht enthalten.');
      const b = $('#s-form button[type=submit]'), t = b.textContent; busy = true; b.textContent = 'Moment …';
      try {
        const auth = await derive(name, pw), r = await api({ new: 'register', in: 'login', reset: 'reset' }[mode], { name, auth, code: val('s-code') }, true);
        acc = { token: r.token, name: r.name, me: null }; store(); setMe(await api('me')); push(true).catch(() => {});
        render(); if (r.code) codeSheet(r.code); else { closeSheet(); toast('Angemeldet'); }
      } catch (e) { b.textContent = t; showErr(e.message); }
      busy = false;
    }
    const codeSheet = x => { code = x; openSheet(head('Dein Notfallcode') + `<p>Schreib ihn auf oder mach einen Screenshot. Nur damit kommst du wieder in dein Konto, wenn du das Passwort vergisst.</p><p class="card" style="margin-top:12px;font:700 22px/1.4 var(--num);text-align:center;user-select:all">${esc(x)}</p><button class="btn" style="margin-top:12px" data-a="scopy">Code kopieren</button><button class="btn pri" style="margin-top:10px" data-a="close">Ich habe ihn gesichert</button>`); };

    const week = d => d && d.start === L.weekStart(today());
    const fresh = d => d && d.date >= L.addDays(today(), -1);
    const BOARDS = { total: ['Punkte', d => d.rank ? d.rank.total : null], week: ['Woche', d => d.rank ? (week(d.rank) ? d.rank.week : 0) : null], streak: ['Serie', d => d.streak ? (fresh(d.streak) ? d.streak.n : 0) : null] };
    const unit = v => v == null ? 'verborgen' : board === 'streak' ? v + (v === 1 ? ' Tag' : ' Tage') : nf(v);
    function vFreunde() {
      if (!acc) return `<div class="head"><h1>Freunde</h1></div><section class="hero"><h1 style="margin:0">Vergleich dich mit Freunden</h1><p class="why">Leg ein Konto an, füg Freunde hinzu und seht euch in einer gemeinsamen Rangliste. Du bestimmst, wer was von dir sieht.</p><button class="btn pri" data-a="sform" data-v="new">Konto anlegen</button><button class="btn" style="margin-top:10px" data-a="sform" data-v="in">Anmelden</button></section><p class="small mute" style="margin-top:14px">Das Konto ist freiwillig. Ohne Konto bleibt alles wie bisher nur auf diesem Gerät.</p>`;
      const m = acc.me; if (!m) return `<div class="head"><h1>Freunde</h1></div><p class="mute">Freunde werden geladen. Dafür brauchst du Internet.</p><button class="btn" style="margin-top:12px" data-a="sload">Neu laden</button>`;
      const get = BOARDS[board][1], rows = [{ me: true, name: m.name, data: summary(state(), today()) }, ...m.friends].map(f => ({ ...f, v: get(f.data) })).sort((a, b) => (b.v == null ? -1 : b.v) - (a.v == null ? -1 : a.v) || a.name.localeCompare(b.name, 'de'));
      return `<div class="head"><h1>Freunde</h1><button class="btn" style="width:auto" data-a="sacc">Konto</button></div>
        ${offline ? `<p class="small mute" style="margin-bottom:10px">Offline. Stand: ${esc(new Date(acc.at).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p>` : ''}
        ${m.incoming.map(f => `<div class="card" style="margin-bottom:10px"><p><b>${esc(f.name)}</b> möchte mit dir befreundet sein.</p><div class="btns" style="margin-top:10px"><button class="btn" data-a="sdecline" data-v="${esc(f.id)}">Ablehnen</button><button class="btn" style="background:var(--acc);color:var(--onacc)" data-a="saccept" data-v="${esc(f.id)}">Annehmen</button></div><button class="txt" data-a="sblock" data-v="${esc(f.id)}">Blockieren</button></div>`).join('')}
        <div class="chips eq">${Object.entries(BOARDS).map(([k, [n]]) => `<button data-a="sboard" data-v="${k}" aria-pressed="${board === k}">${n}</button>`).join('')}</div>
        <div class="list">${rows.map((f, i) => { const r = f.data.rank && L.rankOf(f.data.rank.total); return `<button class="item ${f.me ? 'mine' : ''}" data-a="${f.me ? 'sacc' : 'sfriend'}" data-v="${esc(f.id || '')}"><span class="pos">${f.v == null ? '–' : i + 1}</span>${r ? `<img src="${rankImg(r.i)}" alt="${r.name}">` : ''}<span class="grow"><b>${esc(f.name)}</b><span class="small mute">${f.me ? 'Du' : r ? r.name : ''}</span></span><span class="val ${f.v == null ? 'mute' : ''}">${unit(f.v)}</span></button>`; }).join('')}</div>
        ${m.friends.length ? '' : '<p class="mute" style="margin-top:14px">Noch bist du allein in der Rangliste. Füg jemanden hinzu.</p>'}
        <button class="btn pri" style="margin-top:16px" data-a="sadd">Freund hinzufügen</button>
        ${m.outgoing.length ? `<h2>Offene Anfragen</h2>${m.outgoing.map(f => `<div class="item"><span class="grow"><b>${esc(f.name)}</b><span class="small mute">Noch nicht angenommen</span></span><button class="txt" data-a="sdecline" data-v="${esc(f.id)}">Zurückziehen</button></div>`).join('')}` : ''}`;
    }
    const addSheet = () => openSheet(head('Freund hinzufügen') + `<form id="s-form2">${field('s-friend', 'Name in Gymmie', 'text', 'off')}${err}<button class="btn pri" style="margin-top:14px" type="submit">Anfrage schicken</button></form><p class="small mute" style="margin-top:10px">Ihr seht euch erst, wenn die Anfrage angenommen ist.</p><h3 style="margin-top:22px">Noch nicht dabei?</h3><p class="mute" style="margin-top:4px">Schick die Adresse von Gymmie und deinen Namen <b>${esc(acc.name)}</b>.</p><button class="btn" style="margin-top:10px" data-a="sinvite">Einladung teilen</button>`);

    const line = (k, d) => {
      if (!d) return null;
      if (k === 'rank') return L.rankOf(d.total).name + ', ' + nf(d.total) + ' Punkte, diese Woche ' + nf(week(d) ? d.week : 0);
      if (k === 'streak') return fresh(d) ? d.n + (d.n === 1 ? ' Tag' : ' Tage') : 'Zuletzt ' + d.n + ' am ' + dlong(d.date);
      if (k === 'training') return (week(d) ? d.n : 0) + ' diese Woche' + (d.last ? ', zuletzt ' + dlong(d.last) : '');
      if (k === 'sleep') return nf(Math.round(d.avg * 10) / 10) + ' h im Schnitt';
      if (k === 'protein') return nf(Math.round(d.avg)) + ' g im Schnitt';
      return nf(d.kg) + ' kg';
    };
    const friend = id => acc && acc.me && acc.me.friends.find(f => f.id === id);
    function friendSheet(id) {
      const f = friend(id); if (!f) return closeSheet();
      const vis = acc.me.vis, shown = FIELDS.filter(([k]) => f.data[k]);
      openSheet(head(f.name) + `<div class="card stack">${shown.length ? shown.map(([k, n]) => k === 'bests' ? `<div><span class="small mute">${n}</span>${f.data.bests.map(b => `<div class="setrow"><span>${esc(b.name)}</span><b>${esc(b.v)}</b></div>`).join('')}</div>` : `<div><span class="small mute">${n}</span><br><b>${esc(line(k, f.data[k]))}</b></div>`).join('') : '<p class="mute">Hier ist gerade nichts für dich freigegeben.</p>'}</div>
        <h2>Was ${esc(f.name)} von dir sieht</h2><p class="small mute">Gilt nur für ${esc(f.name)}. „Standard“ übernimmt, was du für alle Freunde eingestellt hast.</p>
        ${FIELDS.map(([k, n]) => { const o = typeof f.vis[k] === 'boolean' ? f.vis[k] : null; return `<span class="lab" style="margin-top:14px" id="l-${k}">${n}</span><div class="chips eq" role="group" aria-labelledby="l-${k}">${[[null, 'Standard: ' + (vis[k] ? 'ja' : 'nein')], [true, 'Ja'], [false, 'Nein']].map(([v, t]) => `<button data-a="sfv" data-v="${esc(id)}|${k}|${v}" aria-pressed="${o === v}">${t}</button>`).join('')}</div>`; }).join('')}
        <div class="btns" style="margin-top:26px"><button class="btn bad" data-a="sremove" data-v="${esc(id)}">Entfernen</button><button class="btn bad" data-a="sblock" data-v="${esc(id)}">Blockieren</button></div>`);
    }
    function accSheet() {
      const m = acc.me; if (!m) return;
      openSheet(head('Dein Konto') + `<p>Angemeldet als <b>${esc(m.name)}</b></p><h2>Was Freunde sehen</h2><p class="small mute">Dein Name ist für Freunde immer sichtbar. Ausnahmen für eine Person stellst du ein, indem du in der Rangliste auf sie tippst.</p>
        ${FIELDS.map(([k, n, d]) => `<label class="check"><input type="checkbox" data-svis="${k}" ${m.vis[k] ? 'checked' : ''}><span><b>${n}</b><br><span class="small mute">${d}</span></span></label>`).join('')}
        ${m.blocked.length ? `<h2>Blockiert</h2>${m.blocked.map(f => `<div class="item"><span class="grow"><b>${esc(f.name)}</b></span><button class="txt" data-a="sunblock" data-v="${esc(f.id)}">Aufheben</button></div>`).join('')}` : ''}
        <h2>Konto verwalten</h2><p class="small mute">Das Konto sichert dein Training nicht. Dafür gibt es den Export im Profil.</p><button class="btn" style="margin-top:10px" data-a="spw">Passwort ändern</button><button class="btn" style="margin-top:10px" data-a="sout">Abmelden</button><button class="btn bad" style="margin-top:10px" data-a="sdel">Konto löschen</button>`);
    }
    // Jede Änderung liefert den neuen Stand zurück, danach werden fehlende Werte nachgeschickt.
    async function act(op, body, done) {
      if (busy) return; busy = true;
      try { setMe(await api(op, body)); render(); if (done) done(); push().catch(() => {}); } catch (e) { showErr(e.message); if (op === 'vis' && acc) accSheet(), toast(e.message); }
      busy = false;
    }
    const pwForm = (title, id, fields, btn, note) => openSheet(head(title) + `<form id="${id}">${note ? `<p>${note}</p>` : ''}${fields}${err}<button class="btn ${id === 's-del' ? 'bad' : 'pri'}" style="margin-top:14px" type="submit">${btn}</button></form>`);
    async function withBusy(fn) { if (busy) return; busy = true; try { await fn(); } catch (e) { showErr(e.message); } busy = false; }

    document.addEventListener('submit', e => {
      const id = e.target.id; if (!/^s-/.test(id)) return; e.preventDefault();
      if (id === 's-form') submit();
      if (id === 's-form2') { const n = val('s-friend').trim(); if (!n) return showErr('Trag den Namen ein.'); act('ask', { name: n }, () => { closeSheet(); toast(acc.me.friends.some(f => f.name.toLowerCase() === n.toLowerCase()) ? 'Ihr seid jetzt befreundet' : 'Anfrage geschickt'); }); }
      if (id === 's-pwf') withBusy(async () => { const n = val('s-pw'); if (n.length < MIN) throw new Error('Das neue Passwort braucht mindestens ' + MIN + ' Zeichen.'); if (n.toLowerCase().includes(acc.name.toLowerCase())) throw new Error('Das Passwort darf deinen Namen nicht enthalten.'); const r = await api('password', { old: await derive(acc.name, val('s-old')), auth: await derive(acc.name, n) }); codeSheet(r.code); toast('Passwort geändert. Der alte Notfallcode gilt nicht mehr.'); });
      if (id === 's-del') withBusy(async () => { await api('delete', { auth: await derive(acc.name, val('s-pw')) }); out(); closeSheet(); render(); toast('Konto gelöscht. Dein Training am Handy bleibt.'); });
    });
    document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.svis; if (k && acc && acc.me) act('vis', { vis: { ...acc.me.vis, [k]: e.target.checked } }); });

    const A = {
      sform: formSheet, sload: refresh, sboard: v => { board = v; render(); }, sadd: addSheet, sacc: accSheet, sfriend: friendSheet,
      scopy: () => navigator.clipboard.writeText(code).then(() => toast('Code kopiert'), () => toast('Kopieren ging nicht. Schreib ihn bitte ab.')),
      sinvite: async () => { const text = 'Trainier mit mir in Gymmie: ' + location.origin + '/ Mein Name dort ist ' + acc.name + '.'; if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } } navigator.clipboard.writeText(text).then(() => toast('Einladung kopiert'), () => toast('Teilen ging nicht')); },
      saccept: v => act('accept', { id: v }, () => toast('Ihr seid jetzt befreundet')), sdecline: v => act('remove', { id: v }), sunblock: v => act('remove', { id: v }, accSheet),
      sremove: v => { const f = friend(v); if (f) openSheet(head(f.name + ' entfernen?') + `<p>Ihr seht euch dann nicht mehr in der Rangliste.</p>${err}<div class="btns" style="margin-top:16px"><button class="btn" data-a="close">Abbrechen</button><button class="btn bad" data-a="sremove2" data-v="${esc(v)}">Entfernen</button></div>`); },
      sremove2: v => act('remove', { id: v }, () => { closeSheet(); toast('Entfernt'); }),
      sblock: v => openSheet(head('Blockieren?') + `<p>Die Person sieht nichts mehr von dir und kann dir keine sichtbaren Anfragen schicken. Sie wird nicht benachrichtigt.</p>${err}<div class="btns" style="margin-top:16px"><button class="btn" data-a="close">Abbrechen</button><button class="btn bad" data-a="sblock2" data-v="${esc(v)}">Blockieren</button></div>`),
      sblock2: v => act('block', { id: v }, () => { closeSheet(); toast('Blockiert'); }),
      sfv: v => { const [id, k, x] = v.split('|'), f = friend(id); if (!f) return; const vis = { ...f.vis }; if (x === 'null') delete vis[k]; else vis[k] = x === 'true'; const top = $('#sheet').scrollTop; act('friendvis', { id, vis }, () => { friendSheet(id); $('#sheet').scrollTop = top; }); },
      spw: () => pwForm('Passwort ändern', 's-pwf', field('s-old', 'Bisheriges Passwort', 'password', 'current-password') + field('s-pw', 'Neues Passwort, mindestens ' + MIN + ' Zeichen', 'password', 'new-password'), 'Passwort ändern'),
      sdel: () => pwForm('Konto löschen?', 's-del', field('s-pw', 'Passwort zur Bestätigung', 'password', 'current-password'), 'Konto endgültig löschen', 'Name, Freunde und alle freigegebenen Werte werden am Server gelöscht. Das geht nicht rückgängig. Dein Training auf diesem Gerät bleibt.'),
      sout: async () => { try { await api('logout'); } catch (e) {} out(); closeSheet(); render(); toast('Abgemeldet'); }
    };
    if (acc && !acc.token) out();
    setTimeout(refresh, 300);
    return { view: vFreunde, actions: A, changed, refresh, forget: () => { if (acc) api('logout').catch(() => {}); acc = null; }, news: () => acc && acc.me ? acc.me.incoming.length : 0, on: () => !!acc };
  }
  window.Social = { create, summary, derive, FIELDS };
})();
