(function () {
  'use strict';
  const { GOALS, MUSCLES, RANKS } = L, { LIB, SPORTS, TPL, GROUPS, RULES, SOURCES, EV } = D;
  const KEY = 'gymmie.v1', UNDO = 'gymmie.v1.undo';
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => L.dayOf(new Date());
  const nf = L.nf;
  const parse = v => { const t = String(v).trim().replace('−', '-').replace(',', '.'); return /^[-+]?\d+(\.\d*)?$|^[-+]?\.\d+$/.test(t) ? Number(t) : NaN; };
  const dshort = s => L.pdate(s).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const dlong = s => s === today() ? 'Heute' : s === L.addDays(today(), -1) ? 'Gestern' : L.pdate(s).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: s.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' });
  const rankImg = i => 'rang-' + (i + 1) + '-' + RANKS[i].name.toLowerCase() + '.png';
  const Q = ['Müde', 'Mittel', 'Explosiv'];

  /* ---------- Speicher ---------- */
  let st, koerper = null, social = null, cloud = null, rueck = null, dehnen = null, broken = false;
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
    try { localStorage.setItem(KEY, JSON.stringify(st)); if (social) social.changed(); if (cloud) cloud.changed(); return true; }
    catch (e) { toast('Speichern nicht möglich. Sichere deine Daten unter Profil.'); return false; }
  };
  st = load();
  window.addEventListener('storage', e => { if (e.key === KEY) { st = load(); render(); } });

  /* ---------- Desktop-Ansicht am Handy ----------
     Ist in Chrome am Android-Handy die Desktop-Ansicht an, tut der Browser so, als wäre der Schirm 980 Pixel breit, und alles wird winzig.
     Die Bildschirmbreite verrät das. Dann vergrößern wir die App um denselben Faktor. */
  const root = document.documentElement;
  let zoom = 1;
  const fitScreen = () => {
    const w = innerWidth > innerHeight ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height), z = navigator.maxTouchPoints > 0 && w > 0 && innerWidth / w > 1.3 ? Math.min(4, innerWidth / w) : 1;
    if (Math.abs(z - zoom) < .01) return;
    zoom = z; root.style.zoom = z === 1 ? '' : z; root.style.setProperty('--z', z);
  };
  fitScreen(); addEventListener('resize', fitScreen);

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
  /* Bausteine, überall gleich: Kopf mit Schließen (und Zurück), Menü aus Zeilen, Aufklapper für Selteneres */
  const head = (t, back) => `<div class="head">${back ? `<button class="x" data-a="${back[0]}" data-v="${esc(back[1] || '')}" aria-label="Zurück">‹</button>` : ''}<h2 class="grow" style="margin:0">${esc(t)}</h2><button class="x" data-a="close" aria-label="Schließen">×</button></div>`;
  const row = (a, v, t, val, bad, sub) => `<button class="mrow ${bad ? 'bad' : ''}" data-a="${a}" data-v="${esc(v == null ? '' : v)}"><span class="grow">${esc(t)}${sub ? `<span class="small mute" style="display:block">${esc(sub)}</span>` : ''}</span><span class="mv">${esc(val == null ? '' : val)}</span><span class="mute" aria-hidden="true">›</span></button>`;
  const menu = rows => { const r = rows.filter(Boolean); return r.length ? `<div class="menu">${r.join('')}</div>` : ''; };
  const folds = new Set();
  const fold = (id, t, val, html) => `<details class="fold" data-fold="${id}" ${folds.has(id) ? 'open' : ''}><summary><span class="grow">${esc(t)}</span><span class="mv">${esc(val == null ? '' : val)}</span></summary><div class="in_">${html}</div></details>`;
  document.addEventListener('toggle', e => { const d = e.target.dataset && e.target.dataset.fold; if (!d) return; e.target.open ? folds.add(d) : folds.delete(d); if (e.target.open && ui.tab === 'fortschritt' && !sheet.open) charts(); }, true);

  /* ---------- Pausen-Timer ---------- */
  /* from: Beginn der Pause, end: empfohlenes Ende, go: „Satz starten“ getippt. Es zählt immer die Uhrzeit, deshalb stimmt die Pause auch nach Sperren oder Neuladen. */
  const TK = KEY + '.timer', mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const melder = Melder.create({ key: KEY + '.push' });
  let timer = null, lock = null, audio = null;
  try { timer = JSON.parse(localStorage.getItem(TK)); if (timer && !(timer.from > 0 && timer.from <= Date.now() && timer.end > 0 && Date.now() - timer.from < 36e5)) timer = null; } catch (e) { timer = null; }
  const keepTimer = () => { try { timer ? localStorage.setItem(TK, JSON.stringify(timer)) : localStorage.removeItem(TK); } catch (e) {} };
  const resting = () => !!timer && !timer.go;
  const hideTimer = () => { $('#timer').hidden = true; const b = $('#t-btn'); if (b) b.hidden = false; if (lock) { lock.release().catch(() => {}); lock = null; } };
  const startTimer = sec => { timer = { from: Date.now(), end: Date.now() + sec * 1000, rang: false, go: null }; keepTimer(); melder.set(timer.end); melder.clear(); tick(); wake(); };
  const stopTimer = () => { timer = null; keepTimer(); melder.set(null); hideTimer(); };
  const unlockAudio = () => { if (st.settings.sound && !audio) try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {} if (audio && audio.state === 'suspended') audio.resume(); };
  const beep = () => {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    if (!st.settings.sound || !audio) return;
    [0, .25].forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.value = .15; o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .15); });
  };
  function tick() {
    const el = $('#timer'), now = Date.now(); if (!resting()) return;
    const left = Math.ceil((timer.end - now) / 1000), gone = Math.floor((now - timer.from) / 1000);
    if (left <= 3 && left > 0 && !document.hidden) melder.set(null); // Gymmie ist offen und meldet sich selbst
    if (left <= 0 && !timer.rang) { timer.rang = true; keepTimer(); if (left > -5) beep(); }
    if (left < -600) return stopTimer();
    if (el.hidden || !el.firstChild) { el.innerHTML = '<div><b></b><span></span></div><button data-a="t+">+30 s</button><button class="go" data-a="tgo">Satz starten</button><i></i>'; el.hidden = false; const b = $('#t-btn'); if (b) b.hidden = true; }
    el.querySelector('b').textContent = left > 0 ? mmss(left) : '+' + mmss(-left);
    el.querySelector('span').textContent = (left > 0 ? 'Pause seit ' : 'Vorbei, seit ') + mmss(gone);
    el.querySelector('i').style.width = Math.min(100, (now - timer.from) / (timer.end - timer.from) * 100) + '%';
  }
  setInterval(() => { tick(); emTick(); if (dehnen) dehnen.tick(); }, 250);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { emSave(); if (resting() && timer.end > Date.now()) melder.set(timer.end); return; } melder.clear(); if (em || resting()) wake(); tick(); if (ui.day !== today()) { ui.day = today(); ui.form = null; ui.work = false; render(); } });

  /* ---------- Bausteine ---------- */
  const mine = () => L.sportsOf(st);
  const goalBadge = g => `<span class="badge">${GOALS[g].name}</span>`;
  const setText = (e, s) => (e.goal === 'jump' && !s.weight ? '' : L.kgx(e, s.weight) + ' × ') + s.reps + (e.goal === 'jump' && !s.weight ? (s.reps === 1 ? ' Wiederholung' : ' Wiederholungen') : '');
  const setSub = s => [s.warm ? 'Aufwärmen' : '', s.emom ? 'EMOM' : '', s.flow ? 'Komplex' : '', s.rir != null ? 'Reserve ' + (s.rir >= 5 ? '5+' : s.rir) : '', s.height ? nf(s.height) + ' cm' : '', s.q != null ? Q[s.q] : '', s.rest ? 'Pause ' + mmss(s.rest) + (s.gap ? ' mit Satz' : '') : ''].filter(Boolean).join(', ');
  const setRow = (e, s) => `<button class="setrow" data-a="editset" data-v="${esc(s.id)}"><b>${setText(e, s)}</b><span class="mute small">${setSub(s)}</span></button>`;
  const numField = (id, label, val, step, opt = '') => `<div><label class="lab" for="${id}">${label}</label><div class="step"><button data-a="step" data-v="${id}" data-d="-${step}" aria-label="${label} weniger">−</button><input id="${id}" inputmode="${step % 1 ? 'decimal' : 'numeric'}" autocomplete="off" value="${esc(val)}" ${opt}><button data-a="step" data-v="${id}" data-d="${step}" aria-label="${label} mehr">+</button></div></div>`;

  /* ---------- Heute ---------- */
  const FLAME = '<svg class="flame" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.5 2c.6 3.4-1 5-2.6 6.9C8.3 10.7 7 12.3 7 15a5.2 5.2 0 0 0 10.4 0c0-2.3-1-4-2-5.2-.2 1.3-.8 2.2-1.7 2.7.5-3.800-.2-7.600-1.200-10.5z"/></svg>';
  const ICON = { dumb: '<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>', moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>', food: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 3.5-3 6.5 0 2 1 3.5 3 3.5zM17 13v8"/>' };
  const ring = (frac, ok, icon, label, val, act) => { const C = 2 * Math.PI * 30; return `<button class="goal ${ok ? 'ok' : ''}" data-a="${act}" aria-label="${label}: ${val}${ok ? ', geschafft' : ''}"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30" class="tr"/><circle cx="36" cy="36" r="30" class="pr" stroke-dasharray="${Math.max(0, Math.min(1, frac)) * C} ${C}" transform="rotate(-90 36 36)"/>${ok ? '<path class="ck" d="M25 37l8 8 15-17"/>' : `<g transform="translate(24 24)" class="ic">${icon}</g>`}</svg><b>${label}</b><span>${val}</span></button>`; };
  const dayName = d => d.name || (d.items.length ? 'Training' : d.vb ? spName(d.sport) : 'Ruhetag');
  const cap = t => t[0].toUpperCase() + t.slice(1), spName = k => L.SPORTS[k || 'volleyball'].name, spDid = k => L.SPORTS[k || 'volleyball'].did, didToday = k => st.games.some(g => g.date === today() && L.gameSport(g) === k);
  const target = i => i.plan.needStart ? i.plan.sets + ' × ' + i.plan.reps : (i.ex.goal === 'jump' ? '' : L.kgx(i.ex, i.plan.ext) + ' × ') + i.plan.reps;
  const emT = i => i.reps + (i.ext ? ' × ' + L.kgx(i.ex, i.ext) : L.share(i.ex) ? '' : ', Gewicht wählen');
  const exFor = id => { const e = ex(id), d = L.dayPlan(st, today()); if (!d || !d.items.includes(id)) return e; const h = L.howOf(d, e); return L.isBlock(h) ? e : L.eff(e, h); };
  // Trainingsart als Text. Der Tag zeigt sie je Übung, sobald eine vom Ziel des Tages abweicht.
  const howName = h => h === 'emom' ? 'EMOM' : h === 'flow' ? 'Komplex' : GOALS[h].name, mixed = d => d.items.some(i => d.how[i] && !L.isBlock(d.how[i])), modeNote = (d, e) => mixed(d) ? `<span class="small mute" style="display:block">${howName(e.goal)}</span>` : '';
  const items = () => L.dayItems(st, today());

  function vHeute() {
    emLost(); if (em || ui.work === 'emom') return vEmom();
    if (ui.work === 'flow' && L.flowItems(st, today())) return vFlow();
    if (ui.work && ui.work !== 'flow' && ui.sel && ex(ui.sel)) return vWork();
    ui.work = false;
    const t = today(), g = L.goals(st, t), S = L.dayStreak(st, t), pts = L.points(st), rk = L.rankOf(pts.total), d = L.dayPlan(st, t), a = L.weekStart(t);
    const top = `<header class="top"><div class="grow"><p class="mute">${L.pdate(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}${L.isNight(new Date()) ? ', neuer Tag ab 6 Uhr' : ''}</p><h1>${L.DAYS[L.wd(t)]}</h1></div>
      <button class="pill ${S.todayDone ? 'hot' : ''}" data-a="streak" aria-label="Tagesserie: ${S.n}">${FLAME}<b>${S.n}</b></button><button data-a="ranks" aria-label="Rang ${rk.name}"><img src="${rankImg(rk.i)}" alt="" width="46" height="46"></button></header>`;
    const strip = `<div class="week">${[0, 1, 2, 3, 4, 5, 6].map(i => { const x = L.addDays(a, i), rec = st.days[x], ok = x === t ? S.todayDone : L.full(rec && rec.ok), p = L.dayPlan(st, x); const state = ok ? 'full' : S.used[x] || S.off[x] ? 'joker' : ''; const lab = !p ? '' : L.isRest(p) ? 'Ruhe' : dayName(p);
      return `<button data-a="wday" data-v="${i}" class="${state} ${x === t ? 'now' : ''}" aria-label="${L.DAYS[i]}: ${esc(lab || 'kein Plan')}${ok ? ', alle Ziele geschafft' : S.used[x] ? ', Joker eingesetzt' : S.off[x] ? ', Serie pausiert' : ''}"><span>${L.DAYS[i].slice(0, 2)}</span><i>${ok ? '✓' : S.used[x] ? 'J' : S.off[x] ? 'P' : L.pdate(x).getDate()}</i></button>`; }).join('')}</div>`;
    const tr = g.train, rings = `<div class="goals">${ring(tr.ok ? 1 : tr.of ? tr.n / tr.of : 0, tr.ok, ICON.dumb, 'Training', tr.rest ? 'Ruhetag' : tr.ok ? 'Geschafft' : tr.of ? tr.n + '/' + tr.of + (tr.emom ? ' Minuten' : tr.flow ? tr.of === 1 ? ' Satz' : ' Sätze' : tr.of === 1 ? ' Übung' : ' Übungen') : 'Offen', 'gtrain')}${ring((g.sleep.v || 0) / g.sleep.goal, g.sleep.ok, ICON.moon, 'Schlaf', g.sleep.v == null ? 'Eintragen' : nf(g.sleep.v) + ' von ' + nf(g.sleep.goal) + ' h', 'gsleep')}${ring((g.protein.v || 0) / g.protein.goal, g.protein.ok, ICON.food, 'Protein', (g.protein.v == null ? 0 : nf(g.protein.v)) + ' von ' + g.protein.goal + ' g', 'gprot')}</div>`;
    return top + moveHint() + strip + breakCard() + rings + todayCard(d, tr, t) + dehnen.card() + (cloud && cloud.card() || backupHint());
  }
  /* Serie pausieren bei Krankheit oder Urlaub */
  const breakCard = () => { const b = L.onBreak(st, today()); return b ? `<div class="card row" style="margin:14px 0 16px;justify-content:space-between"><span class="grow"><b>Serie pausiert</b><span class="small mute" style="display:block">seit ${dshort(b.from)}</span></span><button class="btn" style="width:auto" data-a="brkend">Pause beenden</button></div>` : ''; };
  const breakSheet = () => openSheet(head('Serie pausieren', ['streak']) + `<div class="stack"><p>Bist du krank oder im Urlaub? Solange die Pause läuft, verlierst du deine Serie nicht und brauchst keinen Joker.</p><p class="mute">Schaffst du an einem Tag trotzdem alle 3 Ziele, zählt er mit. Die Pause läuft, bis du sie beendest.</p></div><button class="btn pri" style="margin-top:16px" data-a="brkgo" data-v="0">Ab heute pausieren</button><button class="btn" style="margin-top:10px" data-a="brkgo" data-v="1">Ab gestern pausieren</button>`);
  function todayCard(d, tr, t) {
    const other = '<button class="btn" data-a="free">Anderes Training</button>', on = st.sets.some(s => s.date === t && !s.old) || L.trained(st, t);
    const extra = `${tr.ok && st.sets.some(s => s.date === t && !s.old && !s.warm) ? '<button class="btn" style="margin-top:10px" data-a="rday">Zusammenfassung</button>' : ''}<div class="btns" style="margin-top:10px">${social && on ? social.photoBtn() : ''}${other}</div>`;
    if (!d) return `<section class="hero"><h1 style="margin:0">Stell deine Woche zusammen</h1><p class="why">Leg fest, was du an welchem Tag trainierst.</p><button class="btn pri" data-a="goplan">Wochenplan erstellen</button></section>${extra}`;
    if (L.isRest(d)) { let n = 1; while (n < 7 && L.isRest(L.dayPlan(st, L.addDays(t, n)))) n++; const nx = n < 7 ? L.dayPlan(st, L.addDays(t, n)) : null;
      return `<section class="card rest"><h2 style="margin:0">Ruhetag</h2><p class="mute" style="margin-top:6px">Erholung gehört zum Training. Dein Trainingsziel ist heute erfüllt.${nx ? ` ${n === 1 ? 'Morgen' : 'Am ' + L.DAYS[L.wd(L.addDays(t, n))]}: ${esc(dayName(nx))}.` : ''}</p></section>${extra}`; }
    const its = items(), game = d.vb && didToday(d.sport || 'volleyball'), em_ = L.emomItems(st, t), fl = L.flowItems(st, t), started = its.some(i => i.plan.doneSets) || !!(tr.em && tr.em.n) || !!(tr.fl && tr.fl.n), rec = st.days[t] || {};
    const list = (act, l) => `<div class="plan">${l.map(([n, v]) => `<button data-a="${act}"><span class="grow">${esc(n)}</span><span>${v}</span></button>`).join('')}</div>`, first = l => d.items.indexOf(l[0]);
    /* Bis zu 3 Teile: EMOM, Komplex und normale Sätze, in der Reihenfolge des Plans */
    const parts = [d.emom && { at: first(d.em), open: !tr.em.ok, act: 'emom', go: 'EMOM starten', t: 'EMOM', sub: `jede Minute ein Satz, ${d.emom * em_.length} Minuten`, html: list('emom', em_.map(i => [i.ex.name, tr.em.ok ? '✓' : emT(i)])) },
      fl && { at: first(d.fl), open: !tr.fl.ok, act: 'flow', go: tr.fl.n ? 'Komplex weitermachen' : 'Komplex starten', t: 'Komplex', sub: `${fl.of} ${fl.of === 1 ? 'Satz' : 'Sätze'} ohne Absetzen${tr.fl.n && !tr.fl.ok ? ', ' + tr.fl.n + ' geschafft' : ''}`, html: list('flow', fl.items.map(i => [i.ex.name, tr.fl.ok ? '✓' : i.reps + (i.own || fl.w == null ? '' : ' × ' + nf(fl.w) + ' kg')])) },
      its.length && { at: first(its.map(i => i.ex.id)), open: its.some(i => !i.done && !i.opt), act: 'go', go: d.emom || fl ? its.some(i => i.plan.doneSets) ? 'Andere Übungen weitermachen' : 'Andere Übungen starten' : started ? 'Weiter trainieren' : 'Training starten', t: 'Normale Sätze', sub: '',
        html: `<div class="plan">${its.map(i => `<button data-a="go" data-v="${esc(i.ex.id)}"><span class="grow">${esc(i.ex.name)}${i.opt ? ' <span class="mute small">optional</span>' : ''}${modeNote(d, i.ex)}</span><span>${i.done ? '✓' : i.plan.sets <= 0 ? 'Heute genug Sprünge' : i.plan.doneSets ? i.plan.doneSets + ' von ' + i.plan.sets + (i.plan.sets === 1 ? ' Satz' : ' Sätzen') : i.plan.sets + ' × ' + i.plan.reps + (i.ex.goal === 'jump' ? '' : i.plan.needStart ? '' : ', ' + L.kgx(i.ex, i.plan.ext))}</span></button>`).join('')}</div>` }].filter(Boolean).sort((a, b) => a.at - b.at);
    const partHead = p => parts.length > 1 ? `<p class="sec2"><b>${p.t}</b>${p.sub ? ', ' + p.sub : ''}</p>` : p.sub ? `<p class="mute">${p.act === 'flow' ? 'Komplex, ' + p.sub : cap(p.sub)}</p>` : '';
    return `<section class="hero">${d.goal && its.length && !mixed(d) || tr.ok ? `<div class="row" style="justify-content:space-between"><span>${d.goal && its.length && !mixed(d) ? goalBadge(d.goal) : ''}</span>${tr.ok ? '<b>Geschafft ✓</b>' : ''}</div>` : ''}<h1>${esc(dayName(d))}</h1>
      ${parts.map(p => partHead(p) + p.html).join('')}
      ${d.vb ? `<button class="btn ${d.items.length ? '' : 'pri'}" style="margin-top:14px" data-a="game" data-v="${d.sport || 'volleyball'}">${d.items.length ? spName(d.sport) + ' ' : ''}${game ? (d.items.length ? spDid(d.sport) : cap(spDid(d.sport))) + ' ✓' : (d.items.length ? 'als ' : 'Als ') + spDid(d.sport) + ' abhaken'}</button>` : ''}
      ${rec.fin ? '' : parts.filter(p => p.open).map((p, i) => `<button class="btn ${i ? '' : 'pri'}" ${i ? 'style="margin-top:10px"' : ''} data-a="${p.act}">${p.go}</button>`).join('')}
      ${started && !tr.ok ? '<button class="btn" style="margin-top:10px" data-a="fin">Training abschließen</button>' : ''}</section>${extra}`;
  }
  const backupHint = () => {
    const days = new Set(st.sets.map(s => s.date)).size, l = st.settings.lastExport;
    return days >= 5 && !(cloud && cloud.fresh()) && (!l || L.diffDays(l, today()) > 30) ? '<div style="margin-top:20px">' + menu([row('export', '', 'Sicherung speichern', l ? 'über 30 Tage alt' : 'noch keine')]) + '</div>' : '';
  };
  function vWork() {
    const t = today(), its = items(), must = its.filter(i => !i.opt), planned = its.findIndex(i => i.ex.id === ui.sel), e = exFor(ui.sel), p = L.plan(st, e, t);
    if (!p.needStart) p.extText = L.kgx(e, p.ext);
    const jump = e.goal === 'jump', bw = L.share(e) > 0, c = L.cfg(st, e);
    if (!ui.form || ui.form.id !== e.id || ui.form.n !== p.doneSets) {
      const w = p.needStart ? 0 : p.ext, l = L.setsOf(st, e.id).filter(s => s.date === t).pop();
      ui.form = { id: e.id, n: p.doneSets, help: w < 0, w: p.needStart && !bw && !jump ? '' : nf(Math.abs(w)), r: String(p.reps), rir: p.rir == null ? null : p.rir, q: l && l.q != null ? l.q : 2, h: '', warm: false };
    }
    const f = ui.form, mine = st.sets.filter(s => s.exId === e.id && s.date === t).sort((a, b) => a.ts - b.ts), over = p.done && p.doneSets, rests = mine.filter(s => s.rest && !s.gap).map(s => s.rest);
    const helpBtns = `<div class="chips eq"><button data-a="help" data-v="0" aria-pressed="${!f.help}">Zusatzgewicht</button><button data-a="help" data-v="1" aria-pressed="${f.help}">Mit Hilfe</button></div>`;
    const pct = p.pct ? `${nf(Math.round(p.load * 10) / 10)} kg${bw ? ' mit Körpergewicht' : ''}, das sind ${Math.round(p.pct * 100)} % von deinem 1RM (${p.est.rough ? 'grob ' : ''}geschätzt ${nf(Math.round(p.e1))} kg)` : '';
    return `<div class="top"><button class="x" data-a="back" aria-label="Zurück zu Heute">‹</button><b class="grow">${planned < 0 ? 'Freies Training' : its[planned].opt ? 'Optional' : 'Übung ' + (must.indexOf(its[planned]) + 1) + ' von ' + must.length}</b><span class="dots" aria-hidden="true">${Array.from({ length: Math.max(p.sets, 1) }, (_, i) => `<i class="${i < p.doneSets ? 'on' : ''}"></i>`).join('')}</span></div>
      <section class="hero">${goalBadge(e.goal)}<h1>${esc(e.name)}</h1><p class="mute">${over ? 'Geplante Sätze erledigt' : p.sets > 0 ? 'Satz ' + (p.doneSets + 1) + ' von ' + p.sets : 'Für heute genug Sprünge'}</p>
      <p class="aim">${p.needStart ? 'Erster Satz' : ((jump || p.kind === 'body') && !p.ext ? '' : esc(p.extText) + ' × ') + p.reps + (jump ? ' maximal' : p.kind === 'body' && !p.ext ? ' ohne Zusatzgewicht' : '')}</p>
      <p>${p.needStart ? esc(p.why[0]) : p.rir != null ? p.rir + ' Wiederholungen in Reserve lassen' : e.goal === 'power' ? 'So schnell wie möglich nach oben' : 'Jeder Sprung so hoch wie möglich'}</p>
      ${e.note ? `<p class="note"><span class="mute">Notiz:</span> ${esc(e.note)}</p>` : ''}${warmup(e, p)}
      ${lastTime(e, p)}
      ${bw && !jump && (p.needStart || f.help) ? '<div style="margin-top:14px">' + helpBtns + '</div>' : ''}
      ${jump ? `<div class="fields">${numField('f-r', 'Anzahl', f.r, 1)}${numField('f-h', 'Höhe in cm (optional)', f.h, 1)}</div>`
        : `<div class="fields">${numField('f-w', bw ? (f.help ? 'Hilfe in kg' : 'Zusatz in kg') : 'Gewicht in kg', f.w, c.step)}${numField('f-r', 'Wiederholungen', f.r, 1)}</div>`}
      ${p.quality ? `<span class="lab">Wie war der Satz?</span><div class="chips eq">${Q.map((n, i) => `<button data-a="q" data-v="${i}" aria-pressed="${f.q === i}">${n}</button>`).join('')}</div>`
        : `<span class="lab">Wie viele wären noch gegangen?</span><div class="chips eq">${[0, 1, 2, 3, 4, 5].map(i => `<button data-a="rir" data-v="${i}" aria-pressed="${f.rir === i}">${i === 5 ? '5+' : i}</button>`).join('')}</div>`}
      <p class="err" id="f-err" role="alert" hidden></p>
      <button class="btn pri" data-a="log" data-v="${esc(e.id)}">Satz speichern</button>
      <button class="btn" id="t-btn" style="margin-top:10px" data-a="tpause" ${resting() ? 'hidden' : ''}>Pause starten (${mmss(c.rest)})</button>
      ${mine.length ? `<div style="margin-top:14px">${mine.map(s => setRow(e, s)).join('')}</div>` : ''}${rests.length ? `<p class="small mute">Pausen heute im Schnitt ${mmss(Math.round(rests.reduce((a, b) => a + b, 0) / rests.length))}, empfohlen ${mmss(c.rest)}</p>` : ''}
      <details id="f-more" ${f.more ? 'open' : ''}><summary>Mehr zu diesem Satz</summary>
        ${bw && !jump && !(p.needStart || f.help) ? helpBtns : ''}
        <label class="check"><input type="checkbox" id="f-warm" ${f.warm ? 'checked' : ''}>Aufwärmsatz (zählt nicht)</label>
        ${jump || p.quality || !ex(e.id) || ex(e.id).goal !== e.goal ? '' : `<button class="txt" data-a="limit">Neues Gewicht ab ${c.repMax} Wiederholungen ändern</button>`}
        <div class="small stack">${p.needStart ? '' : p.why.map(w => `<p>${esc(w)}</p>`).join('')}${pct ? `<p class="mute">${pct}</p>` : ''}${L.stalled(st, e) ? '<p>Seit 4 Einheiten kein neuer Bestwert. Prüf Schlaf, Essen und Pausen oder mach eine leichtere Woche. Das ist eine Faustregel.</p>' : ''}</div></details>
      </section>
      ${its.some(i => i.ex.id !== e.id) ? '<div style="margin-top:14px">' + fold('w-list', 'Andere Übungen', its.filter(i => i.ex.id !== e.id && !i.done && !i.opt).length + ' offen', menu(its.filter(i => i.ex.id !== e.id).map(i => row('go', i.ex.id, i.ex.name, i.done ? '✓' : target(i))))) + '</div>' : ''}${p.done || its.some(i => i.ex.id === e.id && i.done) ? '' : '<div style="margin-top:8px">' + menu([row('alt', '', 'Gerät besetzt?', 'Übung tauschen')]) + '</div>'}`;
  }
  /* Übung nur für heute tauschen: Der Tag bekommt eine eigene Fassung (days[Datum].one), der Wochenplan bleibt. */
  const altSheet = () => { const e = ex(ui.sel); if (!e) return; const t = today(), d = L.dayPlan(st, t), x = Rueckblick.swaps(e, st.exercises, LIB, d ? d.items : []);
    const h = d && d.items.includes(e.id) ? L.howOf(d, e) : null, own = h && h === e.goal && !d.goal && !d.how[e.id], now = o => { const f = h && !L.isBlock(h) && !own && !L.isQuality(o.goal) ? L.eff(o, h) : o; return target({ ex: f, plan: L.plan(st, f, t) }); };
    openSheet(head('Für heute tauschen') + `<p class="mute" style="margin-bottom:12px">Andere Übungen für ${esc(MUSCLES[e.muscles[0]])} statt ${esc(e.name)}. Dein Wochenplan bleibt gleich.</p>` + (x.own.length ? '<h3 class="sec">Deine Übungen</h3>' + menu(x.own.map(o => row('altgo', 'e:' + o.id, o.name, now(o)))) : '') + (x.lib.length ? '<h3 class="sec">Vorlagen</h3>' + menu(x.lib.map(l => row('altgo', 'l:' + l.lib, l.name))) : '') + (x.own.length || x.lib.length ? '' : '<p>Dafür gibt es keine andere Übung. Du kannst unter Plan eine eigene anlegen.</p>')); };
  const altGo = v => {
    const old = JSON.stringify(st), was = ui.sel, t = today(), d = L.dayPlan(st, t); let e = v.startsWith('e:') ? ex(v.slice(2)) : findLib(v.slice(2));
    if (!e) { e = easy(fromLib(LIB.find(l => l.lib === v.slice(2)))); st.exercises.push(e); } e.archived = false;
    closeSheet(); ui.sel = e.id; ui.form = null; stopTimer();
    if (d && d.items.includes(was) && !L.isBlock(d.how[was])) { const to = l => l.includes(e.id) ? l.filter(i => i !== was) : l.map(i => i === was ? e.id : i); setDay(t, r => { r.one = { ...L.restDay(), ...d, items: to(d.items), opt: to(d.opt), how: { ...(d.how[was] ? { [e.id]: d.how[was] } : {}), ...d.how } }; }); } else { save(); render(); }
    scrollTo(0, 0); toast('Für heute getauscht', 'Rückgängig', () => { st = JSON.parse(old); ui.sel = was; ui.form = null; save(); render(); });
  };
  /* Letztes Mal: antippen statt tippen. Der Verlauf steht so da, wie man ihn auf einen Zettel schreibt: 40 kg × 8, +1, +1. */
  const short = (e, w, r) => { const k = L.kgx(e, w); return e.goal === 'jump' || (!w && !/^0 kg$/.test(k)) ? r + (e.goal === 'jump' ? r === 1 ? ' Sprung' : ' Sprünge' : ' Wdh.') : k + ' × ' + r; }, stepTxt = d => d > 0 ? '+' + d : d < 0 ? '−' + -d : '=';
  function lastTime(e, p) {
    const x = L.recall(st, e, today(), p.doneSets, p); if (!x) return '';
    const s = x.ref, btn = (w, r, t, cls) => `<button data-a="quick" data-v="${w}|${r}" class="${cls || ''}">${t}</button>`;
    const log = x.groups.slice(-3).map(g => `<span><b>${esc(short(e, g.w, g.d.length > 6 ? g.end - g.d.slice(-6).reduce((a, b) => a + b, 0) : g.r))}</b>${g.d.slice(-6).map(d => ` <i>${stepTxt(d)}</i>`).join('')}</span>`).join('');
    return `<div class="last"><p><span class="mute">${x.now ? 'Heute' : 'Letztes Mal'}, Satz ${x.n}:</span> <b>${esc(short(e, s.weight, s.reps))}</b>${s.rir != null ? ` <span class="mute small">Reserve ${s.rir >= 5 ? '5+' : s.rir}</span>` : ''}</p>
      <div class="chips eq">${[-1, 0, 1, 2].filter(d => s.reps + d > 0).map(d => btn(s.weight, s.reps + d, d ? stepTxt(d) : 'Gleich')).join('')}</div>
      ${x.next ? `<div class="chips eq" style="margin-top:8px">${btn(x.next.w, x.next.r, `Neues Gewicht: ${esc(short(e, x.next.w, x.next.r))}`, 'new')}</div>` : ''}
      ${x.groups.length > 1 || (x.groups[0] && x.groups[0].d.length) ? `<p class="log"><span class="mute">Verlauf</span>${log}</p>` : ''}</div>`;
  }
  // Markiert den Knopf, der zu den Feldern passt
  const markQuick = () => { const w = $('#f-w'), r = $('#f-r'), h = ui.form && ui.form.help ? -1 : 1; if (r) document.querySelectorAll('[data-a=quick]').forEach(b => { const [a, c] = b.dataset.v.split('|').map(Number); b.setAttribute('aria-pressed', (!w || parse(w.value) * h === a) && parse(r.value) === c); }); };
  document.addEventListener('input', e => { if (e.target.id === 'f-w' || e.target.id === 'f-r') markQuick(); });
  const limitSheet = () => { const e = ex(ui.sel); if (!e) return; const c = L.cfg(st, e), [lo, hi] = L.REP_LIMITS[e.goal]; openSheet(head('Neues Gewicht ab') + `<p class="mute" style="margin-bottom:12px">Schaffst du so viele Wiederholungen, bietet dir Gymmie bei ${esc(e.name)} mehr Gewicht an. Für ${GOALS[e.goal].name} gehen ${lo} bis ${hi}.</p>${numField('l-r', 'Wiederholungen', String(c.repMax), 1)}<p class="err" id="l-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="limsave">Speichern</button>`); };
  const limitSave = () => { const e = ex(ui.sel), [lo, hi] = L.REP_LIMITS[e.goal], n = parse($('#l-r').value); if (!Number.isInteger(n) || n < lo || n > hi) { $('#l-err').textContent = `Trag eine Zahl von ${lo} bis ${hi} ein.`; $('#l-err').hidden = false; return; } e.repMax = n; if (L.cfg(st, { ...e, repMax: null }).repMin > n) e.repMin = n; ui.form = null; save(); closeSheet(); render(); toast('Gespeichert'); };
  const warmup = (e, p) => {
    if (e.goal !== 'strength' || p.needStart || p.doneSets) return '';
    const own = p.load - p.ext, c = L.cfg(st, e);
    return '<p class="note"><span class="mute">Aufwärmen (Faustregel):</span> ' + [[.5, 5], [.7, 3], [.85, 1]].map(([f, n]) => { const x = L.rnd(p.load * f - own, c.step, 'near'); return (L.share(e) ? L.kgx(e, x) : nf(Math.max(0, x)) + ' kg').concat(' × ', n).replace(/ /g, '\u00a0'); }).join(', ') + '</p>';
  };

  function logSet(id) {
    const e = exFor(id), f = ui.form, jump = e.goal === 'jump', was = L.full(L.okList(st, today())), open = !L.trainState(st, today()).ok;
    readForm();
    const fail = m => { const x = $('#f-err'); x.textContent = m; x.hidden = false; };
    let w = jump ? 0 : parse(f.w); const r = parse(f.r), h = f.h === '' ? null : parse(f.h);
    if (!jump && !String(f.w).trim()) return fail('Trag zuerst das Gewicht ein. Ohne Gewicht trag 0 ein.');
    if (!(w >= 0 && w <= 1000)) return fail('Trag das Gewicht als Zahl ein, zum Beispiel 12,5.');
    if (f.help) w = -w;
    if (!(Number.isInteger(r) && r >= 1 && r <= 500)) return fail('Trag die Wiederholungen als ganze Zahl ein.');
    if (h != null && !(h >= 1 && h <= 400)) return fail('Trag die Höhe in Zentimetern ein oder lass das Feld leer.');
    const bw = L.bwAt(st, today()), s = { id: L.uid(), exId: id, date: today(), ts: Date.now(), weight: w || 0, reps: r, rir: L.isQuality(e.goal) ? null : f.rir, q: L.isQuality(e.goal) ? f.q : null, height: jump ? h : null, bw, warm: f.warm, goal: e.goal };
    if (L.share(e) && L.setLoad(e, s) <= 0) return fail('Die Hilfe ist größer als dein Körpergewicht.');
    if (timer) { const n = Math.round(((timer.go || s.ts) - timer.from) / 1000); if (n >= 5 && n <= 3600) { s.rest = n; if (!timer.go) s.gap = true; } }
    const metric = jump ? 'height' : 'e1', before = L.series(st, e, metric), max = before.length ? Math.max(...before.map(p => p.v)) : null;
    const oldRank = L.rankOf(L.points(st).total).i;
    st.sets.push(s);
    if (!save()) { st.sets.pop(); return; }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    unlockAudio();
    const after = L.series(st, e, metric), nm = after.length ? Math.max(...after.map(p => p.v)) : null;
    const p = L.plan(st, e, today());
    ui.form = null;
    if (p.done && !s.warm) { const nx = items().find(i => !i.done && !i.opt && i.plan.sets > 0); if (nx && items().some(i => i.ex.id === id)) ui.sel = nx.ex.id; else { ui.work = false; ui.sel = null; } }
    if (!s.warm && ui.work) startTimer(L.cfg(st, e).rest); else stopTimer();
    render(true);
    const rk = L.rankOf(L.points(st).total);
    const plan = L.dayPlan(st, today()), end = open && !!plan && !L.isRest(plan) && L.trainState(st, today()).ok;
    if (!was && L.full(L.okList(st, today()))) party(end);
    else if (rk.i > oldRank && rk.i > st.settings.rankSeen) { st.settings.rankSeen = rk.i; save(); openSheet(head('Neuer Rang') + `<div class="party"><img src="${rankImg(rk.i)}" alt=""><h1>${rk.name}</h1><p class="mute" style="margin:8px 0 18px">${rk.next ? 'Nächstes Ziel: ' + rk.next.name : 'Du hast den höchsten Rang erreicht.'}</p><button class="btn pri" data-a="close">Weiter trainieren</button></div>`); }
    else if (end) rueck.day();
    else if (max != null && nm > max * 1.005) toast('Neuer Bestwert: ' + nf(Math.round(nm * 10) / 10) + (jump ? ' cm' : ' kg geschätzte Maximalkraft'));
    else toast(p.done ? e.name + ' ist für heute erledigt' : 'Gespeichert');
  }
  const readForm = () => { const f = ui.form; if (!f) return; const g = id => { const x = document.getElementById(id); return x ? x.value : null; };
    if (g('f-w') != null) f.w = g('f-w'); if (g('f-r') != null) f.r = g('f-r'); if (g('f-h') != null) f.h = g('f-h').trim(); const w = $('#f-warm'); if (w) { f.warm = w.checked; f.more = $('#f-more').open; } };

  /* ---------- Komplex: mehrere Übungen ohne Absetzen, ein Durchgang ist ein Satz ---------- */
  const FLOW_REST = 120;
  let kf = null;
  const kRead = () => { if (!kf || !$('#k-r0')) return; if ($('#k-w')) kf.w = $('#k-w').value; kf.r = kf.r.map((v, n) => $('#k-r' + n) ? $('#k-r' + n).value : v); };
  function vFlow() {
    const t = today(), f = L.flowItems(st, t), key = [t, f.next, ...f.items.map(i => i.ex.id)].join('|'); kRead();
    if (!kf || kf.key !== key) kf = { key, w: f.w == null ? '' : nf(f.w), r: f.items.map(i => String(i.reps)) };
    const done = st.sets.filter(s => s.flow && s.date === t && ex(s.exId)).sort((a, b) => a.flow - b.flow || a.ts - b.ts), steps = [...new Set(f.items.filter(i => !i.own).map(i => i.ex.step || 2))];
    return `<div class="top"><button class="x" data-a="back" aria-label="Zurück zu Heute">‹</button><b class="grow">Komplex</b><span class="dots" aria-hidden="true">${Array.from({ length: Math.max(f.of, 1) }, (_, i) => `<i class="${i < f.n ? 'on' : ''}"></i>`).join('')}</span></div>
      <section class="hero"><h1>Satz ${f.n + 1}${f.n < f.of ? ' von ' + f.of : ''}</h1><p class="mute">${f.n >= f.of ? 'Geplante Sätze erledigt. ' : ''}${f.items.length === 1 ? '' : `Alle ${f.items.length} Übungen hintereinander, ohne abzusetzen.`}</p>${f.why ? `<p style="margin-top:8px">${esc(f.why)}</p>` : ''}
      ${f.load ? `<div class="fields one">${numField('k-w', 'Gewicht in kg', kf.w, steps.length ? Math.min(...steps) : 2)}</div>` : ''}
      <div class="kx">${f.items.map((i, n) => `<div><span class="grow">${n + 1}. ${esc(i.ex.name)}${i.own && f.load ? '<span class="small mute" style="display:block">mit Körpergewicht</span>' : ''}</span>${numField('k-r' + n, 'Wiederholungen ' + esc(i.ex.name), kf.r[n], 1)}</div>`).join('')}</div>
      <p class="err" id="k-err" role="alert" hidden></p>
      <button class="btn pri" data-a="flowlog">Ganzen Satz speichern</button>
      <button class="btn" id="t-btn" style="margin-top:10px" data-a="flowrest" ${resting() ? 'hidden' : ''}>Pause starten (${mmss(FLOW_REST)})</button></section>
      ${done.length ? '<div style="margin-top:14px">' + fold('k-done', 'Heute eingetragen', f.n + (f.n === 1 ? ' Satz' : ' Sätze'), done.map((s, i) => `${!i || done[i - 1].flow !== s.flow ? `<h3 class="sec">Satz ${[...new Set(done.map(x => x.flow))].indexOf(s.flow) + 1}</h3>` : ''}<button class="setrow" data-a="editset" data-v="${esc(s.id)}"><span>${esc(ex(s.exId).name)}</span><b>${esc(setText(ex(s.exId), s))}</b></button>`).join('')) + '</div>' : ''}`;
  }
  function flowLog() {
    kRead(); const t = today(), f = L.flowItems(st, t), fail = m => { $('#k-err').textContent = m; $('#k-err').hidden = false; }, w = f.load ? parse(kf.w) : 0, r = kf.r.map(parse);
    if (f.load && (!String(kf.w).trim() || !(w >= 0 && w <= 1000))) return fail('Trag das Gewicht als Zahl ein, zum Beispiel 16.');
    const bad = r.findIndex(x => !(Number.isInteger(x) && x >= 0 && x <= 500)); if (bad >= 0) return fail('Prüf die Wiederholungen bei ' + f.items[bad].ex.name + '. Hast du die Übung ausgelassen, trag 0 ein.');
    if (!r.some(x => x > 0)) return fail('Trag mindestens bei einer Übung Wiederholungen ein.');
    const was = L.full(L.okList(st, t)), open = !L.trainState(st, t).ok, now = Date.now(), bw = L.bwAt(st, t), add = [];
    f.items.forEach((i, n) => { if (r[n]) add.push({ id: L.uid() + n, exId: i.ex.id, date: t, ts: now + n, weight: i.own ? 0 : w, reps: r[n], rir: null, q: null, height: null, bw, warm: false, flow: f.next, goal: 'endurance' }); });
    if (timer) { const n = Math.round(((timer.go || now) - timer.from) / 1000); if (n >= 5 && n <= 3600) { add[0].rest = n; if (!timer.go) add[0].gap = true; } }
    st.sets.push(...add); if (!save()) { st.sets = st.sets.filter(s => !add.includes(s)); return; }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    unlockAudio(); kf = null; const s = L.trainState(st, t);
    if (s.fl.ok) { ui.work = false; stopTimer(); } else startTimer(FLOW_REST);
    render(true); const end = open && s.ok;
    if (!was && L.full(L.okList(st, t))) party(end); else if (end) rueck.day(); else toast(s.fl.ok ? 'Komplex geschafft' + (s.ok ? '' : ', weiter mit den anderen Übungen') : 'Satz gespeichert');
  }

  /* ---------- EMOM ---------- */
  const EK = KEY + '.emom';
  let em = null, setup = null;
  try { em = JSON.parse(localStorage.getItem(EK)); if (em && !(em.start > 0 && L.isDate(em.date) && Array.isArray(em.items) && em.items.length && em.items.every(i => ex(i.id)))) em = null; } catch (e) { em = null; }
  const emSave = () => { try { em ? localStorage.setItem(EK, JSON.stringify(em)) : localStorage.removeItem(EK); } catch (e) {} };
  const emNow = () => em.paused || Date.now(), emIdx = () => Math.floor((emNow() - em.start) / 6e4), emTotal = () => em.rounds * em.items.length;
  const wake = () => { try { navigator.wakeLock && navigator.wakeLock.request('screen').then(l => { if (em || resting()) { if (lock) lock.release(); lock = l; } else l.release(); }).catch(() => {}); } catch (e) {} };
  const tone = (f, d) => { if (!st.settings.sound || !audio) return; const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; g.gain.value = .15; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); };
  function vEmom() {
    const t = today();
    if (!em) {
      const d = L.dayPlan(st, t), its = L.emomItems(st, t);
      if (!its.length) { ui.work = false; return vHeute(); }
      if (!setup || setup.date !== t) setup = { date: t, rounds: d.emom, items: its.map(i => ({ id: i.ex.id, w: i.open ? '' : nf(Math.abs(i.ext)), help: i.ext < 0, r: String(i.reps), why: i.why })) };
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
  /* Fehlt eine Übung, etwa nach dem Laden einer Sicherung, kann das EMOM nicht weiterlaufen. */
  const emLost = () => { if (setup && !setup.items.every(i => ex(i.id))) setup = null; if (!em || em.items.every(i => ex(i.id))) return; em = null; emLast = -1; ui.work = false; emSave(); };
  function emTick() {
    emLost(); if (!em) return;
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
    const full = n >= x.rounds * x.items.length; if (full) dayRec(x.date).emf = true;
    em = null; setup = null; emLast = -1; ui.work = false; ui.form = null; L.sync(st, x.date); if (save()) emSave();
    if (!resting() && lock) { lock.release().catch(() => {}); lock = null; }
    render(true);
    const all = full && x.date === today() && c && L.trainState(st, today()).ok;
    if (!was && L.full(L.okList(st, today()))) party(all); else if (all) rueck.day(); else toast(full ? 'EMOM geschafft' + (x.date === today() && items().some(i => !i.done && !i.opt) ? ', weiter mit den anderen Übungen' : '') : c ? c + (c === 1 ? ' Minute' : ' Minuten') + ' gespeichert' : 'EMOM beendet, nichts gespeichert');
  }
  const emRead = () => { if (!setup) return; setup.items.forEach((i, n) => { if ($('#m-w' + n)) { i.w = $('#m-w' + n).value; i.r = $('#m-r' + n).value; } }); if ($('#m-n')) setup.rounds = $('#m-n').value; };

  /* ---------- Tagesziele ---------- */
  const gdate = () => L.addDays(today(), -ui.gd);
  const dayRec = d => st.days[d] || (st.days[d] = { sleep: null, protein: null, fin: false, swap: null, ok: [false, false, false] });
  const party = sum => { const S = L.dayStreak(st, today()); openSheet(`<div class="party"><div class="bigflame">${FLAME}</div><h1>${S.n} ${S.n === 1 ? 'Tag' : 'Tage'} in Folge</h1><p class="mute" style="margin:8px 0 18px">Training, Schlaf und Protein: alle 3 Ziele geschafft.${S.n % 7 === 0 ? ' Du bekommst einen Joker.' : ''}</p><button class="btn pri" data-a="close">Weiter so</button>${sum ? '<button class="btn" style="margin-top:10px" data-a="rday">Training ansehen</button>' : ''}</div>`); };
  function setDay(date, fn, msg) {
    const was = L.full(L.okList(st, today()));
    const rec = st.days[date], keep = date !== today() && rec ? rec.ok[0] : null; fn(dayRec(date)); L.sync(st, date);
    if (date < L.addDays(today(), -1)) st.days[date].ok = rec ? rec.ok : [false, false, false]; // Ältere Tage: nur für die Übersicht, nicht für Serie und Punkte
    else if (keep != null) st.days[date].ok[0] = keep; // Plan kann sich seit gestern geändert haben
    save(); render();
    if (!was && L.full(L.okList(st, today()))) party(); else if (msg) toast(msg);
  }
  const dayMonth = (d, month) => L.pdate(d).toLocaleDateString('de-DE', { day: 'numeric', month });
  const dayToggle = cal => `<div class="chips eq" style="margin-bottom:16px">${['Heute', 'Gestern'].map((n, i) => `<button data-a="gd" data-v="${i}" aria-pressed="${ui.gd === i}">${n}</button>`).join('')}<button data-a="${cal}" aria-pressed="${ui.gd > 1}">${ui.gd > 1 ? dayMonth(gdate(), 'short') : 'Kalender'}</button></div>${ui.gd > 1 ? '<p class="small mute" style="margin:-6px 0 14px">Nachträge zählen hier für den Kalender, aber nicht mehr für Serie und Punkte.</p>' : ''}`;
  /* Monatsblatt für Essen und Schlaf. cell liefert [Klasse, Zeichen im Tag, Text zum Vorlesen]. */
  function calendar({ back, month, days, mon, day, cell, sum, hint }) {
    const t = today(), go = n => { const d = new Date(month + '-15T12:00:00'); d.setMonth(d.getMonth() + n); return L.dstr(d).slice(0, 7); }, prev = go(-1), next = go(1);
    const box = x => { const [c, sign, say] = cell(x); return `<button data-a="${day}" data-v="${x.date}" class="${c} ${x.date === t ? 'now' : ''}" ${x.future ? 'disabled' : ''} aria-label="${dayMonth(x.date, 'long')}: ${x.any ? say : 'kein Eintrag'}">${+x.date.slice(8)}${sign ? `<i>${sign}</i>` : ''}</button>`; };
    openSheet(head('Kalender', [back]) + `<div class="calh"><button data-a="${mon}" data-v="${prev}" ${prev < L.addDays(t, -730).slice(0, 7) ? 'disabled' : ''} aria-label="Monat zurück">‹</button><h3 aria-live="polite">${L.pdate(month + '-01').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}</h3><button data-a="${mon}" data-v="${next}" ${next > t.slice(0, 7) ? 'disabled' : ''} aria-label="Monat vor">›</button></div>
      <div class="cal">${L.DAYS.map(n => `<span>${n.slice(0, 2)}</span>`).join('')}${'<span></span>'.repeat(L.wd(month + '-01'))}${days.map(box).join('')}</div>
      <div class="card" style="margin-top:16px">${sum || '<p class="mute">In diesem Monat ist noch nichts eingetragen.</p>'}</div><p class="small mute" style="margin-top:12px">${hint}</p>`);
  }
  function sleepCal(month) {
    const M = L.sleepMonth(st, month, today()), n = k => M.days.filter(x => x.level === k).length;
    calendar({ back: 'sback', month, days: M.days, mon: 'smon', day: 'sday', cell: x => [x.any ? { good: 'done', near: 'near', low: 'low' }[x.level] : '', x.any ? nf(r1(x.v)) + ' h' : '', nf(x.v) + ' Stunden, Ziel ' + nf(x.goal)],
      sum: M.any && `<p><b>Im Schnitt ${nf(M.avg)} Stunden pro Nacht</b></p><p class="small mute" style="margin-top:4px">${M.any} ${M.any === 1 ? 'Nacht' : 'Nächte'} eingetragen: ${n('good')} grün, ${n('near')} orange, ${n('low')} rot.</p>`,
      hint: 'Grün heißt Schlafziel erreicht, orange bis 1,5 Stunden zu wenig, rot noch weniger. Tippe auf einen Tag, um ihn anzusehen oder nachzutragen.' });
  }
  let gs = null;
  function sleepSheet() { gs = 'sleep'; const d = gdate(), r = st.days[d] || {}, last = Object.keys(st.days).sort().reverse().map(k => st.days[k].sleep).find(v => v != null);
    openSheet(head('Schlaf') + dayToggle('scal') + `<p class="mute" style="margin-bottom:10px">Wie lange hast du in der Nacht auf ${ui.gd > 1 ? 'den ' + dayMonth(d, 'long') : ui.gd ? 'gestern' : 'heute'} geschlafen? Dein Ziel: ${nf(L.sleepDay(st, d, today()).goal)} Stunden.</p>${numField('g-sleep', 'Stunden', nf(r.sleep != null ? r.sleep : last != null ? last : st.settings.sleepGoal), 0.5)}<p class="err" id="g-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="sleepsave">Speichern</button>${r.sleep != null ? '<button class="btn" style="margin-top:10px" data-a="sleepdel">Eintrag löschen</button>' : ''}`); }
  const r1 = v => Math.round(v * 10) / 10;
  let food = null; // food.js, wird unten verbunden
  const protSheet = () => { gs = 'prot'; food.day(); };
  const streakSheet = () => { const S = L.dayStreak(st, today()), g = L.okList(st, today()), open = ['Training', 'Schlaf', 'Protein'].filter((_, i) => !g[i]);
    openSheet(head('Tagesserie') + `<div class="party"><div class="bigflame ${S.todayDone ? '' : 'off'}">${FLAME}</div><h1>${S.n} ${S.n === 1 ? 'Tag' : 'Tage'}</h1><p class="mute" style="margin-top:6px">${S.todayDone ? 'Heute ist geschafft.' : L.onBreak(st, today()) ? 'Deine Serie ist pausiert.' : 'Heute fehlt noch: ' + open.join(', ') + '.'}</p></div>
      <div class="stats two" style="margin:14px 0"><div><b>${S.best}</b><span>Beste Serie</span></div><div><b>${S.jokers}</b><span>${S.jokers === 1 ? 'Joker' : 'Joker'} übrig</span></div></div>
      <div class="card small stack"><p>Ein Tag zählt, wenn alle 3 Ziele erfüllt sind. An Ruhetagen gilt Training als erfüllt. Beim Protein reichen 90 % vom Ziel, bei dir ${nf(Math.ceil(L.proteinGoal(st, today()) * 9 / 10))} von ${L.proteinGoal(st, today())} g.</p><p>Alle 7 Tage bekommst du einen Joker, höchstens 2. Verpasst du einen Tag, rettet er deine Serie automatisch.</p><p>Schlaf und Protein kannst du für gestern noch nachtragen.</p></div><button class="btn" style="margin-top:12px" data-a="${L.onBreak(st, today()) ? 'brkend' : 'brk'}">${L.onBreak(st, today()) ? 'Pause beenden' : 'Krank oder im Urlaub? Serie pausieren'}</button>`); };

  /* ---------- Plan ---------- */
  function vPlan() {
    const seg = `<div class="head"><h1>Plan</h1></div><div class="chips eq" style="margin-bottom:14px">${[['woche', 'Meine Woche'], ['uebungen', 'Übungen']].map(([k, n]) => `<button data-a="seg" data-v="${k}" aria-pressed="${ui.seg === k}">${n}</button>`).join('')}</div>`;
    if (ui.seg === 'uebungen') return seg + vUebungen();
    const by = Object.fromEntries(st.exercises.filter(e => !e.archived).map(e => [e.id, e])), hints = L.planHints(st), tw = L.wd(today());
    return seg + (st.plan ? '' : `<div class="card stack" style="margin-bottom:10px"><p>Tippe auf einen Tag und such dir aus, was du trainierst.</p></div>`) +
      `<div class="menu">${L.DAYS.map((n, i) => { const d = st.plan ? st.plan[i] : L.restDay(), its = d.items.map(x => by[x]).filter(Boolean), rest = !its.length && !d.vb, k = its.length; return `<button class="mrow day ${rest ? 'off' : ''}" data-a="dedit" data-v="${i}"><span class="dn ${i === tw ? 'now' : ''}">${n.slice(0, 2)}</span><span class="grow">${rest ? 'Ruhetag' : `<b>${esc(d.name || dayName({ ...d, items: its }))}</b>`}</span><span class="mv">${esc([k ? k + (k === 1 ? ' Übung' : ' Übungen') : '', d.vb && k ? '+ ' + spName(d.sport) : ''].filter(Boolean).join(' '))}</span><span class="mute" aria-hidden="true">›</span></button>`; }).join('')}</div>` +
      (mine().length ? '<button class="btn" style="margin-top:12px" data-a="sports">Vorlagen für ' + (mine().length === 1 ? spName(mine()[0]) : 'deine Sportarten') + '</button>' : '') +
      (social && social.canSend() ? '<button class="btn" style="margin-top:10px" data-a="plto">Plan an einen Freund schicken</button>' : '') +
      (hints.length ? '<div style="margin-top:12px">' + fold('hints', 'Tipps zum Plan', String(Math.min(4, hints.length)), `<div class="small stack">${hints.slice(0, 4).map(h => `<p>${esc(h)}</p>`).join('')}</div>`) + '</div>' : '');
  }
  let de = null;

  const ensurePlan = () => st.plan || (st.plan = L.DAYS.map(L.restDay));
  const openDay = i => { const d = st.plan ? st.plan[i] : L.restDay(); const f = L.fixDay(st, d); de = { i, name: d.name, goal: d.goal, items: f.items, vb: d.vb, sport: d.sport || null, opt: f.opt, emom: f.emom || 5, flow: f.flow || 2, how: f.how, k: null, fresh: {}, view: 'main', grp: '' }; if (!de.items.length && de.vb && de.name === spName(de.sport)) de.name = ''; const t = TPL.find(x => d.name === tName(x, d.sport)); if (t) de.k = t.k; drawDay(); };
  const tName = (t, sp) => t.name + (sp ? ' ' + spName(sp) : '');
  /* Neue Übungen aus einem Vorschlag landen erst beim Speichern in der Liste. */
  const dx = id => ex(id) || de.fresh[id];
  const dHow = id => L.howOf(de, dx(id)), dIn = k => de.items.filter(id => dHow(id) === k);
  const howSel = id => { const e = dx(id), h = dHow(id); return `<select class="how" data-c="dhow" data-v="${esc(id)}" aria-label="Trainingsart für ${esc(e.name)}">${[...(e.goal === 'jump' ? ['jump'] : ['strength', 'hyper', 'endurance', 'power']), 'emom', 'flow'].map(k => `<option value="${k}" ${k === h ? 'selected' : ''}>${howName(k)}${k === 'flow' ? ' (ohne Absetzen)' : ''}</option>`).join('')}</select>`; };
  const libNames = a => a.map(l => LIB.find(x => x.lib === l).name).join(', ');
  const findLib = l => { const b = LIB.find(x => x.lib === l); return st.exercises.find(x => x.lib === l && !x.archived) || st.exercises.find(x => x.lib === l) || st.exercises.find(x => !x.lib && x.name.trim().toLowerCase() === b.name.toLowerCase()); };
  const draftId = l => { const have = findLib(l) || Object.values(de.fresh).find(x => x.lib === l); if (have) return have.id; const e = fromLib(LIB.find(x => x.lib === l)); de.fresh[e.id] = e; return e.id; };
  const adopt = ids => ids.forEach(id => { if (!ex(id) && de.fresh[id]) st.exercises.push(de.fresh[id]); const e = ex(id); if (e) e.archived = false; });

  /* Angehakte Übungen aus einer Vorlage zum Tag dazugeben. Was schon drinsteht, bleibt. Ein leerer Tag bekommt auch den Namen. */
  function addTip() {
    const { sp, k, on } = sv, ids = SPORTS[sp].t[k].lib.filter(l => on.has(l)).map(draftId), neu = ids.filter(x => !de.items.includes(x));
    if (!de.items.length) { if (!de.name) { de.name = tName(TPL.find(x => x.k === k), sp); de.k = k; if (!de.vb) de.sport = sp; } }
    de.items = [...de.items, ...neu]; de.note = neu.length ? neu.length + (neu.length === 1 ? ' Übung' : ' Übungen') + ' dazugegeben. Ändere, was du willst, und tippe dann auf Speichern.' : 'Diese Übungen stehen schon an dem Tag.'; de.view = 'main'; sv.day = false;
  }
  const sportLink = sp => `<button class="txt small" data-a="wsport" data-v="${sp}">Studien und Quellen zu ${spName(sp)}</button>`;
  function drawDay(err) {
    const pos = sheet.scrollTop, d = de, sp = d.sport, t = sp && TPL.find(x => x.k === d.k);
    if (d.view === 'add') {
      const own = st.exercises.filter(e => !e.archived), have = new Set(own.map(e => e.lib)), libs = new Set(d.items.map(id => dx(id).lib)), g = GROUPS[d.grp], fits = e => !g || (d.sub ? e.muscles.includes(d.sub) : g[1].includes(e.muscles[0])), sort = l => g ? l.sort((x, y) => g[1].indexOf(x.muscles[0]) - g[1].indexOf(y.muscles[0])) : l;
      const pick = (a, v, n, m, on) => `<button class="mrow" data-a="${a}" data-v="${esc(v)}" aria-pressed="${on}"><span class="grow">${esc(n)}</span><span class="mv">${esc(MUSCLES[d.sub || m])}</span><span class="tick" aria-hidden="true">${on ? '✓' : '+'}</span></button>`;
      const a = sort(own.filter(fits)), b = sort(LIB.filter(l => !have.has(l.lib) && fits(l) && (l.goal !== 'jump' || mine().length))), lib = menu(b.map(l => pick('dlib', l.lib, l.name, l.muscles[0], libs.has(l.lib))));
      openSheet(head('Übungen auswählen', ['dview', 'main']) + `<div class="chips tight2"><button data-a="dgrp" data-v="" aria-pressed="${!g}">Alle</button>${Object.entries(GROUPS).map(([k, [n]]) => `<button data-a="dgrp" data-v="${k}" aria-pressed="${d.grp === k}">${n}</button>`).join('')}</div>${g && g[1].length > 1 ? `<div class="chips tight2 sub"><button data-a="dsub" data-v="" aria-pressed="${!d.sub}">Alle</button>${g[1].map(m => `<button data-a="dsub" data-v="${m}" aria-pressed="${d.sub === m}">${MUSCLES[m]}</button>`).join('')}</div>` : ''}<button class="btn" style="margin-top:12px" data-a="dnew">+ Eigene Übung hinzufügen</button>` +
        (a.length ? `<h3 class="sec">Deine Übungen</h3>${menu(a.map(e => pick('dadd', e.id, e.name, e.muscles[0], d.items.includes(e.id))))}` : '') + (b.length ? (a.length ? '<h3 class="sec">Vorschläge</h3>' : '<div class="gap"></div>') + lib : '') +
        `<div class="stick"><button class="btn pri" data-a="dview" data-v="main">Fertig${d.items.length ? ' (' + d.items.length + ')' : ''}</button></div>`);
      sheet.scrollTop = pos; return;
    }
    const days = st.plan ? st.plan.map((x, i) => ({ x, i })).filter(({ x, i }) => i !== d.i && x.items.some(id => ex(id) && !ex(id).archived)) : [];
    if (d.view === 'copy') return openSheet(head('Tag übernehmen', ['dview', 'main']) + menu(days.map(({ x, i }) => row('dcopy', i, dayName(x), L.DAYS[i]))));
    if (d.view === 'name') return openSheet(head('Übung umbenennen', ['dview', 'main']) + `<label class="f" style="margin-top:0"><span>Name</span><input id="r-name" maxlength="60" autocomplete="off" value="${esc(dx(d.ren).name)}"></label><p class="err" role="alert" ${err ? '' : 'hidden'}>${esc(err || '')}</p><button class="btn pri" style="margin-top:16px" data-a="drensave">Speichern</button><p class="small mute" style="margin-top:12px">Der Name ändert sich überall. Sätze und Bestwerte bleiben.</p>`);
    if (d.view === 'sport') return openSheet(head('Vorlagen', ['dview', 'main']) + mine().map(s => (mine().length > 1 ? `<h3 class="sec">${spName(s)}</h3>` : '') + menu(TPL.map(x => row('dtip', s + '|' + x.k, tName(x, s), SPORTS[s].t[x.k].lib.length + ' Übungen')))).join(''));
    const load = d.items.filter(x => dx(x).goal !== 'jump').length > 1, em = dIn('emom'), fl = dIn('flow'), n = d.items.length, my = Object.keys(SPORTS).filter(k => mine().includes(k) || (d.vb && k === sp));
    openSheet(head(L.DAYS[d.i]) + `<label class="f" style="margin-top:0"><span>Name</span><input id="d-name" maxlength="40" autocomplete="off" placeholder="zum Beispiel Arme" value="${esc(d.name)}"></label>${d.note ? `<p class="small mute" style="margin:10px 0 0" role="status">${esc(d.note)}</p>` : ''}
      ${n ? `<div class="menu" style="margin-top:16px">${d.items.map((id, n) => `<div class="mrow"><div class="grow"><button class="ren" data-a="dren" data-v="${esc(id)}" aria-label="${esc(dx(id).name)} umbenennen">${esc(dx(id).name)} <span class="mute" aria-hidden="true">✎</span>${d.opt.includes(id) && !L.isBlock(dHow(id)) ? ' <span class="small mute">optional</span>' : ''}</button>${howSel(id)}</div>${n ? `<button class="ic_" data-a="dup" data-v="${n}" aria-label="${esc(dx(id).name)} nach oben">↑</button>` : ''}<button class="ic_" data-a="ddel" data-v="${n}" aria-label="${esc(dx(id).name)} entfernen">×</button></div>`).join('')}</div>${em.length ? `<div class="card" style="margin-top:10px">${numField('d-emom', 'EMOM-Runden', String(d.emom), 1)}<p class="small mute" style="margin-top:8px">${em.length === 1 ? 'Jede Minute ein Satz ' + esc(dx(em[0]).name) : esc(em.map(id => dx(id).name).join(' und ')) + ' im Wechsel, jede Minute ein Satz'}.${em.length + fl.length < n ? ' Die anderen Übungen machst du mit normalen Sätzen.' : ''}</p></div>` : ''}${fl.length ? `<div class="card" style="margin-top:10px">${numField('d-flow', 'Sätze im Komplex', String(d.flow), 1)}<p class="small mute" style="margin-top:8px">${fl.length === 1 ? 'Stell noch eine Übung auf Komplex, dann machst du beide ohne Absetzen hintereinander.' : 'Ein Satz ist: ' + esc(fl.map(id => dx(id).name).join(', ')) + ', ohne abzusetzen. Pause erst danach.'}${em.length + fl.length < n && !em.length ? ' Die anderen Übungen machst du mit normalen Sätzen.' : ''}</p></div>` : ''}` : ''}
      <button class="btn" style="margin-top:12px" data-a="dview" data-v="add">${n ? 'Weitere Übungen hinzufügen' : 'Übungen auswählen'}</button>
      ${menu([!n && days.length && row('dview', 'copy', 'Von anderem Tag übernehmen'), mine().length && row('dview', 'sport', 'Vorlagen für ' + (mine().length === 1 ? spName(mine()[0]) : 'deine Sportarten'))]).replace('class="menu"', 'class="menu" style="margin-top:12px"')}
      ${my.length ? `<label class="f"><span>Sport an diesem Tag</span><select data-c="dsport"><option value="">Keiner</option>${my.map(k => `<option value="${k}" ${d.vb && sp === k ? 'selected' : ''}>${spName(k)}</option>`).join('')}</select></label>` : ''}
      ${n && (load || em.length + fl.length < n || t) ? '<div style="margin-top:12px">' + fold('dmore', 'Mehr Einstellungen', '', `${load ? `<fieldset style="margin-top:0"><legend>Alle Übungen auf einmal umstellen</legend><div class="chips">${['strength', 'hyper', 'endurance', 'power'].map(g => `<button data-a="dgoal" data-v="${g}" aria-pressed="${d.goal === g && !Object.keys(d.how).length}">${GOALS[g].name}</button>`).join('')}<button data-a="dgoal" data-v="" aria-pressed="${!d.goal && !Object.keys(d.how).length}">Wie bei der Übung eingestellt</button><button data-a="dall" data-v="flow" aria-pressed="${fl.length === n}">Komplex (ohne Absetzen)</button></div></fieldset>` : ''}
        ${em.length + fl.length === n ? '' : `<fieldset><legend>Optional, zählt nicht zum Tagesziel</legend><div class="chips">${d.items.filter(id => !L.isBlock(dHow(id))).map(id => `<button data-a="dopt" data-v="${esc(id)}" aria-pressed="${d.opt.includes(id)}">${esc(dx(id).name)}</button>`).join('')}</div></fieldset>`}
        ${t ? `<p class="small mute" style="margin-top:10px">${esc(SPORTS[sp].t[t.k].why)}</p>${sportLink(sp)}` : ''}`) + '</div>' : ''}
      <p class="err" role="alert" ${err ? '' : 'hidden'}>${esc(err || '')}</p>
      <div class="btns" style="margin-top:16px">${n || d.vb ? '<button class="btn" data-a="drest">Ruhetag</button>' : ''}<button class="btn pri" data-a="dsave">Speichern</button></div>`);
    sheet.scrollTop = pos;
  }
  /* Trainings nach Sportart ansehen, heute machen oder in den Plan legen */
  let sv = { sp: null, k: null, from: '', week: false, day: false, on: new Set() };
  function sportSheet() {
    const one = mine().length === 1, { sp, k } = sv, t = k && TPL.find(x => x.k === k), pos = sheet.open && $('#tips') ? sheet.scrollTop : 0;
    if (!sp) { const other = Object.keys(SPORTS).filter(x => !mine().includes(x)); return openSheet(head('Vorlagen', sv.from && [sv.from]) + menu(mine().map(x => row('spick', x, spName(x)))) + (other.length ? `<div style="margin-top:12px">${fold('sp-all', 'Andere Sportarten', String(other.length), menu(other.map(x => row('spick', x, spName(x)))))}</div>` : '') + '<p class="small mute" style="margin-top:14px">Vorlagen sind nur Tipps. In deinen Plan kommt nur, was du selbst anhakst.</p>'); }
    if (!t) return openSheet(head(spName(sp), ['spick', '']) + `<p class="mute" style="margin-bottom:12px">${esc(SPORTS[sp].d)}</p>` + menu(TPL.map(x => row('sview', x.k, x.name, SPORTS[sp].t[x.k].lib.length + ' Übungen'))));
    if (sv.week) return openSheet(head('Zu welchem Tag?', ['sback2', '']) + menu(L.DAYS.map((n, i) => { const d = st.plan ? st.plan[i] : L.restDay(), c = d.items.filter(x => ex(x) && !ex(x).archived).length; return row('splan', i, n, L.isRest(d) ? 'Ruhetag' : dayName(d) + (c ? ', ' + c + (c === 1 ? ' Übung' : ' Übungen') : '')); })) + '<p class="small mute" style="margin-top:14px">Was an dem Tag schon steht, bleibt.</p>');
    const x = SPORTS[sp].t[k], es = x.lib.map(l => findLib(l) || fromLib(LIB.find(y => y.lib === l))), sim = { ...st, exercises: [...st.exercises, ...es.filter(e => !ex(e.id))] }, n = x.lib.filter(l => sv.on.has(l)).length;
    openSheet(head(tName(t, sp), sv.day ? ['dview', 'sport'] : ['spick', sp]) + `<p id="tips">${esc(x.why)}</p><div class="row" style="justify-content:space-between;margin-top:14px"><b>Hak an, was du willst</b><button class="txt" style="width:auto;margin:0" data-a="tipall">${n === x.lib.length ? 'Alle abwählen' : 'Alle auswählen'}</button></div>
      <div class="menu" style="margin-top:6px">${es.map((e, i) => { const c = L.cfg(sim, e), l = x.lib[i], on = sv.on.has(l); return `<button class="mrow" data-a="tip" data-v="${l}" aria-pressed="${on}"><span class="grow">${esc(e.name)}<span class="small mute" style="display:block">${c.sets} × ${c.repMin}–${c.repMax} · ${esc(LIB.find(y => y.lib === l).why)}</span></span><span class="tick" aria-hidden="true">${on ? '✓' : '+'}</span></button>`; }).join('')}</div>
      <div style="margin-top:12px"><p class="small mute">Zusammengestellt nach Studien und Trainerumfragen, als Ganzes nicht untersucht (Faustregel).</p>${sportLink(sp)}</div>
      <div class="stick">${sv.day ? `<button class="btn pri" data-a="tipday" ${n ? '' : 'disabled'}>Zum ${L.DAYS[de.i]} dazugeben${n ? ' (' + n + ')' : ''}</button>` : `<div class="btns"><button class="btn" data-a="stoday" ${n ? '' : 'disabled'}>Heute machen</button><button class="btn pri" style="margin:0" data-a="sweek" ${n ? '' : 'disabled'}>In den Plan${n ? ' (' + n + ')' : ''}</button></div>`}</div>`);
    sheet.scrollTop = pos;
  }
  const dread = () => { if ($('#d-name')) de.name = $('#d-name').value.trim(); if ($('#d-emom')) { const n = parse($('#d-emom').value); de.emom = Number.isInteger(n) && n >= 1 && n <= 20 ? n : 5; } if ($('#d-flow')) { const n = parse($('#d-flow').value); de.flow = Number.isInteger(n) && n >= 1 && n <= 20 ? n : 2; } };
  /* Tag aus dem Wochenstreifen: ansehen, ändern oder heute machen */
  function wdaySheet(i) {
    const t = today(), x = L.addDays(L.weekStart(t), i), d = L.dayPlan(st, x), rec = st.days[x], okl = x === t ? L.okList(st, t) : (rec && rec.ok) || null, sw = st.days[t] && (st.days[t].swap != null || !!st.days[t].one);
    if (!d) { ui.tab = 'plan'; ui.seg = 'woche'; return render(true); }
    const fx = L.flowItems(st, x), its = x >= t ? [...(fx ? fx.items.map(i => ({ ex: i.ex, how: d.fl.length < d.items.length ? 'Komplex' : '', txt: i.reps + (i.own || fx.w == null ? '' : ' × ' + nf(fx.w) + ' kg') })) : []), ...L.emomItems(st, x).map(i => ({ ex: i.ex, how: d.em.length < d.items.length ? 'EMOM' : '', txt: emT(i) })), ...L.dayItems(st, x).map(i => ({ ex: i.ex, how: mixed(d) ? howName(i.ex.goal) : '', txt: target(i) }))].sort((a, b) => d.items.indexOf(a.ex.id) - d.items.indexOf(b.ex.id)) : [];
    openSheet(head(dlong(x)) + `<div class="card"><h3>${esc(L.isRest(d) ? 'Ruhetag' : dayName(d))}</h3>${d.emom ? `<p class="mute">EMOM, ${d.emom} Runden</p>` : ''}${d.flow ? `<p class="mute">Komplex, ${d.flow} ${d.flow === 1 ? 'Satz' : 'Sätze'} ohne Absetzen</p>` : ''}${d.goal && d.em.length + d.fl.length < d.items.length && !mixed(d) ? `<p class="mute">${GOALS[d.goal].name}</p>` : ''}${its.length ? `<div style="margin-top:8px">${its.map(e => `<div class="setrow"><span>${esc(e.ex.name)}${e.how ? `<span class="small mute" style="display:block">${e.how}</span>` : ''}</span><b>${e.txt}</b></div>`).join('')}</div>` : ''}</div>
      ${x <= t ? `<div class="card" style="margin-top:10px">${['Training', 'Schlaf', 'Protein'].map((n, k) => `<div class="setrow"><span>${n}</span><b>${okl && okl[k] ? '✓' : 'Nicht erfüllt'}</b></div>`).join('')}</div>` : ''}
      <div class="stack" style="margin-top:14px">${st.plan && i !== L.wd(t) && !L.isRest(st.plan[i]) ? `<button class="btn" data-a="swap" data-v="${i}">Heute machen</button>` : ''}${x === t && sw ? `<button class="btn" data-a="swap" data-v="">${st.plan ? 'Zurück zum geplanten Tag' : 'Training für heute entfernen'}</button>` : ''}<button class="btn" data-a="dedit" data-v="${i}">${L.DAYS[i]} im Plan ändern</button></div>`);
  }
  const swapped = t => { const r = st.days[t]; return !!r && (r.swap != null || !!r.one); };
  const freeSheet = v => { const t = today(), back = ['free', ''], my = Object.keys(SPORTS).filter(k => mine().includes(k) || didToday(k)), done = my.filter(didToday);
    if (v === 'plan') return openSheet(head('Aus meinem Plan', back) + menu(st.plan.map((d, i) => L.isRest(d) || i === L.wd(t) ? '' : row('swap', i, dayName(d), L.DAYS[i]))));
    if (v === 'ex') return openSheet(head('Einzelne Übung', back) + menu(L.queue(st, t).map(x => { const i = { plan: L.plan(st, exFor(x.ex.id), t), ex: exFor(x.ex.id) }; return row('go', x.ex.id, x.ex.name, x.state === 'today' ? '✓' : target(i)); })));
    if (v === 'sport') return openSheet(head('Sport eintragen', back) + `<div class="menu">${my.map(k => `<button class="mrow" data-a="game" data-v="${k}" aria-pressed="${didToday(k)}"><span class="grow">${spName(k)}</span><span class="mv">${didToday(k) ? '✓' : ''}</span></button>`).join('')}</div><p class="small mute" style="margin-top:12px">Tippe an, was du heute gemacht hast.</p>`);
    openSheet(head('Anderes Training') + menu([swapped(t) && row('swap', '', st.plan ? 'Zurück zum geplanten Tag' : 'Training für heute entfernen'), st.plan && st.plan.some((d, i) => !L.isRest(d) && i !== L.wd(t)) && row('free', 'plan', 'Aus meinem Plan'), mine().length && row('sports', 'free', mine().length === 1 ? 'Vorlagen für ' + spName(mine()[0]) : 'Vorlagen für Sportarten'), st.exercises.some(e => !e.archived) && row('free', 'ex', 'Einzelne Übung'), my.length && row('free', 'sport', 'Sport eintragen', done.map(spName).join(', ')), st.plan && !L.isRest(L.dayPlan(st, t)) && row('swaprest', '', 'Heute Ruhetag')])); };

  /* ---------- Übungen ---------- */
  function exLists() {
    const act = st.exercises.filter(e => !e.archived), arc = st.exercises.filter(e => e.archived), wk = L.weekMuscles(st, today());
    const have = new Set(act.map(e => e.lib)), cover = new Set(act.flatMap(e => [...e.muscles, ...(e.secondary || [])])), main = new Set(act.flatMap(e => e.muscles));
    const seen = new Set(), my = mine(), forMe = new Set(my.flatMap(k => Object.values(SPORTS[k].t).flatMap(t => t.lib)));
    const sug = LIB.filter(l => !have.has(l.lib) && !act.some(e => e.name.toLowerCase() === l.name.toLowerCase())).map(l => ({ l, s: (forMe.has(l.lib) ? 3 : 0) + (!cover.has(l.muscles[0]) ? 2 : !main.has(l.muscles[0]) ? 1.5 : 0) }))
      .filter(x => x.s > 0 && (x.l.goal !== 'jump' || my.length)).sort((a, b) => b.s - a.s)
      .filter(x => { const k = x.l.muscles[0] + (x.l.goal === 'jump'); if (seen.has(k) && !forMe.has(x.l.lib)) return false; seen.add(k); return true; }).slice(0, 6);
    return { act, arc, sug: act.length ? sug.map(x => x.l) : [] };
  }
  function vUebungen() {
    const { act, arc } = exLists(), rows = l => menu(l.map(e => row('edit', e.id, e.name, MUSCLES[e.muscles[0]])));
    return `${rows(act)}<button class="btn pri" style="margin-top:12px" data-a="lib">Übung hinzufügen</button>${arc.length ? '<div style="margin-top:12px">' + fold('arc', 'Archiv', String(arc.length), rows(arc)) + '</div>' : ''}`;
  }
  const libItem = l => `<button class="mrow" data-a="add" data-v="${l.lib}" aria-label="${esc(l.name)} hinzufügen"><span class="grow">${esc(l.name)}<span class="small mute" style="display:block">${esc(l.why)}</span></span><span aria-hidden="true">+</span></button>`;
  // Wer neu anfängt, startet bei neu gewählten Übungen mit Muskelaufbau statt schwerer Maximalkraft
  const easy = e => { const a = st.profile.trainingAge; if ((a == null || a <= .5) && e.goal === 'strength') e.goal = 'hyper'; return e; };
  const fromLib = l => ({ id: L.uid(), name: l.name, goal: l.goal, muscles: l.muscles.slice(), secondary: l.secondary.slice(), bwPct: l.bwPct, step: l.step, baseline: [], baselineDate: null, repMin: l.rep ? l.rep[0] : null, repMax: l.rep ? l.rep[1] : null, sets: l.sets || null, rest: null, std: l.std ? l.std.slice() : null, lib: l.lib, note: '', archived: false });
  const libSheet = () => {
    const have = new Set(st.exercises.filter(e => !e.archived).map(e => e.lib)), left = LIB.filter(l => !have.has(l.lib));
    const sug = exLists().sug.slice(0, 3);
    openSheet(head('Übung hinzufügen') + menu([row('new', '', 'Eigene Übung anlegen')]) + (sug.length ? '<h3 class="sec">Passt zu dir</h3>' + menu(sug.map(libItem)) : '') + '<h3 class="sec">Alle Übungen</h3>' + Object.keys(GOALS).filter(g => g !== 'jump' || mine().length).map(g => { const a = left.filter(l => l.goal === g); return a.length ? fold('lib-' + g, GOALS[g].name, String(a.length), menu(a.map(libItem))) : ''; }).join(''));
  };

  let ed = null;
  function editor(e) {
    ed = JSON.parse(JSON.stringify(e)); ed.isNew = !ex(e.id);
    drawEditor();
  }
  function drawEditor(err) {
    if (err && !/Namen|Hauptmuskel/.test(err)) ed.open = true;
    const e = ed, g = GOALS[e.goal], jump = e.goal === 'jump', pos = sheet.scrollTop;
    const n = st.sets.filter(s => s.exId === e.id).length;
    openSheet(head(e.isNew ? 'Neue Übung' : 'Übung ändern', e.day && ['dview', 'add']) + `
      <label class="f" style="margin-top:0"><span>Name</span><input id="e-name" maxlength="60" value="${esc(e.name)}"></label>
      <fieldset><legend>Ziel</legend><div class="chips">${Object.keys(GOALS).filter(k => k !== 'jump' || jump || mine().length).map(k => `<button data-a="egoal" data-v="${k}" aria-pressed="${k === e.goal}">${GOALS[k].name}</button>`).join('')}</div><p class="small mute" style="margin-top:8px">${g.rule}</p></fieldset>
      <label class="f"><span>Hauptmuskel</span><select id="e-main">${e.muscles[0] ? '' : '<option value="">Bitte wählen</option>'}${Object.keys(MUSCLES).map(m => `<option value="${m}" ${e.muscles[0] === m ? 'selected' : ''}>${MUSCLES[m]}</option>`).join('')}</select></label>
      <details class="fold" id="e-more" style="margin-top:14px" ${e.open ? 'open' : ''}><summary><span class="grow">Mehr Einstellungen</span></summary><div class="in_">
      <span class="lab">Weitere Muskeln (zählen als halber Satz)</span><div class="chips" style="margin-top:8px">${Object.keys(MUSCLES).filter(m => m !== e.muscles[0]).map(m => `<label><input type="checkbox" name="e-sec" value="${m}" ${e.secondary.includes(m) || e.muscles.includes(m) ? 'checked' : ''}>${MUSCLES[m]}</label>`).join('')}</div>
      ${jump ? '' : `<label class="check"><input type="checkbox" id="e-bw" ${e.bwPct ? 'checked' : ''}>Körpergewicht zählt zur Last</label>
      <div class="two"><label class="f" style="margin-top:4px"><span>Anteil Körpergewicht in %</span><input id="e-pct" inputmode="numeric" value="${e.bwPct || 100}"></label><label class="f" style="margin-top:4px"><span>Kleinste Steigerung in kg</span><input id="e-step" inputmode="decimal" value="${nf(e.step)}"></label></div>
      <fieldset><legend>${e.bwPct ? 'Zusatzgewicht' : 'Gewicht'}, das du jetzt schaffst</legend>${e.baseline.map((b, i) => `<div class="three"><label><span class="lab">kg</span><input class="in" data-b="${i}.weight" inputmode="text" value="${b.weight === '' ? '' : typeof b.weight === 'number' ? nf(b.weight) : esc(b.weight)}"></label><label><span class="lab">Wdh.</span><input class="in" data-b="${i}.reps" inputmode="text" value="${esc(b.reps)}${b.repsMax ? '–' + b.repsMax : ''}"></label><label><span class="lab">Reserve</span><input class="in" data-b="${i}.rir" inputmode="numeric" value="${esc(b.rir)}"></label><button class="x" data-a="bdel" data-v="${i}" aria-label="Startwert entfernen">×</button></div>`).join('')}${e.baseline.length < 5 ? '<button class="txt" data-a="badd">+ Startwert</button>' : ''}<p class="small mute">Wiederholungen auch als Bereich, zum Beispiel 6–8. Mit Band oder Maschine minus davor, zum Beispiel −20.</p></fieldset>`}
      <div class="two"><label class="f"><span>Sätze</span><input id="e-sets" inputmode="numeric" placeholder="automatisch" value="${e.sets || ''}"></label><label class="f"><span>Pause in Sekunden</span><input id="e-rest" inputmode="numeric" placeholder="${g.rest}" value="${e.rest || ''}"></label><label class="f"><span>Wiederholungen von</span><input id="e-min" inputmode="numeric" placeholder="${g.repMin}" value="${e.repMin || ''}"></label><label class="f"><span>bis</span><input id="e-max" inputmode="numeric" placeholder="${g.repMax}" value="${e.repMax || ''}"></label></div>
      <label class="f"><span>Notiz</span><textarea id="e-note" maxlength="300">${esc(e.note)}</textarea></label></div></details>
      <p class="err" role="alert" ${err ? '' : 'hidden'}>${esc(err)}</p>
      <button class="btn pri" style="margin-top:14px" data-a="esave">Speichern</button>
      ${e.isNew ? '' : `<div class="btns" style="margin-top:10px"><button class="btn" data-a="earch">${e.archived ? 'Wieder verwenden' : 'Archivieren'}</button><button class="btn bad" data-a="edel">Löschen</button></div>${n ? `<p class="small mute" style="margin-top:8px">Archivieren behält ${n === 1 ? 'deinen Satz' : 'deine ' + n + ' Sätze'}. Löschen entfernt ${n === 1 ? 'ihn' : 'sie'}.</p>` : ''}`}`);
    sheet.scrollTop = pos;
  }
  function readEditor() {
    const e = ed, v = id => { const x = document.getElementById(id); return x ? x.value.trim() : null; }, errs = [];
    e.name = v('e-name');
    const m = v('e-main'), sec = [...sheet.querySelectorAll('[name=e-sec]:checked')].map(x => x.value);
    e.muscles = m ? [m, ...e.muscles.slice(1).filter(x => x !== m && sec.includes(x))] : []; e.secondary = sec.filter(x => !e.muscles.includes(x));
    e.open = $('#e-more').open;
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
  // Notizen ohne Datum: Das gespeicherte Datum hält nur die Reihenfolge und wird nicht als echtes gezeigt.
  const sesDate = (s, d) => s && s.old === 2 ? 'Notiz ohne Datum' : dlong(d);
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
    if (s.old === 2 && s.date !== d) s.old = 1; // jetzt hat die Notiz ein echtes Datum
    Object.assign(s, { date: d, weight: w, reps: r, warm: $('#s-warm').checked });
    if ($('#s-h')) s.height = h; if ($('#s-rir')) s.rir = +$('#s-rir').value; if ($('#s-q')) s.q = +$('#s-q').value;
    if (s.date === L.addDays(today(), -1) || es.date === L.addDays(today(), -1)) L.sync(st, L.addDays(today(), -1));
    commit('Geändert');
  }
  const commit = msg => { save(); ui.form = null; closeSheet(); render(); if (msg) toast(msg); };

  /* ---------- Fortschritt ---------- */
  const METRICS = { e1: ['Maximalkraft (geschätzt)', 'kg'], weight: ['Schwerster Satz', 'kg'], reps: ['Meiste Wdh.', ''], height: ['Sprunghöhe', 'cm'], sum: ['Anzahl gesamt', ''] };
  function vFortschritt() {
    const t = today(), pts = L.points(st), wk = L.weekMuscles(st, t);
    const S = L.dayStreak(st, t), list = st.exercises.filter(e => st.sets.some(s => s.exId === e.id));
    const used = new Set(st.exercises.filter(e => !e.archived && !L.isQuality(e.goal)).flatMap(e => [...e.muscles, ...e.secondary]));
    let html = `<div class="head"><h1>Fortschritt</h1></div><div class="stats"><div><b>${S.n}</b><span>Tagesserie</span></div><div><b>${S.best}</b><span>Beste Serie</span></div><div><b>${pts.pbs}</b><span>${pts.pbs === 1 ? 'Bestwert' : 'Bestwerte'}</span></div></div>`;
    html += koerper.card();
    if (Rueckblick.first(st)) html += '<div style="margin-top:10px">' + menu([row('rmonth', '', 'Monatsrückblick', L.pdate(t).toLocaleDateString('de-DE', { month: 'long' }))]) + '</div>';
    const top = L.weekSets(st, t), wrow = x => row('prog', x.ex.id, x.ex.name, x.n + (x.n === 1 ? ' Satz' : ' Sätze'));
    html += `${!list.length ? '' : '<h2>Diese Woche</h2>' + (top.length ? menu(top.slice(0, 5).map(wrow)) + (top.length > 5 ? fold('p-week', 'Weitere Übungen', String(top.length - 5), menu(top.slice(5).map(wrow))) : '') : '<p class="mute">Noch keine Sätze.</p>')}`;
    if (list.length) {
      if (!list.some(e => e.id === ui.prog)) ui.prog = list[0].id;
      const e = ex(ui.prog), ms = e.goal === 'jump' ? ['height', 'reps', 'sum'] : e.goal === 'power' ? ['weight', 'reps'] : ['e1', 'weight', 'reps'];
      if (!ms.includes(ui.metric)) ui.metric = e.goal === 'endurance' ? 'reps' : ms[0];
      const all = L.series(st, e, ui.metric), s = ui.range ? all.filter(p => L.diffDays(p.date, t) <= ui.range) : all, r = e.goal === 'jump' ? L.exRank(st, e, t) : Koerper.exRank(st, e, t), u = METRICS[ui.metric][1];
      const delta = s.length > 1 ? s[s.length - 1].v - s[0].v : null;
      const chips = `<span class="lab">Wert</span><div class="chips">${ms.map(m => `<button data-a="metric" data-v="${m}" aria-pressed="${ui.metric === m}">${METRICS[m][0]}</button>`).join('')}</div><span class="lab" style="margin-top:14px">Zeitraum</span><div class="chips">${[[30, '30 Tage'], [90, '90 Tage'], [365, '1 Jahr'], [0, 'Alles']].map(([v, n]) => `<button data-a="range" data-v="${v}" aria-pressed="${ui.range === v}">${n}</button>`).join('')}</div>`;
      html += `<h2 id="p-ex">Verlauf</h2><label class="f" style="margin:0"><span>Übung</span><select data-c="prog">${list.map(x => `<option value="${esc(x.id)}" ${x.id === e.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><div><h3>${METRICS[ui.metric][0]}</h3><p class="small mute">${delta != null ? (delta >= 0 ? '+' : '−') + nf(Math.round(Math.abs(delta) * 10) / 10) + ' ' + u + ' seit ' + (s[0].old === 2 ? 'der ersten Notiz' : dshort(s[0].date)) : ''}</p></div>${r ? `<img src="${rankImg(r.i)}" alt="${r.name}" width="48" height="48">` : ''}</div>
        ${s.length ? '<div class="chart" id="chart"></div>' : '<p style="margin-top:10px">In diesem Zeitraum gibt es dafür keine Werte.</p>'}
        ${e.goal === 'jump' && st.profile.reach && ui.metric === 'height' && s.length ? `<p>Reichhöhe im Sprung: ${nf(Math.round(st.profile.reach + Math.max(...s.map(p => p.v))))} cm</p>` : ''}</div>`;
      const ses = L.sessionsOf({ sets: st.sets.map(s => ({ ...s, warm: false })) }, e.id).reverse().slice(0, 8);
      html += '<div style="margin-top:12px">' + fold('p-view', 'Ansicht ändern', '', chips + (ui.metric === 'e1' ? `<p class="small mute" style="margin-top:12px">Maximalkraft ist das Gewicht, das du genau einmal schaffst (1RM)${L.share(e) ? ', hier mit Körpergewicht' : ''}.</p>` : '') + (s.length ? `<table style="margin-top:12px"><tr><th>Datum</th><th>${METRICS[ui.metric][0]}</th></tr>${s.slice().reverse().map(p => `<tr><td>${sesDate(p, p.date)}</td><td>${nf(Math.round(p.v * 10) / 10)} ${u}</td></tr>`).join('')}</table>` : '')) +
        (r ? fold('p-rank', 'Rang dieser Übung', r.name, `<p class="small">${e.goal === 'jump' ? 'Beste Höhe ' + nf(r.v) + ' cm' : r.reps ? 'Dein bester Satz hat ' + nf(r.v) + ' Wiederholungen' : 'Deine Maximalkraft ist ' + nf(r.v) + '-mal dein Körpergewicht'}${r.prov ? ' (vorläufig)' : ''}${r.next ? '. Nächste Stufe ab ' + nf(r.next) + (e.goal === 'jump' ? ' cm' : r.reps ? ' Wiederholungen' : '-mal') : ''}.</p>`) : '') +
        fold('p-ses', 'Letzte Einheiten', sesDate(ses[0].sets[0], ses[0].date), ses.map(x => `<h3 class="sec">${sesDate(x.sets[0], x.date)}</h3>${x.sets.map(s => setRow(e, st.sets.find(o => o.id === s.id))).join('')}`).join('')) + '</div>';
    } else html += `<div class="card" style="margin-top:14px"><p>Hier siehst du deinen Verlauf, sobald du den ersten Satz eingetragen hast.</p>${TABS.freunde ? '<button class="btn" style="margin-top:12px" data-a="notes">Alte Notizen übernehmen</button>' : ''}</div>`;
    const bw = L.bwAt(st, t), ms_ = Object.keys(MUSCLES).filter(m => used.has(m)).sort((x, y) => wk[y].sets - wk[x].sets), big = ms_.filter(m => !L.HELP.has(m)), small = ms_.filter(m => L.HELP.has(m));
    const from = m => Object.entries(wk[m].from).map(([id, f]) => esc(ex(id).name) + ' ' + f.n + (f.x < 1 ? ' × ½' : '')).join(', ') || 'Diese Woche noch nichts.';
    return html + (used.size ? fold('p-mus', 'Muskeln diese Woche', big.filter(m => wk[m].sets >= 10).length + ' von ' + big.length, `<p class="small mute">Ziel: 10 Sätze pro Muskel. Ein Satz Dips zählt für die Brust ganz und für den Trizeps halb. Es zählen nur Sätze, bei denen höchstens 3 Wiederholungen übrig waren.</p>${big.map(m => `<details class="meter ${wk[m].sets >= 10 ? 'ok' : ''}"><summary><span class="row"><span>${MUSCLES[m]}</span><span>${nf(wk[m].sets)}${wk[m].sets >= 10 ? ' ✓' : ''}</span></span><span class="bar"><i style="width:${Math.min(100, wk[m].sets * 10)}%"></i></span></summary><p class="small mute">${from(m)}</p></details>`).join('')}${small.length ? `<h3 class="sec">Arbeiten meist mit</h3><p class="small mute">Ohne Wochenziel, sie werden bei großen Übungen mittrainiert.</p>${small.map(m => `<details class="meter"><summary><span class="row"><span>${MUSCLES[m]}</span><span>${nf(wk[m].sets)}</span></span></summary><p class="small mute">${from(m)}</p></details>`).join('')}` : ''}`) : '') +
      (st.profile.weights.length > 1 ? fold('p-bw', 'Körpergewicht', nf(bw) + ' kg', '<div class="chart" id="chart-bw"></div>') : '');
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
      tip.textContent = ''; const s = document.createElement('b'); s.textContent = fm(p.v); tip.append(s, sesDate(p, p.date)); tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - tw, x - tw / 2)) + 'px'; tip.style.top = Y(p.v) > 96 ? '0' : (H - b - 52) + 'px'; };
    const hide = () => { tip.hidden = true; cx.setAttribute('visibility', 'hidden'); end.setAttribute('visibility', 'visible'); dot.setAttribute('cx', X(z)); dot.setAttribute('cy', Y(z.v)); };
    const at = e => { const x = (e.clientX - svg.getBoundingClientRect().left); let bi = 0; pts.forEach((p, i) => { if (Math.abs(X(p) - x) < Math.abs(X(pts[bi]) - x)) bi = i; }); show(bi); };
    svg.addEventListener('pointermove', at); svg.addEventListener('pointerdown', at); svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
    svg.addEventListener('focus', () => show(cur)); svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(Math.max(0, cur - 1)); else if (e.key === 'ArrowRight') show(Math.min(pts.length - 1, cur + 1)); });
  }

  /* ---------- Wissen ---------- */
  const vWissen = () => { const ids = Object.keys(SOURCES); return `<div class="top"><button class="x" data-a="tab" data-v="profil" aria-label="Zurück zum Profil">‹</button><h1 class="grow">Wissen</h1></div><p class="mute">Woher die Empfehlungen kommen. Geprüft am ${D.CHECKED}.</p>
    <div class="card small stack" style="margin-top:12px"><p><span class="ev study">${EV.study}</span> Von Übersichtsarbeiten gestützt</p><p><span class="ev mixed">${EV.mixed}</span> Hinweise, aber uneinheitlich oder ungenau</p><p><span class="ev rule_">${EV.rule}</span> Erfahrung oder Festlegung der App</p></div>
    ${RULES.filter(g => !g.k || (g.k === 'sportarten' ? mine().length : mine().includes(g.k))).map(g => `<h2${g.k ? ` id="w-${g.k}"` : ''}>${g.t}</h2><div class="card">${g.items.map(i => `<div class="rule"><span class="ev ${i.ev === 'rule' ? 'rule_' : i.ev}">${EV[i.ev]}</span><h3>${i.h}</h3><p>${i.d}</p>${i.s.length ? `<p class="small" style="margin-top:4px">Quelle: ${i.s.map(k => `<a href="#q-${k}">[${ids.indexOf(k) + 1}]</a>`).join(' ')}</p>` : ''}</div>`).join('')}</div>`).join('')}
    <h2>Quellen</h2><div class="card">${ids.map((k, i) => { const s = SOURCES[k]; return `<div class="rule" id="q-${k}"><p><b>[${i + 1}]</b> ${esc(s.a)} (${s.y}). <span lang="en">${esc(s.t)}</span>. ${esc(s.j)}.</p><p class="small mute">Geprüft: ${s.r}. <a href="${s.u}" target="_blank" rel="noopener">Studie öffnen</a></p></div>`; }).join('')}</div>
    <p class="small mute" style="margin-top:14px">Die Empfehlungen der ACSM gelten für gesunde Erwachsene. Bei Schmerzen, Vorerkrankungen oder nach Verletzungen frag vorher ärztlich nach.</p>`; };

  /* ---------- Profil ---------- */
  const profFields = p => `<div class="two"><label class="f"><span>Körpergewicht in kg</span><input id="p-kg" inputmode="decimal" value="${p.weights.length ? nf(L.bwAt(st, today())) : ''}"></label><label class="f"><span>Größe in cm (optional)</span><input id="p-h" inputmode="numeric" value="${p.height ? nf(p.height) : ''}"></label></div>
    <label class="f"><span>Wie lange trainierst du schon?</span><select id="p-age"><option value="">Keine Angabe</option>${[[0, 1, .5, 'Unter 1 Jahr'], [1, 2, 1.5, '1 bis 2 Jahre'], [2, 99, 3, 'Über 2 Jahre']].map(([lo, hi, x, n]) => { const a = p.trainingAge, on = a != null && a >= lo && a < hi; return `<option value="${nf(on ? a : x)}" ${on ? 'selected' : ''}>${n}</option>`; }).join('')}</select></label>`;
  function readProfile() {
    const v = id => $('#' + id) ? $('#' + id).value.trim() : '', kg = parse(v('p-kg')), h = v('p-h') === '' ? null : parse(v('p-h')), a = v('p-age') === '' ? null : parse(v('p-age')), re = v('p-reach') === '' ? null : parse(v('p-reach'));
    if (!(kg >= 20 && kg <= 400)) return 'Trag dein Körpergewicht in kg ein.';
    if (h != null && !(h >= 100 && h <= 250)) return 'Trag die Größe in Zentimetern ein, zum Beispiel 180.';
    if (a != null && !(a >= 0 && a <= 80)) return 'Wähl aus, wie lange du schon trainierst.';
    if (re != null && !(re >= 100 && re <= 350)) return 'Trag die Reichhöhe in Zentimetern ein.';
    const p = st.profile, t = today();
    p.height = h; p.trainingAge = a; if ($('#p-reach')) p.reach = re;
    if (!p.weights.length || L.bwAt(st, t) !== kg) { p.weights = p.weights.filter(w => w.date !== t); p.weights.push({ date: t, kg }); }
    return null;
  }
  const LOOK = { dark: 'Dunkel', light: 'Hell', auto: 'Wie am Handy' };
  const vProfil = () => { const p = st.profile, g = st.settings; return `<div class="head"><h1>Profil</h1></div>${menu([
      row('psub', 'body', 'Körperdaten', nf(L.bwAt(st, today())) + ' kg'), row('psub', 'goals', 'Tagesziele', nf(g.sleepGoal) + ' h, ' + L.proteinGoal(st, today()) + ' g' + (g.kcalGoal ? ', ' + nf(g.kcalGoal) + ' kcal' : ''))])}<div class="gap"></div>${menu([
      TABS.freunde && row('notes', '', 'Notizen übernehmen', 'mit KI'), row('deh', '', 'Dehnen', dehnen.label()), row('mel', '', 'Pausenende melden', melder.on() ? 'An' : 'Aus'), row('psub', 'data', 'Daten sichern', cloud && cloud.fresh() ? 'Im Konto' : g.lastExport ? dlong(g.lastExport) : 'Noch keine Sicherung'), row('psub', 'look', 'Einstellungen')])}<div class="gap"></div>${menu([
      row('tab', 'wissen', 'Wissen und Quellen'), row('psub', 'install', 'App installieren')])}`; };
  const AGE = a => a == null ? 'Keine Angabe' : a < 1 ? 'Unter 1 Jahr' : a < 2 ? '1 bis 2 Jahre' : 'Über 2 Jahre';
  const sportPick = on => `<div class="chips" id="sp-list">${Object.keys(SPORTS).map(k => `<label><input type="checkbox" name="sp" value="${k}" ${on.includes(k) ? 'checked' : ''}>${spName(k)}</label>`).join('')}</div>`;
  const readSports = () => [...document.querySelectorAll('[name=sp]:checked')].map(x => x.value);
  // Erst nur anzeigen, ändern erst nach „Bearbeiten“
  const show = (t, k, list, more = '') => openSheet(head(t) + `<div class="menu">${list.map(([n, x]) => `<div class="mrow"><span class="grow">${esc(n)}</span><b>${esc(x)}</b></div>`).join('')}</div><button class="btn" style="margin-top:14px" data-a="pedit" data-v="${k}">${more ? 'Schlaf und Protein bearbeiten' : 'Bearbeiten'}</button>${more}`);
  const profView = v => { const p = st.profile, g = st.settings;
    if (v === 'body') return show('Körperdaten', v, [['Körpergewicht', nf(L.bwAt(st, today())) + ' kg'], ['Größe', p.height ? nf(p.height) + ' cm' : 'Keine Angabe'], ['Trainiert seit', AGE(p.trainingAge)], ...(p.reach ? [['Reichhöhe im Stand', nf(p.reach) + ' cm']] : [])]);
    if (v === 'goals') return show('Tagesziele', v, [['Schlaf', nf(g.sleepGoal) + ' Stunden'], ['Protein', L.proteinGoal(st, today()) + ' g am Tag'], ['Kalorien', g.kcalGoal ? nf(g.kcalGoal) + ' kcal am Tag' : 'Kein Ziel'], ...(g.kcalGoal && g.aim ? [['Dein Ziel', L.AIMS[g.aim].n]] : [])], '<button class="btn" style="margin-top:10px" data-a="kcal" data-v="profil">Kalorienziel einstellen</button>');
    if (v === 'look') return show('Einstellungen', v, [['Sportarten', mine().map(spName).join(', ') || 'Keine'], ['Aussehen', LOOK[g.theme]], ['Ton nach der Pause', g.sound ? 'An' : 'Aus']]);
    profSheet(v); };
  const profSheet = v => { const S = {
    body: () => head('Körperdaten', ['psub', 'body']) + profFields(st.profile) + `${st.profile.reach || L.sportsOf(st).some(k => L.SPORTS[k].jump) ? `<label class="f"><span>Reichhöhe im Stand in cm (optional)</span><input id="p-reach" inputmode="numeric" value="${st.profile.reach ? nf(st.profile.reach) : ''}"></label>` : ''}
      <p class="err" id="p-err" role="alert" hidden></p><button class="btn pri" style="margin-top:16px" data-a="psave">Speichern</button><p class="small mute" style="margin-top:12px">Das Körpergewicht zählt bei Klimmzügen und Dips zur Last. Alte Sätze bleiben unverändert.</p>`,
    goals: () => head('Tagesziele', ['psub', 'goals']) + `<div class="two"><label class="f"><span>Schlaf in Stunden</span><input id="g-s" inputmode="decimal" value="${nf(st.settings.sleepGoal)}"></label><label class="f"><span>Protein in g pro kg</span><input id="g-p" inputmode="decimal" value="${nf(st.settings.proteinPerKg)}"></label></div><p class="err" id="gg-err" role="alert" hidden></p><button class="btn pri" style="margin-top:16px" data-a="ggsave">Speichern</button><p class="small mute" style="margin-top:12px">Das sind für dich ${L.proteinGoal(st, today())} g Protein am Tag. Für Jugendliche werden 8–10 Stunden Schlaf empfohlen, für Erwachsene mind. 7.</p>`,
    data: () => head('Daten sichern') + `<p>${cloud && cloud.fresh() ? 'Dein Training liegt auf diesem Gerät und als Sicherung in deinem Konto.' : social && social.on() ? 'Dein Training liegt auf diesem Gerät. Für Freunde freigegebene Werte liegen auch am Server.' : 'Alles liegt nur auf diesem Gerät.'}</p>${cloud ? '<div class="gap"></div>' + menu([row('bk', '', 'Automatisch im Konto', cloud.label())]) : ''}<h3 style="margin-top:20px">Als Datei</h3><p class="mute">${st.settings.lastExport ? 'Zuletzt gespeichert: ' + dlong(st.settings.lastExport) + '.' : 'Noch keine Datei gespeichert.'}</p><button class="btn ${cloud && cloud.fresh() ? '' : 'pri'}" style="margin:12px 0 16px" data-a="export">Sicherung speichern</button>${menu([row('import', '', 'Sicherung laden'), hasUndo() && row('undo', '', 'Letztes Laden rückgängig machen'), row('wipe', '', 'Alle Daten löschen', '', true)])}`,
    look: () => head('Einstellungen', ['psub', 'look']) + `<span class="lab">Sportarten neben dem Gym</span>${sportPick(mine())}<p class="small mute" style="margin-top:8px">Du bekommst dafür Vorlagen als Tipp. In deinen Plan kommt nichts von selbst.</p>
      <label class="f"><span>Aussehen</span><select id="o-theme">${Object.entries(LOOK).map(([v, n]) => `<option value="${v}" ${st.settings.theme === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="check" style="margin-top:14px"><input type="checkbox" id="o-sound" ${st.settings.sound ? 'checked' : ''}>Ton am Ende der Pause</label><button class="btn pri" style="margin-top:16px" data-a="osave">Speichern</button>`,
    install: () => head('App installieren') + `<div class="stack"><p><b>iPhone:</b> Seite in Safari öffnen, auf Teilen tippen, dann „Zum Home-Bildschirm“ und „Hinzufügen“. Je nach iOS-Version steht der Punkt unter „Mehr anzeigen“.</p><p><b>Android:</b> Seite in Chrome öffnen, Menü mit den drei Punkten, dann „Zum Startbildschirm hinzufügen“ oder „Installieren“.</p><p class="small mute">Am besten zuerst installieren und dann eintragen. Am iPhone können die Daten im Browser und in der installierten App getrennt sein. Dann sichern und in der App laden.</p></div>` }; openSheet(S[v]()); };
  /* Mitteilung am Ende der Pause, auch wenn das Handy gesperrt ist (melder.js) */
  const melSheet = err => { const on = melder.on(); melder.prepare(); openSheet(head('Pausenende melden') + `<div class="stack"><p>${on ? 'Ist an. Gymmie schickt dir am Ende der Pause eine Mitteilung, auch wenn dein Handy gesperrt ist.' : 'Gymmie kann dir am Ende der Pause eine Mitteilung schicken, auch wenn dein Handy gesperrt ist oder du in einer anderen App bist.'}</p><p class="small mute">Dafür brauchst du Internet. Der Server bekommt nur die Adresse für Mitteilungen an dein Handy und die Dauer der Pause, nicht dein Training.</p></div>
    ${!melder.can ? '<p style="margin-top:14px"><b>Hier geht das noch nicht.</b> Am iPhone brauchst du mind. iOS 16.4, und Gymmie muss über das Symbol am Home-Bildschirm geöffnet sein.</p>' : melder.blocked() ? '<p style="margin-top:14px">Dein Handy erlaubt Gymmie keine Mitteilungen. Schalte sie in den Einstellungen des Handys bei Gymmie ein.</p>' : `<p class="err" role="alert" ${err ? '' : 'hidden'}>${esc(err || '')}</p>${on ? '<button class="btn pri" style="margin-top:16px" data-a="meltest">Testen</button><button class="btn" style="margin-top:10px" data-a="meloff">Ausschalten</button>' : '<button class="btn pri" style="margin-top:16px" data-a="melon">Einschalten</button>'}`}`); };
  let melBusy = false; const melDo = async (fn, msg) => { if (melBusy) return; melBusy = true; let err = ''; try { await fn(); } catch (e) { err = /^[A-ZÄÖÜ].*\.$/.test(e.message) && e.name === 'Error' ? e.message : 'Das hat nicht geklappt. Probier es später noch einmal.'; } melBusy = false; render(); if (sheet.open) melSheet(err); if (!err) toast(msg); };
  const hasUndo = () => { try { return !!localStorage.getItem(UNDO); } catch (e) { return false; } };
  const vStart = () => moveHint() + `<div style="text-align:center;padding:14px 0"><img src="icon-192.png" alt="" width="96" height="96" style="border-radius:24px"><h1 style="margin-top:14px">Willkommen bei Gymmie</h1><p class="mute" style="margin-top:6px">Sag kurz, wer trainiert. Alles bleibt auf diesem Gerät, solange du nichts anderes einschaltest.</p></div>
    <div class="card">${profFields(st.profile)}<div class="ask"><span class="lab">Machst du neben dem Gym noch Sport?</span><div class="chips eq"><label><input type="radio" name="spq" value="0">Nein</label><label><input type="radio" name="spq" value="1" id="sp-yes" ${mine().length ? 'checked' : ''}>Ja</label></div>${sportPick(mine())}<p class="small mute sp-hint" style="margin-top:8px">Dafür bekommst du Vorlagen als Tipp. Dein Plan bleibt leer, bis du ihn selbst füllst.</p></div><p class="err" id="p-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="start">Los geht’s</button></div>
    <button class="btn" style="margin-top:12px" data-a="import">Sicherung laden</button>${cloud ? cloud.start() : ''}<p class="small mute" style="margin-top:14px">Bei Schmerzen, Vorerkrankungen oder nach längerer Pause sprich vor dem Training mit einer Ärztin oder einem Arzt.</p>`;

  /* ---------- Export und Import ---------- */
  async function doExport() {
    const name = 'gymmie-sicherung-' + today() + '.json', data = JSON.stringify({ ...st, exportedAt: new Date().toISOString() }, null, 1);
    const file = new File([data], name, { type: 'application/json' }), touch = matchMedia('(pointer:coarse)').matches;
    let ok = false;
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); ok = true; } catch (e) { if (e.name === 'AbortError') return; } }
    if (!ok) { const a = document.createElement('a'), u = URL.createObjectURL(file); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
    st.settings.lastExport = today(); save(); closeSheet(); render(); toast('Sicherung erstellt');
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
      askImport('Die Datei');
    };
    i.click();
  }
  function askImport(what) {
    const s = inc.state, any = st.sets.length || st.exercises.length;
    if (!any) return applyImport('replace');
    openSheet(head('Sicherung laden') + `<p>${what} enthält ${s.exercises.length} ${s.exercises.length === 1 ? 'Übung' : 'Übungen'} und ${s.sets.length} ${s.sets.length === 1 ? 'Satz' : 'Sätze'}.${inc.dropped ? inc.dropped === 1 ? ' 1 fehlerhafter Eintrag wird ausgelassen.' : ' ' + inc.dropped + ' fehlerhafte Einträge werden ausgelassen.' : ''}</p><button class="btn pri" style="margin-top:14px" data-a="imp" data-v="merge">Zusammenführen</button><p class="small mute" style="margin-top:6px">Behält deine Daten und ergänzt, was fehlt.</p><button class="btn" style="margin-top:14px" data-a="imp" data-v="replace">Alles ersetzen</button><p class="small mute" style="margin-top:6px">Du kannst das danach im Profil einmal rückgängig machen.</p>`);
  }
  function applyImport(mode) {
    const kg = st.profile.weights;
    if (st.sets.length || st.exercises.length) try { localStorage.setItem(UNDO, JSON.stringify(st)); } catch (e) { return toast('Zu wenig Speicher. Es wurde nichts geändert.'); }
    const old = st; L.settle(inc.state, today()); st = mode === 'merge' ? L.merge(st, inc.state) : inc.state;
    if (!st.profile.weights.length) st.profile.weights = kg;
    st.settings.rankSeen = L.rankOf(L.points(st).total).i;
    if (!save()) { st = old; return; }
    if (inc.done) inc.done();
    ui.work = false; ui.sel = ui.form = null; closeSheet(); theme(); render(); toast(inc.dropped ? 'Geladen, ' + inc.dropped + (inc.dropped === 1 ? ' fehlerhafter Eintrag' : ' fehlerhafte Einträge') + ' ausgelassen' : 'Daten geladen');
  }

  const ranksSheet = () => { const p = L.points(st), r = L.rankOf(p.total), w = L.weekScore(st, today()); openSheet(head('Dein Rang') + `<div class="party"><img src="${rankImg(r.i)}" alt="" style="width:150px;height:150px"><h1>${r.name}</h1><p class="mute">${nf(p.total)} Punkte${r.next ? ', noch ' + nf(r.next.at - p.total) + ' bis ' + r.next.name : ''}</p></div>
    ${fold('r-week', 'Diese Woche', nf(w.total) + ' Punkte', weekCard())}
    ${fold('r-all', 'Alle Ränge', '', `<div class="ranks">${RANKS.map((x, i) => `<div class="${i > r.i ? 'off' : ''}"><img src="${rankImg(i)}" alt=""><b>${x.name}</b><br><span class="mute">${nf(x.at)}</span></div>`).join('')}</div>`)}
    ${fold('r-how', 'So bekommst du Punkte', '', `<div class="small stack"><p>Höchstens 1.000 Punkte pro Woche, jeden Montag von vorne. Dein Wochenziel sind die Trainingstage aus deinem Plan, mindestens 3 und höchstens 5. Mehr bringt keine Extrapunkte.</p><p>Ein Tag zählt mit mindestens 6 Sätzen, mit eingetragenem Sport oder wenn du ein kürzeres Training ganz schaffst.</p><p>Bestwerte misst du nur an dir selbst. Wie viel Kilo andere heben, ist egal.</p><p>Aus den Wochenpunkten wächst dein Rang. Was du vor der Umstellung gesammelt hast, bleibt.</p><p class="mute">Das sind Spielwertungen, keine Studienwerte.</p></div>`)}`); };
  function weekCard() {
    const w = L.weekScore(st, today()), W = L.WP, bar = (n, sub, v, max) => `<div class="meter ${v >= max ? 'ok' : ''}"><div class="row"><span>${n} <span class="small mute">${sub}</span></span><span>${nf(v)} / ${max}</span></div><div class="bar"><i style="width:${v / max * 100}%"></i></div></div>`;
    return `<div>${bar('Training', w.n + ' von ' + w.goal + ' Tagen', w.train, W.train)}${bar('Gym-Foto', social && social.on() ? w.photos + ' von ' + w.goal + ' Tagen' : 'braucht ein Konto', w.photo, W.photo)}${bar('Neue Bestwerte', w.bests + ' von ' + W.bestMax + ' Übungen', w.best, W.best)}${bar('Alle 3 Tagesziele', w.fullDays + ' von ' + W.dayMax + ' Tagen', w.days, W.days)}</div>`;
  }

  const confirmSheet = (title, text, label, act) => openSheet(head(title) + `<p>${esc(text)}</p><div class="btns" style="margin-top:16px"><button class="btn" data-a="close">Abbrechen</button><button class="btn bad" data-a="${act}">${esc(label)}</button></div>`);

  /* ---------- Rahmen ---------- */
  const TABS = { ...{ heute: ['Heute', '<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>', vHeute], plan: ['Plan', '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', vPlan], fortschritt: ['Fortschritt', '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>', vFortschritt] }, ...(MOVED || !/^https?:$/.test(location.protocol) ? {} : { freunde: ['Freunde', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6M15.5 4.800a3.5 3.5 0 0 1 0 6.400M18 14.500c2.200.8 3.5 2.800 3.5 5.500"/>', () => social.view()] }), profil: ['Profil', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-7 8-7s8 3 8 7"/>', vProfil] };
  const VIEWS = { ...Object.fromEntries(Object.entries(TABS).map(([k, v]) => [k, v[2]])), wissen: vWissen, koerper: () => koerper.view(), dehnen: () => dehnen.view() };
  const theme = () => { const t = st.settings.theme, d = t === 'auto' ? (matchMedia('(prefers-color-scheme:light)').matches ? 'light' : 'dark') : t; document.documentElement.dataset.theme = d; $('meta[name=theme-color]').content = d === 'light' ? '#eef1f8' : '#0b1020'; };
  matchMedia('(prefers-color-scheme:light)').addEventListener('change', theme);
  function drawNav() {
    const nav = $('#nav'); nav.hidden = !ready();
    nav.innerHTML = Object.entries(TABS).map(([k, [n, i]]) => `<button data-a="tab" data-v="${k}" ${ui.tab === k || (k === 'profil' && ui.tab === 'wissen') || (k === 'fortschritt' && ui.tab === 'koerper') || (k === 'heute' && ui.tab === 'dehnen') ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${n}${k === 'freunde' && social && social.news() ? `<i class="dot" aria-label="${social.news()} neue Anfragen"></i>` : ''}</button>`).join('');
  }
  function render(top) {
    drawNav();
    $('#view').innerHTML = ready() ? VIEWS[ui.tab]() : vStart();
    if (ready() && ui.tab === 'fortschritt') charts();
    markQuick();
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
    tab: v => { toastEl.hidden = true; ui.tab = v; ui.work = false; ui.sel = null; ui.form = null; render(true); if (v === 'freunde' && social) social.refresh(); }, close: closeSheet, ranks: ranksSheet, lib: libSheet,
    back: () => { ui.work = false; setup = null; kf = null; ui.form = null; render(true); }, goplan: () => A.tab('plan'), seg: v => { ui.seg = v; render(true); },
    go: v => { if (!v) { const i = items().find(i => !i.done && !i.opt && i.plan.sets > 0) || items()[0]; v = i.ex.id; } closeSheet(); ui.tab = 'heute'; ui.work = true; ui.sel = v; ui.form = null; render(true); },
    brk: breakSheet, brkgo: v => { L.startBreak(st, L.addDays(today(), -v)); if (!save()) return; closeSheet(); render(); toast('Serie pausiert'); }, brkend: () => { L.endBreak(st, today()); if (!save()) return; closeSheet(); render(); toast('Pause beendet, ab heute zählt die Serie wieder'); },
    free: freeSheet, streak: streakSheet, alt: altSheet, altgo: altGo,
    fin: () => { ui.work = false; stopTimer(); setDay(today(), r => r.fin = true, 'Training abgeschlossen'); if (!(sheet.open && sheet.querySelector('.party')) && Rueckblick.session(st, today())) { toastEl.hidden = true; rueck.day(); } },
    gtrain: () => { const d = L.dayPlan(st, today()); if (!d) return A.goplan(); if (L.isRest(d)) return toast('Heute ist Ruhetag. Das Ziel ist erfüllt.'); const b = L.trainState(st, today()).ok ? null : $('.hero .btn.pri'); if (b && ['emom', 'flow', 'go'].includes(b.dataset.a)) A[b.dataset.a](); else wdaySheet(L.wd(today())); },
    flow: () => { closeSheet(); ui.tab = 'heute'; ui.work = 'flow'; kf = null; render(true); }, flowlog: flowLog, flowrest: () => { unlockAudio(); startTimer(FLOW_REST); },
    emom: () => { stopTimer(); closeSheet(); ui.tab = 'heute'; ui.work = 'emom'; setup = null; render(true); },
    emgo: () => {
      emRead(); const items = [], fail = m => { $('#m-err').textContent = m; $('#m-err').hidden = false; }, n = parse(setup.rounds);
      for (const i of setup.items) { const e = ex(i.id), w = parse(i.w), q = parse(i.r); if (!String(i.w).trim()) return fail('Trag bei ' + e.name + ' ein Gewicht ein.'); if (!(w >= 0 && w <= 1000) || !(Number.isInteger(q) && q >= 1 && q <= 100)) return fail('Prüf Gewicht und Wiederholungen bei ' + e.name + '.'); if (!L.share(e) && !L.isBody(e) && !w) return fail('Trag bei ' + e.name + ' ein Gewicht ein.'); items.push({ id: i.id, w: i.help ? -w : w, r: q }); }
      if (!(Number.isInteger(n) && n >= 1 && n <= 20)) return fail('Runden: 1 bis 20.');
      unlockAudio();
      em = { date: today(), start: Date.now(), seen: Date.now(), paused: null, rounds: n, items, done: {} }; emLast = -1; emSave(); wake(); emTick(); scrollTo(0, 0); },
    emr: v => { const i = emIdx(), it = em.items[i % em.items.length]; em.done[i] = Math.max(0, Math.min(500, (em.done[i] == null ? it.r : em.done[i]) + Number(v))); emSave(); $('#em-r').textContent = em.done[i]; },
    empause: () => { if (em.paused) { em.start += Date.now() - em.paused; em.seen = Date.now(); em.paused = null; } else em.paused = Date.now(); emSave(); render(); emTick(); },
    emstop: () => { const n = emIdx(); emEnd(em.done[n] != null ? n + 1 : n); },
    dopt: v => { dread(); de.opt = de.opt.includes(v) ? de.opt.filter(x => x !== v) : [...de.opt, v]; drawDay(); },
    // Gleich wie die Vorgabe: kein eigener Eintrag, dann folgt der Tag später dem Ziel der Übung.
    dhow: (id, v) => { dread(); delete de.how[id]; if (dHow(id) !== v) de.how[id] = v; drawDay(); },
    gsleep: () => { ui.gd = 0; sleepSheet(); }, gprot: () => { ui.gd = 0; protSheet(); }, gd: v => { ui.gd = +v; gs === 'sleep' ? sleepSheet() : protSheet(); },
    sleepsave: () => { const v = parse($('#g-sleep').value); if (!(v >= 0 && v <= 24)) { $('#g-err').textContent = 'Trag die Stunden als Zahl ein, zum Beispiel 7,5.'; $('#g-err').hidden = false; return; } closeSheet(); setDay(gdate(), r => r.sleep = v, 'Schlaf gespeichert'); if (ui.gd > 1) sleepCal(gdate().slice(0, 7)); },
    sleepdel: () => { const d = gdate(), v = st.days[d].sleep, put = x => { ui.gd = L.diffDays(d, today()); setDay(d, r => r.sleep = x); }; closeSheet(); put(null); toast('Schlaf gelöscht', 'Rückgängig', () => put(v)); },
    scal: () => sleepCal(gdate().slice(0, 7)), smon: sleepCal, sback: () => sleepSheet(), sday: v => { ui.gd = L.diffDays(v, today()); sleepSheet(); },
    padd: v => { const d = gdate(); let done = false; setDay(d, r => { r.protein = Math.max(r1((r.food || []).reduce((a, f) => a + f.p, 0)), Math.min(1000, r1((r.protein || 0) + Number(v)))); }); done = sheet.querySelector('.party'); if (!done) protSheet(); },
    pfull: () => { const d = gdate(); setDay(d, r => r.protein = Math.max(r.protein || 0, L.proteinDay(st, d, today()).goal)); if (!sheet.querySelector('.party')) protSheet(); },
    ggsave: () => { const a = parse($('#g-s').value), b = parse($('#g-p').value); if (!(a >= 5 && a <= 12) || !(b >= .8 && b <= 3)) { $('#gg-err').textContent = 'Schlaf: 5 bis 12 Stunden. Protein: 0,8 bis 3 g pro kg.'; $('#gg-err').hidden = false; return; } st.settings.sleepGoal = a; st.settings.proteinPerKg = b; save(); closeSheet(); render(); toast('Ziele gespeichert'); },
    wday: v => wdaySheet(+v), swap: v => { closeSheet(); setDay(today(), r => { r.swap = v === '' ? null : +v; delete r.one; r.fin = false; delete r.emf; }, v === '' ? 'Zurück zum Plan' : 'Training für heute getauscht'); },
    swaprest: () => { closeSheet(); setDay(today(), r => { r.one = L.restDay(); r.swap = null; r.fin = false; delete r.emf; }, 'Heute ist Ruhetag'); },
    dedit: v => openDay(+v), dgoal: v => { dread(); de.goal = v || null; de.how = {}; drawDay(); }, dall: v => { dread(); de.how = Object.fromEntries(de.items.map(id => [id, v])); drawDay(); }, drest: () => { $('#d-name').value = ''; Object.assign(de, { name: '', items: [], opt: [], how: {}, goal: null, vb: false, sport: null, k: null }); const i = de.i, old = st.plan && JSON.stringify(st.plan[i]); A.dsave(); if (old) toast(L.DAYS[i] + ' ist jetzt Ruhetag', 'Rückgängig', () => { st.plan[i] = JSON.parse(old); commit('Alles wie vorher'); }); },
    dsport: v => { dread(); if (v) { if (de.sport !== v) de.k = null; de.vb = true; de.sport = v; } else { de.vb = false; if (!de.k) de.sport = null; } drawDay(); },
    dren: v => { dread(); de.ren = v; de.view = 'name'; drawDay(); },
    drensave: () => { const v = $('#r-name').value.trim(), e = dx(de.ren); if (!v) return drawDay('Gib der Übung einen Namen.'); if ([...st.exercises, ...Object.values(de.fresh)].some(x => x.id !== e.id && x.name.trim().toLowerCase() === v.toLowerCase())) return drawDay('Diesen Namen hat schon eine andere Übung.');
      const old = e.name; e.name = v; if (ex(e.id)) { if (!save()) { e.name = old; return; } render(); } de.view = 'main'; drawDay(); toast('Umbenannt'); },
    dnew: () => { A.new(); ed.day = true; if (de.sub) ed.muscles = [de.sub]; drawEditor(); },
    dtip: v => { dread(); const [sp, k] = v.split('|'); sv = { sp, k, from: '', week: false, day: true, on: new Set() }; sportSheet(); }, tipday: () => { addTip(); drawDay(); }, dgrp: v => { de.grp = v; de.sub = ''; drawDay(); }, dsub: v => { de.sub = v; drawDay(); },
    sports: v => { sv = { sp: mine().length === 1 ? mine()[0] : null, k: null, from: v || '', week: false, day: false, on: new Set() }; sportSheet(); }, spick: v => { sv = { ...sv, sp: v || null, k: null, week: false }; sportSheet(); }, sview: v => { sv.k = v; sv.week = false; sv.on = new Set(); sportSheet(); }, sback2: () => { sv.week = false; sportSheet(); }, tip: v => { sv.on.has(v) ? sv.on.delete(v) : sv.on.add(v); sportSheet(); }, tipall: () => { const l = SPORTS[sv.sp].t[sv.k].lib; sv.on = new Set(l.every(x => sv.on.has(x)) ? [] : l); sportSheet(); }, sweek: () => { sv.week = true; sportSheet(); },
    prog: (v, b) => { ui.prog = v; ui.metric = null; render(); if (b) $('#p-ex').scrollIntoView(); },
    dcopy: v => { const i = de.i, vb = de.vb, sp = de.sport, x = st.plan[+v]; openDay(+v); Object.assign(de, { i, vb: false, view: 'main' }); if (vb) { de.vb = true; de.sport = sp; if (x.sport !== sp) de.k = null; } drawDay(); },
    dview: v => { dread(); de.view = v; sheet.scrollTop = 0; drawDay(); },
    splan: v => { openDay(+v); addTip(); drawDay(); },
    // Kommt zum heutigen Training dazu, mit normalen Sätzen. Ein EMOM bleibt, wie es ist.
    stoday: () => { const t = today(), d = L.dayPlan(st, t), keep = d, bare = keep && !keep.items.length; de = { items: keep ? keep.items.slice() : [], opt: [], fresh: {}, name: bare ? '' : keep ? keep.name : '', vb: !!(keep && keep.vb), sport: keep ? keep.sport : null }; addTip(); adopt(de.items); const one = { ...L.restDay(), ...(keep || {}), name: de.name, sport: de.sport, vb: de.vb, items: de.items }; de = null; closeSheet(); ui.tab = 'heute'; ui.work = false; ui.form = null; setDay(t, r => { r.one = one; r.fin = false; delete r.emf; }, keep && keep.items.length ? 'Zum heutigen Training dazugegeben' : 'Training für heute gewählt'); },
    wsport: v => { closeSheet(); ui.tab = 'wissen'; render(true); const h = $('#w-' + v); if (h) h.scrollIntoView(); },
    dadd: v => { const n = de.items.indexOf(v); if (n < 0) de.items.push(v); else de.items.splice(n, 1); drawDay(); }, ddel: v => { dread(); de.items.splice(+v, 1); drawDay(); },
    dup: v => { dread(); const n = +v, x = de.items.splice(n, 1)[0]; de.items.splice(n - 1, 0, x); drawDay(); },
    dlib: v => { const id = draftId(v); if (de.fresh[id]) easy(de.fresh[id]); A.dadd(id); },
    dsave: () => { dread(); const d = de, rest = !d.items.length && !d.vb; if (rest && d.name) return drawDay('Wähl noch mindestens eine Übung aus.'); adopt(d.items); ensurePlan()[d.i] = rest ? L.restDay() : { name: d.items.length ? d.name : spName(d.sport), goal: d.items.length ? d.goal : null, items: d.items, vb: d.vb, sport: d.sport || null, opt: d.opt.filter(x => d.items.includes(x) && !L.isBlock(d.how[x])), flow: d.items.some(x => d.how[x] === 'flow') ? d.flow : null, emom: d.items.some(x => d.how[x] === 'emom') ? d.emom : null, how: Object.fromEntries(d.items.filter(x => d.how[x]).map(x => [x, d.how[x]])) }; ui.form = null; commit(L.DAYS[d.i] + ' gespeichert'); },
    log: logSet, editset: editSet, ssave: saveSet,
    sdel: () => { const i = st.sets.findIndex(s => s.id === es.id), s = st.sets.splice(i, 1)[0]; commit(); toast('Satz gelöscht', 'Rückgängig', () => { st.sets.push(s); commit(); }); },
    step: (v, b) => { const i = document.getElementById(v), c = parse(i.value), d = Number(b.dataset.d); i.value = nf(Math.max(0, Math.round(((isNaN(c) ? 0 : c) + d) * 100) / 100)).replace(/\./g, ''); markQuick(); },
    quick: v => { readForm(); const [w, r] = v.split('|').map(Number); ui.form.help = w < 0; ui.form.w = nf(Math.abs(w)).replace(/\./g, ''); ui.form.r = String(r); render(); },
    limit: limitSheet, limsave: limitSave,
    rir: (v, b) => { ui.form.rir = +v; pressed(b); }, q: (v, b) => { ui.form.q = +v; pressed(b); },
    help: v => { readForm(); ui.form.help = v === '1'; render(); },
    't+': () => { if (timer) { timer.end = Math.max(timer.end, Date.now()) + 30000; timer.rang = false; keepTimer(); melder.set(timer.end); tick(); } },
    tgo: () => { if (!resting()) return; timer.go = Date.now(); keepTimer(); melder.set(null); hideTimer(); toast('Pause: ' + mmss(Math.round((timer.go - timer.from) / 1000))); },
    tpause: () => { unlockAudio(); const e = exFor(ui.sel); if (timer && timer.go && Date.now() - timer.go < 15000) { timer.go = null; keepTimer(); tick(); wake(); } else startTimer(L.cfg(st, e).rest); },
    game: v => { const t = today(), k = v || 'volleyball', i = st.games.findIndex(g => g.date === t && L.gameSport(g) === k); closeSheet(); setDay(t, () => { if (i >= 0) st.games.splice(i, 1); else st.games.push({ id: L.uid(), date: t, sport: k }); }, spName(k) + (i >= 0 ? ' entfernt' : ' eingetragen')); },
    add: v => { const e = easy(fromLib(LIB.find(l => l.lib === v))); const old = st.exercises.find(x => x.lib === v && x.archived); if (old) { old.archived = false; save(); render(); toast(old.name + ' ist wieder da'); if (sheet.open) libSheet(); return; } st.exercises.push(e); save(); render(); if (sheet.open) { const p = sheet.scrollTop; libSheet(); sheet.scrollTop = p; } toast(e.name + ' hinzugefügt'); },
    new: () => editor({ id: L.uid(), name: '', goal: 'hyper', muscles: [], secondary: [], bwPct: 0, step: 2.5, baseline: [], baselineDate: null, repMin: null, repMax: null, sets: null, rest: null, std: null, lib: null, note: '', archived: false }),
    edit: v => editor(ex(v)),
    egoal: v => { readEditor(); if (ed.goal !== v) { const j = (ed.goal === 'jump') !== (v === 'jump'); ed.goal = v; ed.repMin = ed.repMax = ed.sets = ed.rest = null; if (!(ed.step > 0)) ed.step = 2.5; if (j) ed.std = null; if (v === 'jump') { ed.bwPct = 0; ed.baseline = []; } } drawEditor(); },
    badd: () => { readEditor(); ed.baseline.push({ weight: '', reps: '', rir: 0 }); drawEditor(); }, bdel: v => { readEditor(); ed.baseline.splice(+v, 1); drawEditor(); },
    esave: () => { ed.baseline = ed.baseline.filter((b, i) => ['weight', 'reps'].some(k => sheet.querySelector(`[data-b="${i}.${k}"]`).value.trim()) || (sheet.querySelector(`[data-b="${i}.weight"]`).closest('.three').remove(), false)); [...sheet.querySelectorAll('.three')].forEach((d, i) => d.querySelectorAll('[data-b]').forEach(x => x.dataset.b = i + '.' + x.dataset.b.split('.')[1]));
      const err = readEditor()[0]; if (err) { drawEditor(err); sheet.querySelector('.err').scrollIntoView({ block: 'center' }); return; }
      const old = ex(ed.id), o = { ...ed }; delete o.isNew; delete o.open; delete o.day;
      if (!old || JSON.stringify(old.baseline) !== JSON.stringify(o.baseline)) o.baselineDate = o.baseline.length ? today() : null;
      if (old) Object.assign(old, o); else st.exercises.push(o);
      if (ed.day) { if (!save()) return; render(); if (!de.items.includes(o.id)) de.items.push(o.id); de.view = 'main'; drawDay(); return toast(o.name + ' hinzugefügt'); }
      commit('Übung gespeichert'); },
    earch: () => { const e = ex(ed.id); e.archived = !e.archived; if (ui.sel === e.id) ui.sel = null; commit(e.archived ? 'Archiviert' : 'Wieder aktiv'); },
    edel: () => { const n = st.sets.filter(s => s.exId === ed.id).length; confirmSheet(ed.name + ' löschen?', n ? 'Dabei ' + (n === 1 ? 'geht auch 1 eingetragener Satz' : 'gehen auch ' + n + ' eingetragene Sätze') + ' verloren.' : 'Es sind noch keine Sätze eingetragen.', 'Löschen', 'edel2'); },
    edel2: () => { if (em && em.items.some(i => i.id === ed.id)) A.emstop(); const s = JSON.stringify(st); st.sets = st.sets.filter(x => x.exId !== ed.id); st.exercises = st.exercises.filter(x => x.id !== ed.id); ui.sel = null; commit(); toast('Übung gelöscht', 'Rückgängig', () => { st = JSON.parse(s); commit(); }); },
    range: v => { ui.range = +v; render(); }, metric: v => { ui.metric = v; render(); },
    psave: () => { const e = readProfile(); if (e) { $('#p-err').textContent = e; $('#p-err').hidden = false; return; } save(); ui.form = null; closeSheet(); render(); toast('Profil gespeichert'); }, psub: profView, pedit: profSheet,
    mel: () => melSheet(), melon: () => melDo(melder.enable, 'Eingeschaltet'), meloff: () => melDo(melder.disable, 'Ausgeschaltet'), meltest: () => melDo(melder.test, 'Sperr jetzt dein Handy, in 10 Sekunden kommt die Mitteilung'),
    osave: () => { const old = JSON.stringify(st), was = mine().join(), now = readSports(); L.setSports(st, now); st.settings.theme = $('#o-theme').value; st.settings.sound = $('#o-sound').checked; const gone = was !== mine().join() && JSON.stringify(JSON.parse(old).plan) !== JSON.stringify(st.plan); if (!save()) return; closeSheet(); theme(); ui.form = null; render();
      if (gone) toast('Gespeichert. Der Sport ist auch aus dem Plan raus.', 'Rückgängig', () => { st = JSON.parse(old); commit('Alles wie vorher'); theme(); }); else toast('Einstellungen gespeichert'); },
    start: () => { const q = document.querySelector('[name=spq]:checked'), e = readProfile() || (!q ? 'Sag noch, ob du neben dem Gym Sport machst.' : q.value === '1' && !readSports().length ? 'Wähl deine Sportart aus.' : ''); if (e) { $('#p-err').textContent = e; $('#p-err').hidden = false; return; } L.setSports(st, q.value === '1' ? readSports() : []); save(); render(true); },
    export: doExport, import: doImport, imp: applyImport, move: moveSheet,
    movecopy: () => { const no = () => toast('Kopieren ging nicht. Tipp die Adresse bitte ab.'); try { navigator.clipboard.writeText(NEW_URL).then(() => toast('Adresse kopiert'), no); } catch (e) { no(); } },
    undo: () => { try { st = L.clean(JSON.parse(localStorage.getItem(UNDO))).state; localStorage.removeItem(UNDO); } catch (e) { return toast('Rückgängig war nicht möglich'); } theme(); commit('Import rückgängig gemacht'); },
    wipe: () => confirmSheet('Alle Daten löschen?', 'Profil, Plan, Übungen und ' + st.sets.length + (st.sets.length === 1 ? ' Satz' : ' Sätze') + ' werden von diesem Gerät entfernt.' + (social && social.on() ? ' Du wirst abgemeldet. Dein Konto und eine Sicherung darin bleiben bestehen, das löschst du unter Freunde.' : '') + ' Das geht nicht rückgängig, außer du hast eine Sicherung.', 'Alles löschen', 'wipe2'),
    wipe2: () => { if (social) social.forget(); try { Object.keys(localStorage).filter(k => k.startsWith(KEY)).forEach(k => localStorage.removeItem(k)); } catch (e) {} st = L.blank(); em = null; ui.tab = 'heute'; ui.work = false; ui.sel = ui.form = null; stopTimer(); melder.disable(); closeSheet(); theme(); render(true); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b.dataset.v, b); });
  document.addEventListener('change', e => { const c = e.target.dataset && e.target.dataset.c; if (c === 'prog') A.prog(e.target.value); if (c === 'dsport') A.dsport(e.target.value); if (c === 'dhow') A.dhow(e.target.dataset.v, e.target.value); });
  document.addEventListener('focusin', e => { if (e.target.matches('.step input')) setTimeout(() => e.target.select(), 0); });

  /* ---------- Tastatur ----------
     Am iPhone legt sich die Tastatur über die Seite, ohne sie kleiner zu machen. Nur visualViewport kennt den sichtbaren Teil.
     Solange getippt wird, sitzt das Blatt über der Tastatur und die Seite rollt so, dass Feld und nächster Knopf sichtbar sind. */
  const vv = window.visualViewport;
  const typing = () => { const a = document.activeElement; return a && a.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=date]):not([type=file]):not([type=range])') ? a : null; };
  let kbT;
  function fitKb(move) {
    const on = !!typing() && vv.scale < 1.1 && innerHeight - vv.height > 120 * zoom;
    root.classList.toggle('kb', on);
    if (!on) return ['--vt', '--vb', '--kh'].forEach(k => root.style.removeProperty(k));
    Object.entries({ '--vt': vv.offsetTop, '--vb': vv.offsetTop + vv.height, '--kh': innerHeight - vv.height }).forEach(([k, v]) => root.style.setProperty(k, v / zoom + 'px'));
    if (move) showField();
  }
  function showField() {
    const a = typing(), inSheet = sheet.open && sheet.contains(a), box = inSheet ? sheet : $('#view'), tb = $('#timer');
    const top = (a.closest('.fields,.three,.f') || a).getBoundingClientRect().top, own = a.getBoundingClientRect().bottom;
    const min = inSheet ? sheet.getBoundingClientRect().top + 12 : (tb.hidden ? vv.offsetTop : tb.getBoundingClientRect().bottom) + 12, max = vv.offsetTop + vv.height - 12;
    const next = [...box.querySelectorAll('.btn')].find(b => b.offsetParent && a.compareDocumentPosition(b) & 4);
    const stuck = [...box.querySelectorAll('.btn,.btns')].find(c => c.offsetParent && getComputedStyle(c).position === 'sticky');
    let end = stuck ? own + stuck.offsetHeight + 16 : next ? next.getBoundingClientRect().bottom : own;
    if (end - top > max - min) end = own;
    const d = end > max ? end - max : top < min ? top - min : 0;
    if (d) (inSheet ? sheet : window).scrollBy(0, d);
  }
  if (vv) {
    const later = (ms, move) => { clearTimeout(kbT); kbT = setTimeout(() => fitKb(move), ms); };
    vv.addEventListener('resize', () => fitKb(true)); vv.addEventListener('scroll', () => fitKb(false));
    document.addEventListener('focusin', () => later(120, true)); document.addEventListener('focusout', () => later(120, true));
  }
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input') && !e.target.form) e.target.blur(); });

  const redraw = () => { readForm(); emRead(); render(); };
  koerper = Koerper.create({ $, esc, nf, head, row, menu, fold, openSheet, closeSheet, toast, rankImg, today, dlong, ex, save, state: () => st, render: () => render(), open: () => A.tab('koerper'), friends: () => social ? social.friends() : [], sharesMuscles: () => !!social && social.shares('muscles') });
  Object.assign(A, koerper.actions);
  rueck = Rueckblick.create({ $, esc, nf, head, openSheet, toast, today, setText, dayName, MUSCLES, RANKS, state: () => st });
  Object.assign(A, rueck.actions);
  dehnen = Dehnen.create({ esc, head, row, menu, fold, openSheet, closeSheet, toast, today, dlong, calendar, setDay, save, state: () => st, render: top => render(top), open: () => A.tab('dehnen'), home: () => A.tab('heute'), visible: () => ui.tab === 'dehnen', unlock: unlockAudio, tone, beep });
  Object.assign(A, dehnen.actions);
  if (TABS.freunde) { social = Social.create({ dayName, takePlan: (p, days) => {
    const old = JSON.stringify(st), n = L.takePlan(st, p, days, e => { const l = e.lib && LIB.find(x => x.lib === e.lib), b = l ? fromLib(l) : { id: L.uid(), step: 2.5, baseline: [], baselineDate: null, repMin: null, repMax: null, sets: null, rest: null, std: null, lib: null, note: '', archived: false }; if (l && l.goal !== e.goal) Object.assign(b, { repMin: null, repMax: null, sets: null }); return { ...b, name: e.name, goal: e.goal, muscles: e.muscles, secondary: e.secondary, bwPct: e.bwPct }; });
    ui.tab = 'plan'; ui.seg = 'woche'; ui.work = false; commit(); scrollTo(0, 0);
    toast('Plan übernommen' + (n ? ', ' + n + (n === 1 ? ' neue Übung' : ' neue Übungen') : ''), 'Rückgängig', () => { st = JSON.parse(old); commit('Alter Plan ist wieder da'); });
  }, $, esc, nf, head, openSheet, closeSheet, toast, rankImg, today, dlong, weekCard, menu, row, fold, photo: (d, on) => setDay(d, r => { if (on) r.foto = true; else delete r.foto; }), state: () => st, nav: drawNav, render: redraw, synced: () => { if (!cloud) return; if (!ready() || (ui.tab === 'heute' && !ui.work && !sheet.open)) redraw(); cloud.synced(); }, signedIn: () => !!cloud && cloud.signedIn(), leaving: () => cloud ? cloud.leaving() : null, backupState: () => cloud ? cloud.label() : '', visible: () => ui.tab === 'freunde' && !sheet.open }); Object.assign(A, social.actions);
    cloud = Sicherung.create({ $, esc, head, menu, row, openSheet, closeSheet, toast, state: () => st, api: social.api, on: social.on, me: social.me, setMe: social.setMe, confirm: confirmSheet, redraw: () => { if (!ui.work) redraw(); },
      // Durch dieselbe Prüfung wie eine Sicherung aus einer Datei
      restore: (raw, done) => { inc = L.clean(raw); inc.done = done; askImport('Die Sicherung'); } });
    Object.assign(A, cloud.actions); }
  if (social) Object.assign(A, Notizen.create({ $, esc, head, openSheet, closeSheet, toast, sheet, fold, today, dlong, LIB, MUSCLES, addDays: L.addDays, state: () => st, api: social.api, on: social.on, account: () => A.tab('freunde'), apply: plan => {
    const old = JSON.stringify(st), t = Date.now(); let n = 0, skip = 0;
    for (const g of plan) {
      let e = g.to.startsWith('e:') && ex(g.to.slice(2));
      if (!e) {
        const l = g.to.startsWith('l:') && LIB.find(x => x.lib === g.to.slice(2));
        e = (l && findLib(l.lib)) || (l ? fromLib(l) : { id: L.uid(), name: g.name, goal: 'hyper', muscles: [g.mus], secondary: [], bwPct: 0, step: 2.5, baseline: [], baselineDate: null, repMin: null, repMax: null, sets: null, rest: null, std: null, lib: null, note: '', archived: false });
        if (!ex(e.id)) st.exercises.push(e); e.archived = false;
      }
      skip += g.skip;
      // Zeitstempel nur für die Reihenfolge am selben Tag, immer vor eigenen Einträgen
      for (const s of g.list) for (const x of s.sets) st.sets.push({ id: L.uid() + n, exId: e.id, date: s.day, ts: new Date(s.day + 'T06:00:00').getTime() + n++, weight: x.w, reps: x.r, rir: null, q: null, height: null, bw: L.bwAt(st, s.day), warm: false, goal: e.goal, old: s.old });
    }
    if (!save()) { st = JSON.parse(old); return false; }
    ui.sel = ui.form = null; closeSheet(); render();
    toast(n + (n === 1 ? ' Satz' : ' Sätze') + ' übernommen' + (skip ? ', ' + skip + ' schon eingetragen' : ''), 'Rückgängig', () => { st = JSON.parse(old); commit('Notizen sind wieder weg'); });
    return true;
  } }).actions);
  food = Food.create({ ai: social && { api: social.api, on: social.on, account: () => A.tab('freunde') }, $, esc, nf, head, row, menu, fold, openSheet, closeSheet, toast, parse, r1, sheet, dayToggle, calendar, gdate, setDay, protSheet, basics: D.FOODS, uid: L.uid, save, state: () => st, energy: L.energy, KCAL: L.KCAL, days: () => st.plan ? st.plan.filter(d => d.items.length || d.vb).length : 0, profile: () => { render(); profView('goals'); }, goal: d => L.proteinDay(st, d, today()).goal, today, go: d => { ui.gd = L.diffDays(d, today()); protSheet(); }, sync: () => { L.sync(st, today()); save(); render(); }, L, kg: d => L.bwAt(st, d) });
  Object.assign(A, food.actions);
  /* Einmal beim Umstieg auf den Tagesbeginn um 6 Uhr */
  const NK = KEY + '.tag6'; let night = 0;
  try {
    if (!localStorage.getItem(NK)) { night = L.nightFix(st, new Date()); if (em && em.date > today()) { em.date = today(); emSave(); } if (!night || save()) localStorage.setItem(NK, '1'); }
  } catch (e) {}
  theme(); render();
  if (night) toast('Einträge nach Mitternacht zählen jetzt zum Tag davor');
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
