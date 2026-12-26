/* Gymmie – Rechenlogik ohne Oberfläche. Läuft im Browser (window.L) und in Node (Tests). */
(function (root) {
  'use strict';

  const GOALS = {
    strength: { name: 'Maximalkraft', short: 'Kraft', repMin: 3, repMax: 6, startReps: 4, rir: 2, sets: 3, rest: 240, order: 2,
      rule: 'Mind. 80 % vom 1RM, 2–3 Sätze, mind. 2× pro Woche' },
    hyper: { name: 'Muskelaufbau', short: 'Aufbau', repMin: 6, repMax: 12, startReps: 8, rir: 2, sets: 3, rest: 120, order: 3,
      rule: 'Mind. 10 Sätze pro Muskel und Woche, 1–3 Wiederholungen Reserve' },
    endurance: { name: 'Kraftausdauer', short: 'Ausdauer', repMin: 15, repMax: 25, startReps: 15, rir: 2, sets: 3, rest: 75, order: 4,
      rule: 'Ab 15 Wiederholungen pro Satz' },
    power: { name: 'Schnellkraft', short: 'Schnell', repMin: 3, repMax: 5, startReps: 3, rir: null, sets: 4, rest: 150, order: 1,
      rule: '30–70 % vom 1RM, so schnell wie möglich, höchstens 24 Wiederholungen' },
    jump: { name: 'Sprungkraft', short: 'Sprung', repMin: 4, repMax: 8, startReps: 5, rir: null, sets: 3, rest: 90, order: 0,
      rule: 'Ausgeruht und maximal springen, 2× pro Woche, wenige saubere Sprünge' }
  };
  // Grenzen, die der Nutzer im Editor nicht unter- bzw. überschreiten darf
  const REP_LIMITS = { strength: [1, 8], hyper: [5, 30], endurance: [15, 50], power: [1, 6], jump: [1, 15] };
  const MUSCLES = {
    chest: 'Brust', lats: 'Lat', upback: 'Oberer Rücken', lowback: 'Unterer Rücken', neck: 'Nacken', fdelt: 'Vordere Schulter', sdelt: 'Seitliche Schulter',
    rdelt: 'Hintere Schulter', cuff: 'Rotatorenmanschette', biceps: 'Bizeps', triceps: 'Trizeps', forearms: 'Unterarme', quads: 'Quadrizeps', hams: 'Beinbeuger',
    glutes: 'Gesäß', adds: 'Adduktoren', calves: 'Waden', core: 'Gerader Bauch', obliq: 'Seitlicher Bauch'
  };
  /* Sportarten. jump: das Spiel selbst zählt als Sprungbelastung. */
  const SPORTS = {
    volleyball: { name: 'Volleyball', did: 'gespielt', jump: true }, fussball: { name: 'Fußball', did: 'gespielt' }, basketball: { name: 'Basketball', did: 'gespielt', jump: true },
    laufen: { name: 'Laufen', did: 'gelaufen' }, kampf: { name: 'Kampfsport', did: 'trainiert' },
    tennis: { name: 'Tennis', did: 'gespielt' }, handball: { name: 'Handball', did: 'gespielt', jump: true }, schwimmen: { name: 'Schwimmen', did: 'geschwommen' },
    rad: { name: 'Radfahren', did: 'gefahren' }, klettern: { name: 'Klettern', did: 'geklettert' }, ski: { name: 'Skifahren', did: 'gefahren' }
  };
  const isSport = k => typeof k === 'string' && Object.hasOwn(SPORTS, k);
  const gameSport = g => isSport(g.sport) ? g.sport : 'volleyball';
  /* Übungen, die man ohne Zusatzgewicht beginnt und zuerst über Wiederholungen steigert */
  const BODY = new Set(['legraise', 'nordic', 'copen']), isBody = e => BODY.has(e.lib);
  /* Kleine oder nur stützende Muskeln: Für sie gilt das Ziel von 10 Sätzen pro Woche nicht. */
  const HELP = new Set(['adds', 'neck', 'lowback', 'cuff', 'obliq']);
  /* Zuordnung bis Version 18 (Haupt- und Hilfsmuskeln) und die genauere danach. Wer eine Übung selbst geändert hat, behält seine Fassung. */
  const REMAP = {
    squat: ['quads+glutes', 'core', ['quads', 'glutes'], ['adds', 'lowback']],
    rdl: ['hams+glutes', 'upback', ['hams', 'glutes'], ['lowback']],
    pushup: ['chest', 'triceps+fdelt+core', ['chest'], ['triceps', 'fdelt']],
    extrot: ['rdelt', '', ['cuff'], ['rdelt']],
    facepull: ['rdelt', 'upback', ['rdelt'], ['upback', 'cuff']],
    hangclean: ['glutes+hams', 'quads+upback', ['glutes', 'hams'], ['quads', 'upback', 'neck', 'lowback']],
    landmine: ['fdelt', 'chest+triceps+core', ['fdelt'], ['chest', 'triceps']],
    trapbar: ['glutes+quads', 'hams+upback', ['glutes', 'quads'], ['hams', 'lowback', 'upback']],
    copen: ['adds', 'core', ['adds'], ['obliq']],
    pallof: ['core', '', ['obliq'], ['core']],
    mbrot: ['core', 'glutes', ['obliq'], ['core', 'glutes']]
  };
  const WEEK_SETS = 10, WEEK_DAYS = 2;
  const isQuality = g => g === 'power' || g === 'jump';

  /* ---------- Datum (lokal, als JJJJ-MM-TT) ---------- */
  const pad = n => String(n).padStart(2, '0');
  const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  /* Der Tag beginnt in Gymmie um 6 Uhr. Was davor passiert, gehört noch zum Vortag, auch ein Training über Mitternacht. */
  const DAY_START = 6, isNight = d => d.getHours() < DAY_START;
  const dayOf = d => dstr(isNight(d) ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 12) : d);
  const pdate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = pdate(s); d.setDate(d.getDate() + n); return dstr(d); };
  const diffDays = (a, b) => Math.round((pdate(b) - pdate(a)) / 864e5);
  const weekStart = s => addDays(s, -((pdate(s).getDay() + 6) % 7));
  const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dstr(pdate(s)) === s;

  /* ---------- 1RM ----------
     Bis 10 Wiederholungen Brzycki, darüber Epley. Beide ergeben bei genau 10 denselben Wert. */
  const factor = n => n <= 1 ? 1 : n <= 10 ? 36 / (37 - n) : 1 + n / 30;
  const maxReps = (e1, load) => {
    if (load <= 0) return 99;
    const r = e1 / load;
    if (r <= 1) return r >= 0.999 ? 1 : 0;
    return r <= 4 / 3 ? 37 - 36 / r : Math.min(99, 30 * (r - 1));
  };

  const bwAt = (st, date) => {
    const w = [...st.profile.weights].sort((a, b) => a.date < b.date ? -1 : 1);
    if (!w.length) return 0;
    let v = w[0].kg;
    for (const x of w) if (x.date <= date) v = x.kg;
    return v;
  };
  const share = ex => (ex.bwPct || 0) / 100;
  const setLoad = (ex, s) => (s.weight || 0) + (s.bw || 0) * share(ex);
  // Aus Notizen übernommene Sätze (old) haben keine Reserve: vorsichtig wie bis zum Limit gerechnet.
  const setE1 = (ex, s) => (s.rir == null && !s.old) || !(s.reps > 0) ? null : setLoad(ex, s) * factor(s.reps + s.rir);

  const setsOf = (st, exId) => st.sets.filter(s => s.exId === exId && !s.warm);
  const sessionsOf = (st, exId, before) => {
    const by = {};
    for (const s of setsOf(st, exId)) if (!before || s.date < before) (by[s.date] = by[s.date] || []).push(s);
    return Object.keys(by).sort().map(date => ({ date, sets: by[date].sort((a, b) => a.ts - b.ts) }));
  };

  const bestE1 = (ex, sets) => {
    const c = sets.filter(s => setE1(ex, s) > 0);
    const n = s => s.reps + s.rir;
    const good = c.filter(s => n(s) <= 12 && s.rir <= 4);
    const ok = good.length ? good : c.filter(s => n(s) <= 12);
    const use = ok.length ? ok : c;
    return use.length ? { e1: Math.max(...use.map(s => setE1(ex, s))), rough: !ok.length } : null;
  };

  /* Aktuelle Leistung: Mittel der besten Sätze der letzten zwei Einheiten; sonst Startwerte. */
  const estimate = (st, ex, today, before) => {
    let ses = sessionsOf(st, ex.id, before).map(s => ({ date: s.date, b: bestE1(ex, s.sets) })).filter(s => s.b);
    // Sätze mit vielen Wiederholungen sind ungenau: nur nutzen, wenn es in 6 Wochen nichts Besseres gibt
    const fine = ses.filter(s => !s.b.rough && diffDays(s.date, today) <= 42);
    if (fine.length) ses = fine;
    const last = ses[ses.length - 1];
    const base = (ex.baseline || []).filter(b => b.reps > 0);
    const baseNewer = base.length && (!last || (ex.baselineDate && ex.baselineDate > last.date));
    if (baseNewer) {
      const bw = bwAt(st, ex.baselineDate || today);
      const e1 = Math.max(...base.map(b => setE1(ex, { weight: b.weight, bw, reps: b.repsMax ? (b.reps + b.repsMax) / 2 : b.reps, rir: b.rir || 0 })));
      return e1 > 0 ? { e1, source: 'start', date: ex.baselineDate || null, rough: false } : null;
    }
    if (!last) return null;
    const prev = ses[ses.length - 2];
    const useP = prev && diffDays(prev.date, last.date) <= 42;
    return { e1: useP ? (last.b.e1 + prev.b.e1) / 2 : last.b.e1, source: 'sets', date: last.date, rough: last.b.rough };
  };

  /* Übung mit dem Ziel des Tages. Eigene Feineinstellungen gelten nur für das eigene Ziel der Übung. */
  const eff = (ex, goal) => !goal || goal === ex.goal || ex.goal === 'jump' || goal === 'jump' ? ex : { ...ex, goal, repMin: null, repMax: null, sets: null, rest: null };
  /* Trainingsart je Übung an einem Tag. d.how: { Übungs-ID: 'emom', 'flow' (Komplex) oder Ziel }, ohne Eintrag gilt das Ziel des Tages, sonst das der Übung.
     Pläne bis Version 38 kennen kein how: Steht dort emom, macht der ganze Tag EMOM. Sprünge bleiben Sprünge, außer im EMOM. */
  const isBlock = h => h === 'emom' || h === 'flow'; // Übungen, die zusammen gemacht werden: EMOM oder Komplex
  const howOf = (d, ex) => { const x = d.how ? d.how[ex.id] : d.emom ? 'emom' : null, h = isBlock(x) && !d[x] ? null : x; return isBlock(h) ? h : ex.goal === 'jump' ? 'jump' : h || d.goal || ex.goal; };
  const goalOf = (ex, s) => s.emom ? 'emom' : s.flow ? 'flow' : s.goal || ex.goal;

  const cfg = (st, ex) => {
    const g = GOALS[ex.goal];
    let repMin = ex.repMin || g.repMin, repMax = ex.repMax || g.repMax;
    if (repMax < repMin) repMax = repMin;
    let sets = ex.sets || g.sets, auto = !ex.sets;
    if (ex.goal === 'hyper' && !ex.sets) {
      const m = ex.muscles[0];
      const n = st.exercises.filter(e => !e.archived && !isQuality(e.goal) && e.muscles[0] === m).length || 1;
      sets = Math.max(3, Math.min(5, Math.ceil(WEEK_SETS / (WEEK_DAYS * n))));
      // Mit Wochenplan: was auf 10 Sätze fehlt, auf die geplanten Einheiten verteilen (3 oder 4 Sätze je Übung)
      let own = 0, other = 0;
      (st.plan || []).forEach(d => d.items.forEach(id => {
        const e = st.exercises.find(x => x.id === id && !x.archived); if (!e || (d.opt || []).includes(id)) return;
        const h = howOf(d, e); if (isBlock(h)) return;
        const g = eff(e, h), fix = e.sets || (g.goal === 'hyper' ? 0 : 3); if (isQuality(g.goal) || g.goal === 'endurance') return;
        if (g.muscles.includes(m)) { if (fix) other += fix; else own++; } else if ((g.secondary || []).includes(m)) other += (fix || 3) / 2;
      }));
      if (own) sets = Math.max(3, Math.min(4, Math.ceil((WEEK_SETS - other) / own)));
    }
    if (ex.goal === 'power') sets = Math.max(1, Math.min(sets, Math.floor(24 / repMax)));
    const startReps = Math.max(repMin, Math.min(repMax, ex.repMin || ex.repMax ? Math.round(repMin + (repMax - repMin) / 3) : g.startReps));
    return { ...g, repMin, repMax, sets, auto, startReps, rest: ex.rest || g.rest, step: ex.step || 2.5 };
  };

  const jumpCap = st => { const a = st.profile.trainingAge; return a == null || a < 1 ? 60 : a < 2 ? 80 : 100; };
  const jumpIds = st => new Set(st.exercises.filter(e => e.goal === 'jump').map(e => e.id));
  const contactsOn = (st, date) => { const j = jumpIds(st); return st.sets.filter(s => s.date === date && !s.warm && j.has(s.exId)).reduce((a, s) => a + s.reps, 0); };

  const EPS = 1e-6;
  const rnd = (v, step, mode) => {
    const q = v / step;
    const r = mode === 'up' ? Math.ceil(q - EPS) : mode === 'down' ? Math.floor(q + EPS) : Math.round(q);
    return Math.round(r * step * 1000) / 1000;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const nf = v => (Math.round(v * 100) / 100).toLocaleString('de-DE');
  const kgx = (ex, v) => share(ex) ? (v > 0 ? '+' + nf(v) + ' kg' : v < 0 ? '−' + nf(-v) + ' kg Hilfe' : 'nur Körpergewicht') : !v && BODY.has(ex.lib) ? 'ohne Zusatzgewicht' : nf(v) + ' kg';

  /* Gewicht aus dem geschätzten 1RM ableiten */
  const fromE1 = (ex, c, e1, bw) => {
    const own = bw * share(ex), min = share(ex) ? -Math.max(0, own - 1) : 0;
    let ext;
    if (ex.goal === 'power') {
      ext = rnd(e1 * 0.55 - own, c.step, 'near');
      if (ext + own > 0.7 * e1 + EPS) ext = rnd(0.7 * e1 - own, c.step, 'down');
    } else {
      ext = rnd(e1 / factor(c.startReps + c.rir) - own, c.step, 'down');
      if (ex.goal === 'strength') ext = Math.max(ext, rnd(0.8 * e1 - own, c.step, 'up'));
    }
    ext = Math.max(min, ext);
    return { ext, reps: ex.goal === 'power' ? c.startReps : clamp(Math.floor(maxReps(e1, ext + own) - c.rir + 0.3), c.repMin, c.repMax) };
  };

  const mainWeight = sets => {
    const n = {}; sets.forEach(s => n[s.weight] = (n[s.weight] || 0) + 1);
    return Number(Object.keys(n).sort((a, b) => n[b] - n[a] || b - a)[0]);
  };

  /* ---------- Was ist als Nächstes dran? ---------- */
  const plan = (st, ex, today) => {
    const c = cfg(st, ex), bw = bwAt(st, today), own = bw * share(ex);
    const todays = setsOf(st, ex.id).filter(s => s.date === today && goalOf(ex, s) === ex.goal).sort((a, b) => a.ts - b.ts);
    const all = sessionsOf(st, ex.id, today);
    // Steigerung nur mit Einheiten vergleichen, die dasselbe Ziel hatten
    const hist = all.map(h => ({ date: h.date, sets: h.sets.filter(s => goalOf(ex, s) === ex.goal) })).filter(h => h.sets.length);
    const lastAny = all.length ? all[all.length - 1].date : null;
    const out = { goal: ex.goal, quality: isQuality(ex.goal), sets: c.sets, doneSets: todays.length, rest: c.rest, rir: c.rir, repMin: c.repMin, repMax: c.repMax, why: [] };
    const est = estimate(st, ex, today, todays.length ? today : undefined) || estimate(st, ex, today);
    out.e1 = est ? est.e1 : null; out.est = est;

    if (ex.goal === 'jump') jumpPlan(st, ex, today, c, todays, hist, out);
    else if (ex.goal === 'power') powerPlan(ex, c, own, todays, hist, est, out);
    else loadPlan(st, ex, today, c, own, todays, hist, est, out, lastAny);

    out.done = todays.length >= out.sets;
    if (!out.needStart) {
      out.load = out.ext + own;
      out.pct = out.e1 && ex.goal !== 'jump' ? out.load / out.e1 : null;
      if (share(ex) && out.ext < 0) out.why.push('Dein Körpergewicht allein ist dafür zu schwer. Nimm ein Band oder eine Maschine, die dich um etwa ' + nf(-out.ext) + ' kg entlastet.');
    }
    return out;
  };

  /* „Letztes Mal“ für Satz n (ab 0): der gleiche Satz aus der letzten Einheit mit demselben Ziel, dazu der Verlauf als Notiz.
     groups: je Gewicht ein Eintrag { w, r, d }, d sind die Schritte danach (+1, 0, −1). Ist heute schon ein anderes Gewicht dran, zählt der letzte Satz von heute.
     next: neues Gewicht, sobald die Obergrenze erreicht ist. */
  const recall = (st, ex, today, n, p) => {
    const c = cfg(st, ex), ses = sessionsOf(st, ex.id, today).map(h => h.sets.filter(s => goalOf(ex, s) === ex.goal)).filter(l => l.length); if (!ses.length) return null;
    const old = ses[ses.length - 1], last = old[Math.min(n, old.length - 1)], mine = setsOf(st, ex.id).filter(s => s.date === today && goalOf(ex, s) === ex.goal).sort((a, b) => a.ts - b.ts), now = mine[mine.length - 1];
    const groups = [];
    for (const l of ses) { const s = l[n]; if (!s) continue; const g = groups[groups.length - 1]; if (g && g.w === s.weight) { g.d.push(s.reps - g.end); g.end = s.reps; } else groups.push({ w: s.weight, r: s.reps, end: s.reps, d: [] }); }
    const own = now && now.weight !== last.weight ? now : null, ref = own || last, out = { ref, n: own ? mine.length : Math.min(n, old.length - 1) + 1, now: !!own, groups, max: c.repMax, next: null };
    if (!own && ex.goal !== 'jump' && (ref.reps >= c.repMax || (p && p.kind === 'up'))) {
      const up = p && p.kind === 'up', bw = bwAt(st, today), w = up ? p.ext : rnd(ref.weight + c.step, .01, 'near'), load = setLoad(ex, { weight: w, bw });
      out.next = { w, r: up ? p.reps : p && p.e1 && c.rir != null && load > 0 ? clamp(Math.floor(maxReps(p.e1, load) + .3) - c.rir, c.repMin, c.repMax) : c.repMin };
    }
    return out;
  };

  function loadPlan(st, ex, today, c, own, todays, hist, est, out, lastAny) {
    const min = share(ex) ? -Math.max(0, own - 1) : 0;
    const strength = ex.goal === 'strength';
    const floor = est && strength ? Math.max(min, rnd(0.8 * est.e1 - own, c.step, 'up')) : -Infinity;
    const maxR = (ext) => maxReps(est.e1, ext + own);
    if (!est && BODY.has(ex.lib)) { bodyPlan(c, todays, hist, out); return; }
    if (!est) { out.needStart = true; out.ext = 0; out.reps = c.startReps; out.why.push('Noch keine Werte. Nimm ein Gewicht, das du etwa ' + (c.startReps + c.rir) + '-mal schaffst, mach ' + c.startReps + ' Wiederholungen und trag den Satz ein. Danach rechnet Gymmie weiter.'); return; }

    if (todays.length) {
      const l = todays[todays.length - 1];
      let ext = l.weight, reps = clamp(l.reps - (l.rir <= 0 ? 1 : 0), c.repMin, c.repMax);
      if (l.reps < c.repMin) {
        const lower = Math.max(min, l.weight - Math.max(c.step, rnd(setLoad(ex, l) * 0.05, c.step, 'near')));
        ext = strength ? Math.max(lower, Math.min(floor, l.weight)) : lower; reps = c.repMin;
        out.why.push(ext < l.weight ? 'Der letzte Satz lag unter ' + c.repMin + ' Wiederholungen, deshalb etwas leichter.' : 'Der letzte Satz lag unter ' + c.repMin + ' Wiederholungen. Leichter wäre unter 80 % vom 1RM, also Gewicht halten und länger pausieren.');
      } else if (l.rir >= 5) {
        ext = l.weight + c.step; reps = clamp(l.reps, c.repMin, c.repMax);
        out.why.push('Der letzte Satz war zu leicht (5 oder mehr in Reserve), deshalb eine Stufe schwerer.');
      } else out.why.push(l.rir <= 0 ? 'Der letzte Satz ging bis ans Limit. Gleiches Gewicht, eine Wiederholung weniger, dafür sauber.' : 'Gleiches Gewicht wie im letzten Satz.');
      out.ext = ext; out.reps = reps; out.kind = 'next'; return;
    }

    const last = hist[hist.length - 1];
    if (!last || (est.source === 'start')) {
      const p = fromE1(ex, c, est.e1, st ? own / (share(ex) || 1) : 0);
      out.ext = p.ext; out.reps = p.reps; out.kind = 'start';
      out.why.push((est.source === 'start' ? 'Aus deinen Startwerten' : 'Aus deinen letzten Sätzen') + ' geschätzt: 1RM etwa ' + nf(Math.round(est.e1)) + ' kg' + (share(ex) ? ' Gesamtlast' : '') + '.');
      return;
    }
    const gap = diffDays(lastAny, today);
    if (gap > 21) {
      const p = fromE1(ex, c, est.e1 * 0.9, own / (share(ex) || 1));
      out.ext = p.ext; out.reps = p.reps; out.kind = 'return';
      out.why.push(gap + ' Tage Pause: zum Wiedereinstieg mit etwa 10 % weniger rechnen. Das ist eine Faustregel.');
      return;
    }
    const W = mainWeight(last.sets), A = last.sets.filter(s => s.weight === W);
    const minR = Math.min(...A.map(s => s.reps)), rirs = A.map(s => s.rir == null ? 2 : s.rir);
    const list = A.map(s => s.reps).join(', ');
    const tooHeavy = A[0].reps < c.repMin;
    const offGoal = (strength && W < floor) || minR > c.repMax + 3 || (ex.goal !== 'strength' && A[0].reps < c.repMin - 2);
    const okSession = S => { const w = mainWeight(S.sets), a = S.sets.filter(s => s.weight === w); return a.length >= Math.min(2, c.sets) && a.every(s => s.reps >= c.repMax && (s.rir == null || s.rir >= 1)) ? w : null; };
    const needTwo = (st.profile.trainingAge || 0) >= 2;
    const prev = hist[hist.length - 2];
    const success = okSession(last) != null && (!needTwo || (prev && okSession(prev) != null && okSession(prev) >= W));

    if (offGoal) {
      const p = fromE1(ex, c, est.e1, own / (share(ex) || 1));
      out.ext = p.ext; out.reps = p.reps; out.kind = 'recalc';
      out.why.push('Zuletzt ' + kgx(ex, W) + ' × ' + list + '. Das passt nicht zum Ziel ' + c.name + ', deshalb neu aus deinem 1RM berechnet.');
    } else if (tooHeavy) {
      const p = fromE1(ex, c, est.e1, own / (share(ex) || 1));
      out.ext = Math.max(floor, Math.max(min, Math.min(W - c.step, p.ext)));
      out.reps = clamp(Math.floor(maxR(out.ext) - c.rir + 0.3), c.repMin, c.repMax); out.kind = 'down';
      out.why.push('Zuletzt ' + kgx(ex, W) + ' × ' + list + ': zu schwer für mind. ' + c.repMin + ' Wiederholungen.' + (out.ext < W ? ' Deshalb leichter.' : ' Leichter wäre unter 80 % vom 1RM.'));
    } else if (success || rirs.every(r => r >= 4)) {
      const nw = Math.max(W + c.step, floor), can = Math.floor(maxR(nw) + 0.3);
      if (can - 1 < c.repMin && success) {
        out.ext = W; out.reps = minR + 1; out.kind = 'hold';
        out.why.push('Alle Sätze geschafft, aber ' + nf(c.step) + ' kg mehr wären noch ein zu großer Sprung. Erst mehr Wiederholungen sammeln oder kleinere Scheiben nehmen.');
      } else {
        out.ext = nw; out.reps = clamp(can - c.rir, c.repMin, c.repMax); out.kind = 'up';
        out.why.push('Zuletzt ' + kgx(ex, W) + ' × ' + list + (success ? ' mit Reserve' : ' mit viel Reserve') + '. Zeit für mehr Gewicht.');
      }
    } else {
      out.ext = W; out.kind = 'hold';
      out.reps = rirs.every(r => r <= 0) ? clamp(minR, c.repMin, c.repMax) : clamp(minR + 1, c.repMin, c.repMax);
      out.why.push('Zuletzt ' + kgx(ex, W) + ' × ' + list + '. ' + (rirs.every(r => r <= 0) ? 'Alles bis ans Limit: gleiches Gewicht, diesmal 1–2 in Reserve lassen.' : 'Gleiches Gewicht, in allen Sätzen ' + out.reps + ' anpeilen. Ab ' + c.repMax + ' in allen Sätzen mit Reserve wird gesteigert.'));
      if (needTwo && okSession(last) != null) out.why.push('Bestätige das noch einmal, dann wird gesteigert.');
    }
  }

  /* Ohne Zusatzgewicht gibt es kein 1RM: erst Wiederholungen sammeln, dann die kleinste Stufe Gewicht. */
  function bodyPlan(c, todays, hist, out) {
    out.ext = 0; out.reps = c.startReps; out.kind = 'body';
    const l = todays[todays.length - 1], last = hist[hist.length - 1];
    if (l) { out.reps = clamp(l.reps, c.repMin, c.repMax); out.why.push('Gleich viele wie im letzten Satz, solange sie sauber bleiben.'); return; }
    if (!last) { out.why.push('Ohne Zusatzgewicht beginnen. Schaffst du weniger, trag ein, was sauber ging.'); return; }
    const r = Math.min(...last.sets.map(s => s.reps));
    if (r >= c.repMax && last.sets.length >= Math.min(2, c.sets)) { out.ext = c.step; out.reps = c.repMin; out.why.push('Letztes Mal alle Sätze mit ' + c.repMax + ' geschafft: ' + nf(c.step) + ' kg dazu oder eine schwerere Variante.'); }
    else { out.reps = clamp(r + 1, c.repMin, c.repMax); out.why.push('Letztes Mal ' + last.sets.map(s => s.reps).join(', ') + '. Diesmal in allen Sätzen ' + out.reps + ' anpeilen.'); }
  }

  function powerPlan(ex, c, own, todays, hist, est, out) {
    if (!est && !todays.length && !hist.length) { out.needStart = true; out.ext = 0; out.reps = c.startReps; out.why.push('Nimm ein leichtes Gewicht, das du sauber und schnell bewegst, und trag den Satz ein. Erst wenn alles schnell und sauber ist, wird es schwerer.'); return; }
    out.reps = c.startReps; out.kind = 'power';
    const cap = est ? rnd(0.7 * est.e1 - own, c.step, 'down') : Infinity;
    const lo = share(ex) ? -Math.max(0, own - 1) : 0;
    const l = todays[todays.length - 1];
    if (l) {
      out.reps = clamp(l.reps, 1, c.repMax); out.ext = l.weight;
      if (l.q === 0) { out.sets = todays.length; out.why.push('Du wirst langsamer. Bei Schnellkraft ist hier Schluss für heute.'); }
      else out.why.push('Gleiches Gewicht, jede Wiederholung so schnell wie möglich.');
      return;
    }
    const base = est ? fromE1(ex, c, est.e1, own / (share(ex) || 1)).ext : 0;
    const last = hist[hist.length - 1];
    if (!last || (est && est.source === 'start' && est.date && est.date > last.date)) { out.ext = base; out.why.push('Start bei etwa 55 % vom 1RM, so schnell wie möglich.'); return; }
    const W = mainWeight(last.sets);
    if (last.sets.every(s => s.q === 2)) { out.ext = W + c.step; out.why.push('Letztes Mal alles schnell: eine Stufe mehr.'); }
    else if (last.sets.some(s => s.q === 0)) { out.ext = share(ex) ? W - c.step : Math.max(0, W - c.step); out.why.push('Letztes Mal wurde es langsam: eine Stufe weniger.'); }
    else { out.ext = W; out.why.push('Gewicht halten, bis alle Sätze schnell sind.'); }
    if (out.ext > cap) { out.ext = cap; out.why.push('Mehr als 70 % vom 1RM ist für Schnellkraft nicht vorgesehen. Wirst du stärker, aktualisiere den Startwert.'); }
    out.ext = Math.max(lo, out.ext);
  }

  function jumpPlan(st, ex, today, c, todays, hist, out) {
    out.kind = 'jump'; out.ext = 0; out.reps = c.startReps; out.cap = jumpCap(st); out.contacts = contactsOn(st, today);
    const last = hist[hist.length - 1];
    if (last) {
      const r = Math.max(...last.sets.map(s => s.reps));
      if (last.sets.every(s => s.q === 2) && last.sets.length >= Math.min(2, c.sets)) {
        out.reps = clamp(r + 1, c.repMin, c.repMax);
        out.why.push(r >= c.repMax ? 'Alles sauber und am oberen Ende. Nimm eine schwierigere Variante statt noch mehr Sprünge.' : 'Letztes Mal alles explosiv: ein Sprung mehr pro Satz.');
      } else if (last.sets.some(s => s.q === 0)) { out.reps = clamp(r - 1, c.repMin, c.repMax); out.why.push('Letztes Mal warst du müde: weniger Sprünge, dafür maximal.'); }
      else { out.reps = clamp(r, c.repMin, c.repMax); out.why.push('Gleiche Menge, jeder Sprung maximal hoch.'); }
      if (diffDays(last.date, today) > 21) { out.reps = c.repMin; out.why = ['Längere Pause: mit wenigen Sprüngen wieder einsteigen.']; }
    } else out.why.push('Voll ausgeruht springen, leise und weich landen.');
    const room = Math.max(0, out.cap - out.contacts);
    const fit = todays.length + Math.floor(room / out.reps);
    if (fit < out.sets) { out.sets = fit; out.why.push('Heute höchstens ' + out.cap + ' Sprünge insgesamt (Faustregel für dein Trainingsalter).'); }
    const l = todays[todays.length - 1];
    if (l) {
      const best = Math.max(0, ...todays.map(s => s.height || 0));
      if (l.q === 0 || (l.height && l.height < best * 0.9)) { out.sets = todays.length; out.why = ['Du springst nicht mehr voll. Hier aufhören bringt mehr als weitermachen.']; }
    }
  }

  /* ---------- Woche und Reihenfolge ---------- */
  const countsAsHard = s => !s.warm && s.rir != null && s.rir <= 3;
  const weekMuscles = (st, today) => {
    const a = weekStart(today), b = addDays(a, 6), out = {};
    for (const m in MUSCLES) out[m] = { sets: 0, direct: 0, from: {} };
    const ex = Object.fromEntries(st.exercises.map(e => [e.id, e]));
    for (const s of st.sets) {
      const e = ex[s.exId];
      if (!e || s.date < a || s.date > b || !countsAsHard(s)) continue;
      const add = (m, x) => { if (!out[m]) return; const f = out[m].from[e.id] || (out[m].from[e.id] = { n: 0, x }); f.n++; out[m].sets += x; if (x === 1) out[m].direct++; };
      e.muscles.forEach(m => add(m, 1)); (e.secondary || []).forEach(m => add(m, 0.5));
    }
    return out;
  };
  /* Arbeitssätze dieser Woche pro Übung, meiste zuerst. Aufwärmsätze zählen nicht. */
  const weekSets = (st, today) => {
    const a = weekStart(today), b = addDays(a, 6), n = {};
    for (const s of st.sets) if (!s.warm && s.old !== 2 && s.date >= a && s.date <= b) n[s.exId] = (n[s.exId] || 0) + 1;
    return st.exercises.filter(e => n[e.id]).map(ex => ({ ex, n: n[ex.id] })).sort((x, y) => y.n - x.n);
  };
  const weekDays = (st, ex, today) => { const a = weekStart(today), b = addDays(a, 6); return new Set(setsOf(st, ex.id).filter(s => goalOf(ex, s) === ex.goal && s.date >= a && s.date <= b).map(s => s.date)).size; };

  const status = (st, ex, today) => {
    const p = plan(st, ex, today), days = weekDays(st, ex, today);
    if (p.doneSets) return { state: p.done ? 'today' : 'active', days, text: p.done ? 'Heute erledigt' : 'Satz ' + (p.doneSets + 1) + ' von ' + p.sets, plan: p };
    // Erholung: gleiche Hauptmuskeln (bzw. Sprünge) gestern belastet?
    const by = Object.fromEntries(st.exercises.map(e => [e.id, e]));
    const yest = addDays(today, -1);
    let hit = null;
    if (ex.goal === 'jump') {
      const jumpy = d => (st.games || []).find(g => g.date === d && SPORTS[gameSport(g)].jump), a = jumpy(today), b = jumpy(yest);
      if (a) hit = 'Heute ' + SPORTS[gameSport(a)].name + ': das sind genug Sprünge';
      else if (b) hit = 'Gestern ' + SPORTS[gameSport(b)].name + ': Beine erholen lassen';
      else if (contactsOn(st, yest)) hit = 'Gestern gesprungen: morgen wieder';
      else if (p.sets <= 0) hit = 'Sprungmenge für heute erreicht';
    } else {
      const s = st.sets.find(s => s.date === yest && !s.warm && s.old !== 2 && by[s.exId] && by[s.exId].goal !== 'jump' && by[s.exId].muscles.some(m => ex.muscles.includes(m)));
      if (s) hit = s.exId === ex.id ? 'Gestern trainiert: morgen wieder' : MUSCLES[by[s.exId].muscles.find(m => ex.muscles.includes(m))] + ' gestern trainiert';
    }
    let met, text;
    if (ex.goal === 'hyper' && !HELP.has(ex.muscles[0])) {
      const m = ex.muscles[0], n = weekMuscles(st, today)[m].sets;
      met = n >= WEEK_SETS; text = MUSCLES[m] + ': ' + nf(n) + ' von ' + WEEK_SETS + ' Sätzen diese Woche';
    } else { met = days >= WEEK_DAYS; text = days + ' von ' + WEEK_DAYS + ' Einheiten diese Woche'; }
    if (met) return { state: 'week', days, text: 'Wochenziel erreicht', plan: p };
    if (hit) return { state: 'recover', days, text: hit, plan: p };
    return { state: 'due', days, text, plan: p };
  };

  const queue = (st, today) => {
    const rank = { active: 0, due: 1, recover: 2, week: 3, today: 4 };
    const lastDate = id => { const s = sessionsOf(st, id); return s.length ? s[s.length - 1].date : '0000-00-00'; };
    return st.exercises.filter(e => !e.archived).map((ex, i) => ({ ex, i, ...status(st, ex, today), last: lastDate(ex.id) }))
      .sort((a, b) => rank[a.state] - rank[b.state] || GOALS[a.ex.goal].order - GOALS[b.ex.goal].order || (a.last < b.last ? -1 : a.last > b.last ? 1 : 0) || a.i - b.i);
  };

  /* ---------- Fortschritt ---------- */
  const series = (st, ex, metric) => sessionsOf(st, ex.id).map(s => {
    let v = null;
    if (metric === 'e1') { const b = bestE1(ex, s.sets); v = b && b.e1; }
    else if (metric === 'weight') v = Math.max(...s.sets.map(x => x.weight));
    else if (metric === 'reps') v = Math.max(...s.sets.map(x => x.reps));
    else if (metric === 'height') { const h = s.sets.map(x => x.height).filter(Boolean); v = h.length ? Math.max(...h) : null; }
    else if (metric === 'sum') v = s.sets.reduce((a, x) => a + x.reps, 0);
    return { date: s.date, v, ...(s.sets.every(x => x.old) ? { old: s.sets[0].old } : {}) };
  }).filter(p => p.v != null);

  const stalled = (st, ex) => {
    if (isQuality(ex.goal)) return false;
    const s = series(st, ex, 'e1');
    if (s.length < 6) return false;
    return Math.max(...s.slice(-4).map(p => p.v)) <= Math.max(...s.slice(0, -4).map(p => p.v)) * 1.002;
  };

  /* ---------- Wochenplan und Tagesziele ----------
     st.plan: null oder 7 Tage (Montag zuerst): { name, goal, items: [Übungs-IDs], vb, emom: Runden oder null, flow: Sätze im Komplex oder null, how: Trainingsart je Übung }.
     st.days[Datum]: { sleep, protein, fin, emf (EMOM geschafft), swap, ok: [Training, Schlaf, Protein] }. „ok“ hält fest, was an dem Tag galt,
     damit spätere Änderungen an Plan oder Zielwerten alte Tage nicht umschreiben. */
  const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const wd = date => (pdate(date).getDay() + 6) % 7;
  const restDay = () => ({ name: '', goal: null, items: [], vb: false, sport: null, opt: [], emom: null, flow: null, how: {} });
  /* Sportarten, die im Plan, bei heute gewählten Trainings oder im alten Volleyball-Haken vorkommen */
  /* Sportarten, die im Stand vorkommen, und die Auswahl aus den Einstellungen (null: noch nicht gefragt). */
  const sportsUsed = st => { const u = new Set([...(st.plan || []).map(d => d.sport), ...Object.values(st.days).map(r => r.one && r.one.sport), ...st.games.map(gameSport)].filter(isSport)); if (st.profile.volleyball) u.add('volleyball'); return Object.keys(SPORTS).filter(k => u.has(k)); };
  const sportsOf = st => st.settings.sports || sportsUsed(st);
  /* Auswahl ändern: abgewählte Sportarten verschwinden aus dem Plan, Übungen, Sätze und Einträge bleiben. */
  const setSports = (st, list) => {
    const keep = Object.keys(SPORTS).filter(k => list.includes(k));
    st.settings.sports = keep; if (!keep.includes('volleyball')) st.profile.volleyball = false;
    [...(st.plan || []), ...Object.values(st.days).map(r => r.one).filter(Boolean)].forEach(d => {
      const k = d.sport || (d.vb ? 'volleyball' : null); if (!k || keep.includes(k)) return;
      const n = SPORTS[k].name; d.name = d.name === n ? '' : d.name.endsWith(' ' + n) ? d.name.slice(0, -n.length - 1) : d.name; d.sport = null; d.vb = false;
    });
    return st;
  };
  const isRest = d => !d.items.length && !d.vb;
  const full = ok => !!ok && ok[0] && ok[1] && ok[2];
  const dayPlan = (st, date) => {
    const rec = st.days[date], one = rec && rec.one;
    if (!st.plan && !one) return null;
    const d = one || st.plan[rec && rec.swap != null ? rec.swap : wd(date)];
    return fixDay(st, d);
  };
  /* Ein Tag, wie er gilt: nur vorhandene Übungen, how ausgeschrieben. em: Übungen im EMOM, fl: Übungen im Komplex */
  const fixDay = (st, d) => {
    const by = Object.fromEntries(st.exercises.filter(e => !e.archived).map(e => [e.id, e])), items = d.items.filter(i => by[i]), how = {};
    for (const i of items) { const h = howOf(d, by[i]); if (isBlock(h) || (d.how && d.how[i] && !isBlock(d.how[i]))) how[i] = h; }
    const em = items.filter(i => how[i] === 'emom'), fl = items.filter(i => how[i] === 'flow'); return { ...d, items, how, em, fl, opt: (d.opt || []).filter(i => items.includes(i) && !isBlock(how[i])), emom: em.length ? d.emom : null, flow: fl.length ? d.flow : null };
  };
  const dayItems = (st, date) => {
    const d = dayPlan(st, date);
    return d ? d.items.filter(id => !isBlock(d.how[id])).map(id => { const e = st.exercises.find(e => e.id === id), ex = eff(e, howOf(d, e)), p = plan(st, ex, date); return { ex, plan: p, done: p.done && p.doneSets > 0, opt: d.opt.includes(id) }; }) : [];
  };
  /* EMOM: jede Minute ein Satz, reihum durch die Übungen in d.em. d.emom = Runden. Vorschlag: etwa die Hälfte dessen, was am Stück geht (Faustregel). */
  const emomSets = (st, date) => st.sets.filter(s => s.date === date && s.emom && !s.warm);
  const emomItems = (st, date) => {
    const d = dayPlan(st, date), bw = bwAt(st, date);
    return d && d.emom ? d.em.map(id => {
      const ex = st.exercises.find(e => e.id === id), last = sessionsOf(st, id, date).map(h => h.sets.filter(s => s.emom)).filter(x => x.length).pop();
      if (last) { const w = mainWeight(last), rs = last.filter(s => s.weight === w).map(s => s.reps), hi = Math.max(...rs), all = Math.min(...rs) === hi; return { ex, ext: w, reps: all ? Math.min(20, hi + 1) : hi, why: all ? 'Letztes Mal alles geschafft: 1 mehr' : 'Wie letztes Mal' }; }
      const est = estimate(st, ex, date), own = bw * share(ex);
      if (est && own) return { ex, ext: 0, reps: clamp(Math.floor(maxReps(est.e1, own) / 2), 1, 15), why: 'Etwa die Hälfte von dem, was am Stück geht' };
      if (est) return { ex, ext: rnd(est.e1 / factor(16), ex.step || 2.5, 'down'), reps: 8, why: 'Etwa die Hälfte von dem, was am Stück geht' };
      return own || isBody(ex) ? { ex, ext: 0, reps: 8, why: 'Etwa halb so viele, wie du am Stück schaffst' } : { ex, ext: 0, open: true, reps: 8, why: 'Nimm ein Gewicht, das du etwa 16-mal schaffst' };
    }) : [];
  };
  /* Komplex: alle Übungen in d.fl hintereinander, ohne abzusetzen, sind ein Satz. d.flow = geplante Sätze. s.flow am Satz ist die Nummer des Durchgangs.
     Ein Gewicht für alle, Übungen mit Körpergewicht laufen ohne. Vorschlag: 8 bis 10 Wiederholungen, dann schwerer (Faustregel). */
  const FLOW = [8, 10];
  const flowItems = (st, date) => {
    const d = dayPlan(st, date); if (!d || !d.flow) return null;
    const by = Object.fromEntries(st.exercises.map(e => [e.id, e])), all = st.sets.filter(s => s.flow && !s.warm && s.date <= date && d.fl.includes(s.exId)), now = all.filter(s => s.date === date), n = new Set(now.map(s => s.flow)).size, next = Math.max(0, ...now.map(s => s.flow)) + 1;
    const own = e => share(e) > 0 || isBody(e), before = all.filter(s => s.date < date).map(s => s.date).sort().pop(), old = all.filter(s => s.date === before);
    const ref = now.length ? now.filter(s => s.flow === next - 1) : old, loads = ref.filter(s => !own(by[s.exId])).map(s => s.weight), low = id => { const l = ref.filter(s => s.exId === id).map(s => s.reps); return l.length ? Math.min(...l) : null; };
    const top = !now.length && old.length > 0 && d.fl.every(id => low(id) >= FLOW[1]), items = d.fl.map(id => { const v = low(id); return { ex: by[id], own: own(by[id]), reps: v == null ? FLOW[0] : now.length || v >= FLOW[1] ? v : v + 1 }; });
    return { items, n, next, of: d.flow, w: loads.length ? Math.max(...loads) : null, load: items.some(i => !i.own),
      why: now.length ? '' : top ? 'Letztes Mal hast du überall mindestens ' + FLOW[1] + ' geschafft. Nimm mehr Gewicht, wenn du welches hast, und fang wieder bei ' + FLOW[0] + ' an.' : old.length ? 'Versuch 1 Wiederholung mehr als letztes Mal, bis du überall ' + FLOW[1] + ' schaffst.' : 'Nimm ein Gewicht, das du auch bei der schwersten Übung ' + FLOW[0] + '-mal schaffst.' };
  };
  /* So zählt man im Training: Ein Durchgang im Komplex ist ein Satz, egal aus wie vielen Übungen. */
  const countSets = l => l.filter(s => !s.flow).length + new Set(l.filter(s => s.flow).map(s => s.date + '|' + s.flow)).size;
  const trainState = (st, date) => {
    const d = dayPlan(st, date), rec = st.days[date] || {}, sets = st.sets.some(s => s.date === date && !s.warm && !s.old), game = (st.games || []).some(g => g.date === date);
    if (!d) return { ok: sets || game, rest: false, sets };
    if (isRest(d)) return { ok: true, rest: true, sets };
    const g = d.vb && game ? 1 : 0, es = emomSets(st, date).filter(s => d.em.includes(s.exId)), left = d.em.filter(id => es.filter(s => s.exId === id).length < d.emom).length, em = d.emom ? { em: { ok: !!rec.emf || !left, n: es.length } } : {}, f = flowItems(st, date); if (f) em.fl = { ok: f.n >= f.of, n: f.n };
    // Nur EMOM: Der Ring zählt Minuten. Nur Komplex: Sätze. Gemischter Tag: Jede Übung zählt eins.
    if (f && d.fl.length === d.items.length) { const of = d.flow + (d.vb ? 1 : 0), n = Math.min(f.n, d.flow) + g; return { ok: !!rec.fin || n >= of, rest: false, n, of, sets, flow: true, ...em }; }
    if (d.emom && d.em.length === d.items.length) { const of = d.emom * d.em.length + (d.vb ? 1 : 0), n = (em.em.ok ? d.emom * d.em.length : Math.min(es.length, d.emom * d.em.length - 1)) + g; return { ok: !!rec.fin || n >= of, rest: false, n, of, sets, emom: true, ...em }; }
    const items = dayItems(st, date).filter(i => !i.opt), n = items.filter(i => i.done).length + g + (d.emom ? em.em.ok ? d.em.length : d.em.length - left : 0) + (f && em.fl.ok ? d.fl.length : 0), of = items.length + (d.vb ? 1 : 0) + d.em.length + d.fl.length;
    return { ok: !!rec.fin || (of ? n >= of : sets), rest: false, n, of, sets, ...em };
  };
  const proteinGoal = (st, date) => Math.round(bwAt(st, date) * st.settings.proteinPerKg / 5) * 5;
  /* Geschafft ist das Protein ab 90 % vom Ziel (Faustregel): Mengen sind oft geschätzt. Das angezeigte Ziel bleibt voll. */
  const proteinOk = (v, goal) => v != null && v * 10 >= goal * 9;
  const goals = (st, date) => {
    const r = st.days[date] || {}, t = trainState(st, date), pg = proteinGoal(st, date);
    return { train: t, sleep: { v: r.sleep, goal: st.settings.sleepGoal, ok: r.sleep != null && r.sleep >= st.settings.sleepGoal }, protein: { v: r.protein, goal: pg, ok: proteinOk(r.protein, pg) } };
  };
  /* Tagesbedarf in kcal, grobe Schätzung nach DGE. sex: 'm', 'w' oder '' (Mittelwert), pal: Alltag 1,4 bis 2,0, days: Sporttage pro Woche.
     Ab 19 aus Gewicht und Alter (Ruheverbrauch nach Müller), von 10 bis 18 aus der Tabelle der Richtwerte. Sport: 4 bis 5 Tage sind 0,3 PAL, weniger anteilig (Faustregel).
     min ist der Wert, unter dem kein Ziel angenommen wird. */
  const KCAL = [1500, 6000], TEEN = [[13, 2200, 2000, 1900, 1700], [15, 2600, 2200, 2300, 1900], [19, 3000, 2300, 2600, 2000]];
  const energy = ({ age, sex, pal, days, kg }) => {
    if (!(age >= 10 && age <= 100 && kg > 0)) return null;
    const mix = (m, w) => sex === 'm' ? m : sex === 'w' ? w : (m + w) / 2, p = pal + .3 * Math.min(1, days / 4.5), r50 = v => Math.round(v / 50) * 50;
    if (age < 19) { const t = TEEN.find(x => age < x[0]); return { need: r50(mix(t[1], t[2]) / 1.6 * p), min: Math.max(KCAL[0], mix(t[3], t[4])) }; }
    const rest = (.047 * kg + mix(1.009, 0) - .01452 * age + 3.21) * 239;
    const min = Math.max(KCAL[0], r50(rest)); return { need: Math.max(min, r50(rest * p)), min };
  };
  /* Ziel fürs Gewicht. f: Aufschlag auf den Bedarf, w: Veränderung pro Woche in % des Körpergewichts, die dazu passt, p: Protein in g pro kg.
     Zunehmen 10 bis 20 % mehr und 0,25 bis 0,5 % pro Woche nach Iraki 2019. Muskelaufbau am unteren Ende, weil ein großer Überschuss vor allem Fett brachte (Helms 2023).
     Abnehmen höchstens 500 kcal weniger (Murphy 2022) mit mehr Protein (Hector 2018). Die übrigen Grenzen sind Faustregeln. */
  const AIMS = {
    gain: { n: 'Zunehmen', d: 'Mehr Gewicht und Muskeln, etwas Fett gehört dazu', f: 1.15, w: [.25, .5], p: 1.6 },
    muscle: { n: 'Muskeln aufbauen', d: 'Langsam zunehmen, möglichst wenig Fett', f: 1.1, w: [.1, .4], p: 1.6 },
    hold: { n: 'Gewicht halten und Muskeln aufbauen', d: 'Gleiches Gewicht, dabei stärker werden', f: 1, w: [-.25, .25], p: 1.6 },
    cut: { n: 'Abnehmen', d: 'Langsam Fett verlieren, Muskeln behalten', f: .85, w: [-1, -.25], p: 2 }
  };
  const r50 = v => Math.round(v / 50) * 50, bmi = (kg, cm) => cm ? kg / (cm / 100) ** 2 : null;
  /* e: Ergebnis von energy. low ist der Wert, unter den Gymmie von sich aus nie geht. Kein Minus unter 18 und bei niedrigem Gewicht (BMI unter 20, Faustregel mit Abstand zu 18,5). */
  const kcalPlan = (e, { aim, age, kg, height }) => {
    const a = AIMS[aim], b = bmi(kg, height); if (!e || !a) return null;
    const why = age < 18 ? 'teen' : b != null && b < 20 ? 'light' : null, low = why ? e.need : e.min;
    if (aim === 'cut' && !why && b == null) return { ask: true };
    const cut = aim === 'cut' && !why, kcal = cut ? Math.max(e.min, r50(e.need - Math.min(500, e.need * .15))) : aim === 'cut' ? e.need : r50(e.need * a.f);
    return { kcal, diff: kcal - e.need, low, why, p: cut && b < 30 ? a.p : 1.6, big: cut && b >= 30 };
  };
  /* Prüft das Ziel am eigenen Gewichtsverlauf der letzten 4 Wochen. Ändert nichts, schlägt nur vor. */
  const kcalCheck = (st, date) => {
    const g = st.settings, a = AIMS[g.aim]; if (!a || !g.kcalGoal || !g.kcalAt) return null;
    const from = g.kcalAt > addDays(date, -28) ? g.kcalAt : addDays(date, -28), ws = st.profile.weights.filter(w => w.date >= from && w.date <= date).sort((x, y) => x.date < y.date ? -1 : 1), span = ws.length ? diffDays(ws[0].date, ws[ws.length - 1].date) : 0;
    if (ws.length < 4 || span < 14) return { s: 'wait', n: Math.max(0, 4 - ws.length), days: Math.max(0, 14 - span) };
    const xs = ws.map(w => diffDays(ws[0].date, w.date)), mx = xs.reduce((p, c) => p + c, 0) / xs.length, my = ws.reduce((p, w) => p + w.kg, 0) / ws.length;
    const rate = xs.reduce((p, x, i) => p + (x - mx) * (ws[i].kg - my), 0) / xs.reduce((p, x) => p + (x - mx) ** 2, 0) * 7 / my * 100, kg = rnd(rate * my / 100, .1), b = bmi(my, st.profile.height);
    if (g.aim === 'cut' && b != null && b < 20) return { s: 'light', kg };
    const dir = rate < a.w[0] ? 1 : rate > a.w[1] ? -1 : 0; if (!dir) return { s: 'ok', kg };
    const eaten = []; for (let d = from; d < date; d = addDays(d, 1)) { const l = (st.days[d] && st.days[d].food) || []; if (l.length && l.every(f => f.k != null)) eaten.push(l.reduce((p, f) => p + f.k, 0)); }
    const avg = eaten.length >= 5 ? eaten.reduce((p, c) => p + c, 0) / eaten.length : null;
    if (avg != null && (g.kcalGoal - avg) * dir > g.kcalGoal * .1) return { s: 'eat', kg, avg: r50(avg) };
    const to = Math.min(KCAL[1], Math.max(dir < 0 ? g.kcalLow || g.kcalGoal : 0, g.kcalGoal + dir * Math.min(200, Math.max(100, r50(g.kcalGoal * .05)))));
    return dir * (to - g.kcalGoal) > 0 ? { s: 'change', kg, to, dir } : { s: 'limit', kg };
  };
  /* Kalender beim Essen: Protein eines Tages, gemessen am Ziel, das damals galt. */
  const proteinDay = (st, date, today) => {
    const r = st.days[date] || {}, goal = (date < addDays(today, -1) && r.pg) || proteinGoal(st, date), v = r.protein || 0;
    return { v, goal, ok: v > 0 && (proteinOk(v, goal) || !!(r.ok && r.ok[2])), any: v > 0 };
  };
  /* Schlaf: near ist bis 1,5 Stunden unter dem Ziel (Faustregel), low noch weniger. */
  const sleepDay = (st, date, today) => {
    const r = st.days[date] || {}, goal = (date < addDays(today, -1) && r.sg) || st.settings.sleepGoal, v = r.sleep, any = v != null, ok = any && (v >= goal || !!(r.ok && r.ok[1]));
    return { v: any ? v : 0, goal, any, ok, level: !any ? null : ok ? 'good' : v >= goal - 1.5 ? 'near' : 'low' };
  };
  const monthOf = (st, month, today, of, dec) => {
    const first = Object.keys(st.days).filter(d => of(st, d, today).any).sort()[0], o = { days: [], ok: 0, any: 0, of: 0, avg: null }; let sum = 0;
    for (let d = month + '-01'; d.slice(0, 7) === month; d = addDays(d, 1)) {
      const x = { date: d, future: d > today, ...of(st, d, today) }; o.days.push(x);
      if (x.any) { o.any++; sum += x.v; } if (x.ok) o.ok++; if (first && d >= first && d <= today && (d < today || x.any)) o.of++;
    }
    if (o.any) o.avg = Math.round(sum / o.any * dec) / dec; return o;
  };
  const proteinMonth = (st, month, today) => monthOf(st, month, today, proteinDay, 1), sleepMonth = (st, month, today) => monthOf(st, month, today, sleepDay, 10);
  /* Dehnen: eigenes Tagesziel in Minuten, gezählt in Sekunden (dehn). Zählt nicht zu den 3 Tageszielen. dg: Ziel, das an dem Tag galt. */
  const stretchDay = (st, date, today) => {
    const r = st.days[date] || {}, s = st.settings.stretch, goal = (date < today && r.dg) || (s && s.min) || 5, v = r.dehn || 0;
    return { v, goal, any: v > 0, ok: v >= goal * 60 };
  };
  const stretchMonth = (st, month, today) => monthOf(st, month, today, stretchDay, 1);
  /* Tage in Folge mit geschafftem Dehnziel. Heute darf noch offen sein, pausierte Tage unterbrechen nicht. */
  const stretchStreak = (st, today) => {
    const first = Object.keys(st.days).filter(d => st.days[d].dehn).sort()[0]; let n = 0;
    if (first) for (let d = today; d >= first; d = addDays(d, -1)) { if (stretchDay(st, d, today).ok) n++; else if (d !== today && !onBreak(st, d)) break; }
    return n;
  };
  const okList = (st, date) => { const g = goals(st, date); return [g.train.ok, g.sleep.ok, g.protein.ok]; };
  /* Nach jeder Änderung aufrufen: hält das Ergebnis von heute (oder gestern) fest. */
  const sync = (st, date) => {
    const had = st.days[date];
    if (!had && !st.sets.some(s => s.date === date && !s.old) && !(st.games || []).some(g => g.date === date)) return;
    st.days[date] = { sleep: null, protein: null, fin: false, swap: null, ...had, pg: proteinGoal(st, date), sg: st.settings.sleepGoal, ok: okList(st, date) };
    if (st.days[date].dehn) st.days[date].dg = stretchDay(st, date, date).goal;
  };
  /* Einmal beim Umstieg auf den Tagesbeginn um 6 Uhr (Version 41): Sätze der letzten Tage, die nach Mitternacht schon unter dem neuen Datum
     gelandet sind, kommen zum Vortag. Läuft das noch in der Nacht, kommt auch alles andere mit, denn dann kann es nur von vorhin sein. Schlaf bleibt. */
  const nightFix = (st, now) => {
    const cal = dstr(now), night = isNight(now); let moved = 0;
    for (let i = 6; i >= 0; i--) {
      const d = addDays(cal, -i), p = addDays(d, -1), live = night && d === cal, on = x => x.date === d, own = st.sets.some(s => s.date === p && !s.old);
      const late = st.sets.filter(s => on(s) && !s.old && s.ts > 0 && dstr(new Date(s.ts)) === d && isNight(new Date(s.ts))), rec = st.days[d];
      const games = live ? st.games.filter(on) : [], kg = live ? st.profile.weights.filter(on) : [];
      if (!late.length && !games.length && !kg.length && !(live && rec)) continue;
      const flows = Math.max(0, ...st.sets.filter(s => s.date === p && s.flow).map(s => s.flow));
      late.forEach(s => { s.date = p; if (s.flow) s.flow += flows; });
      games.forEach(g => { if (st.games.some(x => x.date === p && gameSport(x) === gameSport(g))) st.games.splice(st.games.indexOf(g), 1); else g.date = p; });
      if (kg.length) { st.profile.weights = st.profile.weights.filter(w => w.date !== p); kg.forEach(w => w.date = p); }
      moved += late.length + games.length + kg.length;
      const to = st.days[p] || (st.days[p] = { sleep: null, protein: null, fin: false, swap: null, ok: [false, false, false] }), rest = st.sets.some(s => on(s) && !s.old);
      if (live && rec) {
        if (rec.protein != null) to.protein = Math.min(1000, Math.round(((to.protein || 0) + rec.protein) * 10) / 10);
        if (rec.food) to.food = [...(to.food || []), ...rec.food].slice(0, 60);
        if (!own && !to.fin && to.swap == null && !to.one) { if (rec.swap != null) to.swap = rec.swap; if (rec.one) to.one = rec.one; }
        if (rec.foto) to.foto = true;
        moved++;
      }
      if (rec && !rest) {
        if (rec.emf) to.emf = true;
        if (rec.fin && !trainState(st, p).ok) to.fin = true;
        rec.fin = false; delete rec.emf;
      }
      if (live) { if (rec) { if (rec.sleep == null) delete st.days[d]; else st.days[d] = { sleep: rec.sleep, protein: null, fin: false, swap: null, ok: [false, false, false] }; } sync(st, p); }
      else { to.ok = [to.ok[0] || trainState(st, p).ok, to.ok[1], to.ok[2]]; if (rec) rec.ok = [trainState(st, d).ok, rec.ok[1], rec.ok[2]]; }
    }
    return moved;
  };
  /* Pausen der Serie bei Krankheit oder Urlaub: von, bis (null: läuft noch). An diesen Tagen wächst die Serie nur, wenn alles geschafft ist, sie reißt aber nicht und kostet keinen Joker. */
  const onBreak = (st, d) => st.breaks.find(b => b.from <= d && (!b.to || d <= b.to)) || null;
  const startBreak = (st, from) => { if (!st.breaks.some(b => !b.to)) st.breaks.push({ from, to: null }); };
  const endBreak = (st, today) => { st.breaks = st.breaks.filter(b => b.to || b.from < today).map(b => b.to ? b : { ...b, to: addDays(today, -1) }); };
  /* Serie: Tage in Folge mit allen 3 Zielen. Alle 7 Tage gibt es einen Joker (höchstens 2), der einen verpassten Tag rettet. */
  const dayStreak = (st, today) => {
    const ds = Object.keys(st.days).filter(d => d <= today && (st.days[d].ok || []).some(Boolean)).sort();
    const out = { n: 0, best: 0, jokers: 0, used: {}, off: {}, todayDone: full(okList(st, today)) };
    if (!ds.length && !out.todayDone) return out;
    for (let d = ds[0] || today; d <= today; d = addDays(d, 1)) {
      const ok = d === today ? out.todayDone : full(st.days[d] && st.days[d].ok);
      if (ok) { out.n++; out.best = Math.max(out.best, out.n); if (out.n % 7 === 0) out.jokers = Math.min(2, out.jokers + 1); }
      else if (onBreak(st, d)) out.off[d] = true;
      else if (d === today) break;
      else if (out.n && out.jokers) { out.jokers--; out.used[d] = true; }
      else out.n = 0;
    }
    return out;
  };
  /* Hinweise zum Wochenplan */
  const planHints = st => {
    if (!st.plan) return [];
    const h = [], by = Object.fromEntries(st.exercises.filter(e => !e.archived).map(e => [e.id, e])), freq = {}, vol = {}, hyper = new Set(), hit = new Set();
    st.plan.forEach((d, i) => d.items.forEach(id => {
      if (!by[id]) return;
      const w = howOf(d, by[id]); if (isBlock(w)) { by[id].muscles.forEach(m => hit.add(m)); return; }
      const e = eff(by[id], w), c = cfg(st, e); e.muscles.forEach(m => hit.add(m));
      if (e.goal === 'jump') return;
      if (e.goal === 'strength') (freq[e.muscles[0]] = freq[e.muscles[0]] || new Set()).add(i);
      if (e.goal === 'strength' || e.goal === 'hyper') { e.muscles.forEach(m => vol[m] = (vol[m] || 0) + c.sets); (e.secondary || []).forEach(m => vol[m] = (vol[m] || 0) + c.sets / 2); }
      if (e.goal === 'hyper') hyper.add(e.muscles[0]);
    }));
    const once = Object.keys(freq).filter(m => freq[m].size < 2);
    if (once.length) h.push('Maximalkraft nur 1× pro Woche: ' + once.map(m => MUSCLES[m]).join(', ') + '. Empfohlen sind mind. 2×.');
    const low = [...hyper].filter(m => !HELP.has(m) && (vol[m] || 0) < WEEK_SETS);
    if (low.length) h.push('Unter 10 Sätzen pro Woche für Muskelaufbau: ' + low.map(m => MUSCLES[m] + ' (' + nf(vol[m]) + ')').join(', ') + '.');
    if (hit.size && !hit.has('quads') && !hit.has('hams')) h.push('Deine Beine kommen im Plan noch nicht vor.');
    st.plan.forEach((d, i) => { const n = (i + 1) % 7, jump = x => x.items.some(id => by[id] && by[id].goal === 'jump' && !(x.opt || []).includes(id)); const sj = d.vb && SPORTS[d.sport || 'volleyball'].jump; if ((sj || jump(d)) && jump(st.plan[n])) h.push('Sprungtraining am ' + DAYS[n] + ' folgt direkt auf ' + (sj ? SPORTS[d.sport || 'volleyball'].name : 'Sprünge') + '. Ein Tag Abstand ist besser (Faustregel).'); });
    return h;
  };

  /* ---------- Ränge (Spielwertung) ---------- */
  const RANKS = [
    { name: 'Bronze', at: 0 }, { name: 'Silber', at: 1000 }, { name: 'Gold', at: 3000 }, { name: 'Platin', at: 7000 },
    { name: 'Diamant', at: 14000 }, { name: 'Master', at: 25000 }, { name: 'Gymmie', at: 40000 }
  ];
  const RP = { set: 10, dayMax: 200, week: 100, pb: 50, game: 40, goals: 20 };
  /* Wochenwertung: höchstens 1000 Punkte, jeden Montag neu. Gemessen wird jeder an seinem eigenen Plan und eigenen Bestwerten. */
  const WP = { train: 500, photo: 200, best: 200, days: 100, bestMax: 4, dayMax: 5 };
  const planGoal = st => st.plan ? clamp(st.plan.filter(d => !isRest(d)).length, 3, 5) : 3;
  /* Zählt als Trainingstag: Sport eingetragen, mind. 6 Arbeitssätze oder ein kürzeres Training ganz geschafft (mind. 3 Sätze). */
  const trained = (st, date) => {
    if ((st.games || []).some(g => g.date === date)) return true;
    const n = st.sets.filter(s => s.date === date && !s.warm && !s.old).length, r = st.days[date];
    return n >= 6 || (n >= 3 && !!r && !r.fin && !!(r.ok || [])[0]);
  };
  /* Wochen, in denen eine Übung einen neuen Bestwert brachte. Sprünge über 20 % sind meist Tippfehler und zählen nicht. */
  const bestWeeks = st => {
    const out = {};
    for (const ex of st.exercises) {
      const seen = new Set(); let best = null;
      for (const p of series(st, ex, ex.goal === 'jump' ? 'height' : 'e1')) {
        if (!p.old && best != null && p.v > best * 1.005 && p.v <= best * 1.2) seen.add(weekStart(p.date));
        best = best == null ? p.v : Math.max(best, p.v);
      }
      seen.forEach(w => { out[w] = (out[w] || 0) + 1; });
    }
    return out;
  };
  const weekScore = (st, date, bests) => {
    const start = weekStart(date), ds = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(start, i)), goal = (st.weekGoal || {})[start] || planGoal(st);
    const did = ds.filter(d => trained(st, d)), photos = did.filter(d => st.days[d] && st.days[d].foto), nb = (bests || bestWeeks(st))[start] || 0, fd = ds.filter(d => st.days[d] && full(st.days[d].ok)).length;
    const share = n => Math.min(1, n / goal);
    const o = { start, goal, n: did.length, photos: photos.length, bests: nb, fullDays: fd, train: Math.round(WP.train * share(did.length)), photo: Math.round(WP.photo * share(photos.length)), best: WP.best * Math.min(nb, WP.bestMax) / WP.bestMax, days: WP.days * Math.min(fd, WP.dayMax) / WP.dayMax };
    o.total = o.train + o.photo + o.best + o.days; return o;
  };
  const scoreSince = (st, from) => {
    const dates = [...st.sets.filter(s => !s.old).map(s => s.date), ...(st.games || []).map(g => g.date), ...Object.keys(st.days)], b = bestWeeks(st);
    return [...new Set(dates.map(weekStart))].filter(w => w >= from).reduce((a, w) => a + weekScore(st, w, b).total, 0);
  };
  /* Umstieg auf die Wochenwertung: Was nach alter Rechnung erreicht war, bleibt als Sockel stehen. Außerdem hält die Woche
     ihr Ziel fest, sobald trainiert wurde, damit eine Planänderung die laufende Wertung nicht verschiebt. */
  const settle = (st, today) => {
    // Heute und gestern gleich nach der 90-%-Regel werten, auch wenn seit dem Update nichts Neues eingetragen wurde.
    for (const d of [addDays(today, -1), today]) { const r = st.days[d]; if (r && r.ok && !r.ok[2] && proteinOk(r.protein, r.pg || proteinGoal(st, d))) r.ok = [r.ok[0], r.ok[1], true]; }
    const s = st.settings, w = weekStart(today);
    if (!s.from) { s.base = Math.max(0, points(st).total - scoreSince(st, w)); s.from = w; }
    if (!st.weekGoal) st.weekGoal = {};
    if (!st.weekGoal[w] && [...st.sets.filter(s => !s.old), ...(st.games || [])].some(x => x.date >= w && x.date <= today)) st.weekGoal[w] = planGoal(st);
  };
  const points = (st) => {
    const by = Object.fromEntries(st.exercises.map(e => [e.id, e]));
    const days = {}, trainDays = new Set();
    let total = 0, pbs = 0;
    for (const s of st.sets) if (by[s.exId] && !s.warm && !s.old) { const d = days[s.date] = days[s.date] || {}; const x = d[s.exId] = d[s.exId] || { n: 0, goal: goalOf(by[s.exId], s) }; x.n++; trainDays.add(s.date); }
    const games = new Set((st.games || []).map(g => g.date));
    for (const d of new Set([...Object.keys(days), ...games])) {
      let p = 0;
      for (const id in days[d] || {}) p += RP.set * Math.min(days[d][id].n, isBlock(days[d][id].goal) ? 5 : cfg(st, eff(by[id], days[d][id].goal)).sets);
      if (games.has(d)) p += RP.game;
      total += Math.min(p, RP.dayMax);
    }
    for (const g of games) trainDays.add(g);
    for (const d in st.days) if (full(st.days[d].ok)) total += RP.goals;
    const weeks = {};
    for (const d of trainDays) weeks[weekStart(d)] = (weeks[weekStart(d)] || 0) + 1;
    for (const w in weeks) if (weeks[w] >= 2) total += RP.week;
    for (const ex of st.exercises) {
      const seen = new Set(); let best = null;
      for (const p of series(st, ex, ex.goal === 'jump' ? 'height' : 'e1')) {
        if (!p.old && best != null && p.v > best * 1.005) { const w = weekStart(p.date); if (!seen.has(w)) { seen.add(w); pbs++; total += RP.pb; } }
        best = best == null ? p.v : Math.max(best, p.v);
      }
    }
    if (st.settings.from) total = (st.settings.base || 0) + scoreSince(st, st.settings.from);
    return { total, pbs, weeks, days: trainDays.size };
  };
  const rankOf = total => {
    let i = 0; while (i < RANKS.length - 1 && total >= RANKS[i + 1].at) i++;
    const next = RANKS[i + 1] || null;
    return { i, name: RANKS[i].name, next, frac: next ? (total - RANKS[i].at) / (next.at - RANKS[i].at) : 1 };
  };
  const streak = (st, today) => {
    const w = points(st).weeks; let n = 0, cur = weekStart(today);
    if ((w[cur] || 0) >= 2) n++;
    for (let d = addDays(cur, -7); (w[d] || 0) >= 2; d = addDays(d, -7)) n++;
    return n;
  };
  /* Kraftrang einer Übung: 1RM geteilt durch Körpergewicht (bzw. Sprunghöhe in cm) gegen eigene Stufen */
  const exRank = (st, ex, today) => {
    if (!ex.std || ex.std.length !== 6) return null;
    let v, prov = false;
    if (ex.goal === 'jump') { const s = series(st, ex, 'height'); if (!s.length) return null; v = Math.max(...s.map(p => p.v)); }
    else { const e = estimate(st, ex, today), bw = bwAt(st, today); if (!e || !bw) return null; v = e.e1 / bw; prov = e.source === 'start'; }
    let i = 0; while (i < 6 && v >= ex.std[i]) i++;
    return { i, name: RANKS[i].name, v, next: i < 6 ? ex.std[i] : null, prov };
  };

  /* ---------- Daten prüfen (Laden und Import) ---------- */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const blank = () => ({ app: 'gymmie', version: 3, profile: { height: null, trainingAge: null, reach: null, volleyball: false, weights: [] }, exercises: [], sets: [], games: [], foods: [], plan: null, days: {}, breaks: [], weekGoal: {}, settings: { sports: null, from: null, base: 0, theme: 'dark', lastExport: null, rankSeen: 0, sound: true, sleepGoal: 8, proteinPerKg: 1.6, kcalGoal: null, aim: null, kcalAt: null, kcalLow: null, stretch: null } });
  const num = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b ? v : null;
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const clean = raw => {
    if (!raw || typeof raw !== 'object' || raw.app !== 'gymmie' || !Array.isArray(raw.exercises) || !Array.isArray(raw.sets)) throw new Error('Das ist keine Gymmie-Sicherung.');
    if (raw.version > 3) throw new Error('Die Sicherung stammt aus einer neueren App-Version. Lade die App zuerst neu.');
    const o = blank(), p = raw.profile || {};
    let dropped = 0;
    o.profile.height = num(p.height, 100, 250); o.profile.trainingAge = num(p.trainingAge, 0, 80); o.profile.reach = num(p.reach, 100, 350); o.profile.volleyball = !!p.volleyball;
    // Freiwillig, für faire Muskelränge: Geschlecht und Geburtsjahr
    o.profile.sex = ['m', 'w'].includes(p.sex) ? p.sex : null; o.profile.born = Number.isInteger(p.born) ? num(p.born, 1900, 2100) : null;
    o.profile.weights = (Array.isArray(p.weights) ? p.weights : []).filter(w => w && isDate(w.date) && num(w.kg, 20, 400)).map(w => ({ date: w.date, kg: w.kg }));
    const ids = new Set();
    for (const e of raw.exercises) {
      const id = e && (str(e.id, 60)), name = e && str(e.name, 60).trim();
      const mus = e && Array.isArray(e.muscles) ? e.muscles.filter(m => Object.hasOwn(MUSCLES, m)) : [];
      if (!id || !name || ids.has(id) || !Object.hasOwn(GOALS, e.goal) || !mus.length) { dropped++; continue; }
      ids.add(id);
      const re = Object.hasOwn(REMAP, e.lib || '') ? REMAP[e.lib] : null, sec = Array.isArray(e.secondary) ? e.secondary : [];
      if (re && mus.join('+') === re[0] && sec.join('+') === re[1]) { mus.splice(0, mus.length, ...re[2]); sec.splice(0, sec.length, ...re[3]); }
      const [lo, hi] = REP_LIMITS[e.goal];
      o.exercises.push({
        id, name, goal: e.goal, muscles: mus, secondary: sec.filter(m => Object.hasOwn(MUSCLES, m) && !mus.includes(m)),
        bwPct: num(e.bwPct, 0, 100) || 0, step: num(e.step, 0.25, 50) || 2.5,
        baseline: (Array.isArray(e.baseline) ? e.baseline : []).filter(b => b && num(b.weight, -300, 1000) != null && num(b.reps, 1, 100)).slice(0, 5).map(b => ({ weight: b.weight, reps: b.reps, repsMax: num(b.repsMax, b.reps, 100), rir: num(b.rir, 0, 10) || 0 })),
        baselineDate: isDate(e.baselineDate) ? e.baselineDate : null,
        repMin: num(e.repMin, lo, hi), repMax: num(e.repMax, lo, hi), sets: num(e.sets, 1, 10), rest: num(e.rest, 15, 900),
        std: Array.isArray(e.std) && e.std.length === 6 && e.std.every(x => num(x, 0, 1000) != null) ? e.std.slice() : null,
        lib: str(e.lib, 40) || null, note: str(e.note, 300), archived: !!e.archived
      });
      if (e.per === 'one' || e.per === 'both') o.exercises[o.exercises.length - 1].per = e.per; // eine Kurzhantel oder Gesamtgewicht eingetragen
    }
    const sid = new Set();
    for (const s of raw.sets) {
      const id = s && str(s.id, 60);
      if (!id || sid.has(id) || !ids.has(s.exId) || !isDate(s.date) || !num(s.reps, 1, 500) || num(s.weight, -300, 1000) == null) { dropped++; continue; }
      sid.add(id);
      o.sets.push({ id, exId: s.exId, date: s.date, ts: num(s.ts, 0, 1e14) || 0, weight: s.weight, reps: s.reps, rir: num(s.rir, 0, 10), q: [0, 1, 2].includes(s.q) ? s.q : null, height: num(s.height, 1, 400), bw: num(s.bw, 0, 400) || 0, warm: !!s.warm, emom: !!s.emom, ...(Number.isInteger(s.flow) && num(s.flow, 1, 99) ? { flow: s.flow } : {}), goal: typeof s.goal === 'string' && Object.hasOwn(GOALS, s.goal) ? s.goal : o.exercises.find(e => e.id === s.exId).goal });
      // Aus Notizen übernommen: 1 mit Datum, 2 ohne (das Datum hält dann nur die Reihenfolge). Zählt nicht für Punkte und Serie.
      if (s.old === 1 || s.old === 2) o.sets[o.sets.length - 1].old = s.old;
      const rest = num(s.rest, 1, 3600); if (rest) { const x = o.sets[o.sets.length - 1]; x.rest = Math.round(rest); if (s.gap) x.gap = true; }
    }
    const gid = new Set();
    for (const g of Array.isArray(raw.games) ? raw.games : []) if (g && str(g.id, 60) && !gid.has(g.id) && isDate(g.date)) { gid.add(g.id); o.games.push({ id: str(g.id, 60), date: g.date, sport: gameSport(g) }); }
    const cleanDay = d => {
      if (!d || typeof d !== 'object') return restDay();
      const pick = a => [...new Set(Array.isArray(a) ? a : [])].filter(i => ids.has(i));
      return { name: str(d.name, 40), goal: typeof d.goal === 'string' && Object.hasOwn(GOALS, d.goal) && d.goal !== 'jump' ? d.goal : null, items: pick(d.items), vb: !!d.vb, sport: isSport(d.sport) ? d.sport : d.vb ? 'volleyball' : null, opt: pick(d.opt), emom: Number.isInteger(d.emom) ? num(d.emom, 1, 20) : null, flow: Number.isInteger(d.flow) ? num(d.flow, 1, 20) : null, ...(d.how && typeof d.how === 'object' ? { how: Object.fromEntries(pick(d.items).filter(i => Object.hasOwn(d.how, i) && typeof d.how[i] === 'string' && (isBlock(d.how[i]) || (Object.hasOwn(GOALS, d.how[i]) && d.how[i] !== 'jump'))).map(i => [i, d.how[i]])) } : {}) };
    };
    if (Array.isArray(raw.plan) && raw.plan.length === 7) o.plan = raw.plan.map(cleanDay);
    /* Essen für eine Portion: p Protein, k Kalorien, c Kohlenhydrate, f Fett, b Ballaststoffe, v Obst und Gemüse, alles in g. m: Frühstück, Mittag, Abend, Snack */
    const cleanFood = f => { const p = f && typeof f === 'object' ? num(f.p, 0, 300) : null, name = f && str(f.name, 60); if (p == null || !name) return null; const o = { name, p, k: num(f.k, 0, 5000) }; for (const [k, m] of [['c', 1000], ['f', 500], ['b', 200], ['v', 5000], ['g', 5000]]) { const n = num(f[k], 0, m); if (n != null && (k !== 'g' || n > 0)) o[k] = n; } if (typeof f.code === 'string' && /^\d{8,14}$/.test(f.code)) o.code = f.code; if (['f', 'm', 'a', 's'].includes(f.m)) o.m = f.m; return o; };
    if (Array.isArray(raw.foods)) { const ids = new Set(); for (const f of raw.foods.slice(0, 300)) { const c = cleanFood(f), id = f && f.id; if (!c || typeof id !== 'string' || !/^[\w-]{1,60}$/.test(id) || ids.has(id)) { dropped++; continue; } ids.add(id); o.foods.push({ id, ...c }); } }
    if (raw.days && typeof raw.days === 'object') for (const k of Object.keys(raw.days)) {
      const d = raw.days[k]; if (!isDate(k) || !d || typeof d !== 'object') { dropped++; continue; }
      o.days[k] = { sleep: num(d.sleep, 0, 24), protein: num(d.protein, 0, 1000), fin: !!d.fin, swap: Number.isInteger(d.swap) ? num(d.swap, 0, 6) : null, ok: Array.isArray(d.ok) && d.ok.length === 3 ? d.ok.map(Boolean) : [false, false, false] };
      if (num(d.pg, 1, 1200)) o.days[k].pg = num(d.pg, 1, 1200);
      if (num(d.sg, 5, 12)) o.days[k].sg = d.sg;
      if (num(d.dehn, 1, 14400)) o.days[k].dehn = Math.round(d.dehn);
      if (num(d.dg, 1, 60)) o.days[k].dg = d.dg;
      if (d.foto) o.days[k].foto = true;
      if (d.emf) o.days[k].emf = true;
      if (Array.isArray(d.food)) { const l = d.food.map(cleanFood).filter(Boolean).slice(0, 60); if (l.length) o.days[k].food = l; }
      if (d.one && typeof d.one === 'object') o.days[k].one = cleanDay(d.one);
    }
    if (Array.isArray(raw.breaks)) for (const b of raw.breaks.slice(-500)) if (b && isDate(b.from) && (b.to == null || (isDate(b.to) && b.to >= b.from)) && !o.breaks.some(x => x.from === b.from || (!x.to && !b.to))) o.breaks.push({ from: b.from, to: b.to || null });
    const isWeek = d => isDate(d) && weekStart(d) === d, wg = raw.weekGoal;
    if (wg && typeof wg === 'object') for (const k of Object.keys(wg)) if (isWeek(k) && Number.isInteger(wg[k]) && num(wg[k], 3, 5)) o.weekGoal[k] = wg[k];
    const t = raw.settings || {};
    o.settings = { sports: Array.isArray(t.sports) ? Object.keys(SPORTS).filter(k => t.sports.includes(k)) : sportsUsed(o), from: isWeek(t.from) ? t.from : null, base: isWeek(t.from) ? num(t.base, 0, 1e7) || 0 : 0, theme: ['dark', 'light', 'auto'].includes(t.theme) ? t.theme : 'dark', lastExport: isDate(t.lastExport) ? t.lastExport : null, rankSeen: num(t.rankSeen, 0, 6) || 0, sound: t.sound !== false, sleepGoal: num(t.sleepGoal, 5, 12) || 8, proteinPerKg: num(t.proteinPerKg, 0.8, 3) || 1.6, kcalGoal: num(t.kcalGoal, KCAL[0], KCAL[1]), aim: Object.prototype.hasOwnProperty.call(AIMS, t.aim) ? t.aim : null, kcalAt: isDate(t.kcalAt) ? t.kcalAt : null, kcalLow: num(t.kcalLow, KCAL[0], KCAL[1]),
      stretch: t.stretch && typeof t.stretch === 'object' ? { on: !!t.stretch.on, min: num(t.stretch.min, 1, 60) || 5, topics: ['sitzen', 'pc', 'handy', 'hand', 'ganz'].filter(k => Array.isArray(t.stretch.topics) && t.stretch.topics.includes(k)) } : null };
    return { state: o, dropped };
  };
  /* Zusammenführen: Vorhandenes bleibt, Neues kommt dazu. */
  /* ---------- Trainingsplan schicken ----------
     Nur Tage, Namen und Übungen mit Muskeln. Keine Gewichte, Sätze, Wiederholungen, Startwerte oder Notizen. */
  const packPlan = st => {
    const by = Object.fromEntries(st.exercises.filter(e => !e.archived).map(e => [e.id, e])), ex = [], at = {};
    const n = id => at[id] != null ? at[id] : (at[id] = ex.push({ name: by[id].name, goal: by[id].goal, muscles: by[id].muscles, secondary: by[id].secondary || [], bwPct: by[id].bwPct || 0, lib: by[id].lib || null }) - 1), list = l => (l || []).filter(id => by[id]).map(n);
    return { days: (st.plan || DAYS.map(restDay)).map(d => ({ name: d.name, goal: d.goal, items: list(d.items), opt: list(d.opt), vb: d.vb, sport: d.sport, emom: d.emom || null, flow: d.flow || null, ...(d.how ? { how: Object.fromEntries(d.items.filter(id => by[id] && d.how[id]).map(id => [n(id), d.how[id]])) } : {}) })), ex };
  };
  // Fremde Daten laufen durch dieselbe Prüfung wie eine Sicherung.
  const readPlan = raw => {
    const ids = l => (Array.isArray(l) ? l : []).filter(Number.isInteger).map(i => 'p' + i), pick = e => ({ name: e.name, goal: e.goal, muscles: e.muscles, secondary: e.secondary, bwPct: e.bwPct, lib: e.lib });
    if (!raw || !Array.isArray(raw.ex) || !Array.isArray(raw.days) || raw.days.length !== 7) return null;
    const s = clean({ app: 'gymmie', version: 3, sets: [], exercises: raw.ex.slice(0, 100).map((e, i) => e && typeof e === 'object' ? { ...pick(e), id: 'p' + i } : null), plan: raw.days.map(d => d && typeof d === 'object' ? { ...d, items: ids(d.items), opt: ids(d.opt), how: d.how && typeof d.how === 'object' ? Object.fromEntries(Object.entries(d.how).map(([k, v]) => ['p' + k, v])) : null } : null) }).state;
    return { ex: s.exercises, days: s.plan };
  };
  /* Übernimmt die gewählten Tage. Vorhandene Übungen (gleiche Vorlage oder gleicher Name) werden wiederverwendet, make baut eine neue. */
  const takePlan = (st, got, days, make) => {
    const map = {}, key = n => n.trim().toLowerCase(); let added = 0;
    const find = e => { const l = st.exercises, same = l.filter(x => key(x.name) === key(e.name)), lib = e.lib ? l.filter(x => x.lib === e.lib) : []; return same.find(x => !x.archived) || lib.find(x => !x.archived) || same[0] || lib[0]; };
    const id = p => { if (map[p]) return map[p]; const e = got.ex.find(x => x.id === p); let x = find(e); if (x) x.archived = false; else { x = make(e); st.exercises.push(x); added++; } return map[p] = x.id; };
    const sports = days.map(i => got.days[i].sport).filter(Boolean); if (sports.length) setSports(st, [...sportsOf(st), ...sports]);
    if (!st.plan) st.plan = DAYS.map(restDay);
    for (const i of days) { const d = got.days[i]; st.plan[i] = { ...d, items: [...new Set(d.items.map(id))], opt: [...new Set(d.opt.map(id))], ...(d.how ? { how: Object.fromEntries(Object.entries(d.how).map(([k, v]) => [id(k), v])) } : {}) }; }
    return added;
  };
  const merge = (a, b) => {
    const o = JSON.parse(JSON.stringify(a));
    const add = (k) => { const have = new Set(o[k].map(x => x.id)); b[k].forEach(x => { if (!have.has(x.id)) o[k].push(x); }); };
    add('exercises'); add('sets'); add('games'); add('foods');
    const d = new Set(o.profile.weights.map(w => w.date));
    b.profile.weights.forEach(w => { if (!d.has(w.date)) o.profile.weights.push(w); });
    if (!o.plan) o.plan = b.plan;
    if (o.settings.sports || b.settings.sports) o.settings.sports = Object.keys(SPORTS).filter(k => (a.settings.sports || []).includes(k) || (b.settings.sports || []).includes(k));
    for (const k in b.days) if (!o.days[k]) o.days[k] = b.days[k];
    // Eine laufende Pause aus der Sicherung gilt nur, wenn es hier noch keine Pausen gibt. Sie könnte längst vorbei sein.
    for (const p of b.breaks) if ((p.to || !a.breaks.length) && !o.breaks.some(x => x.from === p.from)) o.breaks.push(p);
    o.weekGoal = { ...b.weekGoal, ...o.weekGoal };
    // Sockel der alten Punkte: der frühere Umstieg gilt, bei gleichem der höhere.
    const x = o.settings, y = b.settings;
    if (y.from && (!x.from || y.from < x.from || (y.from === x.from && y.base > x.base))) { x.from = y.from; x.base = y.base; }
    for (const k of ['height', 'trainingAge', 'reach', 'sex', 'born']) if (o.profile[k] == null) o.profile[k] = b.profile[k];
    return o;
  };

  const L = { KCAL, AIMS, energy, kcalPlan, kcalCheck, recall, packPlan, readPlan, takePlan, proteinDay, proteinMonth, sleepDay, sleepMonth, stretchDay, stretchMonth, stretchStreak, SPORTS, gameSport, sportsOf, setSports, DAYS, wd, eff, goalOf, restDay, isRest, full, dayPlan, fixDay, howOf, isBlock, flowItems, countSets, dayItems, emomItems, isBody, emomSets, trainState, proteinGoal, goals, okList, sync, nightFix, dayOf, isNight, onBreak, startBreak, endBreak, dayStreak, planHints, GOALS, REP_LIMITS, MUSCLES, HELP, WEEK_SETS, WEEK_DAYS, RANKS, RP, isQuality, dstr, pdate, addDays, diffDays, weekStart, isDate, factor, maxReps, bwAt, share, setLoad, setE1, setsOf, sessionsOf, estimate, cfg, plan, status, queue, weekMuscles, weekSets, series, stalled, points, WP, weekScore, trained, settle, rankOf, streak, exRank, uid, blank, clean, merge, nf, kgx, jumpCap, contactsOn, rnd };
  root.L = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);
