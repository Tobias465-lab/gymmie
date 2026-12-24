/* Konto, Freunde und Rangliste. Freiwillig: Ohne Konto wird nichts an den Server geschickt. */
(function () {
  'use strict';
  const KEY = 'gymmie.v1.konto', MIN = 10;
  // [Schlüssel, Name, Erklärung]
  const FIELDS = [
    ['rank', 'Rang und Punkte', 'Gesamt und diese Woche'], ['streak', 'Tagesserie', 'Wie viele Tage in Folge'], ['training', 'Trainingstage', 'Anzahl diese Woche und letztes Training'],
    ['bests', 'Bestwerte', 'Bester Satz je Übung, mit Übungsnamen'], ['muscles', 'Muskelränge', 'Dein Rang für jeden Muskel, ohne Gewichte'], ['sleep', 'Schlaf', 'Durchschnitt der letzten 7 Tage'], ['protein', 'Protein', 'Durchschnitt der letzten 7 Tage'], ['weight', 'Körpergewicht', 'Dein aktueller Eintrag'], ['photo', 'Gym-Fotos', 'Die Fotos der letzten 7 Tage'], ['food', 'Essensfotos', 'Die Fotos der letzten 7 Tage']
  ];

  /* ---------- Was Freunde sehen können, aus den Daten am Gerät ---------- */
  function summary(st, today) {
    const start = L.weekStart(today), pts = L.points(st), o = {};
    o.rank = { total: pts.total, week: L.weekScore(st, today).total, prev: L.weekScore(st, L.addDays(start, -7)).total, start };
    o.streak = { n: L.dayStreak(st, today).n, date: today };
    const days = [...st.sets.filter(s => !s.warm && !s.old).map(s => s.date), ...st.games.map(g => g.date)].filter(d => d <= today).sort();
    o.training = { n: pts.weeks[start] || 0, start, last: days[days.length - 1] || null };
    o.bests = st.exercises.filter(e => !e.archived).map(e => {
      let b = null, top = 0;
      for (const s of L.setsOf(st, e.id)) {
        const v = e.goal === 'jump' ? s.height || 0 : s.emom || s.flow ? 0 : L.setLoad(e, s) * L.factor(s.reps);
        if (v > top) { top = v; b = s; }
      }
      return b && { name: e.name, v: e.goal === 'jump' ? L.nf(b.height) + ' cm' : L.kgx(e, b.weight) + ' × ' + b.reps, n: L.setsOf(st, e.id).length };
    }).filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 20).map(({ name, v }) => ({ name, v }));
    o.muscles = Koerper.share(st, today);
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
    const { menu, row, fold, $, esc, nf, head, openSheet, closeSheet, toast, rankImg, today, dlong, state, render } = c;
    let acc = null; try { acc = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    let board = 'week', busy = false, offline = false, timer = null, code = null, mode = 'new';
    const store = () => { try { acc ? localStorage.setItem(KEY, JSON.stringify(acc)) : localStorage.removeItem(KEY); } catch (e) {} };
    const out = () => { acc = null; store(); };

    async function api(op, body, open) {
      let r, j = null;
      try { r = await fetch('/api/' + op, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(open ? {} : { Authorization: 'Bearer ' + acc.token }) }, body: JSON.stringify(body || {}) }); j = await r.json(); }
      catch (e) { offline = true; throw new Error('Keine Verbindung. Dafür brauchst du Internet.'); }
      offline = false;
      if (!r.ok) { if (r.status === 401 && !open) { out(); render(); } throw Object.assign(new Error((j && j.error) || 'Das hat nicht geklappt.'), { status: r.status }); }
      return j;
    }
    const setMe = m => { if (!acc) return; acc.me = m; acc.at = Date.now(); store(); };
    const sharesWith = (x, f) => x.vis && typeof x.vis[f] === 'boolean' ? x.vis[f] : acc.me.vis[f] === true;
    const seen = f => acc.me && [...acc.me.friends, ...acc.me.outgoing].some(x => sharesWith(x, f));
    async function push(force) {
      if (!acc || !acc.me || !state().profile.weights.length) return;
      const all = summary(state(), today()), data = {};
      for (const [f] of FIELDS) if (seen(f) && all[f]) data[f] = all[f];
      const s = JSON.stringify(data); if (!force && s === acc.sent) return;
      await api('data', { data }); if (acc) { acc.sent = s; store(); }
    }
    async function refresh() {
      if (!acc) return;
      try { setMe(await api('me')); c.synced(); await push(); } catch (e) {}
      if (c.visible()) render(); else c.nav();
    }
    const changed = () => { if (!acc) return; clearTimeout(timer); timer = setTimeout(() => push().catch(() => {}), 4000); };
    document.addEventListener('visibilitychange', () => { if (!acc) return; if (document.hidden && cam) closeSheet(); if (document.hidden) push().catch(() => {}); else if (!acc.at || Date.now() - acc.at > 60000) refresh(); });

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
        ${m === 'new' ? '<p class="small mute" style="margin-top:12px">Am Server liegen dein Name, ein Prüfwert deines Passworts und nur die Werte und Bilder, die du für Freunde freigibst. Eine Sicherung deines Trainings kommt nur dazu, wenn du sie einschaltest. Unter 14 Jahren frag bitte deine Eltern.</p>' : ''}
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
        const auth = await derive(name, pw), r = await api({ new: 'register', in: 'login', reset: 'reset' }[mode], { name, auth, code: val('s-code'), all: true }, true);
        acc = { token: r.token, name: r.name, me: null }; store(); setMe(await api('me')); push(true).catch(() => {});
        render(); if (r.code) codeSheet(r.code); else { closeSheet(); if (!c.signedIn()) toast('Angemeldet'); }
      } catch (e) { b.textContent = t; showErr(e.message); }
      busy = false;
    }
    const codeSheet = x => { code = x; openSheet(head('Dein Notfallcode') + `<p>Schreib ihn auf oder mach einen Screenshot. Nur damit kommst du wieder in dein Konto, wenn du das Passwort vergisst.</p><p class="card" style="margin-top:12px;font:700 22px/1.4 var(--num);text-align:center;user-select:all">${esc(x)}</p><button class="btn" style="margin-top:12px" data-a="scopy">Code kopieren</button><button class="btn pri" style="margin-top:10px" data-a="close">Ich habe ihn gesichert</button>`); };

    const week = d => d && d.start === L.weekStart(today());
    const fresh = d => d && d.date >= L.addDays(today(), -1);
    // Vorwoche: Wer seit Sonntag nicht offen hatte, hat seine letzte Woche noch als „week“ stehen.
    const prev = d => week(d) ? d.prev : d.start === L.addDays(L.weekStart(today()), -7) ? d.week : 0;
    const BOARDS = { week: ['Woche', d => d.rank ? (week(d.rank) ? Math.min(d.rank.week, 1000) : 0) : null], prev: ['Vorwoche', d => d.rank ? prev(d.rank) : null], total: ['Gesamt', d => d.rank ? d.rank.total : null], streak: ['Serie', d => d.streak ? (fresh(d.streak) ? d.streak.n : 0) : null] };
    const unit = v => v === null ? 'verborgen' : v === undefined ? 'offen' : board === 'streak' ? v + (v === 1 ? ' Tag' : ' Tage') : nf(v);

    /* ---------- Gym- und Essensfotos ---------- */
    const KIND = { gym: { n: 'Gym-Foto', f: 'photo', l: 'Gym' }, food: { n: 'Essensfoto', f: 'food', l: 'Essen' } };
    const pics = new Map(), when = at => new Date(at).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const src = b => 'data:image/jpeg;base64,' + b, live = p => Date.now() - p.at < 7 * 864e5;
    const shotsOf = f => (f.photos || []).filter(live), inWeek = f => shotsOf(f).filter(p => p.date >= L.weekStart(today())).length;
    const feed = m => [{ id: m.id, name: 'Du', photos: m.photos, meals: m.meals }, ...m.friends].flatMap(f => [...shotsOf(f).map(p => ({ p, kind: 'gym' })), ...(f.meals || []).filter(live).map(p => ({ p, kind: 'food' }))].map(({ p, kind }) => ({ id: f.id, name: f.name, kind, date: p.date, at: p.at, k: [f.id, p.date, p.at, kind].join('|') }))).sort((a, b) => b.at - a.at);
    async function getPic(k) {
      if (!pics.has(k)) { const [id, date, , kind] = k.split('|'), r = await api('photoget', { id, date, kind }); pics.set(k, r.img); if (pics.size > 60) pics.delete(pics.keys().next().value); }
      return pics.get(k);
    }
    // Lädt nur Bilder, die zu sehen sind. Sie bleiben im Arbeitsspeicher und werden nicht am Gerät abgelegt.
    const loader = window.IntersectionObserver && new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; loader.unobserve(e.target); getPic(e.target.dataset.pic).then(b => { e.target.src = src(b); }, () => {}); }));
    /* Profilbild oder Anfangsbuchstabe. Die Farbe hängt an der Kennung und bleibt damit gleich. */
    const HUES = ['#2f6fde', '#b4437a', '#1f8a5b', '#a8611a', '#7a52cc', '#b23b3b', '#14808f', '#6b7a1c'], faces = new Map();
    const hue = id => HUES[[...String(id)].reduce((a, x) => (a * 31 + x.charCodeAt(0)) >>> 0, 7) % HUES.length];
    const avatar = (f, big) => `<span class="av${big ? ' big' : ''}" style="background:${hue(f.id)}" aria-hidden="true">${esc([...f.name][0].toUpperCase())}${f.face ? `<img data-face="${esc(f.id + '|' + f.face)}" alt="" hidden>` : ''}</span>`;
    function fillFaces() {
      document.querySelectorAll('img[data-face]:not([src])').forEach(i => {
        const k = i.dataset.face; if (!faces.has(k)) { const p = api('avatarget', { id: k.split('|')[0] }).then(r => r.img); faces.set(k, p); p.catch(() => faces.delete(k)); }
        faces.get(k).then(b => { i.src = src(b); i.hidden = false; }, () => {});
      });
    }
    const self = m => ({ id: m.id, name: m.name, face: m.face });
    const fillPics = () => { fillFaces(); fillShots(); };
    const fillShots = () => document.querySelectorAll('img[data-pic]:not([src])').forEach(i => pics.has(i.dataset.pic) ? i.src = src(pics.get(i.dataset.pic)) : loader && loader.observe(i));
    const thumb = (p, more) => `<button data-a="${more ? 'pperson' : 'pview'}" data-v="${esc(more ? p.id : p.k)}" aria-label="${more ? 'Alle Fotos' : KIND[p.kind].n + ', ' + esc(when(p.at))}"><img data-pic="${esc(p.k)}" alt="">${more ? `<b class="more">+${more}</b>` : `<span>${KIND[p.kind].l} · ${esc(new Date(p.at).toLocaleDateString('de-DE', { weekday: 'short' }))}</span>`}</button>`;
    /* Eine Karte pro Person mit den letzten 3 Fotos. Wer zuletzt geteilt hat, steht oben, die eigenen Fotos kommen zum Schluss. */
    let allCards = false;
    function photoCards(m) {
      const by = new Map(); feed(m).forEach(p => by.has(p.id) ? by.get(p.id).push(p) : by.set(p.id, [p]));
      const list = m.friends.filter(f => by.has(f.id)).sort((a, b) => by.get(b.id)[0].at - by.get(a.id)[0].at), quiet = m.friends.filter(f => !by.has(f.id));
      const show = allCards || list.length <= 5 ? list : list.slice(0, 4);
      const card = (f, name) => { const l = by.get(f.id), n = l.length; return `<section class="who"><button class="whoh" data-a="pperson" data-v="${esc(f.id)}">${avatar(f)}<span class="grow"><b>${esc(name)}</b><span class="small mute">Zuletzt ${esc(when(l[0].at))}</span></span><span class="small mute">${n} ${n === 1 ? 'Foto' : 'Fotos'} ›</span></button><div class="shots">${l.slice(0, 3).map((p, i) => thumb(p, i === 2 && n > 3 ? n - 2 : 0)).join('')}</div></section>`; };
      if (!by.size) return '<p class="small mute" style="margin-top:8px">Noch keine Fotos in den letzten 7 Tagen.</p>';
      return show.map(f => card(f, f.name)).join('') + (show.length < list.length ? `<button class="btn" style="margin-top:10px" data-a="pall">${list.length - show.length} weitere Freunde</button>` : '') + (by.has(m.id) ? card(self(m), 'Deine Fotos') : '') +
        (list.length && quiet.length ? `<p class="small mute" style="margin-top:10px">Diese Woche noch nichts von ${esc(quiet.slice(0, 5).map(f => f.name).join(', '))}${quiet.length > 5 ? ' und ' + (quiet.length - 5) + ' weiteren' : ''}.</p>` : '');
    }
    function personSheet(id) {
      const m = acc && acc.me; if (!m) return; const own = id === m.id, f = own ? self(m) : friend(id), l = f ? feed(m).filter(p => p.id === id) : [];
      if (!l.length) return closeSheet();
      const days = [...new Set(l.map(p => p.date))].sort().reverse();
      openSheet(head(own ? 'Deine Fotos' : f.name) + `<div class="center">${avatar(f, true)}</div>${days.map(d => `<h3 class="sec">${esc(d === today() ? 'Heute' : dlong(d))}</h3><div class="shots">${l.filter(p => p.date === d).map(p => thumb(p)).join('')}</div>`).join('')}<p class="small mute" style="margin-top:16px">Fotos verschwinden nach 7 Tagen.</p>${own ? '' : `<button class="btn" style="margin-top:12px" data-a="sfriend" data-v="${esc(id)}">Werte von ${esc(f.name)}</button>`}`);
      fillPics();
    }
    async function picSheet(k) {
      const p = acc && acc.me && feed(acc.me).find(x => x.k === k); if (!p) return;
      const own = p.id === acc.me.id;
      openSheet(head(own ? 'Dein ' + KIND[p.kind].n : p.name, ['pperson', p.id]) + `<img class="photo" id="ph-big" alt="${KIND[p.kind].n} von ${esc(p.name)}"><p class="small mute" style="margin-top:10px">${KIND[p.kind].n}, hochgeladen ${esc(when(p.at))}. Verschwindet am ${esc(new Date(p.at + 7 * 864e5).toLocaleDateString('de-DE', { weekday: 'long' }))}.</p>${err}${own ? `<button class="btn bad" style="margin-top:14px" data-a="pdel" data-v="${p.kind}|${esc(p.date)}">Foto löschen</button>${p.kind === 'gym' ? '<p class="small mute" style="margin-top:8px">Dann fallen auch die Punkte für das Foto weg.</p>' : ''}` : ''}`);
      try { const b = await getPic(k), i = $('#ph-big'); if (i) i.src = src(b); } catch (e) { showErr(e.message); }
    }
    let kind = 'gym', cam = null, shot = null, facing = 'environment', camRun = 0;
    const camOff = () => { camRun++; if (cam) cam.getTracks().forEach(t => t.stop()); cam = null; };
    $('#sheet').addEventListener('close', () => { camOff(); shot = null; });
    async function camSheet() {
      camOff(); shot = null; const run = camRun;
      openSheet(head(KIND[kind].n) + `<video id="ph-v" class="photo" autoplay playsinline muted></video>${err}<button class="btn pri" id="ph-snap" style="margin-top:14px" data-a="psnap" disabled>Aufnehmen</button><button class="btn" style="margin-top:10px" data-a="pflip">Kamera wechseln</button><p class="small mute" style="margin-top:12px">Achte darauf, dass keine fremden Leute gut erkennbar sind.</p>`);
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('none');
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
        if (run !== camRun || !$('#ph-v')) return s.getTracks().forEach(t => t.stop());
        cam = s; const v = $('#ph-v'); v.srcObject = s;
        // Frontkamera: Vorschau wie im Spiegel, sonst bewegt man sich scheinbar verkehrt. Das Foto selbst bleibt richtig herum.
        const fm = s.getVideoTracks()[0].getSettings().facingMode || (matchMedia('(pointer:coarse)').matches ? facing : 'user');
        v.classList.toggle('mirror', fm === 'user'); v.onloadeddata = () => { const b = $('#ph-snap'); if (b) b.disabled = false; }; v.play().catch(() => {});
      } catch (e) { if (run === camRun) showErr(e.name === 'NotAllowedError' ? 'Gymmie darf die Kamera nicht benutzen. Erlaub sie in den Einstellungen deines Handys oder Browsers.' : 'Die Kamera ist gerade nicht verfügbar.'); }
    }
    function snap() {
      const v = $('#ph-v'); if (!v || !v.videoWidth) return;
      // Neu gezeichnet: kleiner, ohne Standortdaten, mit Datum und Uhrzeit im Bild.
      const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight)), c2 = document.createElement('canvas'), x = c2.getContext('2d');
      c2.width = Math.round(v.videoWidth * k); c2.height = Math.round(v.videoHeight * k); x.drawImage(v, 0, 0, c2.width, c2.height);
      const t = new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }), fs = Math.round(c2.width / 22);
      x.font = '600 ' + fs + 'px sans-serif'; const w = x.measureText(t).width; x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, c2.height - fs * 1.9, w + fs * 1.4, fs * 1.9); x.fillStyle = '#fff'; x.fillText(t, fs * .7, c2.height - fs * .65);
      let q = .75, d = c2.toDataURL('image/jpeg', q); while (d.length > 240000 && q > .25) d = c2.toDataURL('image/jpeg', q -= .1);
      camOff(); shot = { date: today(), kind, img: d.split(',')[1] };
      const n = acc.me.friends.filter(f => typeof f.vis[KIND[kind].f] === 'boolean' ? f.vis[KIND[kind].f] : acc.me.vis[KIND[kind].f]).length;
      openSheet(head(KIND[kind].n) + `<img class="photo" src="${d}" alt="Dein Foto"><p class="small mute" style="margin-top:8px">So sehen es deine Freunde. Schrift ist richtig herum lesbar.</p><p style="margin-top:12px">${n ? (n === 1 ? '1 Freund sieht' : n + ' Freunde sehen') + ' das Foto 7 Tage lang.' : acc.me.friends.length ? 'Du hast Fotos für alle Freunde ausgeblendet, niemand sieht es.' : 'Du hast noch keine Freunde hinzugefügt. Wer später dazukommt, sieht das Foto, solange es online ist.'}</p>${err}<button class="btn pri" style="margin-top:12px" data-a="psend">Hochladen</button><button class="btn" style="margin-top:10px" data-a="sphoto" data-v="${kind}">Neu aufnehmen</button><p class="small mute" style="margin-top:12px">Nach 7 Tagen wird es am Server gelöscht, in den Sicherungen des Anbieters liegt es noch bis zu 7 Tage länger. Freunde können einen Screenshot machen.</p>`);
    }
    // Gym-Fotos zählen für Punkte und gehören zu einem Training. Essensfotos gehen jeden Tag und zählen nichts.
    const shareMenu = () => { const s = state(), t = today(), m = acc.me, on = l => (l || []).some(p => p.date === t && live(p)), did = L.trained(s, t) || s.sets.some(x => x.date === t && !x.old);
      openSheet(head('Foto teilen') + menu([row(did ? 'sphoto' : 'snotyet', 'gym', 'Gym-Foto', on(m.photos) ? 'online ✓' : did ? '' : 'nach dem Training'), row('sphoto', 'food', 'Essensfoto', on(m.meals) ? 'online ✓' : '')]) + '<p class="small mute" style="margin-top:12px">Pro Tag geht je ein Foto, ein neues ersetzt das alte. Für Essen gibt es keine Punkte.</p>'); };
    const photoBtn = () => { const r = state().days[today()]; return !acc ? '' : r && r.foto ? '<button class="btn" data-a="tab" data-v="freunde">Foto online ✓</button>' : '<button class="btn" data-a="sphoto" data-v="gym">Gym-Foto</button>'; };
    function vFreunde() {
      if (!acc) return `<div class="head"><h1>Freunde</h1></div><section class="hero"><h1 style="margin:0">Vergleich dich mit Freunden</h1><p class="why">Rangliste und Fotos mit deinen Freunden. Du bestimmst, wer was von dir sieht.</p><button class="btn pri" data-a="sform" data-v="new">Konto anlegen</button><button class="btn" style="margin-top:10px" data-a="sform" data-v="in">Anmelden</button></section><p class="small mute" style="margin-top:14px">Mit Konto kannst du auch dein Training sichern lassen. Das Konto ist freiwillig. Ohne Konto bleibt alles wie bisher nur auf diesem Gerät.</p>`;
      const m = acc.me; if (!m) return `<div class="head"><h1>Freunde</h1></div><p class="mute">Freunde werden geladen. Dafür brauchst du Internet.</p><button class="btn" style="margin-top:12px" data-a="sload">Neu laden</button>`;
      setTimeout(fillPics, 0);
      const all = [{ me: true, name: m.name, photos: m.photos, data: summary(state(), today()) }, ...m.friends];
      const sorted = k => all.map(f => ({ ...f, v: BOARDS[k][1](f.data) })).sort((a, b) => (b.v == null ? -1 : b.v) - (a.v == null ? -1 : a.v) || a.name.localeCompare(b.name, 'de'));
      const rows = sorted(board), last = sorted('prev'), own = L.weekScore(state(), today());
      return `<div class="head"><h1>Freunde</h1><button class="btn" style="width:auto" data-a="sacc">Konto</button></div>
        ${offline ? `<p class="small mute" style="margin-bottom:10px">Offline. Stand: ${esc(new Date(acc.at).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p>` : ''}
        ${got(m).map(p => `<div class="card" style="margin-bottom:10px"><p><b>${esc(friend(p.id).name)}</b> hat dir einen Trainingsplan geschickt.</p><div class="btns" style="margin-top:10px"><button class="btn" data-a="plno" data-v="${esc(p.id)}">Löschen</button><button class="btn" style="background:var(--acc);color:var(--onacc)" data-a="plsee" data-v="${esc(p.id)}">Ansehen</button></div></div>`).join('')}
        ${m.incoming.map(f => `<div class="card" style="margin-bottom:10px"><p><b>${esc(f.name)}</b> möchte mit dir befreundet sein.</p><div class="btns" style="margin-top:10px"><button class="btn" data-a="sdecline" data-v="${esc(f.id)}">Ablehnen</button><button class="btn" style="background:var(--acc);color:var(--onacc)" data-a="saccept" data-v="${esc(f.id)}">Annehmen</button></div><button class="txt" data-a="sblock" data-v="${esc(f.id)}">Blockieren</button></div>`).join('')}
        <div class="chips eq">${['week', 'total', 'streak'].map(k => `<button data-a="sboard" data-v="${k}" aria-pressed="${board === k}">${BOARDS[k][0]}</button>`).join('')}</div>
        <div class="list">${rows.map((f, i) => { const r = f.data.rank && L.rankOf(f.data.rank.total); return `<button class="item ${f.me ? 'mine' : ''}" data-a="${f.me ? 'sacc' : 'sfriend'}" data-v="${esc(f.id || '')}"><span class="pos">${f.v == null ? '–' : rows.findIndex(x => x.v === f.v) + 1}</span>${r ? `<img src="${rankImg(r.i)}" alt="${r.name}">` : ''}<span class="grow"><b>${esc(f.name)}</b><span class="small mute">${esc([f.me ? 'Du' : '', board === 'week' && inWeek(f) ? inWeek(f) + (inWeek(f) === 1 ? ' Foto' : ' Fotos') : ''].filter(Boolean).join(' · '))}</span></span><span class="val ${f.v == null ? 'mute' : ''}">${unit(f.v)}</span></button>`; }).join('')}</div>
        <div class="row" style="justify-content:space-between;margin-top:22px"><h2 style="margin:0">Fotos</h2><button class="btn" style="width:auto" data-a="sshots">Foto teilen</button></div>
        ${photoCards(m)}
        <div style="margin-top:18px">${fold('s-week', 'Deine Punkte diese Woche', nf(own.total), c.weekCard() + '<p class="small mute" style="margin-top:12px">Höchstens 1.000 pro Woche. Jeden Montag starten alle bei 0.</p>')}
        ${last[0].v > 0 && m.friends.length ? fold('s-last', 'Letzte Woche', (last[1] && last[1].v === last[0].v ? 'Gleichstand' : last[0].name + ' vorne'), last.map((f, i) => `<div class="setrow"><span>${f.v == null ? '–' : last.findIndex(x => x.v === f.v) + 1}. ${esc(f.name)}</span><b>${f.v === null ? 'verborgen' : f.v === undefined ? 'offen' : nf(f.v)}</b></div>`).join('')) : ''}
        ${m.outgoing.length ? fold('s-out', 'Offene Anfragen', String(m.outgoing.length), m.outgoing.map(f => `<div class="setrow"><span>${esc(f.name)}</span><button class="txt" data-a="sdecline" data-v="${esc(f.id)}">Zurückziehen</button></div>`).join('')) : ''}</div>
        <button class="btn ${m.friends.length ? '' : 'pri'}" style="margin-top:12px" data-a="sadd">Freund hinzufügen</button>`;
    }
    /* Neue Freunde: Alles ist vorausgewählt. Wer unter „Was Freunde sehen“ selbst etwas geändert hat, bekommt die eigene Auswahl vorgeschlagen. */
    const OLD = ['rank', 'streak', 'photo', 'food'];
    const picks = () => { const v = acc.me.vis, old = FIELDS.every(([k]) => !!v[k] === OLD.includes(k)); return `<div class="row" style="justify-content:space-between;margin-top:20px"><h3>Das wird geteilt</h3><button type="button" class="txt" style="width:auto;margin:0" data-a="snone">Alles abwählen</button></div><p class="small mute">Wähl ab, was die Person nicht sehen soll. Du kannst es später ändern.</p>${FIELDS.map(([k, n, d]) => `<label class="check"><input type="checkbox" data-pick="${k}" ${old || v[k] ? 'checked' : ''}><span><b>${n}</b><br><span class="small mute">${d}</span></span></label>`).join('')}`; };
    const picked = () => Object.fromEntries([...document.querySelectorAll('[data-pick]')].map(i => [i.dataset.pick, i.checked]));
    const acceptSheet = id => { const f = acc.me.incoming.find(x => x.id === id); if (f) openSheet(head(f.name + ' annehmen') + picks() + err + `<button class="btn pri" style="margin-top:14px" data-a="saccept2" data-v="${esc(id)}">Annehmen</button>`); };
    const addSheet = () => openSheet(head('Freund hinzufügen') + `<form id="s-form2">${field('s-friend', 'Name in Gymmie', 'text', 'off')}${picks()}${err}<button class="btn pri" style="margin-top:14px" type="submit">Anfrage schicken</button></form><p class="small mute" style="margin-top:10px">Ihr seht euch erst, wenn die Anfrage angenommen ist.</p><h3 style="margin-top:22px">Noch nicht dabei?</h3><p class="mute" style="margin-top:4px">Schick die Adresse von Gymmie und deinen Namen <b>${esc(acc.name)}</b>.</p><button class="btn" style="margin-top:10px" data-a="sinvite">Einladung teilen</button>`);

    const line = (k, d) => {
      if (!d) return null;
      if (k === 'rank') return L.rankOf(d.total).name + ', ' + nf(d.total) + ' Punkte, diese Woche ' + nf(week(d) ? Math.min(d.week, 1000) : 0);
      if (k === 'streak') return fresh(d) ? d.n + (d.n === 1 ? ' Tag' : ' Tage') : 'Zuletzt ' + d.n + ' am ' + dlong(d.date);
      if (k === 'training') return (week(d) ? d.n : 0) + ' diese Woche' + (d.last ? ', zuletzt ' + dlong(d.last) : '');
      if (k === 'muscles') { const m = Koerper.fromShare(d), top = Object.keys(m).sort((a, b) => m[b].s - m[a].s)[0]; return top ? 'Am stärksten: ' + L.MUSCLES[top] + ', ' + L.RANKS[m[top].i].name : 'Noch keine Daten'; }
      if (k === 'sleep') return nf(Math.round(d.avg * 10) / 10) + ' h im Schnitt';
      if (k === 'protein') return nf(Math.round(d.avg)) + ' g im Schnitt';
      return nf(d.kg) + ' kg';
    };
    const friend = id => acc && acc.me && acc.me.friends.find(f => f.id === id);
    /* ---------- Trainingsplan schicken und übernehmen ---------- */
    const got = m => (m.plans || []).filter(p => friend(p.id));
    const hasPlan = () => !!state().plan && state().plan.some(d => !L.isRest(d));
    let inbox = null;
    const planTo = () => { const l = acc.me ? acc.me.friends : []; if (l.length === 1) return planAsk(l[0].id); openSheet(head('An wen?') + menu(l.map(f => row('plask', f.id, f.name)))); };
    function planAsk(id) {
      const f = friend(id); if (!f) return; const p = L.packPlan(state()), n = p.days.filter(d => !L.isRest(d)).length;
      openSheet(head('Plan schicken') + `<p>${esc(f.name)} bekommt deinen Wochenplan mit ${n} ${n === 1 ? 'Trainingstag' : 'Trainingstagen'} und ${p.ex.length} ${p.ex.length === 1 ? 'Übung' : 'Übungen'}.</p><p class="small mute" style="margin-top:8px">Gewichte, Wiederholungen, Sätze und Notizen werden nicht mitgeschickt.</p>${err}<button class="btn pri" style="margin-top:16px" data-a="plsend" data-v="${esc(id)}">Schicken</button>`);
    }
    const planSee = id => withBusy(async () => {
      const f = friend(id), p = L.readPlan((await api('planget', { id })).plan); if (!f) return; if (!p) throw new Error('Mit diesem Plan stimmt etwas nicht.');
      inbox = { id, name: f.name, p, on: p.days.map((d, i) => i).filter(i => !L.isRest(p.days[i])) }; inbox.all = inbox.on.length; planDraw();
    });
    function planDraw() {
      const { p, name } = inbox, by = Object.fromEntries(p.ex.map(e => [e.id, e])), old = i => { const d = state().plan && state().plan[i]; return d && !L.isRest(d) ? c.dayName(d) : ''; };
      openSheet(head('Plan von ' + name) + `<p class="mute small">Alles ist ausgewählt. Wähl Tage ab, die du nicht willst.</p>${p.days.map((d, i) => L.isRest(d) ? '' : `<label class="check pday"><input type="checkbox" data-pday="${i}" ${inbox.on.includes(i) ? 'checked' : ''}><span class="grow"><b>${L.DAYS[i]}: ${esc(c.dayName(d))}</b><br><span class="small mute">${esc(d.items.map(x => by[x].name).join(', ') || 'Nur ' + c.dayName(d))}</span>${old(i) ? `<br><span class="small warnt">Ersetzt ${esc(old(i))}</span>` : ''}</span></label>`).join('')}
        <p class="small mute" style="margin-top:14px">Gewichte und Wiederholungen trägst du selbst ein. Deine bisherigen Sätze bleiben.</p>${err}<button class="btn pri" style="margin-top:14px" data-a="pltake"></button>`); planBtn();
    }
    // Beim ganzen Plan werden auch Ruhetage übernommen, sonst bliebe Altes dazwischen stehen.
    const planDays = () => inbox.on.length === inbox.all ? [0, 1, 2, 3, 4, 5, 6] : inbox.on;
    const planBtn = () => { const b = $('[data-a=pltake]'), n = inbox.on.length; if (b) { b.textContent = n === inbox.all ? 'Ganzen Plan übernehmen' : n === 1 ? '1 Tag übernehmen' : n + ' Tage übernehmen'; b.disabled = !n; } };
    function planTake(sure) {
      const days = planDays(), lost = days.filter(i => { const d = state().plan && state().plan[i]; return d && !L.isRest(d); });
      if (lost.length && sure !== 'ja') return openSheet(head('Plan ersetzen?') + `<p>Das ersetzt in deinem Plan: ${esc(lost.map(i => L.DAYS[i]).join(', '))}. Deine Übungen und Sätze bleiben erhalten.</p><div class="btns" style="margin-top:16px"><button class="btn" data-a="plback">Zurück</button><button class="btn pri" style="margin:0" data-a="pltake" data-v="ja">Ersetzen</button></div>`);
      const { id, p } = inbox; c.takePlan(p, days); inbox = null; api('plandel', { id }).then(m => { setMe(m); render(); }, () => {});
    }
    document.addEventListener('change', e => { const i = e.target.dataset && e.target.dataset.pday; if (i == null || !inbox) return; inbox.on = inbox.on.filter(x => x !== +i); if (e.target.checked) inbox.on.push(+i); inbox.on.sort(); planBtn(); });

    function friendSheet(id) {
      const f = friend(id); if (!f) return closeSheet();
      const vis = acc.me.vis, shown = FIELDS.filter(([k]) => f.data[k]);
      const np = feed(acc.me).filter(p => p.id === id).length;
      openSheet(head(f.name) + `<div class="center">${avatar(f, true)}</div>${np || f.data.muscles ? menu([np && row('pperson', id, 'Fotos', np), f.data.muscles && row('kfriend', id, 'Körper vergleichen')]) + '<div class="gap"></div>' : ''}<div class="card stack">${shown.length ? shown.map(([k, n]) => k === 'bests' ? `<div><span class="small mute">${n}</span>${f.data.bests.map(b => `<div class="setrow"><span>${esc(b.name)}</span><b>${esc(b.v)}</b></div>`).join('')}</div>` : `<div><span class="small mute">${n}</span><br><b>${esc(line(k, f.data[k]))}</b></div>`).join('') : '<p class="mute">Hier ist gerade nichts für dich freigegeben.</p>'}</div>
        <div style="margin-top:14px">${fold('s-vis', 'Was ' + f.name + ' von dir sieht', '', FIELDS.map(([k, n]) => { const o = typeof f.vis[k] === 'boolean' ? f.vis[k] : null; return `<label class="setrow"><span>${n}</span><select class="mini" data-sfv="${esc(id)}|${k}">${[[null, 'Wie bei allen (' + (vis[k] ? 'ja' : 'nein') + ')'], [true, 'Ja'], [false, 'Nein']].map(([v, t]) => `<option value="${v}" ${o === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`; }).join(''))}</div>
        ${hasPlan() ? `<button class="btn" style="margin-top:14px" data-a="plask" data-v="${esc(id)}">Trainingsplan schicken</button>` : ''}
        <div class="btns" style="margin-top:14px"><button class="btn bad" data-a="sremove" data-v="${esc(id)}">Entfernen</button><button class="btn bad" data-a="sblock" data-v="${esc(id)}">Blockieren</button></div>`);
      fillFaces();
    }
    function accSheet() {
      const m = acc.me; if (!m) return;
      openSheet(head(m.name) + `<div class="center">${avatar(self(m), true)}</div>` + menu([row('sface', '', 'Profilbild', m.face ? 'Ändern' : 'Hinzufügen'), row('sshare', '', 'Was Freunde sehen', FIELDS.filter(([k]) => m.vis[k]).length + ' von ' + FIELDS.length), row('bk', '', 'Training sichern', c.backupState()), m.blocked.length && row('sblocked', '', 'Blockiert', m.blocked.length), row('spw', '', 'Passwort ändern')]) + '<div class="gap"></div>' + menu([row('sout', '', 'Abmelden'), row('sdel', '', 'Konto löschen', '', true)]));
      fillFaces();
    }

    /* ---------- Profilbild ---------- */
    let pic = null;
    function faceSheet(msg) {
      const m = acc.me; pic = null;
      openSheet(head('Profilbild', ['sacc']) + `<div class="center">${avatar(self(m), true)}</div>${err}<label class="btn pri file" tabindex="-1">Bild auswählen<input type="file" id="fc-in" accept="image/*"></label>${m.face ? '<button class="btn bad" style="margin-top:10px" data-a="sfacedel">Profilbild löschen</button>' : ''}<p class="small mute" style="margin-top:12px">Freiwillig. Nur Freunde, die du angenommen hast, sehen es. Es bleibt, bis du es löschst.</p>`);
      fillFaces(); if (msg) showErr(msg);
    }
    function faceLoad(file) {
      if (!file) return; const url = URL.createObjectURL(file), i = new Image();
      i.onerror = () => { URL.revokeObjectURL(url); faceSheet('Dieses Bild lässt sich nicht öffnen. Nimm ein anderes.'); };
      i.onload = () => {
        if (!i.naturalWidth || !$('#fc-in')) return URL.revokeObjectURL(url);
        pic = { i, z: 100, p: i.naturalHeight > i.naturalWidth ? 35 : 50 };
        openSheet(head('Profilbild', ['sface']) + `<div class="center"><canvas id="fc-c" width="240" height="240" class="av big" role="img" aria-label="Vorschau"></canvas></div><label class="f"><span>Größe</span><input type="range" id="fc-z" min="100" max="300" value="100"></label><label class="f"><span>Ausschnitt verschieben</span><input type="range" id="fc-p" min="0" max="100" value="${pic.p}"></label>${err}<button class="btn pri" style="margin-top:14px" data-a="sfacesave">Speichern</button>`);
        faceDraw();
      };
      i.src = url;
    }
    // Neu gezeichnet: klein, quadratisch und ohne Standortdaten.
    function faceDraw() {
      const c2 = $('#fc-c'); if (!c2 || !pic) return; const { i, z, p } = pic, w = i.naturalWidth, h = i.naturalHeight, s = Math.min(w, h) / (z / 100), tall = h >= w, x = c2.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, 240, 240); x.drawImage(i, (w - s) * (tall ? .5 : p / 100), (h - s) * (tall ? p / 100 : .5), s, s, 0, 0, 240, 240);
    }
    const faceSave = () => withBusy(async () => {
      const c2 = $('#fc-c'); if (!c2) return; let q = .85, d = c2.toDataURL('image/jpeg', q); while (d.length > 38000 && q > .3) d = c2.toDataURL('image/jpeg', q -= .1);
      setMe(await api('avatar', { img: d.split(',')[1] })); pic = null; render(); accSheet(); toast('Profilbild gespeichert');
    });
    // Ausnahmen für einzelne Freunde offen dazuschreiben, damit der Haken nichts Falsches verspricht.
    const except = k => { const on = !!acc.me.vis[k], l = acc.me.friends.filter(f => sharesWith(f, k) !== on).map(f => esc(f.name)); return l.length ? `<br><b>${on ? 'Nicht für ' : 'Trotzdem für '}${l.join(', ')}</b>` : ''; };
    const shareSheet = () => { const m = acc.me; openSheet(head('Was Freunde sehen', ['sacc']) + FIELDS.map(([k, n, d]) => `<label class="check"><input type="checkbox" data-svis="${k}" ${m.vis[k] ? 'checked' : ''}><span><b>${n}</b><br><span class="small mute">${d}${except(k)}</span></span></label>`).join('') + (FIELDS.every(([k]) => m.vis[k]) ? '' : '<button class="btn" style="margin-top:14px" data-a="sall">Alles zeigen</button>') + '<p class="small mute" style="margin-top:14px">Dein Name ist immer sichtbar. Für einzelne Freunde kannst du es ändern, wenn du sie in der Rangliste antippst.</p>'); };
    const blockedSheet = () => { const l = acc.me.blocked; if (!l.length) return accSheet(); openSheet(head('Blockiert', ['sacc']) + l.map(f => `<div class="setrow"><span>${esc(f.name)}</span><button class="txt" data-a="sunblock" data-v="${esc(f.id)}">Aufheben</button></div>`).join('')); };
    // Jede Änderung liefert den neuen Stand zurück, danach werden fehlende Werte nachgeschickt.
    async function act(op, body, done) {
      if (busy) return; busy = true;
      try { setMe(await api(op, body)); render(); if (done) done(); push().catch(() => {}); } catch (e) { showErr(e.message); if (op === 'vis' && acc) shareSheet(), toast(e.message); }
      busy = false;
    }
    /* Haken bei der Freigabe: Wer mehrere schnell hintereinander antippt, verliert keinen. Was während des Speicherns dazukommt, geht danach hinaus. */
    const waiting = new Map(); let saving = false;
    async function saveVis(id, k, v) {
      waiting.set(id, { ...waiting.get(id), [k]: v }); if (saving) return; saving = true;
      try {
        while (waiting.size && acc && acc.me) {
          const [to, change] = waiting.entries().next().value, f = to && friend(to); waiting.delete(to); if (to && !f) continue;
          const vis = { ...(f ? f.vis : acc.me.vis), ...change }; for (const x in vis) if (vis[x] === null) delete vis[x];
          setMe(await api(f ? 'friendvis' : 'vis', f ? { id: to, vis } : { vis }));
        }
        render(); push().catch(() => {});
      } catch (e) { waiting.clear(); toast(e.message); if (acc && acc.me && $('#sheet').open) { if ($('[data-svis]')) shareSheet(); else if (id && $('[data-sfv]')) friendSheet(id); } }
      waiting.clear(); saving = false;
    }
    const pwForm = (title, id, fields, btn, note) => openSheet(head(title) + `<form id="${id}">${note ? `<p>${note}</p>` : ''}${fields}${err}<button class="btn ${id === 's-del' ? 'bad' : 'pri'}" style="margin-top:14px" type="submit">${btn}</button></form>`);
    async function withBusy(fn) { if (busy) return; busy = true; try { await fn(); } catch (e) { showErr(e.message); } busy = false; }

    document.addEventListener('submit', e => {
      const id = e.target.id; if (!/^s-/.test(id)) return; e.preventDefault();
      if (id === 's-form') submit();
      if (id === 's-form2') { const n = val('s-friend').trim(); if (!n) return showErr('Trag den Namen ein.'); act('ask', { name: n, vis: picked() }, () => { closeSheet(); toast(acc.me.friends.some(f => f.name.toLowerCase() === n.toLowerCase()) ? 'Ihr seid jetzt befreundet' : 'Anfrage geschickt'); }); }
      if (id === 's-pwf') withBusy(async () => { const n = val('s-pw'); if (n.length < MIN) throw new Error('Das neue Passwort braucht mindestens ' + MIN + ' Zeichen.'); if (n.toLowerCase().includes(acc.name.toLowerCase())) throw new Error('Das Passwort darf deinen Namen nicht enthalten.'); const r = await api('password', { old: await derive(acc.name, val('s-old')), auth: await derive(acc.name, n) }); codeSheet(r.code); toast('Passwort geändert. Der alte Notfallcode gilt nicht mehr.'); });
      if (id === 's-del') withBusy(async () => { await api('delete', { auth: await derive(acc.name, val('s-pw')) }); out(); closeSheet(); render(); toast('Konto gelöscht. Dein Training am Handy bleibt.'); });
    });
    document.addEventListener('change', e => { const f = e.target.dataset && e.target.dataset.sfv; if (f && acc && acc.me) A.sfv(f + '|' + e.target.value); const k = e.target.dataset && e.target.dataset.svis; if (k && acc && acc.me) saveVis('', k, e.target.checked); });

    document.addEventListener('change', e => { if (e.target.id === 'fc-in') faceLoad(e.target.files[0]); });
    document.addEventListener('input', e => { if (!pic) return; if (e.target.id === 'fc-z') pic.z = +e.target.value; else if (e.target.id === 'fc-p') pic.p = +e.target.value; else return; faceDraw(); });

    const A = {
      plto: planTo, plask: planAsk, plsee: planSee, plback: () => planDraw(), pltake: planTake, plno: v => act('plandel', { id: v }, () => toast('Plan gelöscht')),
      plsend: v => withBusy(async () => { await api('plansend', { id: v, plan: L.packPlan(state()) }); closeSheet(); toast('Plan geschickt'); }),
      pperson: personSheet, pall: () => { allCards = true; render(); }, sface: () => faceSheet(), sfacesave: faceSave, sfacedel: () => withBusy(async () => { setMe(await api('avatar', { img: null })); render(); accSheet(); }),
      sphoto: v => { kind = v === 'food' ? 'food' : 'gym'; camSheet(); }, sshots: shareMenu, snotyet: () => toast('Das Gym-Foto geht, sobald du heute trainiert hast.'), pflip: () => { facing = facing === 'user' ? 'environment' : 'user'; camSheet(); }, psnap: snap, pview: picSheet,
      psend: () => withBusy(async () => { const s = shot; if (!s) return; const b = $('#sheet [data-a=psend]'); b.textContent = 'Lädt hoch …'; try { setMe(await api('photo', s)); } catch (e) { b.textContent = 'Hochladen'; throw e; } closeSheet(); if (s.kind === 'gym') c.photo(s.date, true); else render(); toast('Foto ist online'); }),
      pdel: v => withBusy(async () => { const [k, date] = v.split('|'); setMe(await api('photodel', { date, kind: k })); closeSheet(); if (k === 'gym') c.photo(date, false); else render(); toast('Foto gelöscht'); }),
      sform: formSheet, sload: refresh, sboard: v => { board = v; render(); }, sadd: addSheet, sacc: accSheet, sfriend: friendSheet,
      scopy: () => navigator.clipboard.writeText(code).then(() => toast('Code kopiert'), () => toast('Kopieren ging nicht. Schreib ihn bitte ab.')),
      sinvite: async () => { const text = 'Trainier mit mir in Gymmie: ' + location.origin + '/ Mein Name dort ist ' + acc.name + '.'; if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } } navigator.clipboard.writeText(text).then(() => toast('Einladung kopiert'), () => toast('Teilen ging nicht')); },
      saccept: acceptSheet, saccept2: v => act('accept', { id: v, vis: picked() }, () => { closeSheet(); toast('Ihr seid jetzt befreundet'); }),
      snone: () => { const l = [...document.querySelectorAll('[data-pick]')], on = l.some(i => i.checked); l.forEach(i => { i.checked = !on; }); $('[data-a=snone]').textContent = on ? 'Alles auswählen' : 'Alles abwählen'; },
      sall: () => act('vis', { vis: Object.fromEntries(FIELDS.map(([k]) => [k, true])) }, shareSheet), sdecline: v => act('remove', { id: v }), sunblock: v => act('remove', { id: v }, blockedSheet), sshare: shareSheet, sblocked: blockedSheet,
      sremove: v => { const f = friend(v); if (f) openSheet(head(f.name + ' entfernen?') + `<p>Ihr seht euch dann nicht mehr in der Rangliste.</p>${err}<div class="btns" style="margin-top:16px"><button class="btn" data-a="close">Abbrechen</button><button class="btn bad" data-a="sremove2" data-v="${esc(v)}">Entfernen</button></div>`); },
      sremove2: v => act('remove', { id: v }, () => { closeSheet(); toast('Entfernt'); }),
      sblock: v => openSheet(head('Blockieren?') + `<p>Die Person sieht nichts mehr von dir und kann dir keine sichtbaren Anfragen schicken. Sie wird nicht benachrichtigt.</p>${err}<div class="btns" style="margin-top:16px"><button class="btn" data-a="close">Abbrechen</button><button class="btn bad" data-a="sblock2" data-v="${esc(v)}">Blockieren</button></div>`),
      sblock2: v => act('block', { id: v }, () => { closeSheet(); toast('Blockiert'); }),
      sfv: v => { const [id, k, x] = v.split('|'); if (friend(id)) saveVis(id, k, x === 'null' ? null : x === 'true'); },
      spw: () => pwForm('Passwort ändern', 's-pwf', field('s-old', 'Bisheriges Passwort', 'password', 'current-password') + field('s-pw', 'Neues Passwort, mindestens ' + MIN + ' Zeichen', 'password', 'new-password'), 'Passwort ändern'),
      sdel: () => pwForm('Konto löschen?', 's-del', field('s-pw', 'Passwort zur Bestätigung', 'password', 'current-password'), 'Konto endgültig löschen', 'Name, Freunde, Fotos, alle freigegebenen Werte und die Sicherung deines Trainings werden am Server gelöscht. Das geht nicht rückgängig. Dein Training auf diesem Gerät bleibt.'),
      sout: async () => { await c.leaving(); try { await api('logout'); } catch (e) {} out(); closeSheet(); render(); toast('Abgemeldet'); }
    };
    if (acc && !acc.token) out();
    setTimeout(refresh, 300);
    return { friends: () => acc && acc.me ? acc.me.friends : [], shares: k => !!(acc && acc.me && seen(k)), view: vFreunde, photoBtn, actions: A, changed, refresh, forget: () => { if (acc) api('logout').catch(() => {}); acc = null; }, news: () => acc && acc.me ? acc.me.incoming.length + got(acc.me).length : 0, api, canSend: () => !!(acc && acc.me && acc.me.friends.length && hasPlan()), on: () => !!acc, me: () => acc && acc.me, setMe };
  }
  window.Social = { create, summary, derive, FIELDS };
})();
