(function () {
  'use strict';
  const { GOALS, MUSCLES, RANKS } = L, { LIB, RULES, SOURCES, EV } = D;
  const KEY = 'gymmie.v1', UNDO = 'gymmie.v1.undo';
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => L.dstr(new Date());
  const nf = L.nf;
  const parse = v => { const t = String(v).trim().replace('−', '-').replace(',', '.'); return /^[-+]?\d+(\.\d*)?$|^[-+]?\.\d+$/.test(t) ? Number(t) : NaN; };
  const dshort = s => L.pdate(s).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const dlong = s => s === today() ? 'Heute' : s === L.addDays(today(), -1) ? 'Gestern' : L.pdate(s).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: s.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' });
  const rankImg = i => 'rang-' + (i + 1) + '-' + RANKS[i].name.toLowerCase() + '.png';
  const Q = ['Müde', 'Mittel', 'Explosiv'];

  /* ---------- Speicher ---------- */
  let st, broken = false;
  const load = () => {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { broken = true; }
    if (!raw) return L.blank();
    try { return L.clean(JSON.parse(raw)).state; }
    catch (e) { try { localStorage.setItem(KEY + '.defekt', raw); } catch (_) {} setTimeout(() => toast('Gespeicherte Daten waren nicht lesbar. Spiel eine Sicherung ein.'), 300); return L.blank(); }
  };
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(st)); return true; }
    catch (e) { toast('Speichern nicht möglich. Sichere deine Daten unter Profil.'); return false; }
  };
  st = load();
  window.addEventListener('storage', e => { if (e.key === KEY) { st = load(); render(); } });

  /* ---------- Zustand der Oberfläche ---------- */
  const ui = { tab: 'heute', sel: null, form: null, prog: null, metric: null, range: 90, day: today() };
  const ex = id => st.exercises.find(e => e.id === id);
  const ready = () => st.profile.weights.length > 0;

  const toastEl = $('#toast'); let toastT;
  function toast(text, label, fn) {
    toastEl.textContent = '';
    const s = document.createElement('span'); s.textContent = text; toastEl.append(s);
    if (label) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { toastEl.hidden = true; fn(); }; toastEl.append(b); }
    toastEl.hidden = false; if (toastEl.showPopover) { toastEl.popover = 'manual'; if (toastEl.matches(':popover-open')) toastEl.hidePopover(); toastEl.showPopover(); } clearTimeout(toastT); toastT = setTimeout(() => toastEl.hidden = true, label ? 9000 : 3800);
  }
  const sheet = $('#sheet');
  const openSheet = html => { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; };
  const closeSheet = () => { if (sheet.open) sheet.close(); };
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
  const head = t => `<div class="head"><h2 style="margin:0">${esc(t)}</h2><button class="x" data-a="close" aria-label="Schließen">×</button></div>`;

  /* ---------- Pausen-Timer ---------- */
  let timer = null, lock = null, audio = null;
  const startTimer = sec => { timer = { end: Date.now() + sec * 1000, rang: false }; tick(); try { navigator.wakeLock && navigator.wakeLock.request('screen').then(l => { if (timer) { if (lock) lock.release(); lock = l; } else l.release(); }).catch(() => {}); } catch (e) {} };
  const stopTimer = () => { timer = null; $('#timer').hidden = true; if (lock) { lock.release().catch(() => {}); lock = null; } };
  const beep = () => {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    if (!st.settings.sound || !audio) return;
    [0, .25].forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.value = .15; o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .15); });
  };
  function tick() {
    const el = $('#timer'); if (!timer) return;
    const left = Math.ceil((timer.end - Date.now()) / 1000);
    if (left <= 0 && !timer.rang) { timer.rang = true; if (left > -5) beep(); }
    if (left < -90) return stopTimer();
    if (el.hidden || !el.firstChild) { el.innerHTML = '<b></b><button data-a="t+">+30 s</button><button data-a="tx">Beenden</button>'; el.hidden = false; }
    el.firstChild.textContent = left > 0 ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : 'Weiter geht’s';
  }
  setInterval(tick, 250);
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; tick(); if (ui.day !== today()) { ui.day = today(); ui.form = null; render(); } });

  /* ---------- Bausteine ---------- */
  const goalBadge = g => `<span class="badge">${GOALS[g].name}</span>`;
  const setText = (e, s) => (e.goal === 'jump' && !s.weight ? '' : L.kgx(e, s.weight) + ' × ') + s.reps + (e.goal === 'jump' && !s.weight ? (s.reps === 1 ? ' Wiederholung' : ' Wiederholungen') : '');
  const setSub = s => [s.warm ? 'Aufwärmen' : '', s.rir != null ? 'Reserve ' + (s.rir >= 5 ? '5+' : s.rir) : '', s.height ? nf(s.height) + ' cm' : '', s.q != null ? Q[s.q] : ''].filter(Boolean).join(', ');
  const setRow = (e, s) => `<button class="setrow" data-a="editset" data-v="${esc(s.id)}"><b>${setText(e, s)}</b><span class="mute small">${setSub(s)}</span></button>`;
  const planText = p => p.needStart ? 'Start' : (p.goal === 'jump' && !p.ext ? p.sets + ' × ' + p.reps : p.extText + ' × ' + p.reps);
  const numField = (id, label, val, step, opt = '') => `<div><label class="lab" for="${id}">${label}</label><div class="step"><button data-a="step" data-v="${id}" data-d="-${step}" aria-label="${label} weniger">−</button><input id="${id}" inputmode="${step % 1 ? 'decimal' : 'numeric'}" autocomplete="off" value="${esc(val)}" ${opt}><button data-a="step" data-v="${id}" data-d="${step}" aria-label="${label} mehr">+</button></div></div>`;

  /* ---------- Heute ---------- */
  function vHeute() {
    const t = today(), q = L.queue(st, t);
    q.forEach(x => { if (!x.plan.needStart) x.plan.extText = L.kgx(x.ex, x.plan.ext); });
    const pts = L.points(st), r = L.rankOf(pts.total);
    let cur = ui.sel && q.find(x => x.ex.id === ui.sel);
    if (!cur) cur = q.find(x => x.state === 'active' || x.state === 'due');
    const rank = `<button class="rank" data-a="ranks"><img src="${rankImg(r.i)}" alt=""><span class="grow" style="flex:1"><b>${r.name}</b><span class="bar"><i style="width:${Math.max(2, r.frac * 100)}%"></i></span><span class="small mute">${r.next ? nf(pts.total) + ' Punkte, noch ' + nf(r.next.at - pts.total) + ' bis ' + r.next.name : nf(pts.total) + ' Punkte, höchster Rang'}</span></span></button>`;
    if (!q.length) return rank + `<div class="card stack"><h1>Leg deine erste Übung an</h1><p class="mute">Wähl etwas aus der Liste oder erstell deine eigene Übung.</p><button class="btn pri" data-a="lib">Übung auswählen</button></div>`;
    const games = st.games.filter(g => g.date === t);
    const vb = st.profile.volleyball ? `<button class="btn" style="margin-top:10px" data-a="game">${games.length ? 'Volleyball heute eingetragen ✓' : 'Volleyball heute gespielt'}</button>` : '';
    const rest = q.filter(x => x !== cur);
    return rank + (cur ? hero(cur, t) : `<div class="hero"><h1>Heute ist Pause</h1><p class="why">Deine Muskeln erholen sich oder das Wochenziel ist erreicht. Du kannst unten trotzdem jede Übung antippen.</p></div>`) + vb +
      (rest.length ? `<h2>${cur ? 'Danach' : 'Deine Übungen'}</h2>` + rest.map(x => `<button class="item" data-a="pick" data-v="${esc(x.ex.id)}"><span class="grow"><b>${esc(x.ex.name)}</b><span class="small mute">${esc(x.text)}</span></span><span class="val">${x.state === 'today' ? '✓' : planText(x.plan)}</span></button>`).join('') : '') +
      backupHint();
  }
  const backupHint = () => {
    const days = new Set(st.sets.map(s => s.date)).size, l = st.settings.lastExport;
    return days >= 5 && (!l || L.diffDays(l, today()) > 30) ? `<div class="card" style="margin-top:20px"><p>Deine Daten liegen nur auf diesem Gerät. Mach eine Sicherung.</p><button class="btn" style="margin-top:10px" data-a="export">Sicherung speichern</button></div>` : '';
  };
  function hero(x, t) {
    const e = x.ex, p = x.plan, jump = e.goal === 'jump', bw = L.share(e) > 0;
    if (!ui.form || ui.form.id !== e.id || ui.form.n !== p.doneSets) {
      const w = p.needStart ? 0 : p.ext, l = L.setsOf(st, e.id).filter(s => s.date === t).pop();
      ui.form = { id: e.id, n: p.doneSets, help: w < 0, w: nf(Math.abs(w)), r: String(p.reps), rir: p.rir == null ? null : p.rir, q: l && l.q != null ? l.q : 2, h: '', warm: false };
    }
    const f = ui.form, c = L.cfg(st, e), mine = st.sets.filter(s => s.exId === e.id && s.date === t).sort((a, b) => a.ts - b.ts);
    const pct = p.pct ? `${nf(Math.round(p.load * 10) / 10)} kg${bw ? ' mit Körpergewicht' : ''}, das sind ${Math.round(p.pct * 100)} % von deinem 1RM (${p.est.rough ? 'grob ' : ''}geschätzt ${nf(Math.round(p.e1))} kg)` : '';
    const big = p.needStart ? '<p class="big" style="font-size:40px">Erster Satz</p>' : `<p class="big">${jump && !p.ext ? '' : esc(p.extText) + ' <small>×</small> '}${p.reps}${jump ? ' <small>maximal</small>' : ''}</p>`;
    const over = p.done && p.doneSets;
    return `<section class="hero"><div class="row" style="justify-content:space-between">${goalBadge(e.goal)}<span class="dots" aria-hidden="true">${Array.from({ length: Math.max(p.sets, 1) }, (_, i) => `<i class="${i < p.doneSets ? 'on' : ''}"></i>`).join('')}</span></div>
      <h1>${esc(e.name)}</h1><p class="mute">${over ? 'Geplante Sätze erledigt' : p.sets > 0 ? 'Satz ' + (p.doneSets + 1) + ' von ' + p.sets : esc(x.text)}${!over && x.state !== 'due' && x.state !== 'active' && p.sets > 0 ? '. ' + esc(x.text) : ''}</p>
      ${big}${p.rir != null && !p.needStart ? `<p>${p.rir} Wiederholungen in Reserve lassen</p>` : e.goal === 'power' && !p.needStart ? '<p>So schnell wie möglich nach oben</p>' : ''}
      <div class="why small stack">${p.why.map(w => `<p>${esc(w)}</p>`).join('')}${pct ? `<p class="mute">${pct}</p>` : ''}${L.stalled(st, e) ? '<p>Seit 4 Einheiten kein neuer Bestwert. Prüf Schlaf, Essen und Pausen oder mach eine leichtere Woche. Das ist eine Faustregel.</p>' : ''}${e.note ? `<p>Notiz: ${esc(e.note)}</p>` : ''}</div>
      ${jump ? `<div class="fields">${numField('f-r', 'Anzahl', f.r, 1)}${numField('f-h', 'Höhe in cm (optional)', f.h, 1)}</div>`
        : `<div class="fields">${numField('f-w', bw ? (f.help ? 'Hilfe in kg' : 'Zusatz in kg') : 'Gewicht in kg', f.w, c.step)}${numField('f-r', 'Wiederholungen', f.r, 1)}</div>`}
      ${bw && !jump ? `<div class="chips eq" style="margin-bottom:12px"><button data-a="help" data-v="0" aria-pressed="${!f.help}">Zusatzgewicht</button><button data-a="help" data-v="1" aria-pressed="${f.help}">Mit Hilfe</button></div>` : ''}
      ${p.quality ? `<span class="lab">Wie war der Satz?</span><div class="chips eq">${Q.map((n, i) => `<button data-a="q" data-v="${i}" aria-pressed="${f.q === i}">${n}</button>`).join('')}</div>`
        : `<span class="lab">Wie viele wären noch gegangen?</span><div class="chips eq">${[0, 1, 2, 3, 4, 5].map(i => `<button data-a="rir" data-v="${i}" aria-pressed="${f.rir === i}">${i === 5 ? '5+' : i}</button>`).join('')}</div>`}
      <label class="check"><input type="checkbox" id="f-warm" ${f.warm ? 'checked' : ''}>Aufwärmsatz (zählt nicht)</label>
      <p class="err" id="f-err" role="alert" hidden></p>
      <button class="btn pri" data-a="log" data-v="${esc(e.id)}">Satz speichern</button>
      ${mine.length ? `<div style="margin-top:14px">${mine.map(s => setRow(e, s)).join('')}</div>` : warmup(e, p)}
    </section>`;
  }
  const warmup = (e, p) => {
    if (e.goal !== 'strength' || p.needStart) return '';
    const own = p.load - p.ext, c = L.cfg(st, e);
    const rows = [[.5, 5], [.7, 3], [.85, 1]].map(([f, n]) => { const x = L.rnd(p.load * f - own, c.step, 'near'); return `<p>${L.share(e) ? L.kgx(e, x) : nf(Math.max(0, x)) + ' kg'} × ${n}</p>`; });
    return `<details><summary>Aufwärmsätze (Faustregel)</summary><div class="small">${rows.join('')}</div></details>`;
  };

  function logSet(id) {
    const e = ex(id), f = ui.form, jump = e.goal === 'jump';
    readForm();
    const fail = m => { const x = $('#f-err'); x.textContent = m; x.hidden = false; };
    let w = jump ? 0 : parse(f.w); const r = parse(f.r), h = f.h === '' ? null : parse(f.h);
    if (!(w >= 0 && w <= 1000)) return fail('Trag das Gewicht als Zahl ein, zum Beispiel 12,5.');
    if (f.help) w = -w;
    if (!(Number.isInteger(r) && r >= 1 && r <= 500)) return fail('Trag die Wiederholungen als ganze Zahl ein.');
    if (h != null && !(h >= 1 && h <= 400)) return fail('Trag die Höhe in Zentimetern ein oder lass das Feld leer.');
    const bw = L.bwAt(st, today()), s = { id: L.uid(), exId: id, date: today(), ts: Date.now(), weight: w || 0, reps: r, rir: L.isQuality(e.goal) ? null : f.rir, q: L.isQuality(e.goal) ? f.q : null, height: jump ? h : null, bw, warm: f.warm };
    if (L.share(e) && L.setLoad(e, s) <= 0) return fail('Die Hilfe ist größer als dein Körpergewicht.');
    const metric = jump ? 'height' : 'e1', before = L.series(st, e, metric), max = before.length ? Math.max(...before.map(p => p.v)) : null;
    const oldRank = L.rankOf(L.points(st).total).i;
    st.sets.push(s);
    if (!save()) { st.sets.pop(); return; }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (st.settings.sound && !audio) try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {}
    if (audio && audio.state === 'suspended') audio.resume();
    const after = L.series(st, e, metric), nm = after.length ? Math.max(...after.map(p => p.v)) : null;
    const p = L.plan(st, e, today());
    ui.form = null; ui.sel = p.done ? null : id;
    if (!s.warm && L.cfg(st, e).rest) startTimer(L.cfg(st, e).rest);
    render(true);
    const rk = L.rankOf(L.points(st).total);
    if (rk.i > oldRank && rk.i > st.settings.rankSeen) { st.settings.rankSeen = rk.i; save(); openSheet(head('Neuer Rang') + `<div class="party"><img src="${rankImg(rk.i)}" alt=""><h1>${rk.name}</h1><p class="mute" style="margin:8px 0 18px">${rk.next ? 'Nächstes Ziel: ' + rk.next.name : 'Du hast den höchsten Rang erreicht.'}</p><button class="btn pri" data-a="close">Weiter trainieren</button></div>`); }
    else if (max != null && nm > max * 1.005) toast('Neuer Bestwert: ' + nf(Math.round(nm * 10) / 10) + (jump ? ' cm' : ' kg geschätztes 1RM'));
    else toast(p.done ? e.name + ' ist für heute erledigt' : 'Gespeichert');
  }
  const readForm = () => { const f = ui.form; if (!f) return; const g = id => { const x = document.getElementById(id); return x ? x.value : null; };
    if (g('f-w') != null) f.w = g('f-w'); if (g('f-r') != null) f.r = g('f-r'); if (g('f-h') != null) f.h = g('f-h').trim(); const w = $('#f-warm'); if (w) f.warm = w.checked; };

  /* ---------- Übungen ---------- */
  function vUebungen() {
    const act = st.exercises.filter(e => !e.archived), arc = st.exercises.filter(e => e.archived), wk = L.weekMuscles(st, today());
    const have = new Set(act.map(e => e.lib)), cover = new Set(act.flatMap(e => [...e.muscles, ...(e.secondary || [])])), main = new Set(act.flatMap(e => e.muscles));
    const seen = new Set();
    const sug = LIB.filter(l => !have.has(l.lib) && !act.some(e => e.name.toLowerCase() === l.name.toLowerCase())).map(l => ({ l, s: (st.profile.volleyball && l.vb ? 3 : 0) + (!cover.has(l.muscles[0]) ? 2 : !main.has(l.muscles[0]) ? 1.5 : 0) }))
      .filter(x => x.s > 0 && (x.l.goal !== 'jump' || st.profile.volleyball)).sort((a, b) => b.s - a.s)
      .filter(x => { const k = x.l.muscles[0] + (x.l.goal === 'jump'); if (seen.has(k) && !(st.profile.volleyball && x.l.vb)) return false; seen.add(k); return true; }).slice(0, 6);
    return `<div class="head"><h1>Übungen</h1></div><button class="btn pri" data-a="new">Neue Übung</button><button class="btn" style="margin-top:10px" data-a="lib">Aus Liste wählen</button>
      ${act.map(e => { const r = L.exRank(st, e, today()); return `<button class="item" data-a="edit" data-v="${esc(e.id)}">${r ? `<img src="${rankImg(r.i)}" alt="${r.name}">` : ''}<span class="grow"><b>${esc(e.name)}</b><span class="small mute">${GOALS[e.goal].name}, ${e.muscles.map(m => MUSCLES[m]).join(', ')}</span></span><span class="mute">Ändern</span></button>`; }).join('')}
      ${act.length && sug.length ? `<h2>Passt dazu</h2><p class="mute small">${st.profile.volleyball ? 'Für Volleyball und für Muskeln, die deine Übungen wenig trainieren.' : 'Für Muskeln, die deine Übungen wenig oder nicht direkt trainieren.'} Auswahl nach Faustregel.</p>${sug.map(x => libItem(x.l)).join('')}` : ''}
      ${arc.length ? `<h2>Archiv</h2>${arc.map(e => `<button class="item" data-a="edit" data-v="${esc(e.id)}"><span class="grow"><b>${esc(e.name)}</b></span><span class="mute">Ändern</span></button>`).join('')}` : ''}`;
  }
  const libItem = l => `<div class="item"><span class="grow"><b>${esc(l.name)}</b><span class="small mute">${GOALS[l.goal].name}, ${MUSCLES[l.muscles[0]]}. ${esc(l.why)}</span></span><button class="badge" style="min-height:44px;padding:0 14px" data-a="add" data-v="${l.lib}" aria-label="${esc(l.name)} hinzufügen">Dazu</button></div>`;
  const fromLib = l => ({ id: L.uid(), name: l.name, goal: l.goal, muscles: l.muscles.slice(), secondary: l.secondary.slice(), bwPct: l.bwPct, step: l.step, baseline: [], baselineDate: null, repMin: null, repMax: null, sets: null, rest: null, std: l.std ? l.std.slice() : null, lib: l.lib, note: '', archived: false });
  const libSheet = () => {
    const have = new Set(st.exercises.filter(e => !e.archived).map(e => e.lib)), left = LIB.filter(l => !have.has(l.lib));
    openSheet(head('Übung auswählen') + Object.keys(GOALS).map(g => { const a = left.filter(l => l.goal === g); return a.length ? `<h2>${GOALS[g].name}</h2>` + a.map(libItem).join('') : ''; }).join('') + `<p class="small mute" style="margin:14px 0">Das Ziel kannst du danach bei jeder Übung ändern.</p><button class="btn" data-a="new">Eigene Übung anlegen</button>`);
  };

  let ed = null;
  function editor(e) {
    ed = JSON.parse(JSON.stringify(e)); ed.isNew = !ex(e.id);
    drawEditor();
  }
  function drawEditor(err) {
    const e = ed, g = GOALS[e.goal], jump = e.goal === 'jump', pos = sheet.scrollTop;
    const n = st.sets.filter(s => s.exId === e.id).length;
    openSheet(head(e.isNew ? 'Neue Übung' : 'Übung ändern') + `
      <label class="f" style="margin-top:0"><span>Name</span><input id="e-name" maxlength="60" value="${esc(e.name)}"></label>
      <fieldset><legend>Ziel</legend><div class="chips">${Object.keys(GOALS).map(k => `<button data-a="egoal" data-v="${k}" aria-pressed="${k === e.goal}">${GOALS[k].name}</button>`).join('')}</div><p class="small mute" style="margin-top:8px">${g.rule}</p></fieldset>
      <label class="f"><span>Hauptmuskel</span><select id="e-main">${e.muscles[0] ? '' : '<option value="">Bitte wählen</option>'}${Object.keys(MUSCLES).map(m => `<option value="${m}" ${e.muscles[0] === m ? 'selected' : ''}>${MUSCLES[m]}</option>`).join('')}</select></label>
      <details ${e.open ? 'open' : ''}><summary>Weitere Muskeln</summary><p class="small mute">Diese zählen beim Wochenziel als halber Satz.</p><div class="chips" style="margin-top:8px">${Object.keys(MUSCLES).filter(m => m !== e.muscles[0]).map(m => `<label><input type="checkbox" name="e-sec" value="${m}" ${e.secondary.includes(m) || e.muscles.includes(m) ? 'checked' : ''}>${MUSCLES[m]}</label>`).join('')}</div></details>
      ${jump ? '' : `<label class="check"><input type="checkbox" id="e-bw" ${e.bwPct ? 'checked' : ''}>Körpergewicht zählt zur Last</label>
      <div class="two"><label class="f" style="margin-top:4px"><span>Anteil Körpergewicht in %</span><input id="e-pct" inputmode="numeric" value="${e.bwPct || 100}"></label><label class="f" style="margin-top:4px"><span>Kleinste Steigerung in kg</span><input id="e-step" inputmode="decimal" value="${nf(e.step)}"></label></div>
      <fieldset><legend>Startwerte: ${e.bwPct ? 'Zusatzgewicht' : 'Gewicht'}, das du jetzt schaffst</legend>${e.baseline.map((b, i) => `<div class="three"><label><span class="lab">kg</span><input class="in" data-b="${i}.weight" inputmode="text" value="${b.weight === '' ? '' : typeof b.weight === 'number' ? nf(b.weight) : esc(b.weight)}"></label><label><span class="lab">Wdh.</span><input class="in" data-b="${i}.reps" inputmode="text" value="${esc(b.reps)}${b.repsMax ? '–' + b.repsMax : ''}"></label><label><span class="lab">Reserve</span><input class="in" data-b="${i}.rir" inputmode="numeric" value="${esc(b.rir)}"></label><button class="x" data-a="bdel" data-v="${i}" aria-label="Startwert entfernen">×</button></div>`).join('')}${e.baseline.length < 5 ? '<button class="txt" data-a="badd">+ Startwert</button>' : ''}<p class="small mute">Wiederholungen auch als Bereich, zum Beispiel 6–8. Mit Band oder Maschine minus davor, zum Beispiel −20.</p></fieldset>`}
      <details ${e.open2 ? 'open' : ''}><summary>Feineinstellung</summary><div class="two"><label class="f"><span>Sätze</span><input id="e-sets" inputmode="numeric" placeholder="automatisch" value="${e.sets || ''}"></label><label class="f"><span>Pause in Sekunden</span><input id="e-rest" inputmode="numeric" placeholder="${g.rest}" value="${e.rest || ''}"></label><label class="f"><span>Wiederholungen von</span><input id="e-min" inputmode="numeric" placeholder="${g.repMin}" value="${e.repMin || ''}"></label><label class="f"><span>bis</span><input id="e-max" inputmode="numeric" placeholder="${g.repMax}" value="${e.repMax || ''}"></label></div></details>
      <label class="f"><span>Notiz</span><textarea id="e-note" maxlength="300">${esc(e.note)}</textarea></label>
      <p class="err" role="alert" ${err ? '' : 'hidden'}>${esc(err)}</p>
      <button class="btn pri" style="margin-top:14px" data-a="esave">Speichern</button>
      ${e.isNew ? '' : `<div class="btns" style="margin-top:10px"><button class="btn" data-a="earch">${e.archived ? 'Wieder verwenden' : 'Archivieren'}</button><button class="btn bad" data-a="edel">Löschen</button></div>${n ? `<p class="small mute" style="margin-top:8px">Archivieren behält deine ${n} Sätze. Löschen entfernt sie.</p>` : ''}`}`);
    sheet.scrollTop = pos;
  }
  function readEditor() {
    const e = ed, v = id => { const x = document.getElementById(id); return x ? x.value.trim() : null; }, errs = [];
    e.name = v('e-name');
    const m = v('e-main'), sec = [...sheet.querySelectorAll('[name=e-sec]:checked')].map(x => x.value);
    e.muscles = m ? [m, ...e.muscles.slice(1).filter(x => x !== m && sec.includes(x))] : []; e.secondary = sec.filter(x => !e.muscles.includes(x));
    const dt = sheet.querySelectorAll('details'); e.open = dt[0].open; e.open2 = dt[1].open;
    e.note = v('e-note');
    if (e.goal !== 'jump' && $('#e-bw')) {
      const pct = parse(v('e-pct')), step = parse(v('e-step'));
      e.bwPct = $('#e-bw').checked ? pct : 0; e.step = step;
      if ($('#e-bw').checked && !(pct > 0 && pct <= 100)) errs.push('Der Anteil vom Körpergewicht muss zwischen 1 und 100 liegen.');
      if (!(step >= .25 && step <= 50)) errs.push('Die Steigerung muss zwischen 0,25 und 50 kg liegen.');
      e.baseline = e.baseline.map((b, i) => {
        const get = k => sheet.querySelector(`[data-b="${i}.${k}"]`).value.trim();
        const r = get('reps').split(/\s*[-–]\s*/), w = parse(get('weight')), a = parse(r[0]), z = r[1] ? parse(r[1]) : null, q = get('rir') === '' ? 0 : parse(get('rir'));
        if (!(w >= -300 && w <= 1000) || !(a >= 1 && a <= 100) || (z != null && !(z >= a && z <= 100)) || !(q >= 0 && q <= 10)) { errs.push('Prüf die Startwerte: Gewicht, Wiederholungen und Reserve als Zahlen.'); return { weight: get('weight'), reps: get('reps'), rir: get('rir') }; }
        return { weight: w, reps: a, repsMax: z, rir: q };
      });
    }
    const [lo, hi] = L.REP_LIMITS[e.goal];
    const opt = (id, k, a, b, msg) => { const t = v(id); if (t === '') { e[k] = null; return; } const n = parse(t); if (Number.isInteger(n) && n >= a && n <= b) e[k] = n; else errs.push(msg); };
    opt('e-sets', 'sets', 1, 10, 'Sätze: 1 bis 10.'); opt('e-rest', 'rest', 15, 900, 'Pause: 15 bis 900 Sekunden.');
    const m2 = `${GOALS[e.goal].name}: ${lo} bis ${hi} Wiederholungen sind möglich.`; opt('e-min', 'repMin', lo, hi, m2); opt('e-max', 'repMax', lo, hi, m2);
    if ((e.repMin || GOALS[e.goal].repMin) > (e.repMax || GOALS[e.goal].repMax)) errs.push('„Wiederholungen von“ ist größer als „bis“.');
    if (!e.name) errs.unshift('Gib der Übung einen Namen.');
    if (!m) errs.unshift('Wähl den Hauptmuskel.');
    return errs;
  }

  /* ---------- Satz ändern ---------- */
  let es = null;
  function editSet(id) {
    es = { ...st.sets.find(s => s.id === id) }; const e = ex(es.exId), jump = e.goal === 'jump';
    openSheet(head(e.name) + `<label class="f" style="margin-top:0"><span>Datum</span><input type="date" id="s-date" max="${today()}" value="${es.date}"></label>
      <div class="two"><label class="f"><span>${L.share(e) ? 'Zusatz in kg (Hilfe mit minus)' : 'Gewicht in kg'}</span><input id="s-w" inputmode="text" value="${nf(es.weight)}"></label><label class="f"><span>Wiederholungen</span><input id="s-r" inputmode="numeric" value="${es.reps}"></label></div>
      ${jump ? `<label class="f"><span>Höhe in cm</span><input id="s-h" inputmode="decimal" value="${es.height ? nf(es.height) : ''}"></label>` : ''}
      ${es.rir != null ? `<label class="f"><span>Reserve</span><select id="s-rir">${[0, 1, 2, 3, 4, 5].map(i => `<option value="${i}" ${Math.min(5, es.rir) === i ? 'selected' : ''}>${i === 5 ? '5 oder mehr' : i}</option>`).join('')}</select></label>` : ''}
      ${es.q != null ? `<label class="f"><span>Wie war der Satz?</span><select id="s-q">${Q.map((n, i) => `<option value="${i}" ${es.q === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
      <label class="check"><input type="checkbox" id="s-warm" ${es.warm ? 'checked' : ''}>Aufwärmsatz</label><p class="err" id="s-err" role="alert" hidden></p>
      <button class="btn pri" style="margin-top:12px" data-a="ssave">Speichern</button><button class="btn bad" style="margin-top:10px" data-a="sdel">Satz löschen</button>`);
  }
  function saveSet() {
    const w = parse($('#s-w').value), r = parse($('#s-r').value), d = $('#s-date').value, h = $('#s-h') && $('#s-h').value.trim() ? parse($('#s-h').value) : null;
    const fail = m => { $('#s-err').textContent = m; $('#s-err').hidden = false; };
    if (!L.isDate(d) || d > today()) return fail('Wähl ein gültiges Datum bis heute.');
    if (!(w >= -300 && w <= 1000)) return fail('Trag das Gewicht als Zahl ein.');
    if (!(Number.isInteger(r) && r >= 1 && r <= 500)) return fail('Trag die Wiederholungen als ganze Zahl ein.');
    if (h != null && !(h >= 1 && h <= 400)) return fail('Trag die Höhe in Zentimetern ein.');
    const s = st.sets.find(x => x.id === es.id);
    if (d !== s.date) s.bw = L.bwAt(st, d);
    Object.assign(s, { date: d, weight: w, reps: r, warm: $('#s-warm').checked });
    if ($('#s-h')) s.height = h; if ($('#s-rir')) s.rir = +$('#s-rir').value; if ($('#s-q')) s.q = +$('#s-q').value;
    commit('Geändert');
  }
  const commit = msg => { save(); ui.form = null; closeSheet(); render(); if (msg) toast(msg); };

  /* ---------- Fortschritt ---------- */
  const METRICS = { e1: ['Geschätztes 1RM', 'kg'], weight: ['Schwerster Satz', 'kg'], reps: ['Meiste Wdh.', ''], height: ['Sprunghöhe', 'cm'], sum: ['Anzahl gesamt', ''] };
  function vFortschritt() {
    const t = today(), pts = L.points(st), wk = L.weekMuscles(st, t), a = L.weekStart(t);
    let sessions = ''; const days = pts.weeks[a] || 0, list = st.exercises.filter(e => st.sets.some(s => s.exId === e.id));
    const used = new Set(st.exercises.filter(e => !e.archived && !L.isQuality(e.goal)).flatMap(e => [...e.muscles, ...e.secondary]));
    let html = `<div class="head"><h1>Fortschritt</h1></div><div class="stats"><div><b>${days}</b><span>${days === 1 ? 'Trainingstag' : 'Trainingstage'} diese Woche</span></div><div><b>${L.streak(st, t)}</b><span>Wochen in Folge mit 2 Tagen</span></div><div><b>${pts.pbs}</b><span>${pts.pbs === 1 ? 'Bestwert' : 'Bestwerte'}</span></div></div>`;
    if (list.length) {
      if (!list.some(e => e.id === ui.prog)) ui.prog = list[0].id;
      const e = ex(ui.prog), ms = e.goal === 'jump' ? ['height', 'reps', 'sum'] : e.goal === 'power' ? ['weight', 'reps'] : ['e1', 'weight', 'reps'];
      if (!ms.includes(ui.metric)) ui.metric = e.goal === 'endurance' ? 'reps' : ms[0];
      const all = L.series(st, e, ui.metric), s = ui.range ? all.filter(p => L.diffDays(p.date, t) <= ui.range) : all, r = L.exRank(st, e, t), u = METRICS[ui.metric][1];
      const delta = s.length > 1 ? s[s.length - 1].v - s[0].v : null;
      html += `<h2>Übung</h2><label class="f" style="margin:0"><span>Übung wählen</span><select data-c="prog">${list.map(x => `<option value="${esc(x.id)}" ${x.id === e.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <div class="chips" style="margin-top:10px">${[[30, '30 Tage'], [90, '90 Tage'], [365, '1 Jahr'], [0, 'Alles']].map(([v, n]) => `<button data-a="range" data-v="${v}" aria-pressed="${ui.range === v}">${n}</button>`).join('')}</div>
        <div class="chips" style="margin-top:8px">${ms.map(m => `<button data-a="metric" data-v="${m}" aria-pressed="${ui.metric === m}">${METRICS[m][0]}</button>`).join('')}</div>
        <div class="card" style="margin-top:10px"><h3>${METRICS[ui.metric][0]}</h3><p class="small mute">${ui.metric === 'e1' && L.share(e) ? 'Gesamtlast mit Körpergewicht. ' : ''}${delta != null ? (delta >= 0 ? '+' : '−') + nf(Math.round(Math.abs(delta) * 10) / 10) + ' ' + u + ' seit ' + dshort(s[0].date) : ''}</p>
        ${s.length ? `<div class="chart" id="chart"></div><details><summary>Als Tabelle</summary><table><tr><th>Datum</th><th>${METRICS[ui.metric][0]}</th></tr>${s.slice().reverse().map(p => `<tr><td>${dlong(p.date)}</td><td>${nf(Math.round(p.v * 10) / 10)} ${u}</td></tr>`).join('')}</table></details>` : '<p style="margin-top:10px">In diesem Zeitraum gibt es dafür keine Werte.</p>'}
        ${e.goal === 'jump' && st.profile.reach && ui.metric === 'height' && s.length ? `<p>Reichhöhe im Sprung: ${nf(Math.round(st.profile.reach + Math.max(...s.map(p => p.v))))} cm</p>` : ''}</div>
        ${r ? `<div class="card row"><img src="${rankImg(r.i)}" alt="" width="60" height="60"><div class="grow"><h3>${r.name}${r.prov ? ' (vorläufig)' : ''}</h3><p class="small mute">${e.goal === 'jump' ? 'Beste Höhe ' + nf(r.v) + ' cm' : '1RM ist ' + nf(r.v) + '-mal dein Körpergewicht'}${r.next ? '. Nächste Stufe ab ' + nf(r.next) + (e.goal === 'jump' ? ' cm' : '-mal') : ''}</p></div></div>` : ''}`;
      const ses = L.sessionsOf({ sets: st.sets.map(s => ({ ...s, warm: false })) }, e.id).reverse().slice(0, 8);
      sessions = `<h2>Letzte Einheiten</h2>` + ses.map(x => `<div class="card"><b>${dlong(x.date)}</b>${x.sets.map(s => setRow(e, st.sets.find(o => o.id === s.id))).join('')}</div>`).join('');
    } else html += `<div class="card" style="margin-top:14px"><p>Hier siehst du deinen Verlauf, sobald du den ersten Satz eingetragen hast.</p></div>`;
    if (used.size) html += `<h2>Sätze pro Muskel diese Woche</h2><div class="card"><p class="small mute">Ziel für Muskelaufbau: 10. Es zählen Sätze mit höchstens 3 in Reserve, mitarbeitende Muskeln halb.</p>${Object.keys(MUSCLES).filter(m => used.has(m)).sort((x, y) => wk[y].sets - wk[x].sets).map(m => `<div class="meter ${wk[m].sets >= 10 ? 'ok' : ''}"><div class="row"><span>${MUSCLES[m]}</span><span>${nf(wk[m].sets)}${wk[m].sets >= 10 ? ' ✓' : ''}</span></div><div class="bar"><i style="width:${Math.min(100, wk[m].sets * 10)}%"></i></div></div>`).join('')}</div>`;
    const bw = [...st.profile.weights].sort((x, y) => x.date < y.date ? -1 : 1).map(w => ({ date: w.date, v: w.kg }));
    if (bw.length > 1) html += `<h2>Körpergewicht</h2><div class="card"><div class="chart" id="chart-bw"></div></div>`;
    return html + sessions;
  }
  function drawChart(el, pts, unit) {
    if (!el || !pts.length) return;
    const W = Math.max(240, el.clientWidth), H = 190, l = 40, r = 14, tp = 26, b = 24;
    let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
    const span = Math.max(hi - lo, Math.abs(hi) * .04, 1), raw = span / 3, mag = 10 ** Math.floor(Math.log10(raw)), stp = [1, 2, 5, 10].map(x => x * mag).find(x => x >= raw);
    lo = Math.floor((lo - span * .1) / stp) * stp; hi = Math.ceil((hi + span * .1) / stp) * stp; if (lo < 0 && pts.every(p => p.v >= 0)) lo = 0;
    const d0 = pts[0].date, dd = Math.max(1, L.diffDays(d0, pts[pts.length - 1].date));
    const X = p => pts.length === 1 ? (l + W - r) / 2 : l + L.diffDays(d0, p.date) / dd * (W - l - r), Y = v => tp + (hi - v) / (hi - lo) * (H - tp - b);
    let g = ''; for (let v = lo; v <= hi + stp / 1e6; v += stp) g += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${l - 7}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text>`;
    const path = pts.map((p, i) => (i ? 'L' : 'M') + X(p).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(''), z = pts[pts.length - 1], fm = v => nf(Math.round(v * 10) / 10) + (unit ? ' ' + unit : '');
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" tabindex="0" aria-label="Verlauf, zuletzt ${fm(z.v)}. Werte stehen in der Tabelle.">${g}<text x="${pts.length === 1 ? X(z) : l}" y="${H - 5}" ${pts.length === 1 ? 'text-anchor="middle"' : ''}>${dshort(d0)}</text>${pts.length > 1 ? `<text x="${W - r}" y="${H - 5}" text-anchor="end">${dshort(z.date)}</text>` : ''}
      <path d="${path}" fill="none" stroke="var(--chart)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><line class="cx" y1="${tp}" y2="${H - b}" stroke="var(--mute)" visibility="hidden"/><circle class="dot" cx="${X(z)}" cy="${Y(z.v)}" r="5" fill="var(--chart)" stroke="var(--card)" stroke-width="2"/><text class="end" x="${Math.min(W - r, X(z) + 4)}" y="${Y(z.v) - 11}" text-anchor="${pts.length === 1 ? 'middle' : 'end'}" style="fill:var(--ink);font-weight:700;font-size:14px">${fm(z.v)}</text></svg><div class="tip" hidden></div>`;
    const svg = el.firstChild, tip = el.lastChild, cx = svg.querySelector('.cx'), dot = svg.querySelector('.dot'), end = svg.querySelector('.end'); let cur = pts.length - 1;
    const show = i => { cur = i; const p = pts[i], x = X(p); cx.setAttribute('x1', x); cx.setAttribute('x2', x); cx.setAttribute('visibility', 'visible'); dot.setAttribute('cx', x); dot.setAttribute('cy', Y(p.v)); end.setAttribute('visibility', 'hidden');
      tip.textContent = ''; const s = document.createElement('b'); s.textContent = fm(p.v); tip.append(s, dlong(p.date)); tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - tw, x - tw / 2)) + 'px'; tip.style.top = Y(p.v) > 96 ? '0' : (H - b - 52) + 'px'; };
    const hide = () => { tip.hidden = true; cx.setAttribute('visibility', 'hidden'); end.setAttribute('visibility', 'visible'); dot.setAttribute('cx', X(z)); dot.setAttribute('cy', Y(z.v)); };
    const at = e => { const x = (e.clientX - svg.getBoundingClientRect().left); let bi = 0; pts.forEach((p, i) => { if (Math.abs(X(p) - x) < Math.abs(X(pts[bi]) - x)) bi = i; }); show(bi); };
    svg.addEventListener('pointermove', at); svg.addEventListener('pointerdown', at); svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
    svg.addEventListener('focus', () => show(cur)); svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(Math.max(0, cur - 1)); else if (e.key === 'ArrowRight') show(Math.min(pts.length - 1, cur + 1)); });
  }

  /* ---------- Wissen ---------- */
  const vWissen = () => { const ids = Object.keys(SOURCES); return `<div class="head"><h1>Wissen</h1></div><p class="mute">Woher die Empfehlungen kommen. Geprüft am ${D.CHECKED}.</p>
    <div class="card small stack" style="margin-top:12px"><p><span class="ev study">${EV.study}</span> Von Übersichtsarbeiten gestützt</p><p><span class="ev mixed">${EV.mixed}</span> Hinweise, aber uneinheitlich oder ungenau</p><p><span class="ev rule_">${EV.rule}</span> Erfahrung oder Festlegung der App</p></div>
    ${RULES.map(g => `<h2>${g.t}</h2><div class="card">${g.items.map(i => `<div class="rule"><span class="ev ${i.ev === 'rule' ? 'rule_' : i.ev}">${EV[i.ev]}</span><h3>${i.h}</h3><p>${i.d}</p>${i.s.length ? `<p class="small" style="margin-top:4px">Quelle: ${i.s.map(k => `<a href="#q-${k}">[${ids.indexOf(k) + 1}]</a>`).join(' ')}</p>` : ''}</div>`).join('')}</div>`).join('')}
    <h2>Quellen</h2><div class="card">${ids.map((k, i) => { const s = SOURCES[k]; return `<div class="rule" id="q-${k}"><p><b>[${i + 1}]</b> ${esc(s.a)} (${s.y}). <span lang="en">${esc(s.t)}</span>. ${esc(s.j)}.</p><p class="small mute">Geprüft: ${s.r}. <a href="${s.u}" target="_blank" rel="noopener">Studie öffnen</a></p></div>`; }).join('')}</div>
    <p class="small mute" style="margin-top:14px">Die Empfehlungen der ACSM gelten für gesunde Erwachsene. Bei Schmerzen, Vorerkrankungen oder nach Verletzungen frag vorher ärztlich nach.</p>`; };

  /* ---------- Profil ---------- */
  const profFields = p => `<div class="two"><label class="f"><span>Körpergewicht in kg</span><input id="p-kg" inputmode="decimal" value="${p.weights.length ? nf(L.bwAt(st, today())) : ''}"></label><label class="f"><span>Größe in cm (optional)</span><input id="p-h" inputmode="numeric" value="${p.height ? nf(p.height) : ''}"></label></div>
    <label class="f"><span>Trainingsalter in Jahren, zum Beispiel 0,75</span><input id="p-age" inputmode="decimal" value="${p.trainingAge != null ? nf(p.trainingAge) : ''}"></label>
    <label class="check"><input type="checkbox" id="p-vb" ${p.volleyball ? 'checked' : ''}>Ich spiele Volleyball</label>`;
  function readProfile() {
    const v = id => $('#' + id) ? $('#' + id).value.trim() : '', kg = parse(v('p-kg')), h = v('p-h') === '' ? null : parse(v('p-h')), a = v('p-age') === '' ? null : parse(v('p-age')), re = v('p-reach') === '' ? null : parse(v('p-reach'));
    if (!(kg >= 20 && kg <= 400)) return 'Trag dein Körpergewicht in kg ein.';
    if (h != null && !(h >= 100 && h <= 250)) return 'Trag die Größe in Zentimetern ein, zum Beispiel 180.';
    if (a != null && !(a >= 0 && a <= 80)) return 'Trag das Trainingsalter in Jahren ein.';
    if (re != null && !(re >= 100 && re <= 350)) return 'Trag die Reichhöhe in Zentimetern ein.';
    const p = st.profile, t = today();
    p.height = h; p.trainingAge = a; if ($('#p-reach')) p.reach = re; p.volleyball = $('#p-vb').checked;
    if (!p.weights.length || L.bwAt(st, t) !== kg) { p.weights = p.weights.filter(w => w.date !== t); p.weights.push({ date: t, kg }); }
    return null;
  }
  const vProfil = () => `<div class="head"><h1>Profil</h1></div><div class="card">${profFields(st.profile)}
      ${st.profile.volleyball ? `<label class="f"><span>Reichhöhe im Stand in cm (optional)</span><input id="p-reach" inputmode="numeric" value="${st.profile.reach ? nf(st.profile.reach) : ''}"></label>` : ''}
      <p class="err" id="p-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="psave">Profil speichern</button>
      <p class="small mute" style="margin-top:10px">Das Körpergewicht zählt bei Klimmzügen und Dips zur Last. Trag Änderungen hier ein, alte Sätze bleiben unverändert. Die Größe wird nur gespeichert und ändert keine Empfehlung.</p></div>
    <h2>Deine Daten</h2><div class="card stack"><p>Alles liegt nur auf diesem Gerät. ${st.settings.lastExport ? 'Letzte Sicherung: ' + dlong(st.settings.lastExport) + '.' : 'Du hast noch keine Sicherung.'}</p>
      <div class="btns"><button class="btn" data-a="export">Exportieren</button><button class="btn" data-a="import">Importieren</button></div>
      ${hasUndo() ? '<button class="btn" data-a="undo">Letzten Import rückgängig machen</button>' : ''}
      <button class="btn bad" data-a="wipe">Alle Daten löschen</button></div>
    <h2>Einstellungen</h2><div class="card"><span class="lab">Aussehen</span><div class="chips eq">${[['dark', 'Dunkel'], ['light', 'Hell'], ['auto', 'Wie am Handy']].map(([v, n]) => `<button data-a="theme" data-v="${v}" aria-pressed="${st.settings.theme === v}">${n}</button>`).join('')}</div>
      <label class="check"><input type="checkbox" data-c="sound" ${st.settings.sound ? 'checked' : ''}>Ton am Ende der Pause</label><p class="small mute">Die Pausenuhr meldet sich nur, solange Gymmie offen ist.</p></div>
    <h2>Am Handy installieren</h2><div class="card stack"><p><b>iPhone:</b> Seite in Safari öffnen, auf Teilen tippen, dann „Zum Home-Bildschirm“ und „Hinzufügen“. Je nach iOS-Version steht der Punkt unter „Mehr anzeigen“.</p><p><b>Android:</b> Seite in Chrome öffnen, Menü mit den drei Punkten, dann „Zum Startbildschirm hinzufügen“ oder „Installieren“.</p><p class="small mute">Am besten zuerst installieren und dann eintragen. Am iPhone können die Daten im Browser und in der installierten App getrennt sein. Dann exportieren und in der App importieren.</p></div>`;
  const hasUndo = () => { try { return !!localStorage.getItem(UNDO); } catch (e) { return false; } };
  const vStart = () => `<div style="text-align:center;padding:14px 0"><img src="icon-192.png" alt="" width="96" height="96" style="border-radius:24px"><h1 style="margin-top:14px">Willkommen bei Gymmie</h1><p class="mute" style="margin-top:6px">Sag kurz, wer trainiert. Alles bleibt auf diesem Gerät.</p></div>
    <div class="card">${profFields(st.profile)}<p class="err" id="p-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="start">Los geht’s</button></div>
    <button class="btn" style="margin-top:12px" data-a="import">Sicherung laden</button><p class="small mute" style="margin-top:14px">Bei Schmerzen, Vorerkrankungen oder nach längerer Pause sprich vor dem Training mit einer Ärztin oder einem Arzt.</p>`;

  /* ---------- Export und Import ---------- */
  async function doExport() {
    const name = 'gymmie-sicherung-' + today() + '.json', data = JSON.stringify({ ...st, exportedAt: new Date().toISOString() }, null, 1);
    const file = new File([data], name, { type: 'application/json' }), touch = matchMedia('(pointer:coarse)').matches;
    let ok = false;
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); ok = true; } catch (e) { if (e.name === 'AbortError') return; } }
    if (!ok) { const a = document.createElement('a'), u = URL.createObjectURL(file); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
    st.settings.lastExport = today(); save(); render(); toast('Sicherung erstellt');
  }
  let inc = null;
  function doImport() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.id = 'imp'; i.hidden = true; document.body.append(i);
    i.onchange = async () => {
      const f = i.files[0]; i.remove(); if (!f) return;
      try { inc = L.clean(JSON.parse(await f.text())); } catch (e) { return openSheet(head('Import nicht möglich') + `<p>${esc(e instanceof SyntaxError ? 'Die Datei ist keine gültige Gymmie-Sicherung.' : e.message)}</p><p class="mute" style="margin-top:8px">Deine Daten sind unverändert.</p>`); }
      const s = inc.state, any = st.sets.length || st.exercises.length;
      if (!any) return applyImport('replace');
      openSheet(head('Sicherung laden') + `<p>Die Datei enthält ${s.exercises.length} Übungen und ${s.sets.length} Sätze.${inc.dropped ? ' ' + inc.dropped + ' fehlerhafte Einträge werden ausgelassen.' : ''}</p><button class="btn pri" style="margin-top:14px" data-a="imp" data-v="merge">Zusammenführen</button><p class="small mute" style="margin-top:6px">Behält deine Daten und ergänzt, was fehlt.</p><button class="btn" style="margin-top:14px" data-a="imp" data-v="replace">Alles ersetzen</button><p class="small mute" style="margin-top:6px">Du kannst das danach im Profil einmal rückgängig machen.</p>`);
    };
    i.click();
  }
  function applyImport(mode) {
    const kg = st.profile.weights;
    if (st.sets.length || st.exercises.length) try { localStorage.setItem(UNDO, JSON.stringify(st)); } catch (e) { return toast('Zu wenig Speicher. Es wurde nichts geändert.'); }
    const old = st; st = mode === 'merge' ? L.merge(st, inc.state) : inc.state;
    if (!st.profile.weights.length) st.profile.weights = kg;
    st.settings.rankSeen = L.rankOf(L.points(st).total).i;
    if (!save()) { st = old; return; }
    ui.sel = ui.form = null; closeSheet(); theme(); render(); toast(inc.dropped ? 'Geladen, ' + inc.dropped + ' fehlerhafte Einträge ausgelassen' : 'Daten geladen');
  }

  const ranksSheet = () => { const p = L.points(st), r = L.rankOf(p.total); openSheet(head('Dein Rang') + `<div class="party"><img src="${rankImg(r.i)}" alt="" style="width:150px;height:150px"><h1>${r.name}</h1><p class="mute">${nf(p.total)} Punkte</p></div><div class="card ranks">${RANKS.map((x, i) => `<div class="${i > r.i ? 'off' : ''}"><img src="${rankImg(i)}" alt=""><b>${x.name}</b><br><span class="mute">${nf(x.at)}</span></div>`).join('')}</div>
    <div class="card stack"><h3>So bekommst du Punkte</h3><p>${L.RP.set} pro geplantem Satz, höchstens ${L.RP.dayMax} pro Tag</p>${st.profile.volleyball ? `<p>${L.RP.game} pro Volleyball-Tag</p>` : ''}<p>${L.RP.week} für jede Woche mit mindestens 2 Trainingstagen</p><p>${L.RP.pb} für einen neuen Bestwert, je Übung einmal pro Woche</p><p class="small mute">Zusätzliche Sätze über den Plan hinaus geben keine Punkte. Einzelne Übungen haben eigene Abzeichen nach Kraft im Verhältnis zum Körpergewicht oder nach Sprunghöhe. Beides sind Spielwertungen, keine Studienwerte.</p></div>`); };

  const confirmSheet = (title, text, label, act) => openSheet(head(title) + `<p>${esc(text)}</p><div class="btns" style="margin-top:16px"><button class="btn" data-a="close">Abbrechen</button><button class="btn bad" data-a="${act}">${esc(label)}</button></div>`);

  /* ---------- Rahmen ---------- */
  const TABS = { heute: ['Heute', '<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>', vHeute], uebungen: ['Übungen', '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', vUebungen], fortschritt: ['Fortschritt', '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>', vFortschritt], wissen: ['Wissen', '<path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14"/>', vWissen], profil: ['Profil', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-7 8-7s8 3 8 7"/>', vProfil] };
  const theme = () => { const t = st.settings.theme, d = t === 'auto' ? (matchMedia('(prefers-color-scheme:light)').matches ? 'light' : 'dark') : t; document.documentElement.dataset.theme = d; $('meta[name=theme-color]').content = d === 'light' ? '#eef1f8' : '#0b1020'; };
  matchMedia('(prefers-color-scheme:light)').addEventListener('change', theme);
  function render(top) {
    const nav = $('#nav'); nav.hidden = !ready();
    nav.innerHTML = Object.entries(TABS).map(([k, [n, i]]) => `<button data-a="tab" data-v="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${n}</button>`).join('');
    $('#view').innerHTML = ready() ? TABS[ui.tab][2]() : vStart();
    if (ready() && ui.tab === 'fortschritt') charts();
    if (top) scrollTo(0, 0);
  }
  const charts = () => {
    const e = ex(ui.prog);
    if (e) drawChart($('#chart'), L.series(st, e, ui.metric).filter(p => !ui.range || L.diffDays(p.date, today()) <= ui.range), METRICS[ui.metric][1]);
    drawChart($('#chart-bw'), [...st.profile.weights].sort((x, y) => x.date < y.date ? -1 : 1).map(w => ({ date: w.date, v: w.kg })), 'kg');
  };
  addEventListener('resize', () => { if (ui.tab === 'fortschritt' && ready()) charts(); });

  const pressed = (b) => { b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
  const A = {
    tab: v => { ui.tab = v; ui.sel = null; ui.form = null; render(true); }, close: closeSheet, ranks: ranksSheet, lib: libSheet,
    pick: v => { ui.sel = v; ui.form = null; render(true); }, log: logSet, editset: editSet, ssave: saveSet,
    sdel: () => { const i = st.sets.findIndex(s => s.id === es.id), s = st.sets.splice(i, 1)[0]; commit(); toast('Satz gelöscht', 'Rückgängig', () => { st.sets.push(s); commit(); }); },
    step: (v, b) => { const i = document.getElementById(v), c = parse(i.value), d = Number(b.dataset.d); i.value = nf(Math.max(0, Math.round(((isNaN(c) ? 0 : c) + d) * 100) / 100)).replace(/\./g, ''); },
    rir: (v, b) => { ui.form.rir = +v; pressed(b); }, q: (v, b) => { ui.form.q = +v; pressed(b); },
    help: v => { readForm(); ui.form.help = v === '1'; render(); },
    't+': () => { if (timer) { timer.end = Math.max(timer.end, Date.now()) + 30000; timer.rang = false; tick(); } }, tx: stopTimer,
    game: () => { const t = today(), i = st.games.findIndex(g => g.date === t); if (i >= 0) st.games.splice(i, 1); else st.games.push({ id: L.uid(), date: t }); save(); render(); toast(i >= 0 ? 'Volleyball entfernt' : 'Volleyball eingetragen. Sprungtraining pausiert heute und morgen.'); },
    add: v => { const e = fromLib(LIB.find(l => l.lib === v)); const old = st.exercises.find(x => x.lib === v && x.archived); if (old) { old.archived = false; save(); render(); toast(old.name + ' ist wieder da'); if (sheet.open) libSheet(); return; } st.exercises.push(e); save(); render(); if (sheet.open) { const p = sheet.scrollTop; libSheet(); sheet.scrollTop = p; } toast(e.name + ' hinzugefügt'); },
    new: () => editor({ id: L.uid(), name: '', goal: 'hyper', muscles: [], secondary: [], bwPct: 0, step: 2.5, baseline: [], baselineDate: null, repMin: null, repMax: null, sets: null, rest: null, std: null, lib: null, note: '', archived: false }),
    edit: v => editor(ex(v)),
    egoal: v => { readEditor(); if (ed.goal !== v) { const j = (ed.goal === 'jump') !== (v === 'jump'); ed.goal = v; ed.repMin = ed.repMax = ed.sets = ed.rest = null; if (!(ed.step > 0)) ed.step = 2.5; if (j) ed.std = null; if (v === 'jump') { ed.bwPct = 0; ed.baseline = []; } } drawEditor(); },
    badd: () => { readEditor(); ed.baseline.push({ weight: '', reps: '', rir: 0 }); drawEditor(); }, bdel: v => { readEditor(); ed.baseline.splice(+v, 1); drawEditor(); },
    esave: () => { ed.baseline = ed.baseline.filter((b, i) => ['weight', 'reps'].some(k => sheet.querySelector(`[data-b="${i}.${k}"]`).value.trim()) || (sheet.querySelector(`[data-b="${i}.weight"]`).closest('.three').remove(), false)); [...sheet.querySelectorAll('.three')].forEach((d, i) => d.querySelectorAll('[data-b]').forEach(x => x.dataset.b = i + '.' + x.dataset.b.split('.')[1]));
      const err = readEditor()[0]; if (err) { drawEditor(err); sheet.querySelector('.err').scrollIntoView({ block: 'center' }); return; }
      const old = ex(ed.id), o = { ...ed }; delete o.isNew; delete o.open; delete o.open2;
      if (!old || JSON.stringify(old.baseline) !== JSON.stringify(o.baseline)) o.baselineDate = o.baseline.length ? today() : null;
      if (old) Object.assign(old, o); else st.exercises.push(o); commit('Übung gespeichert'); },
    earch: () => { const e = ex(ed.id); e.archived = !e.archived; if (ui.sel === e.id) ui.sel = null; commit(e.archived ? 'Archiviert' : 'Wieder aktiv'); },
    edel: () => { const n = st.sets.filter(s => s.exId === ed.id).length; confirmSheet(ed.name + ' löschen?', n ? 'Dabei gehen auch ' + n + ' eingetragene Sätze verloren.' : 'Es sind noch keine Sätze eingetragen.', 'Löschen', 'edel2'); },
    edel2: () => { const s = JSON.stringify(st); st.sets = st.sets.filter(x => x.exId !== ed.id); st.exercises = st.exercises.filter(x => x.id !== ed.id); ui.sel = null; commit(); toast('Übung gelöscht', 'Rückgängig', () => { st = JSON.parse(s); commit(); }); },
    range: v => { ui.range = +v; render(); }, metric: v => { ui.metric = v; render(); },
    psave: () => { const e = readProfile(); if (e) { $('#p-err').textContent = e; $('#p-err').hidden = false; return; } save(); ui.form = null; render(); toast('Profil gespeichert'); },
    start: () => { const e = readProfile(); if (e) { $('#p-err').textContent = e; $('#p-err').hidden = false; return; } save(); render(true); if (!st.exercises.length) libSheet(); },
    export: doExport, import: doImport, imp: applyImport,
    undo: () => { try { st = L.clean(JSON.parse(localStorage.getItem(UNDO))).state; localStorage.removeItem(UNDO); } catch (e) { return toast('Rückgängig war nicht möglich'); } theme(); commit('Import rückgängig gemacht'); },
    wipe: () => confirmSheet('Alle Daten löschen?', 'Profil, Übungen und ' + st.sets.length + ' Sätze werden von diesem Gerät entfernt. Das geht nicht rückgängig, außer du hast eine Sicherung.', 'Alles löschen', 'wipe2'),
    wipe2: () => { try { Object.keys(localStorage).filter(k => k.startsWith(KEY)).forEach(k => localStorage.removeItem(k)); } catch (e) {} st = L.blank(); ui.tab = 'heute'; ui.sel = ui.form = null; stopTimer(); closeSheet(); theme(); render(true); },
    theme: v => { st.settings.theme = v; save(); theme(); render(); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b.dataset.v, b); });
  document.addEventListener('change', e => { const c = e.target.dataset && e.target.dataset.c; if (c === 'prog') { ui.prog = e.target.value; ui.metric = null; render(); } if (c === 'sound') { st.settings.sound = e.target.checked; save(); } });
  document.addEventListener('focusin', e => { if (e.target.matches('.step input')) setTimeout(() => e.target.select(), 0); });

  theme(); render();
  if (broken) toast('Dieser Browser erlaubt kein Speichern. Öffne Gymmie nicht im privaten Modus.');
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    let asked = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
    navigator.serviceWorker.register('sw.js').then(r => {
      const offer = w => toast('Neue Version verfügbar', 'Aktualisieren', () => { asked = true; w.postMessage('update'); });
      if (r.waiting && navigator.serviceWorker.controller) offer(r.waiting);
      r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
    }).catch(() => {});
  }
})();
