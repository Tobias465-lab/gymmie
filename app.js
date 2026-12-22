(function () {
  'use strict';
  const { GOALS, MUSCLES, RANKS } = L, { LIB, SPORTS, TPL, WEEKS, RULES, SOURCES, EV } = D;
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
  let st, social = null, broken = false;
  const load = () => {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { broken = true; }
    if (!raw) return L.blank();
    try { const o = L.clean(JSON.parse(raw)).state; L.settle(o, today()); return o; }
    catch (e) { try { localStorage.setItem(KEY + '.defekt', raw); } catch (_) {} setTimeout(() => toast('Gespeicherte Daten waren nicht lesbar. Spiel eine Sicherung ein.'), 300); return L.blank(); }
  };
  const save = () => {
    L.settle(st, today());
    if (st.profile.weights.length) L.sync(st, today());
    try { localStorage.setItem(KEY, JSON.stringify(st)); if (social) social.changed(); return true; }
    catch (e) { toast('Speichern nicht möglich. Sichere deine Daten unter Profil.'); return false; }
  };
  st = load();
  window.addEventListener('storage', e => { if (e.key === KEY) { st = load(); render(); } });

  /* ---------- Zustand der Oberfläche ---------- */
  const ui = { tab: 'heute', work: false, seg: 'woche', gd: 0, sel: null, form: null, prog: null, metric: null, range: 90, day: today() };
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
  setInterval(() => { tick(); emTick(); }, 250);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { emSave(); return; } if (em) wake(); tick(); if (ui.day !== today()) { ui.day = today(); ui.form = null; ui.work = false; render(); } });

  /* ---------- Bausteine ---------- */
  const goalBadge = g => `<span class="badge">${GOALS[g].name}</span>`;
  const setText = (e, s) => (e.goal === 'jump' && !s.weight ? '' : L.kgx(e, s.weight) + ' × ') + s.reps + (e.goal === 'jump' && !s.weight ? (s.reps === 1 ? ' Wiederholung' : ' Wiederholungen') : '');
  const setSub = s => [s.warm ? 'Aufwärmen' : '', s.emom ? 'EMOM' : '', s.rir != null ? 'Reserve ' + (s.rir >= 5 ? '5+' : s.rir) : '', s.height ? nf(s.height) + ' cm' : '', s.q != null ? Q[s.q] : ''].filter(Boolean).join(', ');
  const setRow = (e, s) => `<button class="setrow" data-a="editset" data-v="${esc(s.id)}"><b>${setText(e, s)}</b><span class="mute small">${setSub(s)}</span></button>`;
  const numField = (id, label, val, step, opt = '') => `<div><label class="lab" for="${id}">${label}</label><div class="step"><button data-a="step" data-v="${id}" data-d="-${step}" aria-label="${label} weniger">−</button><input id="${id}" inputmode="${step % 1 ? 'decimal' : 'numeric'}" autocomplete="off" value="${esc(val)}" ${opt}><button data-a="step" data-v="${id}" data-d="${step}" aria-label="${label} mehr">+</button></div></div>`;

  /* ---------- Heute ---------- */
  const FLAME = '<svg class="flame" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.5 2c.6 3.4-1 5-2.6 6.9C8.3 10.7 7 12.3 7 15a5.2 5.2 0 0 0 10.4 0c0-2.3-1-4-2-5.2-.2 1.3-.8 2.2-1.7 2.7.5-3.800-.2-7.600-1.200-10.5z"/></svg>';
  const ICON = { dumb: '<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>', moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>', food: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 3.5-3 6.5 0 2 1 3.5 3 3.5zM17 13v8"/>' };
  const ring = (frac, ok, icon, label, val, act) => { const C = 2 * Math.PI * 30; return `<button class="goal ${ok ? 'ok' : ''}" data-a="${act}" aria-label="${label}: ${val}${ok ? ', geschafft' : ''}"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30" class="tr"/><circle cx="36" cy="36" r="30" class="pr" stroke-dasharray="${Math.max(0, Math.min(1, frac)) * C} ${C}" transform="rotate(-90 36 36)"/>${ok ? '<path class="ck" d="M25 37l8 8 15-17"/>' : `<g transform="translate(24 24)" class="ic">${icon}</g>`}</svg><b>${label}</b><span>${val}</span></button>`; };
  const dayName = d => d.name || (d.items.length ? 'Training' : d.vb ? spName(d.sport) : 'Ruhetag');
  const cap = t => t[0].toUpperCase() + t.slice(1), spName = k => L.SPORTS[k || 'volleyball'].name, spDid = k => L.SPORTS[k || 'volleyball'].did, didToday = k => st.games.some(g => g.date === today() && L.gameSport(g) === k);
  const target = i => i.plan.needStart ? 'Startwert' : (i.ex.goal === 'jump' ? '' : L.kgx(i.ex, i.plan.ext) + ' × ') + i.plan.reps;
  const emT = i => i.reps + (i.ext ? ' × ' + L.kgx(i.ex, i.ext) : L.share(i.ex) ? '' : ', Gewicht wählen');
  const exFor = id => { const e = ex(id), d = L.dayPlan(st, today()); return d && d.items.includes(id) ? L.eff(e, d.goal) : e; };
  const items = () => L.dayItems(st, today());

  function vHeute() {
    if (em || ui.work === 'emom') return vEmom();
    if (ui.work && ui.sel && ex(ui.sel)) return vWork();
    ui.work = false;
    const t = today(), g = L.goals(st, t), S = L.dayStreak(st, t), pts = L.points(st), rk = L.rankOf(pts.total), d = L.dayPlan(st, t), a = L.weekStart(t);
    const top = `<header class="top"><div class="grow"><p class="mute">${L.pdate(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}</p><h1>${L.DAYS[L.wd(t)]}</h1></div>
      <button class="pill ${S.todayDone ? 'hot' : ''}" data-a="streak" aria-label="Tagesserie: ${S.n}">${FLAME}<b>${S.n}</b></button><button data-a="ranks" aria-label="Rang ${rk.name}"><img src="${rankImg(rk.i)}" alt="" width="46" height="46"></button></header>`;
    const strip = `<div class="week">${[0, 1, 2, 3, 4, 5, 6].map(i => { const x = L.addDays(a, i), rec = st.days[x], ok = x === t ? S.todayDone : L.full(rec && rec.ok), p = L.dayPlan(st, x); const state = ok ? 'full' : S.used[x] ? 'joker' : ''; const lab = !p ? '' : L.isRest(p) ? 'Ruhe' : dayName(p);
      return `<button data-a="wday" data-v="${i}" class="${state} ${x === t ? 'now' : ''}" aria-label="${L.DAYS[i]}: ${esc(lab || 'kein Plan')}${ok ? ', alle Ziele geschafft' : S.used[x] ? ', Joker eingesetzt' : ''}"><span>${L.DAYS[i].slice(0, 2)}</span><i>${ok ? '✓' : S.used[x] ? 'J' : L.pdate(x).getDate()}</i></button>`; }).join('')}</div>`;
    const tr = g.train, rings = `<div class="goals">${ring(tr.ok ? 1 : tr.of ? tr.n / tr.of : 0, tr.ok, ICON.dumb, 'Training', tr.rest ? 'Ruhetag' : tr.ok ? 'Geschafft' : tr.of ? tr.n + ' von ' + tr.of : 'Offen', 'gtrain')}${ring((g.sleep.v || 0) / g.sleep.goal, g.sleep.ok, ICON.moon, 'Schlaf', g.sleep.v == null ? 'Eintragen' : nf(g.sleep.v) + ' von ' + nf(g.sleep.goal) + ' h', 'gsleep')}${ring((g.protein.v || 0) / g.protein.goal, g.protein.ok, ICON.food, 'Protein', (g.protein.v == null ? 0 : nf(g.protein.v)) + ' von ' + g.protein.goal + ' g', 'gprot')}</div>`;
    return top + moveHint() + strip + rings + todayCard(d, tr, t) + backupHint();
  }
  function todayCard(d, tr, t) {
    if (!d) return `<section class="hero"><h1 style="margin:0">Stell deine Woche zusammen</h1><p class="why">Leg fest, was du an welchem Tag trainierst. Dann siehst du hier jeden Tag dein Training.</p><button class="btn pri" data-a="goplan">Wochenplan erstellen</button></section><button class="btn" style="margin-top:10px" data-a="sports">Trainings für deine Sportart</button>${st.exercises.length ? '<button class="btn" style="margin-top:10px" data-a="free">Ohne Plan trainieren</button>' : ''}`;
    const extra = (social && (!L.isRest(d) || L.trained(st, t)) ? social.photoBtn() : '') + '<button class="btn" style="margin-top:10px" data-a="free">Etwas anderes machen</button>';
    if (L.isRest(d)) { let n = 1; while (n < 7 && L.isRest(L.dayPlan(st, L.addDays(t, n)))) n++; const nx = n < 7 ? L.dayPlan(st, L.addDays(t, n)) : null;
      return `<section class="card rest"><h2 style="margin:0">Ruhetag</h2><p class="mute" style="margin-top:6px">Erholung gehört zum Training. Dein Trainingsziel ist heute erfüllt.${nx ? ` ${n === 1 ? 'Morgen' : 'Am ' + L.DAYS[L.wd(L.addDays(t, n))]}: ${esc(dayName(nx))}.` : ''}</p></section>${extra}`; }
    const its = items(), game = d.vb && didToday(d.sport || 'volleyball'), em_ = L.emomItems(st, t), started = its.some(i => i.plan.doneSets) || (d.emom && tr.n > 0), rec = st.days[t] || {};
    return `<section class="hero"><div class="row" style="justify-content:space-between"><span>${d.goal ? goalBadge(d.goal) : d.vb && !its.length ? '' : '<span class="badge">Eigene Ziele je Übung</span>'}</span>${tr.ok ? '<b>Geschafft ✓</b>' : ''}</div><h1>${esc(dayName(d))}</h1>
      ${d.emom ? `<p class="mute">${d.emom} Runden, ${d.emom * em_.length} Minuten</p><div class="plan">${em_.map(i => `<button data-a="emom"><span class="grow">${esc(i.ex.name)}</span><span>${emT(i)}</span></button>`).join('')}</div>${tr.ok ? '' : '<button class="btn pri" data-a="emom">EMOM starten</button>'}` : ''}
      ${its.length ? `<div class="plan">${its.map(i => `<button data-a="go" data-v="${esc(i.ex.id)}"><span class="grow">${esc(i.ex.name)}${i.opt ? ' <span class="mute small">optional</span>' : ''}</span><span>${i.done ? '✓' : i.plan.sets <= 0 ? 'Heute genug Sprünge' : i.plan.doneSets ? i.plan.doneSets + ' von ' + i.plan.sets : i.plan.sets + ' × ' + i.plan.reps + (i.ex.goal === 'jump' ? '' : i.plan.needStart ? ', Startwert' : ', ' + L.kgx(i.ex, i.plan.ext))}</span></button>`).join('')}</div>` : ''}
      ${d.vb ? `<button class="btn ${d.items.length ? '' : 'pri'}" style="margin-top:14px" data-a="game" data-v="${d.sport || 'volleyball'}">${d.items.length ? spName(d.sport) + ' ' : ''}${game ? (d.items.length ? spDid(d.sport) : cap(spDid(d.sport))) + ' ✓' : (d.items.length ? 'als ' : 'Als ') + spDid(d.sport) + ' abhaken'}</button>` : ''}
      ${its.some(i => !i.done && !i.opt) && !rec.fin ? `<button class="btn pri" data-a="go">${started ? 'Weiter trainieren' : 'Training starten'}</button>` : ''}
      ${started && !tr.ok ? '<button class="btn" style="margin-top:10px" data-a="fin">Training abschließen</button>' : ''}</section>${extra}`;
  }
  const backupHint = () => {
    const days = new Set(st.sets.map(s => s.date)).size, l = st.settings.lastExport;
    return days >= 5 && (!l || L.diffDays(l, today()) > 30) ? `<div class="card" style="margin-top:20px"><p>Deine Daten liegen nur auf diesem Gerät. Mach eine Sicherung.</p><button class="btn" style="margin-top:10px" data-a="export">Sicherung speichern</button></div>` : '';
  };
  function vWork() {
    const t = today(), its = items(), planned = its.findIndex(i => i.ex.id === ui.sel), e = exFor(ui.sel), p = L.plan(st, e, t);
    if (!p.needStart) p.extText = L.kgx(e, p.ext);
    const jump = e.goal === 'jump', bw = L.share(e) > 0, c = L.cfg(st, e);
    if (!ui.form || ui.form.id !== e.id || ui.form.n !== p.doneSets) {
      const w = p.needStart ? 0 : p.ext, l = L.setsOf(st, e.id).filter(s => s.date === t).pop();
      ui.form = { id: e.id, n: p.doneSets, help: w < 0, w: nf(Math.abs(w)), r: String(p.reps), rir: p.rir == null ? null : p.rir, q: l && l.q != null ? l.q : 2, h: '', warm: false };
    }
    const f = ui.form, mine = st.sets.filter(s => s.exId === e.id && s.date === t).sort((a, b) => a.ts - b.ts), over = p.done && p.doneSets;
    const pct = p.pct ? `${nf(Math.round(p.load * 10) / 10)} kg${bw ? ' mit Körpergewicht' : ''}, das sind ${Math.round(p.pct * 100)} % von deinem 1RM (${p.est.rough ? 'grob ' : ''}geschätzt ${nf(Math.round(p.e1))} kg)` : '';
    return `<div class="top"><button class="x" data-a="back" aria-label="Zurück zu Heute">‹</button><b class="grow">${planned >= 0 ? 'Übung ' + (planned + 1) + ' von ' + its.length : 'Freies Training'}</b><span class="dots" aria-hidden="true">${Array.from({ length: Math.max(p.sets, 1) }, (_, i) => `<i class="${i < p.doneSets ? 'on' : ''}"></i>`).join('')}</span></div>
      <section class="hero">${goalBadge(e.goal)}<h1>${esc(e.name)}</h1><p class="mute">${over ? 'Geplante Sätze erledigt' : p.sets > 0 ? 'Satz ' + (p.doneSets + 1) + ' von ' + p.sets : 'Für heute genug Sprünge'}</p>
      ${p.needStart ? '<p class="big" style="font-size:40px">Erster Satz</p>' : `<p class="big">${(jump || p.kind === 'body') && !p.ext ? '' : esc(p.extText).replace(' Hilfe', ' <small>Hilfe</small>') + ' <small>×</small> '}${p.reps}${jump ? ' <small>maximal</small>' : p.kind === 'body' && !p.ext ? ' <small>ohne Zusatzgewicht</small>' : ''}</p>`}
      <p>${p.needStart ? esc(p.why[0]) : p.rir != null ? p.rir + ' Wiederholungen in Reserve lassen' : e.goal === 'power' ? 'So schnell wie möglich nach oben' : 'Jeder Sprung so hoch wie möglich'}</p>
      ${jump ? `<div class="fields">${numField('f-r', 'Anzahl', f.r, 1)}${numField('f-h', 'Höhe in cm (optional)', f.h, 1)}</div>`
        : `<div class="fields">${numField('f-w', bw ? (f.help ? 'Hilfe in kg' : 'Zusatz in kg') : 'Gewicht in kg', f.w, c.step)}${numField('f-r', 'Wiederholungen', f.r, 1)}</div>`}
      ${p.quality ? `<span class="lab">Wie war der Satz?</span><div class="chips eq">${Q.map((n, i) => `<button data-a="q" data-v="${i}" aria-pressed="${f.q === i}">${n}</button>`).join('')}</div>`
        : `<span class="lab">Wie viele wären noch gegangen?</span><div class="chips eq">${[0, 1, 2, 3, 4, 5].map(i => `<button data-a="rir" data-v="${i}" aria-pressed="${f.rir === i}">${i === 5 ? '5+' : i}</button>`).join('')}</div>`}
      <p class="err" id="f-err" role="alert" hidden></p>
      <button class="btn pri" data-a="log" data-v="${esc(e.id)}">Satz speichern</button>
      ${mine.length ? `<div style="margin-top:14px">${mine.map(s => setRow(e, s)).join('')}</div>` : ''}
      <details id="f-more" ${f.more ? 'open' : ''}><summary>Mehr zu diesem Satz</summary>
        ${bw && !jump ? `<div class="chips eq"><button data-a="help" data-v="0" aria-pressed="${!f.help}">Zusatzgewicht</button><button data-a="help" data-v="1" aria-pressed="${f.help}">Mit Hilfe</button></div>` : ''}
        <label class="check"><input type="checkbox" id="f-warm" ${f.warm ? 'checked' : ''}>Aufwärmsatz (zählt nicht)</label>
        <div class="small stack">${p.needStart ? '' : p.why.map(w => `<p>${esc(w)}</p>`).join('')}${pct ? `<p class="mute">${pct}</p>` : ''}${L.stalled(st, e) ? '<p>Seit 4 Einheiten kein neuer Bestwert. Prüf Schlaf, Essen und Pausen oder mach eine leichtere Woche. Das ist eine Faustregel.</p>' : ''}${e.note ? `<p>Notiz: ${esc(e.note)}</p>` : ''}${warmup(e, p)}</div></details>
      </section>
      ${its.length > 1 || planned < 0 ? `<div class="list">${its.filter(i => i.ex.id !== e.id).map(i => `<button class="item" data-a="go" data-v="${esc(i.ex.id)}"><span class="grow"><b>${esc(i.ex.name)}</b></span><span class="val">${i.done ? '✓' : target(i)}</span></button>`).join('')}</div>` : ''}`;
  }
  const warmup = (e, p) => {
    if (e.goal !== 'strength' || p.needStart || p.doneSets) return '';
    const own = p.load - p.ext, c = L.cfg(st, e);
    return '<p>Aufwärmen (Faustregel): ' + [[.5, 5], [.7, 3], [.85, 1]].map(([f, n]) => { const x = L.rnd(p.load * f - own, c.step, 'near'); return (L.share(e) ? L.kgx(e, x) : nf(Math.max(0, x)) + ' kg') + ' × ' + n; }).join(', ') + '</p>';
  };

  function logSet(id) {
    const e = exFor(id), f = ui.form, jump = e.goal === 'jump', was = L.full(L.okList(st, today()));
    readForm();
    const fail = m => { const x = $('#f-err'); x.textContent = m; x.hidden = false; };
    let w = jump ? 0 : parse(f.w); const r = parse(f.r), h = f.h === '' ? null : parse(f.h);
    if (!(w >= 0 && w <= 1000)) return fail('Trag das Gewicht als Zahl ein, zum Beispiel 12,5.');
    if (f.help) w = -w;
    if (!(Number.isInteger(r) && r >= 1 && r <= 500)) return fail('Trag die Wiederholungen als ganze Zahl ein.');
    if (h != null && !(h >= 1 && h <= 400)) return fail('Trag die Höhe in Zentimetern ein oder lass das Feld leer.');
    const bw = L.bwAt(st, today()), s = { id: L.uid(), exId: id, date: today(), ts: Date.now(), weight: w || 0, reps: r, rir: L.isQuality(e.goal) ? null : f.rir, q: L.isQuality(e.goal) ? f.q : null, height: jump ? h : null, bw, warm: f.warm, goal: e.goal };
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
    ui.form = null;
    if (p.done && !s.warm) { const nx = items().find(i => !i.done && !i.opt && i.plan.sets > 0); if (nx && items().some(i => i.ex.id === id)) ui.sel = nx.ex.id; else { ui.work = false; ui.sel = null; } }
    if (!s.warm && ui.work) startTimer(L.cfg(st, e).rest); else if (!ui.work) stopTimer();
    render(true);
    const rk = L.rankOf(L.points(st).total);
    if (!was && L.full(L.okList(st, today()))) party();
    else if (rk.i > oldRank && rk.i > st.settings.rankSeen) { st.settings.rankSeen = rk.i; save(); openSheet(head('Neuer Rang') + `<div class="party"><img src="${rankImg(rk.i)}" alt=""><h1>${rk.name}</h1><p class="mute" style="margin:8px 0 18px">${rk.next ? 'Nächstes Ziel: ' + rk.next.name : 'Du hast den höchsten Rang erreicht.'}</p><button class="btn pri" data-a="close">Weiter trainieren</button></div>`); }
    else if (max != null && nm > max * 1.005) toast('Neuer Bestwert: ' + nf(Math.round(nm * 10) / 10) + (jump ? ' cm' : ' kg geschätztes 1RM'));
    else toast(p.done ? e.name + ' ist für heute erledigt' : 'Gespeichert');
  }
  const readForm = () => { const f = ui.form; if (!f) return; const g = id => { const x = document.getElementById(id); return x ? x.value : null; };
    if (g('f-w') != null) f.w = g('f-w'); if (g('f-r') != null) f.r = g('f-r'); if (g('f-h') != null) f.h = g('f-h').trim(); const w = $('#f-warm'); if (w) { f.warm = w.checked; f.more = $('#f-more').open; } };

  /* ---------- EMOM ---------- */
  const EK = KEY + '.emom';
  let em = null, setup = null;
  try { em = JSON.parse(localStorage.getItem(EK)); if (em && !(em.start > 0 && L.isDate(em.date) && Array.isArray(em.items) && em.items.length && em.items.every(i => ex(i.id)))) em = null; } catch (e) { em = null; }
  const emSave = () => { try { em ? localStorage.setItem(EK, JSON.stringify(em)) : localStorage.removeItem(EK); } catch (e) {} };
  const emNow = () => em.paused || Date.now(), emIdx = () => Math.floor((emNow() - em.start) / 6e4), emTotal = () => em.rounds * em.items.length;
  const wake = () => { try { navigator.wakeLock && navigator.wakeLock.request('screen').then(l => { if (em || timer) { if (lock) lock.release(); lock = l; } else l.release(); }).catch(() => {}); } catch (e) {} };
  const tone = (f, d) => { if (!st.settings.sound || !audio) return; const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; g.gain.value = .15; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); };
  function vEmom() {
    const t = today();
    if (!em) {
      const d = L.dayPlan(st, t), its = L.emomItems(st, t);
      if (!its.length) { ui.work = false; return vHeute(); }
      if (!setup || setup.date !== t) setup = { date: t, rounds: d.emom, items: its.map(i => ({ id: i.ex.id, w: nf(Math.abs(i.ext)), help: i.ext < 0, r: String(i.reps), why: i.why })) };
      return `<div class="top"><button class="x" data-a="back" aria-label="Zurück zu Heute">‹</button><h1 class="grow" style="font-size:28px">EMOM</h1></div><p class="mute" style="margin-bottom:14px">Jede Minute startet ein Satz, reihum. Was von der Minute übrig ist, ist deine Pause.</p>
        ${setup.items.map((i, n) => { const e = ex(i.id), bw = L.share(e) > 0; return `<div class="card"><h3>${esc(e.name)}</h3><p class="small mute">${esc(i.why)}</p><div class="fields" style="margin:10px 0 0">${numField('m-w' + n, bw ? (i.help ? 'Hilfe in kg' : 'Zusatz in kg') : 'Gewicht in kg', i.w, e.step || 2.5)}${numField('m-r' + n, 'Wiederholungen', i.r, 1)}</div></div>`; }).join('')}
        <div class="card">${numField('m-n', 'Runden', String(setup.rounds), 1)}</div><p class="err" id="m-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="emgo">Los</button>`;
    }
    const k = em.items.length, i = Math.min(emIdx(), emTotal() - 1), it = em.items[i % k], e = ex(it.id), nx = i + 1 < emTotal() ? em.items[(i + 1) % k] : null;
    return `<div class="top"><b class="grow">Runde ${Math.floor(i / k) + 1} von ${em.rounds}</b><span class="mute">Minute ${i + 1} von ${emTotal()}</span></div>
      <section class="hero emom"><h1>${esc(e.name)}</h1><p class="big">${it.r}${it.w ? ` <small>× ${esc(L.kgx(e, it.w))}</small>` : ''}</p><p class="clock" id="em-clock" role="timer">1:00</p><div class="bar"><i id="em-bar"></i></div>
      ${em.paused ? '<p style="margin-top:12px"><b>Pausiert</b></p>' : ''}
      <span class="lab" style="margin-top:16px">Geschafft in dieser Minute</span><div class="step"><button data-a="emr" data-v="-1" aria-label="Eine weniger">−</button><b id="em-r">${em.done[i] == null ? it.r : em.done[i]}</b><button data-a="emr" data-v="1" aria-label="Eine mehr">+</button></div>
      <p class="small mute" style="margin-top:8px">Zählt automatisch, sobald die Minute um ist.</p></section>
      <p class="mute" style="margin:14px 0">${nx ? 'Danach: ' + nx.r + ' × ' + esc(ex(nx.id).name) : 'Letzte Minute'}</p>
      <div class="btns"><button class="btn" data-a="empause">${em.paused ? 'Weiter' : 'Pause'}</button><button class="btn" data-a="emstop">Beenden</button></div>`;
  }
  let emLast = -1, emBeep = -1;
  function emTick() {
    if (!em) return;
    const now = Date.now();
    if (!em.paused && now - em.seen > 90000) { em.paused = em.seen; emSave(); render(); toast('EMOM pausiert, weil Gymmie nicht offen war'); }
    if (!em.paused) em.seen = now;
    const i = emIdx();
    if (i >= emTotal()) return emEnd(emTotal());
    if (i !== emLast) { const first = emLast < 0; emLast = i; emSave(); if (!em.paused) { tone(1040, .35); if (!first && navigator.vibrate) navigator.vibrate(250); } if (ui.tab === 'heute') render(); }
    const left = 60 - Math.floor((emNow() - em.start) / 1000) % 60, c = $('#em-clock');
    if (left <= 3 && !em.paused && emBeep !== i * 10 + left) { emBeep = i * 10 + left; tone(660, .1); }
    if (c) { c.textContent = left === 60 ? '1:00' : '0:' + String(left).padStart(2, '0'); $('#em-bar').style.width = left / 60 * 100 + '%'; }
  }
  function emEnd(n) {
    const x = em, was = L.full(L.okList(st, today())); let c = 0;
    for (let i = 0; i < n; i++) { const it = x.items[i % x.items.length], r = x.done[i] == null ? it.r : x.done[i]; if (r > 0 && ex(it.id)) { c++; st.sets.push({ id: L.uid() + i, exId: it.id, date: x.date, ts: x.start + i * 6e4, weight: it.w, reps: r, rir: null, q: null, height: null, bw: L.bwAt(st, x.date), warm: false, emom: true, goal: 'endurance' }); } }
    if (n >= x.rounds * x.items.length) dayRec(x.date).fin = true;
    em = null; setup = null; emLast = -1; ui.work = false; ui.form = null; L.sync(st, x.date); if (save()) emSave();
    if (!timer && lock) { lock.release().catch(() => {}); lock = null; }
    render(true);
    if (!was && L.full(L.okList(st, today()))) party(); else toast(n >= x.rounds * x.items.length ? 'EMOM geschafft' : c ? c + (c === 1 ? ' Minute' : ' Minuten') + ' gespeichert' : 'EMOM beendet, nichts gespeichert');
  }
  const emRead = () => { if (!setup) return; setup.items.forEach((i, n) => { if ($('#m-w' + n)) { i.w = $('#m-w' + n).value; i.r = $('#m-r' + n).value; } }); if ($('#m-n')) setup.rounds = $('#m-n').value; };

  /* ---------- Tagesziele ---------- */
  const gdate = () => L.addDays(today(), -ui.gd);
  const dayRec = d => st.days[d] || (st.days[d] = { sleep: null, protein: null, fin: false, swap: null, ok: [false, false, false] });
  const party = () => { const S = L.dayStreak(st, today()); openSheet(`<div class="party"><div class="bigflame">${FLAME}</div><h1>${S.n} ${S.n === 1 ? 'Tag' : 'Tage'} in Folge</h1><p class="mute" style="margin:8px 0 18px">Training, Schlaf und Protein: alle 3 Ziele geschafft.${S.n % 7 === 0 ? ' Du bekommst einen Joker.' : ''}</p><button class="btn pri" data-a="close">Weiter so</button></div>`); };
  function setDay(date, fn, msg) {
    const was = L.full(L.okList(st, today()));
    const rec = st.days[date], keep = date !== today() && rec ? rec.ok[0] : null; fn(dayRec(date)); L.sync(st, date);
    if (keep != null) st.days[date].ok[0] = keep; // Plan kann sich seit gestern geändert haben
    save(); render();
    if (!was && L.full(L.okList(st, today()))) party(); else if (msg) toast(msg);
  }
  const dayToggle = () => `<div class="chips eq" style="margin-bottom:16px">${['Heute', 'Gestern'].map((n, i) => `<button data-a="gd" data-v="${i}" aria-pressed="${ui.gd === i}">${n}</button>`).join('')}</div>`;
  let gs = null;
  function sleepSheet() { gs = 'sleep'; const d = gdate(), r = st.days[d] || {}, last = Object.keys(st.days).sort().reverse().map(k => st.days[k].sleep).find(v => v != null);
    openSheet(head('Schlaf') + dayToggle() + `<p class="mute" style="margin-bottom:10px">Wie lange hast du in der Nacht auf ${ui.gd ? 'gestern' : 'heute'} geschlafen? Dein Ziel: ${nf(st.settings.sleepGoal)} Stunden.</p>${numField('g-sleep', 'Stunden', nf(r.sleep != null ? r.sleep : last != null ? last : st.settings.sleepGoal), 0.5)}<p class="err" id="g-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="sleepsave">Speichern</button>`); }
  function protSheet() { gs = 'prot'; const d = gdate(), v = (st.days[d] || {}).protein || 0, g = L.proteinGoal(st, d);
    openSheet(head('Protein') + dayToggle() + `<p class="big" style="color:inherit;margin-top:0">${nf(v)} <small style="color:inherit">von ${g} g</small></p><div class="bar"><i style="width:${Math.min(100, v / g * 100)}%"></i></div>
      <div class="chips eq" style="margin-top:14px">${[10, 20, 30, 40].map(n => `<button data-a="padd" data-v="${n}">+${n} g</button>`).join('')}</div>
      <div class="btns" style="margin-top:10px"><button class="btn" data-a="padd" data-v="-10">10 g weniger</button><button class="btn" data-a="pfull" ${v >= g ? 'disabled' : ''}>Ziel erreicht</button></div>
      <details><summary>Wie viel Protein ist wo drin?</summary><p class="small mute">Ungefähre Werte: 100 g Hühnerbrust gegart 30 g, 250 g Magertopfen 30 g, 1 Ei 7 g, 100 g Linsen gekocht 9 g, 1 Portion Proteinpulver 20–25 g. Genaues steht auf der Packung.</p></details><button class="btn pri" style="margin-top:8px" data-a="close">Fertig</button>`); }
  const streakSheet = () => { const S = L.dayStreak(st, today()), g = L.okList(st, today()), open = ['Training', 'Schlaf', 'Protein'].filter((_, i) => !g[i]);
    openSheet(head('Tagesserie') + `<div class="party"><div class="bigflame ${S.todayDone ? '' : 'off'}">${FLAME}</div><h1>${S.n} ${S.n === 1 ? 'Tag' : 'Tage'}</h1><p class="mute" style="margin-top:6px">${S.todayDone ? 'Heute ist geschafft.' : 'Heute fehlt noch: ' + open.join(', ') + '.'}</p></div>
      <div class="stats two" style="margin:14px 0"><div><b>${S.best}</b><span>Beste Serie</span></div><div><b>${S.jokers}</b><span>${S.jokers === 1 ? 'Joker' : 'Joker'} übrig</span></div></div>
      <div class="card small stack"><p>Ein Tag zählt, wenn alle 3 Ziele erfüllt sind. An Ruhetagen gilt Training als erfüllt.</p><p>Alle 7 Tage bekommst du einen Joker, höchstens 2. Verpasst du einen Tag, rettet er deine Serie automatisch.</p><p>Schlaf und Protein kannst du für gestern noch nachtragen.</p></div>`); };

  /* ---------- Plan ---------- */
  function vPlan() {
    const seg = `<div class="head"><h1>Plan</h1></div><div class="chips eq" style="margin-bottom:14px">${[['woche', 'Meine Woche'], ['uebungen', 'Übungen']].map(([k, n]) => `<button data-a="seg" data-v="${k}" aria-pressed="${ui.seg === k}">${n}</button>`).join('')}</div>`;
    if (ui.seg === 'uebungen') return seg + vUebungen();
    const by = Object.fromEntries(st.exercises.filter(e => !e.archived).map(e => [e.id, e])), hints = L.planHints(st), tw = L.wd(today());
    return seg + (st.plan ? '' : `<div class="card stack" style="margin-bottom:10px"><p>Tippe auf einen Tag und such dir aus, was du trainierst. Oder starte mit einem Beispiel und ändere es.</p><button class="btn pri" data-a="week">Fertige Woche auswählen</button></div>`) +
      L.DAYS.map((n, i) => { const d = st.plan ? st.plan[i] : L.restDay(), its = d.items.map(x => by[x]).filter(Boolean), rest = !its.length && !d.vb; return `<button class="item day ${rest ? 'off' : ''}" data-a="dedit" data-v="${i}"><span class="dn ${i === tw ? 'now' : ''}">${n.slice(0, 2)}</span><span class="grow"><b>${rest ? 'Ruhetag' : esc(d.name || dayName({ ...d, items: its }))}</b>${rest ? '' : `<span class="small mute">${esc([its.length && d.emom ? (/emom/i.test(d.name) ? '' : 'EMOM') : its.length && d.goal ? GOALS[d.goal].name : '', its.map(e => e.name).join(', '), d.vb && d.name !== spName(d.sport) ? spName(d.sport) : ''].filter(Boolean).join(' · '))}</span>`}</span><span class="mute" aria-hidden="true">›</span></button>`; }).join('') +
      '<button class="btn" style="margin-top:12px" data-a="sports">Trainings für deine Sportart</button>' + (st.plan ? '<button class="btn" style="margin-top:10px" data-a="week">Fertige Woche auswählen</button>' : '') +
      (hints.length ? `<h2>Tipps zum Plan</h2><div class="card small stack">${hints.slice(0, 4).map(h => `<p>${esc(h)}</p>`).join('')}</div>` : '');
  }
  function applyWeek(w) {
    const old = st.plan, id = l => { const b = LIB.find(x => x.lib === l); let e = st.exercises.find(x => x.lib === l) || st.exercises.find(x => x.name.trim().toLowerCase() === b.name.toLowerCase()); if (!e) { e = fromLib(b); st.exercises.push(e); } e.archived = false; return e.id; };
    // Eingetragene Sporttage bleiben erhalten
    st.plan = L.DAYS.map((_, i) => { const d = w.days[i], vb = !!(old && old[i].vb) || !!(d && d.vb && st.profile.volleyball); const sport = vb ? (old && old[i].sport) || 'volleyball' : null; return d && d.lib ? { name: d.name, goal: d.goal, items: d.lib.map(id), vb, sport, opt: (d.opt || []).map(id), emom: d.emom || null } : { ...L.restDay(), vb, sport, name: vb ? spName(sport) : '' }; });
    save();
  }
  let de = null;
  const match = t => st.exercises.filter(e => !e.archived && (t.jump ? e.goal === 'jump' : e.goal !== 'jump' && (!t.m || t.m.includes(e.muscles[0])))).map(e => e.id);
  const ensurePlan = () => st.plan || (st.plan = L.DAYS.map(L.restDay));
  function sample() {
    const need = k => { const t = TPL.find(x => x.k === k); let ids = match(t); if (!ids.length) { t.lib.slice(0, 2).forEach(l => st.exercises.push(fromLib(LIB.find(x => x.lib === l)))); ids = match(t); } return ids; };
    const push = need('push'), pull = need('pull'), D0 = L.restDay, day = (name, goal, items) => ({ ...D0(), name, goal, items });
    st.plan = [day('Push', 'strength', push), day('Pull', 'strength', pull), D0(), day('Oberkörper', 'endurance', match(TPL.find(x => x.k === 'ober'))), st.profile.volleyball ? { ...D0(), name: 'Volleyball', vb: true, sport: 'volleyball' } : day('Beine', 'hyper', need('beine')), D0(), D0()];
    save(); render(true); toast('Beispielwoche übernommen. Tippe auf einen Tag, um ihn zu ändern.');
  }
  const openDay = i => { const d = st.plan ? st.plan[i] : L.restDay(); de = { i, name: d.name, goal: d.goal, items: d.items.filter(x => ex(x) && !ex(x).archived), vb: d.vb, sport: d.sport || null, opt: (d.opt || []).slice(), emom: d.emom || null, k: null, fresh: {}, prev: null }; const t = TPL.find(x => d.name === tName(x, d.sport)); if (t) de.k = t.k; drawDay(); };
  const tName = (t, sp) => t.name + (sp ? ' ' + spName(sp) : '');
  /* Neue Übungen aus einem Vorschlag landen erst beim Speichern in der Liste. */
  const dx = id => ex(id) || de.fresh[id];
  const libNames = a => a.map(l => LIB.find(x => x.lib === l).name).join(', ');
  const findLib = l => { const b = LIB.find(x => x.lib === l); return st.exercises.find(x => x.lib === l && !x.archived) || st.exercises.find(x => x.lib === l) || st.exercises.find(x => x.name.trim().toLowerCase() === b.name.toLowerCase()); };
  const draftId = l => { const have = findLib(l) || Object.values(de.fresh).find(x => x.lib === l); if (have) return have.id; const e = fromLib(LIB.find(x => x.lib === l)); de.fresh[e.id] = e; return e.id; };
  const adopt = ids => ids.forEach(id => { if (!ex(id) && de.fresh[id]) st.exercises.push(de.fresh[id]); const e = ex(id); if (e) e.archived = false; });
  const keepDraft = () => { if (!de.prev && de.items.length) de.prev = { items: de.items, opt: de.opt, emom: de.emom, name: de.name, goal: de.goal, k: de.k }; };
  function fillSport(k, sp) {
    if (!de.sport) keepDraft();
    Object.assign(de, { k, sport: sp, name: tName(TPL.find(x => x.k === k), sp), goal: null, emom: null, opt: [], items: SPORTS[sp].t[k].lib.map(draftId) });
  }
  const sportList = (sp, a, cur) => TPL.filter(t => t.k !== cur).map(t => `<button class="item" data-a="${a}" data-v="${t.k}"><span class="grow"><b>${esc(tName(t, sp))}</b><span class="small mute">${esc(libNames(SPORTS[sp].t[t.k].lib))}</span></span><span class="mute" aria-hidden="true">›</span></button>`).join('');
  const sportLink = sp => `<button class="txt small" data-a="wsport" data-v="${sp}">Studien und Quellen zu ${spName(sp)}</button>`;
  function drawDay() {
    const pos = sheet.scrollTop, d = de, all = st.exercises.filter(e => !e.archived), left = all.filter(e => !d.items.includes(e.id)), t = TPL.find(x => x.k === d.k), have = new Set([...all, ...d.items.map(dx)].map(e => e.lib)), sp = d.sport;
    const libs = t ? (sp ? SPORTS[sp].t[t.k].lib : t.lib).filter(l => !have.has(l)).map(l => LIB.find(x => x.lib === l)) : [], load = d.items.some(x => dx(x).goal !== 'jump');
    openSheet(head(L.DAYS[d.i]) + `<span class="lab">Was steht an?</span><div class="chips">${TPL.map(x => `<button data-a="dtpl" data-v="${x.k}" aria-pressed="${d.k === x.k}">${x.name}</button>`).join('')}<button data-a="drest" aria-pressed="${!d.items.length && !d.vb && !d.k && !sp}">Ruhetag</button></div>
      <span class="lab" style="margin-top:16px">Speziell für eine Sportart?</span><div class="chips"><button data-a="dsport" data-v="" aria-pressed="${!sp}">Nein</button>${Object.keys(SPORTS).map(k => `<button data-a="dsport" data-v="${k}" aria-pressed="${sp === k}">${spName(k)}</button>`).join('')}</div>
      ${sp ? `<label class="check"><input type="checkbox" data-a="dvb" ${d.vb ? 'checked' : ''}>Auch ${spName(sp)} selbst an dem Tag</label>` : ''}
      ${sp && t ? `<div class="card small stack" style="margin-top:10px"><p>${esc(SPORTS[sp].t[t.k].why)}</p>${sportLink(sp)}</div>` : ''}
      ${sp && !t && !d.vb ? `<h2>Vorschläge für ${spName(sp)}</h2>${sportList(sp, 'dtpl')}${d.items.length ? '<p class="small mute" style="margin-top:8px">Ein Vorschlag ersetzt die Übungen unten. Gespeichert wird erst, wenn du auf Speichern tippst.</p>' : ''}` : ''}
      ${d.items.length || d.k ? `<label class="f"><span>Name</span><input id="d-name" maxlength="40" value="${esc(d.name)}"></label>` : ''}
      ${d.items.length ? `<label class="check"><input type="checkbox" data-a="demom" ${d.emom ? 'checked' : ''}>Als EMOM (jede Minute ein Satz)</label>${d.emom ? numField('d-emom', 'Runden', String(d.emom), 1) : ''}` : ''}
      ${load && !d.emom ? `<fieldset><legend>Ziel für diesen Tag</legend><div class="chips">${['strength', 'hyper', 'endurance', 'power'].map(g => `<button data-a="dgoal" data-v="${g}" aria-pressed="${d.goal === g}">${GOALS[g].name}</button>`).join('')}<button data-a="dgoal" data-v="" aria-pressed="${!d.goal}">Je Übung</button></div><p class="small mute" style="margin-top:8px">${d.goal ? GOALS[d.goal].rule : 'Jede Übung behält ihr eigenes Ziel.'}</p></fieldset>` : ''}
      ${d.items.length ? `<h2>Übungen</h2>${d.items.map((id, n) => `<div class="item"><span class="grow"><b>${esc(dx(id).name)}</b>${d.fresh[id] && !ex(id) ? '<span class="small mute" style="display:block">Neu in deiner Liste</span>' : ''}${d.emom ? '' : `<button class="txt small" data-a="dopt" data-v="${esc(id)}" aria-pressed="${d.opt.includes(id)}">${d.opt.includes(id) ? 'Optional' : 'Fix im Training'}</button>`}</span>${n ? `<button class="x" data-a="dup" data-v="${n}" aria-label="${esc(dx(id).name)} nach oben">↑</button>` : ''}<button class="x" data-a="ddel" data-v="${n}" aria-label="${esc(dx(id).name)} entfernen">×</button></div>`).join('')}` : ''}
      ${libs.length ? `<h2>Passt zu ${esc(tName(t, sp))}</h2>${libs.map(l => `<button class="item" data-a="dlib" data-v="${l.lib}"><span class="grow"><b>${esc(l.name)}</b><span class="small mute">${esc(l.why)}</span></span><span class="badge">Dazu</span></button>`).join('')}` : ''}
      ${left.length ? `<h2>Aus deinen Übungen</h2><div class="chips">${left.map(e => `<button data-a="dadd" data-v="${esc(e.id)}">+ ${esc(e.name)}</button>`).join('')}</div>` : ''}
      <button class="btn pri" style="margin-top:20px" data-a="dsave">Speichern</button>`);
    sheet.scrollTop = pos;
  }
  /* Trainings nach Sportart ansehen, heute machen oder in den Plan legen */
  let sv = { sp: null, k: null };
  function sportSheet() {
    const { sp, k } = sv, all = Object.keys(SPORTS), t = k && TPL.find(x => x.k === k);
    if (sp && t) { const x = SPORTS[sp].t[k], es = x.lib.map(l => findLib(l) || fromLib(LIB.find(y => y.lib === l))), sim = { ...st, exercises: [...st.exercises, ...es.filter(e => !ex(e.id))] };
      openSheet(head(tName(t, sp)) + `<p>${esc(x.why)}</p><div class="card" style="margin-top:12px">${x.lib.map((l, n) => { const b = LIB.find(y => y.lib === l), e = es[n], c = L.cfg(sim, e); return `<div class="setrow"><span>${esc(e.name)}</span><b style="white-space:nowrap">${c.sets} × ${c.repMin}–${c.repMax}</b></div><p class="small mute" style="margin:0 0 8px">${GOALS[e.goal].name}. ${esc(b.why)}</p>`; }).join('')}</div>
        <p class="small mute" style="margin-top:10px">Zusammengestellt nach Studien und Trainerumfragen, als Ganzes nicht untersucht (Faustregel).</p>${sportLink(sp)}
        <button class="btn pri" style="margin-top:14px" data-a="stoday">Heute machen</button><h2>In den Wochenplan</h2><div class="chips">${L.DAYS.map((n, i) => `<button data-a="splan" data-v="${i}" aria-label="${n}">${n.slice(0, 2)}</button>`).join('')}</div><p class="small mute" style="margin-top:8px">Du siehst den Tag vorher und kannst ihn noch ändern.</p><button class="btn" style="margin-top:14px" data-a="sback">Zurück</button>`); return; }
    openSheet(head('Trainings für deine Sportart') + `<div class="chips">${all.map(x => `<button data-a="spick" data-v="${x}" aria-pressed="${sp === x}">${spName(x)}</button>`).join('')}</div>` + (sp ? `<p class="mute" style="margin-top:12px">${esc(SPORTS[sp].d)}</p>${sportList(sp, 'sview')}<div style="margin-top:12px">${sportLink(sp)}</div>` : '<p class="mute" style="margin-top:12px">Wähl eine Sportart, dann siehst du passende Trainings.</p>'));
  }
  const dread = () => { if ($('#d-name')) de.name = $('#d-name').value.trim(); if ($('#d-emom')) { const n = parse($('#d-emom').value); de.emom = Number.isInteger(n) && n >= 1 && n <= 20 ? n : 5; } };
  /* Tag aus dem Wochenstreifen: ansehen, ändern oder heute machen */
  function wdaySheet(i) {
    const t = today(), x = L.addDays(L.weekStart(t), i), d = L.dayPlan(st, x), rec = st.days[x], okl = x === t ? L.okList(st, t) : (rec && rec.ok) || null, sw = st.days[t] && (st.days[t].swap != null || !!st.days[t].one);
    if (!d) { ui.tab = 'plan'; ui.seg = 'woche'; return render(true); }
    const its = x >= t ? (d.emom ? L.emomItems(st, x).map(i => ({ ex: i.ex, txt: emT(i) })) : L.dayItems(st, x).map(i => ({ ex: i.ex, txt: target(i) }))) : [];
    openSheet(head(dlong(x)) + `<div class="card"><h3>${esc(L.isRest(d) ? 'Ruhetag' : dayName(d))}</h3>${d.emom ? `<p class="mute">EMOM, ${d.emom} Runden</p>` : d.goal && d.items.length ? `<p class="mute">${GOALS[d.goal].name}</p>` : ''}${its.length ? `<div style="margin-top:8px">${its.map(e => `<div class="setrow"><span>${esc(e.ex.name)}</span><b>${e.txt}</b></div>`).join('')}</div>` : ''}</div>
      ${x <= t ? `<div class="card" style="margin-top:10px">${['Training', 'Schlaf', 'Protein'].map((n, k) => `<div class="setrow"><span>${n}</span><b>${okl && okl[k] ? '✓' : 'Nicht erfüllt'}</b></div>`).join('')}</div>` : ''}
      <div class="stack" style="margin-top:14px">${st.plan && i !== L.wd(t) && !L.isRest(st.plan[i]) ? `<button class="btn" data-a="swap" data-v="${i}">Dieses Training heute machen</button>` : ''}${x === t && sw ? `<button class="btn" data-a="swap" data-v="">${st.plan ? 'Zurück zum geplanten Tag' : 'Training für heute entfernen'}</button>` : ''}<button class="btn" data-a="dedit" data-v="${i}">${L.DAYS[i]} im Plan ändern</button></div>`);
  }
  const freeSheet = () => { const q = L.queue(st, today()), t = today();
    openSheet(head('Was möchtest du machen?') + '<button class="btn" style="margin-bottom:16px" data-a="sports">Trainings für deine Sportart</button>' + (st.plan ? `<h2 style="margin-top:0">Anderer Tag aus deinem Plan</h2><div class="chips">${st.plan.map((d, i) => L.isRest(d) || i === L.wd(t) ? '' : `<button data-a="swap" data-v="${i}">${esc(dayName(d))} (${L.DAYS[i].slice(0, 2)})</button>`).join('')}<button data-a="swaprest">Heute Ruhetag</button></div><h2>Einzelne Übung</h2>` : '') +
      q.map(x => ({ ...x, plan: L.plan(st, exFor(x.ex.id), t), ex: exFor(x.ex.id) })).map(x => `<button class="item" data-a="go" data-v="${esc(x.ex.id)}"><span class="grow"><b>${esc(x.ex.name)}</b><span class="small mute">${esc(x.text)}</span></span><span class="val">${x.state === 'today' ? '✓' : target(x)}</span></button>`).join('') +
`<h2>Sport gemacht?</h2><div class="chips">${Object.keys(SPORTS).map(k => `<button data-a="game" data-v="${k}" aria-pressed="${didToday(k)}">${spName(k)}${didToday(k) ? ' ✓' : ''}</button>`).join('')}</div>`); };

  /* ---------- Übungen ---------- */
  function vUebungen() {
    const act = st.exercises.filter(e => !e.archived), arc = st.exercises.filter(e => e.archived), wk = L.weekMuscles(st, today());
    const have = new Set(act.map(e => e.lib)), cover = new Set(act.flatMap(e => [...e.muscles, ...(e.secondary || [])])), main = new Set(act.flatMap(e => e.muscles));
    const seen = new Set(), mine = L.sportsOf(st), forMe = new Set(mine.flatMap(k => Object.values(SPORTS[k].t).flatMap(t => t.lib)));
    const sug = LIB.filter(l => !have.has(l.lib) && !act.some(e => e.name.toLowerCase() === l.name.toLowerCase())).map(l => ({ l, s: (forMe.has(l.lib) ? 3 : 0) + (!cover.has(l.muscles[0]) ? 2 : !main.has(l.muscles[0]) ? 1.5 : 0) }))
      .filter(x => x.s > 0 && (x.l.goal !== 'jump' || mine.length)).sort((a, b) => b.s - a.s)
      .filter(x => { const k = x.l.muscles[0] + (x.l.goal === 'jump'); if (seen.has(k) && !forMe.has(x.l.lib)) return false; seen.add(k); return true; }).slice(0, 6);
    return `<button class="btn pri" data-a="new">Neue Übung</button><button class="btn" style="margin-top:10px" data-a="lib">Aus Liste wählen</button>
      ${act.map(e => { const r = L.exRank(st, e, today()); return `<button class="item" data-a="edit" data-v="${esc(e.id)}">${r ? `<img src="${rankImg(r.i)}" alt="${r.name}">` : ''}<span class="grow"><b>${esc(e.name)}</b><span class="small mute">${GOALS[e.goal].name}, ${e.muscles.map(m => MUSCLES[m]).join(', ')}</span></span><span class="mute">Ändern</span></button>`; }).join('')}
      ${act.length && sug.length ? `<h2>Passt dazu</h2><p class="mute small">${mine.length ? 'Für ' + mine.map(spName).join(', ') + ' und für Muskeln, die deine Übungen wenig trainieren.' : 'Für Muskeln, die deine Übungen wenig oder nicht direkt trainieren.'} Auswahl nach Faustregel.</p>${sug.map(x => libItem(x.l)).join('')}` : ''}
      ${arc.length ? `<h2>Archiv</h2>${arc.map(e => `<button class="item" data-a="edit" data-v="${esc(e.id)}"><span class="grow"><b>${esc(e.name)}</b></span><span class="mute">Ändern</span></button>`).join('')}` : ''}`;
  }
  const libItem = l => `<div class="item"><span class="grow"><b>${esc(l.name)}</b><span class="small mute">${GOALS[l.goal].name}, ${MUSCLES[l.muscles[0]]}. ${esc(l.why)}</span></span><button class="badge" style="min-height:44px;padding:0 14px" data-a="add" data-v="${l.lib}" aria-label="${esc(l.name)} hinzufügen">Dazu</button></div>`;
  const fromLib = l => ({ id: L.uid(), name: l.name, goal: l.goal, muscles: l.muscles.slice(), secondary: l.secondary.slice(), bwPct: l.bwPct, step: l.step, baseline: [], baselineDate: null, repMin: l.rep ? l.rep[0] : null, repMax: l.rep ? l.rep[1] : null, sets: l.sets || null, rest: null, std: l.std ? l.std.slice() : null, lib: l.lib, note: '', archived: false });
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
    if (s.date === L.addDays(today(), -1) || es.date === L.addDays(today(), -1)) L.sync(st, L.addDays(today(), -1));
    commit('Geändert');
  }
  const commit = msg => { save(); ui.form = null; closeSheet(); render(); if (msg) toast(msg); };

  /* ---------- Fortschritt ---------- */
  const METRICS = { e1: ['Geschätztes 1RM', 'kg'], weight: ['Schwerster Satz', 'kg'], reps: ['Meiste Wdh.', ''], height: ['Sprunghöhe', 'cm'], sum: ['Anzahl gesamt', ''] };
  function vFortschritt() {
    const t = today(), pts = L.points(st), wk = L.weekMuscles(st, t);
    let sessions = ''; const S = L.dayStreak(st, t), list = st.exercises.filter(e => st.sets.some(s => s.exId === e.id));
    const used = new Set(st.exercises.filter(e => !e.archived && !L.isQuality(e.goal)).flatMap(e => [...e.muscles, ...e.secondary]));
    let html = `<div class="head"><h1>Fortschritt</h1></div><div class="stats"><div><b>${S.n}</b><span>Tagesserie</span></div><div><b>${S.best}</b><span>Beste Serie</span></div><div><b>${pts.pbs}</b><span>${pts.pbs === 1 ? 'Bestwert' : 'Bestwerte'}</span></div></div>`;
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
  const vWissen = () => { const ids = Object.keys(SOURCES); return `<div class="top"><button class="x" data-a="tab" data-v="profil" aria-label="Zurück zum Profil">‹</button><h1 class="grow">Wissen</h1></div><p class="mute">Woher die Empfehlungen kommen. Geprüft am ${D.CHECKED}.</p>
    <div class="card small stack" style="margin-top:12px"><p><span class="ev study">${EV.study}</span> Von Übersichtsarbeiten gestützt</p><p><span class="ev mixed">${EV.mixed}</span> Hinweise, aber uneinheitlich oder ungenau</p><p><span class="ev rule_">${EV.rule}</span> Erfahrung oder Festlegung der App</p></div>
    ${RULES.map(g => `<h2${g.k ? ` id="w-${g.k}"` : ''}>${g.t}</h2><div class="card">${g.items.map(i => `<div class="rule"><span class="ev ${i.ev === 'rule' ? 'rule_' : i.ev}">${EV[i.ev]}</span><h3>${i.h}</h3><p>${i.d}</p>${i.s.length ? `<p class="small" style="margin-top:4px">Quelle: ${i.s.map(k => `<a href="#q-${k}">[${ids.indexOf(k) + 1}]</a>`).join(' ')}</p>` : ''}</div>`).join('')}</div>`).join('')}
    <h2>Quellen</h2><div class="card">${ids.map((k, i) => { const s = SOURCES[k]; return `<div class="rule" id="q-${k}"><p><b>[${i + 1}]</b> ${esc(s.a)} (${s.y}). <span lang="en">${esc(s.t)}</span>. ${esc(s.j)}.</p><p class="small mute">Geprüft: ${s.r}. <a href="${s.u}" target="_blank" rel="noopener">Studie öffnen</a></p></div>`; }).join('')}</div>
    <p class="small mute" style="margin-top:14px">Die Empfehlungen der ACSM gelten für gesunde Erwachsene. Bei Schmerzen, Vorerkrankungen oder nach Verletzungen frag vorher ärztlich nach.</p>`; };

  /* ---------- Profil ---------- */
  const profFields = p => `<div class="two"><label class="f"><span>Körpergewicht in kg</span><input id="p-kg" inputmode="decimal" value="${p.weights.length ? nf(L.bwAt(st, today())) : ''}"></label><label class="f"><span>Größe in cm (optional)</span><input id="p-h" inputmode="numeric" value="${p.height ? nf(p.height) : ''}"></label></div>
    <label class="f"><span>Trainingsalter in Jahren, zum Beispiel 0,75</span><input id="p-age" inputmode="decimal" value="${p.trainingAge != null ? nf(p.trainingAge) : ''}"></label>`;
  function readProfile() {
    const v = id => $('#' + id) ? $('#' + id).value.trim() : '', kg = parse(v('p-kg')), h = v('p-h') === '' ? null : parse(v('p-h')), a = v('p-age') === '' ? null : parse(v('p-age')), re = v('p-reach') === '' ? null : parse(v('p-reach'));
    if (!(kg >= 20 && kg <= 400)) return 'Trag dein Körpergewicht in kg ein.';
    if (h != null && !(h >= 100 && h <= 250)) return 'Trag die Größe in Zentimetern ein, zum Beispiel 180.';
    if (a != null && !(a >= 0 && a <= 80)) return 'Trag das Trainingsalter in Jahren ein.';
    if (re != null && !(re >= 100 && re <= 350)) return 'Trag die Reichhöhe in Zentimetern ein.';
    const p = st.profile, t = today();
    p.height = h; p.trainingAge = a; if ($('#p-reach')) p.reach = re;
    if (!p.weights.length || L.bwAt(st, t) !== kg) { p.weights = p.weights.filter(w => w.date !== t); p.weights.push({ date: t, kg }); }
    return null;
  }
  const vProfil = () => `<div class="head"><h1>Profil</h1></div><div class="card">${profFields(st.profile)}
      ${st.profile.reach || L.sportsOf(st).some(k => L.SPORTS[k].jump) ? `<label class="f"><span>Reichhöhe im Stand in cm (optional)</span><input id="p-reach" inputmode="numeric" value="${st.profile.reach ? nf(st.profile.reach) : ''}"></label>` : ''}
      <p class="err" id="p-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="psave">Profil speichern</button>
      <p class="small mute" style="margin-top:10px">Das Körpergewicht zählt bei Klimmzügen und Dips zur Last. Trag Änderungen hier ein, alte Sätze bleiben unverändert. Die Größe wird nur gespeichert und ändert keine Empfehlung.</p></div>
    <h2>Tagesziele</h2><div class="card"><div class="two"><label class="f" style="margin:0"><span>Schlaf in Stunden</span><input id="g-s" inputmode="decimal" value="${nf(st.settings.sleepGoal)}"></label><label class="f" style="margin:0"><span>Protein in g pro kg</span><input id="g-p" inputmode="decimal" value="${nf(st.settings.proteinPerKg)}"></label></div><p class="small mute" style="margin-top:8px">Das sind für dich ${L.proteinGoal(st, today())} g Protein am Tag. Für Jugendliche werden 8–10 Stunden Schlaf empfohlen, für Erwachsene mind. 7.</p><p class="err" id="gg-err" role="alert" hidden></p><button class="btn" style="margin-top:12px" data-a="ggsave">Ziele speichern</button></div>
    <button class="item" style="margin-top:14px" data-a="tab" data-v="wissen"><span class="grow"><b>Wissen und Quellen</b><span class="small mute">Woher die Empfehlungen kommen</span></span><span class="mute" aria-hidden="true">›</span></button>
    <h2>Deine Daten</h2><div class="card stack"><p>${social && social.on() ? 'Dein Training liegt auf diesem Gerät. Für Freunde freigegebene Werte liegen auch am Server.' : 'Alles liegt nur auf diesem Gerät.'} ${st.settings.lastExport ? 'Letzte Sicherung: ' + dlong(st.settings.lastExport) + '.' : 'Du hast noch keine Sicherung.'}</p>
      <div class="btns"><button class="btn" data-a="export">Exportieren</button><button class="btn" data-a="import">Importieren</button></div>
      ${hasUndo() ? '<button class="btn" data-a="undo">Letzten Import rückgängig machen</button>' : ''}
      <button class="btn bad" data-a="wipe">Alle Daten löschen</button></div>
    <h2>Einstellungen</h2><div class="card"><span class="lab">Aussehen</span><div class="chips eq">${[['dark', 'Dunkel'], ['light', 'Hell'], ['auto', 'Wie am Handy']].map(([v, n]) => `<button data-a="theme" data-v="${v}" aria-pressed="${st.settings.theme === v}">${n}</button>`).join('')}</div>
      <label class="check"><input type="checkbox" data-c="sound" ${st.settings.sound ? 'checked' : ''}>Ton am Ende der Pause</label><p class="small mute">Die Pausenuhr meldet sich nur, solange Gymmie offen ist.</p></div>
    <h2>Am Handy installieren</h2><div class="card stack"><p><b>iPhone:</b> Seite in Safari öffnen, auf Teilen tippen, dann „Zum Home-Bildschirm“ und „Hinzufügen“. Je nach iOS-Version steht der Punkt unter „Mehr anzeigen“.</p><p><b>Android:</b> Seite in Chrome öffnen, Menü mit den drei Punkten, dann „Zum Startbildschirm hinzufügen“ oder „Installieren“.</p><p class="small mute">Am besten zuerst installieren und dann eintragen. Am iPhone können die Daten im Browser und in der installierten App getrennt sein. Dann exportieren und in der App importieren.</p></div>`;
  const hasUndo = () => { try { return !!localStorage.getItem(UNDO); } catch (e) { return false; } };
  const vStart = () => moveHint() + `<div style="text-align:center;padding:14px 0"><img src="icon-192.png" alt="" width="96" height="96" style="border-radius:24px"><h1 style="margin-top:14px">Willkommen bei Gymmie</h1><p class="mute" style="margin-top:6px">Sag kurz, wer trainiert. Alles bleibt auf diesem Gerät.</p></div>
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
  /* ---------- Umzug von GitHub Pages zu Cloudflare ---------- */
  const NEW_URL = 'https://gymmie.t465-lab.workers.dev/', MOVED = /\.github\.io$/.test(location.hostname);
  const moveHint = () => !MOVED ? '' : `<div class="card" style="margin-bottom:16px"><h3>Gymmie zieht um</h3><p class="mute" style="margin-top:4px">${ready() ? 'Nimm deine Daten in die neue App mit. Das dauert etwa zwei Minuten.' : 'Installier Gymmie gleich unter der neuen Adresse.'}</p><button class="btn" style="margin-top:10px" data-a="move">So geht’s</button></div>`;
  const moveSheet = () => openSheet(head('Gymmie zieht um') + `<div class="card stack">
    ${ready() ? '<h3>1. Daten sichern</h3><p>Am iPhone: „In Dateien sichern“ wählen. Merk dir, wo die Datei liegt.</p><button class="btn pri" data-a="export">Sicherung speichern</button>' : ''}
    <h3>${ready() ? '2' : '1'}. Neue App installieren</h3><p>Öffne diese Adresse am iPhone in Safari, am Android-Handy in Chrome:</p><p style="overflow-wrap:anywhere"><b>${NEW_URL.slice(8, -1)}</b></p><button class="btn" data-a="movecopy">Adresse kopieren</button><p><b>iPhone:</b> Teilen, dann „Zum Home-Bildschirm“.</p><p><b>Android:</b> Menü mit den drei Punkten, dann „Installieren“ oder „Zum Startbildschirm hinzufügen“.</p>
    ${ready() ? '<h3>3. Daten laden</h3><p>Öffne die neue App über ihr Symbol und tippe auf „Sicherung laden“. Wähl die Datei aus Schritt 1.</p><h3>4. Prüfen</h3><p>Schau, ob deine Sätze da sind. Erst dann lösch die alte App. Trag ab jetzt nur noch in der neuen ein.</p>' : ''}</div>`);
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
    const old = st; L.settle(inc.state, today()); st = mode === 'merge' ? L.merge(st, inc.state) : inc.state;
    if (!st.profile.weights.length) st.profile.weights = kg;
    st.settings.rankSeen = L.rankOf(L.points(st).total).i;
    if (!save()) { st = old; return; }
    ui.work = false; ui.sel = ui.form = null; closeSheet(); theme(); render(); toast(inc.dropped ? 'Geladen, ' + inc.dropped + ' fehlerhafte Einträge ausgelassen' : 'Daten geladen');
  }

  const ranksSheet = () => { const p = L.points(st), r = L.rankOf(p.total); openSheet(head('Dein Rang') + `<div class="party"><img src="${rankImg(r.i)}" alt="" style="width:150px;height:150px"><h1>${r.name}</h1><p class="mute">${nf(p.total)} Punkte</p></div><div class="card ranks">${RANKS.map((x, i) => `<div class="${i > r.i ? 'off' : ''}"><img src="${rankImg(i)}" alt=""><b>${x.name}</b><br><span class="mute">${nf(x.at)}</span></div>`).join('')}</div>
    ${weekCard()}
    <div class="card small stack" style="margin-top:10px"><p>Dein Wochenziel sind die Trainingstage aus deinem Plan, mindestens 3 und höchstens 5. Mehr Tage oder mehr Sätze bringen keine Extrapunkte.</p><p>Ein Tag zählt mit mindestens 6 Sätzen, mit eingetragenem Sport oder wenn du ein kürzeres Training ganz schaffst.</p><p>Bestwerte misst du nur an dir selbst. Wie viel Kilo andere heben, ist egal.</p><p>Aus den Wochenpunkten wächst dein Rang. Was du vor der Umstellung gesammelt hast, bleibt.</p><p class="mute">Das sind Spielwertungen, keine Studienwerte.</p></div>`); };
  function weekCard() {
    const w = L.weekScore(st, today()), W = L.WP, row = (n, sub, v, max) => `<div class="meter ${v >= max ? 'ok' : ''}"><div class="row"><span>${n} <span class="small mute">${sub}</span></span><span>${nf(v)} / ${max}</span></div><div class="bar"><i style="width:${v / max * 100}%"></i></div></div>`;
    return `<div class="card" style="margin-top:10px"><div class="row" style="justify-content:space-between"><h3>Deine Woche</h3><b class="val">${nf(w.total)}</b></div>${row('Training', w.n + ' von ' + w.goal + ' Tagen', w.train, W.train)}${row('Gym-Foto', social && social.on() ? w.photos + ' von ' + w.goal + ' Tagen' : 'braucht ein Konto', w.photo, W.photo)}${row('Neue Bestwerte', w.bests + ' von ' + W.bestMax + ' Übungen', w.best, W.best)}${row('Alle 3 Tagesziele', w.fullDays + ' von ' + W.dayMax + ' Tagen', w.days, W.days)}</div>`;
  }

  const confirmSheet = (title, text, label, act) => openSheet(head(title) + `<p>${esc(text)}</p><div class="btns" style="margin-top:16px"><button class="btn" data-a="close">Abbrechen</button><button class="btn bad" data-a="${act}">${esc(label)}</button></div>`);

  /* ---------- Rahmen ---------- */
  const TABS = { ...{ heute: ['Heute', '<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>', vHeute], plan: ['Plan', '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', vPlan], fortschritt: ['Fortschritt', '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>', vFortschritt] }, ...(MOVED || !/^https?:$/.test(location.protocol) ? {} : { freunde: ['Freunde', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6M15.5 4.800a3.5 3.5 0 0 1 0 6.400M18 14.500c2.200.8 3.5 2.800 3.5 5.500"/>', () => social.view()] }), profil: ['Profil', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-7 8-7s8 3 8 7"/>', vProfil] };
  const VIEWS = { ...Object.fromEntries(Object.entries(TABS).map(([k, v]) => [k, v[2]])), wissen: vWissen };
  const theme = () => { const t = st.settings.theme, d = t === 'auto' ? (matchMedia('(prefers-color-scheme:light)').matches ? 'light' : 'dark') : t; document.documentElement.dataset.theme = d; $('meta[name=theme-color]').content = d === 'light' ? '#eef1f8' : '#0b1020'; };
  matchMedia('(prefers-color-scheme:light)').addEventListener('change', theme);
  function render(top) {
    const nav = $('#nav'); nav.hidden = !ready();
    nav.innerHTML = Object.entries(TABS).map(([k, [n, i]]) => `<button data-a="tab" data-v="${k}" ${ui.tab === k || (k === 'profil' && ui.tab === 'wissen') ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${n}${k === 'freunde' && social && social.news() ? `<i class="dot" aria-label="${social.news()} neue Anfragen"></i>` : ''}</button>`).join('');
    $('#view').innerHTML = ready() ? VIEWS[ui.tab]() : vStart();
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
    tab: v => { ui.tab = v; ui.work = false; ui.sel = null; ui.form = null; render(true); if (v === 'freunde' && social) social.refresh(); }, close: closeSheet, ranks: ranksSheet, lib: libSheet,
    back: () => { ui.work = false; setup = null; ui.form = null; render(true); }, goplan: () => A.tab('plan'), seg: v => { ui.seg = v; render(true); },
    go: v => { if (!v) { const i = items().find(i => !i.done && !i.opt && i.plan.sets > 0) || items()[0]; v = i.ex.id; } closeSheet(); ui.tab = 'heute'; ui.work = true; ui.sel = v; ui.form = null; render(true); },
    free: () => st.exercises.some(e => !e.archived) ? freeSheet() : A.goplan(), streak: streakSheet,
    fin: () => { ui.work = false; setDay(today(), r => r.fin = true, 'Training abgeschlossen'); },
    gtrain: () => { const d = L.dayPlan(st, today()); if (!d) return A.goplan(); if (L.isRest(d)) return toast('Heute ist Ruhetag. Das Ziel ist erfüllt.'); if (d.emom && !L.trainState(st, today()).ok) A.emom(); else if (d.items.length && !d.emom && !L.trainState(st, today()).ok) A.go(); else wdaySheet(L.wd(today())); },
    emom: () => { stopTimer(); closeSheet(); ui.tab = 'heute'; ui.work = 'emom'; setup = null; render(true); },
    emgo: () => {
      emRead(); const items = [], fail = m => { $('#m-err').textContent = m; $('#m-err').hidden = false; }, n = parse(setup.rounds);
      for (const i of setup.items) { const e = ex(i.id), w = parse(i.w), q = parse(i.r); if (!(w >= 0 && w <= 1000) || !(Number.isInteger(q) && q >= 1 && q <= 100)) return fail('Prüf Gewicht und Wiederholungen bei ' + e.name + '.'); if (!L.share(e) && !w) return fail('Trag bei ' + e.name + ' ein Gewicht ein.'); items.push({ id: i.id, w: i.help ? -w : w, r: q }); }
      if (!(Number.isInteger(n) && n >= 1 && n <= 20)) return fail('Runden: 1 bis 20.');
      if (st.settings.sound && !audio) try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {} if (audio && audio.state === 'suspended') audio.resume();
      em = { date: today(), start: Date.now(), seen: Date.now(), paused: null, rounds: n, items, done: {} }; emLast = -1; emSave(); wake(); emTick(); scrollTo(0, 0); },
    emr: v => { const i = emIdx(), it = em.items[i % em.items.length]; em.done[i] = Math.max(0, Math.min(500, (em.done[i] == null ? it.r : em.done[i]) + Number(v))); emSave(); $('#em-r').textContent = em.done[i]; },
    empause: () => { if (em.paused) { em.start += Date.now() - em.paused; em.seen = Date.now(); em.paused = null; } else em.paused = Date.now(); emSave(); render(); emTick(); },
    emstop: () => { const n = emIdx(); emEnd(em.done[n] != null ? n + 1 : n); },
    week: () => openSheet(head('Woche auswählen') + WEEKS.map(w => `<button class="item" data-a="wk" data-v="${w.k}"><span class="grow"><b>${w.name}</b><span class="small mute">${w.d}</span></span></button>`).join('') + '<button class="item" data-a="wk" data-v="sample"><span class="grow"><b>Einfache Beispielwoche</b><span class="small mute">4 Tage, aus deinen vorhandenen Übungen</span></span></button><p class="small mute" style="margin-top:14px">Dein bisheriger Plan wird ersetzt. Übungen und eingetragene Sätze bleiben.</p>'),
    wk: v => { const old = JSON.stringify(st.plan), oldEx = new Set(st.exercises.map(e => e.id)); if (v === 'sample') { sample(); } else applyWeek(WEEKS.find(w => w.k === v)); closeSheet(); ui.form = null; render(true);
      toast('Plan übernommen', 'Rückgängig', () => { st.plan = JSON.parse(old); st.exercises = st.exercises.filter(e => oldEx.has(e.id) || st.sets.some(s => s.exId === e.id)); commit('Alter Plan ist zurück'); }); },
    dopt: v => { dread(); de.opt = de.opt.includes(v) ? de.opt.filter(x => x !== v) : [...de.opt, v]; drawDay(); },
    demom: () => { dread(); de.emom = de.emom ? null : 5; drawDay(); },
    gsleep: () => { ui.gd = 0; sleepSheet(); }, gprot: () => { ui.gd = 0; protSheet(); }, gd: v => { ui.gd = +v; gs === 'sleep' ? sleepSheet() : protSheet(); },
    sleepsave: () => { const v = parse($('#g-sleep').value); if (!(v >= 0 && v <= 24)) { $('#g-err').textContent = 'Trag die Stunden als Zahl ein, zum Beispiel 7,5.'; $('#g-err').hidden = false; return; } closeSheet(); setDay(gdate(), r => r.sleep = v, 'Schlaf gespeichert'); },
    padd: v => { const d = gdate(); let done = false; setDay(d, r => { r.protein = Math.max(0, Math.min(1000, (r.protein || 0) + Number(v))); }); done = sheet.querySelector('.party'); if (!done) protSheet(); },
    pfull: () => { const d = gdate(); setDay(d, r => r.protein = Math.max(r.protein || 0, L.proteinGoal(st, d))); if (!sheet.querySelector('.party')) protSheet(); },
    ggsave: () => { const a = parse($('#g-s').value), b = parse($('#g-p').value); if (!(a >= 5 && a <= 12) || !(b >= .8 && b <= 3)) { $('#gg-err').textContent = 'Schlaf: 5 bis 12 Stunden. Protein: 0,8 bis 3 g pro kg.'; $('#gg-err').hidden = false; return; } st.settings.sleepGoal = a; st.settings.proteinPerKg = b; save(); render(); toast('Ziele gespeichert'); },
    wday: v => wdaySheet(+v), swap: v => { closeSheet(); setDay(today(), r => { r.swap = v === '' ? null : +v; delete r.one; r.fin = false; }, v === '' ? 'Zurück zum Plan' : 'Training für heute getauscht'); },
    swaprest: () => { const i = st.plan.findIndex(L.isRest); if (i < 0) { closeSheet(); return toast('Dein Plan hat keinen Ruhetag. Leg zuerst einen fest.'); } A.swap(String(i)); },
    sample, dedit: v => openDay(+v), dgoal: v => { dread(); de.goal = v || null; drawDay(); }, dvb: () => { dread(); de.vb = !de.vb; drawDay(); }, drest: () => { de = { ...de, name: '', items: [], opt: [], emom: null, vb: false, sport: null, k: null, prev: null }; drawDay(); },
    dsport: v => { dread(); if (v === (de.sport || '')) return;
      if (v && de.k) fillSport(de.k, v);
      else if (!v) { const t = TPL.find(x => x.k === de.k); if (de.prev) Object.assign(de, de.prev, { prev: null }); else if (t) { de.items = match(t); de.name = t.name; } de.sport = null; de.vb = false; }
      else { if (!de.sport) keepDraft(); de.sport = v; }
      drawDay(); },
    sports: () => { sv = { sp: sv.sp || L.sportsOf(st)[0] || null, k: null }; sportSheet(); }, spick: v => { sv = { sp: v, k: null }; sportSheet(); }, sview: v => { sv.k = v; sportSheet(); }, sback: () => { sv.k = null; sportSheet(); },
    splan: v => { const d = st.plan && st.plan[+v]; openDay(+v); de.vb = !!(d && d.vb && (d.sport || 'volleyball') === sv.sp); fillSport(sv.k, sv.sp); drawDay(); },
    stoday: () => { de = { items: [], opt: [], fresh: {}, prev: null }; fillSport(sv.k, sv.sp); adopt(de.items); const one = { ...L.restDay(), name: de.name, sport: sv.sp, items: de.items }; de = null; closeSheet(); ui.tab = 'heute'; ui.work = false; ui.form = null; setDay(today(), r => { r.one = one; r.fin = false; }, 'Training für heute gewählt'); },
    wsport: v => { closeSheet(); ui.tab = 'wissen'; render(true); const h = $('#w-' + v); if (h) h.scrollIntoView(); },
    dtpl: v => { dread(); const t = TPL.find(x => x.k === v); if (de.sport) fillSport(v, de.sport); else { de.k = v; de.name = t.name; de.items = match(t); de.opt = de.opt.filter(x => de.items.includes(x)); } drawDay(); }, dadd: v => { dread(); de.items.push(v); drawDay(); }, ddel: v => { dread(); de.items.splice(+v, 1); drawDay(); },
    dup: v => { dread(); const n = +v, x = de.items.splice(n, 1)[0]; de.items.splice(n - 1, 0, x); drawDay(); },
    dlib: v => { dread(); const id = draftId(v); if (!de.items.includes(id)) de.items.push(id); drawDay(); },
    dsave: () => { dread(); const d = de, rest = !d.items.length && !d.vb; adopt(d.items); ensurePlan()[d.i] = rest ? L.restDay() : { name: d.items.length ? d.name : spName(d.sport), goal: d.items.length ? d.goal : null, items: d.items, vb: d.vb, sport: d.sport || null, opt: d.emom ? [] : d.opt.filter(x => d.items.includes(x)), emom: d.items.length ? d.emom : null }; ui.form = null; commit(L.DAYS[d.i] + ' gespeichert'); },
    log: logSet, editset: editSet, ssave: saveSet,
    sdel: () => { const i = st.sets.findIndex(s => s.id === es.id), s = st.sets.splice(i, 1)[0]; commit(); toast('Satz gelöscht', 'Rückgängig', () => { st.sets.push(s); commit(); }); },
    step: (v, b) => { const i = document.getElementById(v), c = parse(i.value), d = Number(b.dataset.d); i.value = nf(Math.max(0, Math.round(((isNaN(c) ? 0 : c) + d) * 100) / 100)).replace(/\./g, ''); },
    rir: (v, b) => { ui.form.rir = +v; pressed(b); }, q: (v, b) => { ui.form.q = +v; pressed(b); },
    help: v => { readForm(); ui.form.help = v === '1'; render(); },
    't+': () => { if (timer) { timer.end = Math.max(timer.end, Date.now()) + 30000; timer.rang = false; tick(); } }, tx: stopTimer,
    game: v => { const t = today(), k = v || 'volleyball', i = st.games.findIndex(g => g.date === t && L.gameSport(g) === k); closeSheet(); setDay(t, () => { if (i >= 0) st.games.splice(i, 1); else st.games.push({ id: L.uid(), date: t, sport: k }); }, spName(k) + (i >= 0 ? ' entfernt' : ' eingetragen')); },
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
    start: () => { const e = readProfile(); if (e) { $('#p-err').textContent = e; $('#p-err').hidden = false; return; } save(); render(true); },
    export: doExport, import: doImport, imp: applyImport, move: moveSheet,
    movecopy: () => { const no = () => toast('Kopieren ging nicht. Tipp die Adresse bitte ab.'); try { navigator.clipboard.writeText(NEW_URL).then(() => toast('Adresse kopiert'), no); } catch (e) { no(); } },
    undo: () => { try { st = L.clean(JSON.parse(localStorage.getItem(UNDO))).state; localStorage.removeItem(UNDO); } catch (e) { return toast('Rückgängig war nicht möglich'); } theme(); commit('Import rückgängig gemacht'); },
    wipe: () => confirmSheet('Alle Daten löschen?', 'Profil, Plan, Übungen und ' + st.sets.length + ' Sätze werden von diesem Gerät entfernt.' + (social && social.on() ? ' Du wirst abgemeldet. Dein Konto für Freunde bleibt bestehen, das löschst du unter Freunde.' : '') + ' Das geht nicht rückgängig, außer du hast eine Sicherung.', 'Alles löschen', 'wipe2'),
    wipe2: () => { if (social) social.forget(); try { Object.keys(localStorage).filter(k => k.startsWith(KEY)).forEach(k => localStorage.removeItem(k)); } catch (e) {} st = L.blank(); em = null; ui.tab = 'heute'; ui.work = false; ui.sel = ui.form = null; stopTimer(); closeSheet(); theme(); render(true); },
    theme: v => { st.settings.theme = v; save(); theme(); render(); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b.dataset.v, b); });
  document.addEventListener('change', e => { const c = e.target.dataset && e.target.dataset.c; if (c === 'prog') { ui.prog = e.target.value; ui.metric = null; render(); } if (c === 'sound') { st.settings.sound = e.target.checked; save(); } });
  document.addEventListener('focusin', e => { if (e.target.matches('.step input')) setTimeout(() => e.target.select(), 0); });

  if (TABS.freunde) { social = Social.create({ $, esc, nf, head, openSheet, closeSheet, toast, rankImg, today, dlong, weekCard, photo: (d, on) => setDay(d, r => { if (on) r.foto = true; else delete r.foto; }), state: () => st, render: () => render(), visible: () => ui.tab === 'freunde' && !sheet.open || !!social.news() }); Object.assign(A, social.actions); }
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
