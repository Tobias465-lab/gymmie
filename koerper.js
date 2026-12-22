/* Körperansicht: Rang pro Muskel, eigene Zeichnung und Vergleich mit Freunden. */
(function (root) {
  'use strict';
  const L = root.L || (typeof require !== 'undefined' ? require('./logic.js') : null), D = root.D || (typeof require !== 'undefined' ? require('./data.js') : null);
  const { MUSCLES, RANKS } = L;

  /* ---------- Vergleichswerte ----------
     Maximalkraft geteilt durch Körpergewicht, Silber bis Gymmie, für einen Mann mit 85 kg zwischen 20 und 35.
     Bankdrücken, Kniebeuge und Kreuzheben: Gymmie entspricht den besten 10 % bei Wettkämpfen (van den Hoek 2024).
     Alles andere sind Faustregeln der App. Eine Zahl = Stufe Gymmie, die anderen Stufen sind feste Anteile davon.
     m: Maschine oder Kabel, je nach Studio verschieden schwer. one: wenn das Gewicht einer Kurzhantel eingetragen ist. r: Wiederholungen statt Gewicht. */
  const PART = [.25, .4, .55, .7, .85, 1];
  const REF = {
    bench: { b: 1.95 }, squat: { b: 2.83 }, deadlift: { b: 3.25 }, trapbar: { b: 3.25 }, rdl: { b: 2.7 }, hipthrust: { b: 3.3 },
    pullup: { b: [1, 1.15, 1.35, 1.55, 1.75, 2] }, dip: { b: [1, 1.25, 1.5, 1.75, 2, 2.3] }, pushup: { b: 2.2, m: 1 },
    ohp: { b: 1.1, one: .5 }, kbshoulder: { b: .5 }, landmine: { b: .7 }, incline: { b: .75 }, chestpress: { b: 2, m: 1 }, butterfly: { b: 1.4, m: 1 },
    latraise: { b: .36 }, facepull: { b: .95, m: 1 }, revfly: { b: 1.1, one: .33, m: 1 }, extrot: { b: .3, m: 1 },
    row: { b: 1.65, m: 1 }, widerow: { b: 1.6, m: 1 }, pulldown: { b: 1.6, m: 1 }, pullover: { b: .9, m: 1 }, shrug: { b: 2.8, one: 1.1 },
    curl: { b: .95, one: .45 }, preacher: { b: .85 }, hammer: { b: .95, m: 1 }, revcurl: { b: .7 }, wrist: { b: .9, m: 1 },
    triext: { b: 1.1, m: 1 }, tri1: { b: .5, m: 1 }, ohtri: { b: .95, m: 1 },
    bss: { b: 1.6, one: .7 }, stepup: { b: .6 }, hack: { b: 3, m: 1 }, legpress: { b: 4.9, m: 1 }, legext: { b: 2, m: 1 }, legcurl: { b: 1.25, m: 1 }, adductor: { b: 1.9, m: 1 },
    calf: { b: 3, m: 1 }, soleus: { b: 2.4, m: 1 }, cablecrunch: { b: 1.6, m: 1 }, sidebend: { b: .75 },
    legraise: { r: [3, 6, 10, 15, 20, 28] }, nordic: { r: [1, 3, 5, 8, 12, 16] }, copen: { r: [4, 8, 12, 18, 25, 35] }
  };
  const LEGS = new Set(['quads', 'hams', 'glutes', 'adds', 'calves', 'lowback']);
  // Verhältnis Frauen zu Männern bei den besten 10 % (van den Hoek 2024): Bankdrücken 1,35 / 1,95, Kniebeuge und Kreuzheben rund 0,8.
  const SEX = { m: { up: 1, low: 1, kg: 85 }, w: { up: .69, low: .81, kg: 70 } };
  SEX.x = { up: (1 + SEX.w.up) / 2, low: (1 + SEX.w.low) / 2, kg: (SEX.m.kg + SEX.w.kg) / 2 };
  // Anteil der Kraft im besten Alter, dazwischen gerade Linien
  const AGE = [[14, .7], [16, .82], [18, .93], [20, 1], [35, 1], [47, .9], [60, .77], [70, .7], [80, .6]];
  const DAYS = 90;

  const ageF = a => { if (a == null) return 1; if (a <= AGE[0][0]) return AGE[0][1]; for (let i = 1; i < AGE.length; i++) { const [x, y] = AGE[i], [u, v] = AGE[i - 1]; if (a <= x) return v + (y - v) * (a - u) / (x - u); } return AGE[AGE.length - 1][1]; };
  const ageOf = (st, today) => st.profile.born ? Number(today.slice(0, 4)) - st.profile.born : null;
  /* Fairer Maßstab: Kraft wächst nicht im gleichen Maß wie das Körpergewicht, sondern etwa mit Gewicht hoch 2/3.
     Deshalb brauchen Leichte etwas mehr und Schwere etwas weniger vom eigenen Körpergewicht. */
  const scale = (st, ex, bw, today) => { const s = SEX[st.profile.sex] || SEX.x; return (LEGS.has(ex.muscles[0]) ? s.low : s.up) * ageF(ageOf(st, today)) * Math.cbrt(s.kg / bw); };
  const isOne = (ex, ref) => !!ref.one && (ex.per ? ex.per === 'one' : ex.lib === 'curl' || ex.lib === 'bss');
  const refOf = ex => ex.goal === 'jump' || ex.goal === 'power' ? null : Object.hasOwn(REF, ex.lib || '') ? REF[ex.lib] : ex.std && ex.std.length === 6 ? { b: ex.std } : null;

  /* 0 bis 1 ist Bronze, 1 bis 2 Silber, ab 6 Gymmie */
  const score = (v, std) => { let i = 0; while (i < 6 && v >= std[i] - 1e-9) i++; if (i === 6) return 6 + Math.min(.99, (v / std[5] - 1) / .15); const lo = i ? std[i - 1] : 0; return i + Math.min(.99, Math.max(0, (v - lo) / (std[i] - lo))); };
  const rankI = s => Math.min(6, Math.floor(s));

  /* Beste Leistung der letzten 90 Tage, sonst die letzte ältere, sonst die Startwerte */
  function best(st, ex, today, ref) {
    const val = s => {
      if (ref.r) return { v: s.reps, s };
      const rir = s.rir == null ? 0 : s.rir, n = s.reps + rir, e1 = L.setLoad(ex, s) * L.factor(Math.min(30, n));
      return { v: e1, s, rough: n > 12 || rir > 4 };
    };
    const pick = l => { const c = l.map(val).filter(x => x.v > 0), g = c.filter(x => !x.rough), u = g.length ? g : c; return u.length ? u.reduce((a, b) => b.v > a.v ? b : a) : null; };
    const all = L.setsOf(st, ex.id).filter(s => s.date <= today), late = pick(all.filter(s => L.diffDays(s.date, today) < DAYS));
    if (late) return { ...late, date: late.s.date };
    const dates = all.map(s => s.date).sort(), last = dates[dates.length - 1], old = last && pick(all.filter(s => s.date === last));
    if (old) return { ...old, date: last, old: true };
    const e = !ref.r && L.estimate(st, ex, today); return e ? { v: e.e1, date: e.date, start: true } : null;
  }
  function exRank(st, ex, today) {
    const ref = refOf(ex); if (!ref) return null;
    const b = best(st, ex, today, ref); if (!b) return null;
    if (ref.r) { const s = score(b.v, ref.r), i = rankI(s); return { ex, s, i, name: RANKS[i].name, v: b.v, next: i < 6 ? ref.r[i] : null, reps: true, rough: !!b.old, old: b.old, date: b.date }; }
    const bw = L.bwAt(st, b.date || today); if (!bw) return null;
    const one = isOne(ex, ref), base = one ? ref.one : ref.b, k = scale(st, ex, bw, today), std = (Array.isArray(base) ? base : PART.map(p => p * base)).map(x => x * k);
    const v = b.v / bw, s = score(v, std), i = rankI(s);
    return { ex, s, i, name: RANKS[i].name, v, e1: b.v, next: i < 6 ? std[i] : null, bw, one, ask: !!ref.one, mach: !!ref.m, rough: !!(b.rough || b.old || b.start), old: b.old, prov: b.start, date: b.date };
  }
  /* Konkretes Ziel für die nächste Stufe, als Satz mit 5 Wiederholungen */
  function target(r) {
    if (r.next == null) return null; if (r.reps) return r.next + ' Wiederholungen';
    const q = r.ex.step || 2.5, w = Math.ceil((r.next * r.bw / L.factor(5) - r.bw * L.share(r.ex)) / q - 1e-6) * q;
    return L.kgx(r.ex, w) + ' × 5';
  }
  /* Pro Muskel zählt die beste Übung. Zuerst freie Gewichte und Körpergewicht, dann Maschinen, zuletzt Übungen, bei denen der Muskel nur mithilft. */
  function muscles(st, today) {
    const list = st.exercises.filter(e => !e.archived || st.sets.some(s => s.exId === e.id)).map(e => exRank(st, e, today)).filter(Boolean), o = {};
    for (const m of Object.keys(MUSCLES)) {
      const main = list.filter(r => r.ex.muscles.includes(m)), help = list.filter(r => r.ex.secondary.includes(m)), sure = r => !r.mach && !r.rough;
      const use = [main.filter(sure), main.filter(r => !r.rough), main, help].find(l => l.length); if (!use) continue;
      const top = use.reduce((a, b) => b.s > a.s ? b : a);
      o[m] = { s: top.s, i: top.i, by: top, only: use === help, about: !main.some(sure), main: main.sort((a, b) => b.s - a.s), help };
    }
    return o;
  }
  /* Stärker und schwächer immer im Vergleich zum eigenen mittleren Muskel, erst ab 4 Muskeln */
  function balance(map) {
    const l = Object.keys(map).filter(m => !map[m].only).map(m => [m, map[m].s]).sort((a, b) => b[1] - a[1]); if (l.length < 4) return null;
    const h = l.length >> 1, mid = l.length % 2 ? l[h][1] : (l[h - 1][1] + l[h][1]) / 2;
    return { up: l.filter(x => x[1] - mid >= .5).slice(0, 3).map(x => x[0]), down: l.filter(x => mid - x[1] >= .5).slice(-3).reverse().map(x => x[0]) };
  }
  /* Was Freunde bekommen: nur die Stufe pro Muskel, kein Gewicht, kein Alter, kein Geschlecht */
  function share(st, today) { const m = muscles(st, today), o = {}, a = []; for (const k of Object.keys(m)) { o[k] = Math.round(m[k].s * 100) / 100; if (m[k].about) a.push(k); } return Object.keys(o).length ? { m: o, a } : null; }
  const fromShare = d => { const o = {}; if (d && d.m) for (const k of Object.keys(d.m)) if (Object.hasOwn(MUSCLES, k)) o[k] = { s: d.m[k], i: rankI(d.m[k]), about: (d.a || []).includes(k) }; return o; };

  /* ---------- Figur ----------
     Zwei Bilder (koerper-vorne.webp, koerper-hinten.webp) mit Licht und Schatten, darüber die Muskelflächen als Pfade in Zehntel-Einheiten.
     Form aus BodyParts3D (CC BY 4.0, siehe lizenzen.txt), für Gymmie verändert. */
  const SIDES = [
    { img: 'koerper-vorne.webp', tags: ['fdelt', 'sdelt', 'chest', 'neck', 'biceps', 'core', 'obliq', 'quads', 'adds', 'forearms'], parts: {
      fdelt: 'M273 721l0 8 34 24 88 31 76 42 52 60 60 96 29 26 15 24 6-3-6-117-15-81-26-44-24-29-44-24-26-7-5-8-8 2-32-21-80-2-14 10-44 0-31 8zM-267 724l-8-8-32-8-44 0-13-10-81 2-23 13-5 8-42 13-42 24-26 29-26 44-16 81-5 117 5 3 16-24 29-26 60-96 52-60 75-42 89-31 34-21z',
      sdelt: 'M489 719l8 10 16 3 54 28 26 37 21 39 11 44 8 68 2 81-5 8 16 26 7 0 16-26 13-10 0-11 11-18 10-37 3-62-16-58-39-60-50-47-49-15zM-484 716l-23 5-42-2-50 15-49 47-39 60-16 58 3 62 10 37 10 18 0 11 13 10 16 26 8 0 16-26-6-8 3-81 8-68 10-44 21-39 29-37 52-28 21-5 8-6z',
      chest: 'M-570 967l0 5 37-16 18-3 26 11 21 16 5 18 23 18 21 39 11 32 0 13 28 70 66 78 78 79 8 0 5-6-3-21 6-60-13-18 44-31 42-3 10-5 18 5 13-18 55-29 24-28 10-60 16-16 10 3 8 7 13 50 0 16 23 28 55 29 13 18 19-5 10 5 42 3 44 31-13 18 5 60-2 21 5 6 8 0 78-79 65-78 26-63 13-52 21-39 26-21 5-18 19-13 26-11 10 0 45 19-3-11-18-23-26-47-60-68-66-36-99-37-26-16-5-10-21 5-10-2-32 20-23-2-26-11-34 0-21 24-21 13-8 0-7 8-34 70 0 31-13 24 0 21 10 23-13 32 3 31-16 16-11-3-10-13 3-31-13-32 10-23 0-21-13-24 0-31-10-16-8-26-13-18 0-8-11-10-8 0-20-13-21-24-47 3-13 8-24 2-26-18-34-5-8 10-36 21-89 32-65 36-52 57z',
      neck: 'M-361 700l5 6 44 0 32 7 18 11 31 3 8-19 47-31 21-21 13-5 5 5 0 8-13 18 3 16-13 21 0 15 36-2 11 5 7-10 19-8 20 5 8 13 3 18-13 16 10 16 0 7 13 16 21-13 13-18 0-13-15-29-11-70-26-94 8-29-71-55-5 0 8 37 0 31-16 31-26 32-47 31-52 26-62 16-29 2zM364 700l-5-5-16 0-76-18-52-26-47-31-15-16-26-47-3-10 10-50-2-10-73 57 8 29-21 70-16 94-16 29 0 13 13 18 21 13 13-16 11-23-13-16 2-18 8-13 21-5 18 8 8 10 13-5 34 2 0-15-13-21 3-18-13-19 5-8 21 8 34 32 26 15 7 19 32-3 18-11 31-7 45 0z',
      biceps: 'M513 956l-29 13-13 13-5 18 15 11 11 23-3 50 8 91-18 18 10 66 5 5 6-3 15 8 18 34-2 29 5 49 42 86 36 29 63 60 8 3 5-8 5-50 18-47 11-65 5-5-8-104-18-102-10-8-19-37-13-36 0-13-15-18-32-53-47-44-34-13zM-510 956l-21 0-34 13-47 44-44 68 0 11-16 41-18 37-10 8-19 102-8 104 6 5 10 65 18 47 11 58 5 0 65-63 37-29 42-86 5-49-3-29 13-26 11-10 10-6 5 3 5-5 11-66-18-18 7-91-2-50 10-23 16-8-5-21-13-13z',
      triceps: 'M494 1264l3 29 16 49 0 37 7 39 21 55 8 2 21-21-37-78-5-49 3-29-11-21-10-10zM-492 1264l-10 0-18 18-8 16 0 68-37 88 18 21 8-2 21-55 8-39 0-37 16-49zM672 1081l-8 6 0 15 13 37 21 36 2-36-10-47-8-11zM-669 1081l-11 0-7 11-11 47 3 36 21-36 15-42 0-10z',
      core: 'M-72 1149l-28 18-21 26-11-7-21 5-34 0-44 29 0 7 13 19-5 21 3 106 18 66 8 94 13 39 0 81 10 47-13 52-3 34 6 78 15 57 24 55 23 26 55 86 3 13-8 16 0 10 13 13 34 8 8-8 5-28 13-5 10 10 3 23 8 8 10 0 24-8 13-13 0-10-8-16 3-13 54-86 24-26 23-55 16-57 5-78-2-34-14-52 11-47 0-81 13-39 8-94 18-66 3-106-6-21 13-19 0-7-44-29-34 0-21-5-10 7-21-26-29-18-7 0-3 13-8 11-21-3-8 8-2 626-5 96-11 11-16 0-10-11-5-96-3-196 5-21-5-409-8-8-20 3-8-11-3-13z',
      obliq: 'M-4 2109l-5 5-8 32 37 0-8-32-5-5zM-14 1880l0 23 5 5 21 0 5-5 0-23-13 5zM-48 1139l-13 10 2 18 6 6 18-6 13 13 2 149 3-115 16-15 10 2 11 13 2 115 3-149 13-13 18 6 5-6 3-18-8-8-10-2-6 15-26 26-15 6-11-6-26-26-5-15zM411 1107l-31 68-66 78-70 71-18 8-3 55-16 46-7 94-13 40 0 80-11 47 0 19 11 31 5 47-5 68-16 57-29 65-23 26-50 79-2 21 10 18 36-13 37 0 70-68 24-34 42-42 5-10 21-8 10-10 13-29 3-31 15-34 0-32-7-36-29-50-8-23-2-32 13-70 13-31 23-105 24-70 5-55 13-23 13-47 8-13-11-19 11-39 0-31-16-18 8-19zM-408 1105l0 28 8 19-16 18 0 31 10 39-10 19 34 83 5 55 24 70 23 105 13 31 13 70-3 32-7 23-29 50-8 36 0 32 16 34 2 31 13 29 11 10 18 5 8 13 42 42 23 34 71 68 36 0 37 13 10-18-3-21-49-79-24-26-28-65-16-57-5-68 2-34 14-44 0-19-11-47 0-80-13-40-8-94-18-65 0-36-18-8-71-71-65-78z',
      glutes: 'M353 1801l3 39-16 34-5 39 16-5 5 5 0 8 16 3 0 10-24 66-5 52 0 96 16 24 23 23 13 3 21 18 8-8 13-88 0-42-16-68 3-21-18-68-21-47 5-34-8-13zM-351 1801l-36 39 5 34-26 66-11 39 0 31-13 50-2 41 5 58 8 26 0 18 8 13 20-18 13-3 24-23 16-24 0-96-6-52-23-66 0-10 16-3 0-8 5-5 15 5-5-39-15-34z',
      quads: 'M103 3095l8-5 8 13 28 26 47 24 60-32 24 0 18 6 21 15 10 24 0 10-7 16-13 13-34 21-29-6-31-15-6 5 8 16 5 49-10 13-13 3-29-16-28-26-34-57-6-21zM-98 3095l0 76-5 21-34 57-29 26-28 16-13-3-11-13 5-49 8-16-5-5-31 15-29 6-34-21-13-13-8-16 0-10 11-24 21-15 18-6 23 0 60 32 47-24 29-26 10-16zM361 1780l-13 0 0 8 32 34 13 24-8 26 23 55 19 67-3 21 16 68 0 31-13 89-8 13-8 0-18-18-16-5-26-29-11-21 0-86 6-52 26-76-3-8-10 3-6-5 0-8-5-3-21 19-13 23 11 16 0 7-26 68-37 128-10 24-13 15 2 19-21 62-20 50-16 52-52 115-21 65-8 49-21 73-8 84-10 50-5 80-8 8 5 120 8 8 8 55-5 44 15 76 65 99 45 94 8-5 2-42 8-13 10-5 24 7 8-2 36-60 21-8 47-34 16-154 8-10-3-8 16-50 52-130 26-117 13-87 5-78-2-128-37-200 3-63 7-26 11-76 0-91-5-50-21-78-26-55-26-41zM-359 1780l-31 27-26 41-26 55-21 78-5 50 0 91 10 76 8 26 3 63-37 200-3 128 6 78 13 87 26 117 52 130 16 50-3 8 8 10 10 120 8 34 44 34 21 8 37 60 8 2 18-7 16 5 7 13 3 42 10 5 42-94 65-99 16-76-5-44 8-55 8-8 5-120-8-8-5-80-11-50-8-84-20-73-8-49-21-65-52-115-16-52-21-50-18-55 0-28-13-13-11-24-36-128-26-68 0-7 10-16-13-23-21-19-5 3 0 8-5 5-11-3-2 8 26 76 5 52 0 86-10 21-26 29-16 5-18 18-13-8-13-78 0-65 13-50 0-31 10-39 29-73-8-26 21-32 23-23 0-11z',
      hams: 'M380 3087l-6 6-5 36-2 58-11 67 11 8 18 3 5-146zM-377 3087l-10 32 5 146 18-3 13-8-10-44-11-117z',
      adds: 'M90 3236l3 13 31 58 0 10 10 8 24 44 15 44 6 6 8-3 2-5-39-89-39-55-16-31zM-87 3236l-6 0-15 31-39 55-32 68-5 21 5 8 8-6 16-44 23-44 11-8 0-10 31-58zM155 2112l-15 5-32-3-31 11-16 15-28 8-3 8 5 11-8 15-15 13 5 11 0 36 13 63-10 198 5 232 10 94 16 84 5-3 5-78 11-50 8-83 20-73 8-50 37-104 42-89 10-39 42-112 0-26-21-11zM-153 2112l-62 83-21 11 0 23 52 154 42 89 36 104 8 50 21 73 8 83 10 50 6 78 5 3 15-84 11-94 5-232-10-198 13-63 0-36 5-11-16-13-8-15 6-11-6-10-18-3-34-23-21-6-31 3z',
      calves: 'M127 3320l-27 117-5 107 16 99 21 57 2 34 29 99 8-57 0-49 5-29 13-26 16-214-8-45-13 6-11-6-18-49-21-39zM-124 3320l-8 5-15 28-24 60-5 6-18-6-8 45 15 214 11 18 8 37 0 49 8 57 28-99 3-34 21-57 15-99-5-107z',
      forearms: 'M729 1387l-8 44-23 65-5 50-8 13-11-3-65-63-21-13-15-20-8 0-13 15-13 3-8 8-5 15 0 157 26 104 49 105 50 88 21 68 5 34 138 0-18-68-3-65 32-146 0-91-8-92-13-57-26-71-39-73zM-727 1387l-10 7-39 73-26 71-13 57-8 92 0 91 31 146-2 65-19 68 139 0 5-34 21-68 49-88 50-105 26-104 3-71-6-47 3-39-5-15-8-8-13-3-8-13-10-5-19 23-21 13-67 66-8 0-5-6-8-57-18-47z'
    } },
    { img: 'koerper-hinten.webp', tags: ['rdelt', 'upback', 'lats', 'cuff', 'triceps', 'lowback', 'glutes', 'hams', 'calves', 'forearms'], parts: {
      sdelt: 'M505 721l15 21 19 5 57 32 44 44 19 37 10 33 11 53 2 57 5 3 16-45 3-62-11-45-21-41-23-32-50-47-49-15zM-502 721l-47-2-50 15-49 47-24 32-21 41-10 45 3 62 15 45 5-3 3-57 10-53 11-33 18-37 34-36 37-24 31-16 21-5 10-10z',
      rdelt: 'M312 805l0 18 28 26 63 29 37 23 23 21 5 13 16 18 29 16 39 31 18 3 68 37 36 28 6 0 2-65-5-63-16-70-18-42-52-52-47-26-37-13-18 16-49 0-34 5-29 15-34 11zM-309 805l-31-21-34-11-29-15-31-5-53 0-18-16-36 13-47 26-52 52-19 42-15 70-6 63 3 65 5 0 37-28 68-37 18-3 21-18 47-29 18-20 5-13 21-19 37-23 62-29 29-26z',
      neck: 'M-312 687l11 3 122-18 131-37 52-5 47 5 130 37 133 18-21-8-13 0-65-31-47-31-26-32-18-41 29-139-300 0-3 13 18 66 11 60-19 41-26 32-47 31-65 31z',
      upback: 'M1 1220l6 5 0 125-6 5-5-5 0-125zM-494 716l-8 8 0 16 10 10 52 0 32 5 73 32 28 20-2 19-11 5-13 18 58 144 31 52 0 13 21 21 102 161 75 107 45 107 5 0 18-49 26-58 76-107 102-161 18-16 3-18 31-52 57-144-2-8-21-15-3-19 29-20 44-16 29-16 34-5 49 0 13-16-2-10-8-8-63-8-15-10-26 0-16 5-13-5-162-21-146-39-47-5-62 5-147 39-161 21-13 5-16-5-26 0-16 10z',
      lats: 'M437 948l-18 3-47 34-115 62-8 0-2 13-21 19-152 234 84 173 29 91 2 78-18 65-21 47 3 11 41 0 11 8 5-3 0-8 13-18 5-18 11-94 13-39 34-68 60-97 21-41 13-13 2-14 86-164 3-10-8-11-3-60 8-18 3-97-5-7-6-34zM-434 948l-21 21-13 44 2 92 11 34-5 18 0 31-8 11 2 10 76 144 13 34 13 13 21 41 60 97 34 68 13 39 10 94 6 18 13 18 0 8 5 3 13-8 39 0 3-11-21-47-19-65 3-78 29-91 83-173-151-234-18-16-6-16-7 0-115-62-47-34z',
      cuff: 'M463 925l-18-18-47-32-50-23-13 0-55 135-20 34-8 24 10 0 105-58 46-34 19-7 5 2 13-13 16-2zM-460 925l0 8 13 2 13 13 5-2 18 7 47 34 104 58 11 0 0-8-29-50-55-135-13 0-49 23-47 32z',
      triceps: 'M476 951l-18 13 15 55-2 86-8 18 3 68 15 13 6 44 26 94 0 37 7 39 21 49 0 8-8 11 16 7 21 27 16 7 15 0 13-7 45 2 10-10 5-26 24-34 5-29-18-36 2-19 19-36-3-19 5-28 0-68-8-44 0-34-15-60-13-13-39-29-66-34-20-5-40-31zM-473 951l-11 2-60 45-21 5-65 34-39 29-13 13-16 60 0 34-8 44 0 68 6 28-3 19 18 36 3 21-18 34 5 29 23 34 3 21 13 15 44-2 13 7 16 0 13-5 23-29 16-7-8-11 0-8 21-49 8-39 0-37 26-94 5-44 16-13 0-29 5-18-10-44-3-81 16-55z',
      obliq: 'M377 1389l-13 16-21 42-60 96-29 57-13 40-8 78-7 29 0 13 18 7 29 0 7 6 29 2 29 16 8 0-3-16-26-47-8-23-2-32 13-70 13-31 23-105 24-70zM-374 1389l-3 8 24 70 23 105 13 31 13 70-3 32-7 23-26 47 0 16 5 0 28-16 29-2 8-6 29 0 21-7-11-42-8-78-13-40-28-57-60-96-21-42z',
      lowback: 'M-74 1319l-79 161-15 42-16 65 0 73 37 115-6 5-41 0-8 11 21 0 10 5 50 50 13 39-3 31 8 16 5 73 37 52 10 8 8-3 0-18 23-29 0-18 6-10 18-8 13 8 5 10 0 18 18 18 6 11-3 13 10 8 14-11 36-52 5-75 5-8-2-34 13-39 49-50 11-5 21 0-8-11-42 0-5-5 37-115-3-88-29-92-78-161-5 0-26 34-42 101-5 0-42-101-26-34z',
      glutes: 'M-369 1817l-21 31-29 86-5 39 3 74 13 73 21 49 10 44 3 66 7 36 19 47 21 86 7 13 29-60 42-54 26-14 26 0 24 11 70-31 39-29 26-13 16 0 8-29 0-36 7-8 16 0 8 8 0 36 8 29 10-3 29 13 29 24 60 31 26 8 21-11 26 0 26 14 41 54 27 60 7-5 6-26 10-23 0-16 31-94 6-84 13-49 20-50 8-36 6-68-3-68-16-55-21-49-39-45-8 0-18-13-36-5-8-5-31 0-3 10-8 8-10 3-16-5-8 7 3 19-16 18 0 34-5 10-21 19-31 15-16-2-8 36-2 55-50 70 8 13 3 19-11 13-21 8 0 7-10 16 0 31-5 11-16 10-16-5-10-16 0-31-11-16 0-7-20-8-11-13 3-19 8-13-47-67-6-73-7-21-16 2-31-15-21-19-6-10 0-34-15-18 2-19-7-7-16 5-10-3-8-8-3-10-31 0-8 5-37 5-13 11-13 2z',
      quads: 'M346 1778l-3 5 31 34 24 42 23 68 8 44-5 102-8 36-23 58-11 41-5 84-31 94 0 15-11 24-2 18-11 21 3 26 13 44 8 66 2 86 11 81-6 125 14 65 2 78 11 34 13-42 39-91 28-104 24-139 5-172-13-104-26-130 3-63 7-26 11-76 0-91-5-50-21-78-37-73-28-37-19-13zM-343 1778l-16 2-18 13-29 37-36 73-21 78-5 50 0 91 10 76 8 26 3 63-26 130-14 104 3 139 16 120 26 117 65 172 10-34 3-78 13-65-5-125 10-81 3-86 8-66 18-70-10-13-6-26-10-24-8-44-18-47-8-37-3-65-41-138-6-91 11-60 23-66 26-41 24-24z',
      hams: 'M87 2305l-13 68-18 52-16 102-7 15-13 0 0 84 5 96 13 5 8 16 21 117 7 113 0 109 13 91 16 58 16 36 8 8 2-44-5-29 10-36 29-58 44-57 19-39 18-8 13 8 36 57 40 37 20 41 8 29 11 91 15 16 6 0-8-21 5-143-23-89-3-78-13-65 5-126-10-81-8-135-16-73-26-65-49-63-16-8-37 0-21 8-78-39zM-85 2305l-8 0-78 39-21-8-36 0-16 8-49 63-21 49-19 73-7 65-3 86-10 81 5 126-13 65-3 78-23 89 5 143-8 21 10-3 11-13 10-91 8-29 21-41 39-37 37-57 13-8 18 8 18 39 45 57 33 68 6 21-6 57 3 21 8-8 16-36 15-58 13-91 0-109 8-113 21-117 5-13 16-8 5-96 0-84-10 0-11-15-15-102-19-52z',
      adds: 'M27 2725l-2 10 5 55 21 125 5 138 13 105 24 91 31 52 3-23-27-52-23-102-5-47-3-177-26-162-8-11zM-27 2725l-13 13-27 162-2 177-5 47-24 102-26 52 3 23 18-26 23-57 21-107 11-196 15-86 11-102zM40 2271l-15 2 5 32-10 232 5 5 5 0 8-10 15-102 19-52 15-71-28-28zM-35 2271l-24 10-23 21 0 18 13 58 18 52 16 102 13 10 5-5-10-185 0-47 5-32z',
      calves: 'M205 3056l-45 57-31 71-2 26 5 26 0 37-13 94-19 70-5 107 16 99 21 57 2 34 26 92 3-8-10-55 10-13 13-3 8 6 18 0 26-34 13-8 19 5 15 13 18 3 11 13-34 73-26 81 0 21 10-11 45-78 15-5 13 10 6-3 31-86 21-75 18-94 3-128-16-102-10-31 13-21 0-8-19-15-5-11-10-91-8-29-16-31-36-37-6 0-20 29-8 21-21 10-13-10zM-202 3056l-26 68-13 10-21-10-8-21-21-29-5 0-37 37-15 31-8 29-11 91-23 29 13 26-10 31-16 102 3 128 18 94 21 75 31 86 5 3 13-10 16 5 44 78 11 11 0-21-26-81-34-73 10-13 18-3 16-13 18-5 13 8 26 34 19 0 8-6 13 3 10 13-8 34 0 29 26-92 3-34 21-57 15-99-5-107-18-70-13-94 5-81-5-21-29-58z',
      forearms: 'M703 1334l-16 37 0 21 19 36-11 29-18 23-8 37 16 10 5 26-3 79-7 34-13 10-11-3-8-7-23-71 0-10-29-47 3-5-34-16-8-13-18-16-6 0-7 13 0 157 26 104 49 105 50 88 21 68 5 34 138 0-13-39-8-50 0-44 32-146 0-91-11-110-36-110-24-47-26-39-21-47zM-700 1334l-6 0-21 47-26 39-23 47-37 110-10 110 0 91 31 146-2 65-19 68 139 0 5-34 21-68 49-88 50-105 26-104 0-157-10-13-8 3-24 29-31 13 3 5-29 47 0 10-24 71-13 10-10-3-8-7-8-34-2-79 2-20 11-13 7-3-7-37-19-23-10-29 18-34 0-23z'
    } }
  ];

  let no = 0;
  /* map: { Muskel: { i, about } }. sides: 0 vorne, 1 hinten. act: Muskeln antippbar */
  function figure(map, sides, act, esc) {
    const id = 'kf' + ++no, tone = m => { const x = map[m]; return !x ? 'var(--kf0)' : x.about ? `url(#${id}s${x.i})` : `var(--r${x.i})`; }, W = act ? 320 : 212;
    // Geschätzte Ränge sind gestreift.
    const defs = [...new Set(Object.values(map).filter(x => x.about).map(x => x.i))].map(i => `<pattern id="${id}s${i}" width="50" height="50" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="50" height="50" fill="var(--kf0)"/><rect width="31" height="50" fill="var(--r${i})"/></pattern>`).join('');
    return `<svg class="kf" viewBox="0 -4 ${W * sides.length} 440" ${act ? `role="group" aria-label="Körper von ${sides[0] ? 'hinten' : 'vorne'}"` : 'aria-hidden="true"'}><defs>${defs}</defs>${sides.map((k, n) => `<g transform="translate(${W * (n + .5)} 0)"><image href="${SIDES[k].img}" x="-99.13" y="0" width="198.26" height="432"/><g transform="scale(.1)">${Object.entries(SIDES[k].parts).map(([m, d]) => `<path class="mu" d="${d}" style="fill:${tone(m)}" ${act ? `data-a="kmus" data-v="${m}"` : ''}><title>${esc(MUSCLES[m])}${map[m] ? ', ' + RANKS[map[m].i].name : ''}</title></path>`).join('')}</g></g>`).join('')}</svg>`;
  }

  /* ---------- Ansichten ---------- */
  function create(c) {
    const { esc, nf, head, row, menu, fold, openSheet, closeSheet, rankImg, today, state, save, render, toast, $, ex } = c;
    let who = null, side = 0;
    const mine = () => muscles(state(), today());
    const friends = () => c.friends(), sharing = () => friends().filter(f => f.data && f.data.muscles);
    const names = l => l.map(m => MUSCLES[m]).join(', ');
    const rankTxt = r => r ? (r.about ? 'etwa ' : '') + RANKS[r.i].name : 'Keine Daten';
    const needsMe = () => { const p = state().profile; return !p.sex || !p.born; };

    const card = () => { const m = mine(), n = Object.keys(m).length, b = balance(m); return `<button class="kcard" data-a="tab" data-v="koerper"><span class="grow"><b>Dein Körper</b><span class="small mute">${!n ? 'Dein Rang für jeden Muskel. Es fehlen noch Sätze.' : b && b.up.length ? 'Am stärksten: ' + MUSCLES[b.up[0]] + (b.down.length ? '<br>Am schwächsten: ' + MUSCLES[b.down[0]] : '') : 'Dein Rang für jeden Muskel'}</span></span>${figure(m, [0, 1], false, esc)}</button>`; };

    /* Kärtchen neben der Figur: oben die stärksten, unten die schwächsten Muskeln dieser Seite */
    const tags = map => {
      const l = SIDES[side].tags.filter(m => map[m] && !map[m].only && !L.HELP.has(m)).sort((a, b) => map[b].s - map[a].s), n = l.length, pick = n > 3 ? [l[0], l[1], l[n - 1], l[n - 2]] : l;
      return pick.map((m, i) => `<button class="ktag k${i}" data-a="kmus" data-v="${m}"><span><span>${MUSCLES[m]}</span><b style="color:var(--r${map[m].i})">${RANKS[map[m].i].name}</b></span><img src="${rankImg(map[m].i)}" alt=""></button>`).join('');
    };
    function view() {
      const fr = sharing(), f = who && fr.find(x => x.id === who), my = mine(), map = f ? fromShare(f.data.muscles) : my, b = balance(map); if (!f) who = null;
      const legend = [...RANKS.keys()].map(i => `<span><i style="background:var(--r${i})"></i>${RANKS[i].name}</span>`).join('') + (Object.values(map).some(x => x.about) ? '<span><i class="str"></i>Geschätzt</span>' : '') + '<span><i style="background:var(--kf0)"></i>Keine Daten</span>';
      const li = Object.keys(MUSCLES), known = li.filter(m => map[m]), order = l => l.sort((x, y) => map[y].s - map[x].s);
      const item = m => `<button class="mrow" data-a="kmus" data-v="${m}"><span class="grow">${MUSCLES[m]}</span><span class="mv">${rankTxt(map[m])}</span>${map[m] ? `<img src="${rankImg(map[m].i)}" alt="" width="30" height="30">` : ''}</button>`;
      const cmp = () => { const l = li.filter(m => my[m] || map[m]), up = l.filter(m => my[m] && map[m] && my[m].i > map[m].i).length, dn = l.filter(m => my[m] && map[m] && my[m].i < map[m].i).length;
        const cell = (a, o) => `<td${a && o && a.i > o.i ? ' class="win"' : ''}>${a ? rankTxt(a) : '–'}</td>`;
        return `<h2>Du und ${esc(f.name)}</h2><p class="mute">${up || dn ? `Du bist bei ${up} ${up === 1 ? 'Muskel' : 'Muskeln'} vorne, ${esc(f.name)} bei ${dn}.` : l.some(m => my[m] && map[m]) ? 'Ihr habt überall denselben Rang.' : 'Ihr habt noch keinen Muskel gemeinsam eingetragen.'}</p><div class="card" style="margin-top:10px"><table class="kcmp"><tr><th>Muskel</th><th>Du</th><th>${esc(f.name)}</th></tr>${l.map(m => `<tr><td>${MUSCLES[m]}</td>${cell(my[m], map[m])}${cell(map[m], my[m])}</tr>`).join('')}</table></div>`; };
      return `<div class="top"><button class="x" data-a="tab" data-v="fortschritt" aria-label="Zurück zum Fortschritt">‹</button><h1 class="grow">${f ? esc(f.name) : 'Dein Körper'}</h1></div>
        ${fr.length ? `<div class="chips" style="margin-bottom:12px"><button data-a="kwho" data-v="" aria-pressed="${!f}">Du</button>${fr.map(x => `<button data-a="kwho" data-v="${esc(x.id)}" aria-pressed="${f === x}">${esc(x.name)}</button>`).join('')}</div>` : ''}
        <div class="kstage"><div class="kfig">${figure(map, [side], true, esc)}${tags(map)}</div><div class="kside">${['Vorne', 'Hinten'].map((n, i) => `<button data-a="kside" data-v="${i}" aria-pressed="${side === i}">${n}</button>`).join('')}</div><div class="kleg">${legend}</div></div>
        ${f ? '' : known.length ? '' : '<p style="margin:12px 2px">Trag bei einer Kraftübung einen Satz ein, dann bekommt der Muskel Farbe. Tippe auf einen Muskel, um passende Übungen zu sehen.</p>'}
        ${b && (b.up.length || b.down.length) ? `<div class="stats two" style="margin-top:10px"><div><span>${f ? 'Stärker' : 'Stärker als dein Schnitt'}</span><p>${names(b.up) || 'Keiner'}</p></div><div><span>Schwächer</span><p>${names(b.down) || 'Keiner'}</p></div></div>` : known.length && !f ? `<p class="small mute" style="margin:10px 2px">${b ? 'Deine Muskeln sind ziemlich gleich stark.' : 'Ab 4 Muskeln siehst du hier, wo du stärker und schwächer bist.'}</p>` : ''}
        ${f ? cmp() : `<div style="margin-top:10px">${needsMe() ? menu([row('kme', '', 'Geschlecht und Geburtsjahr', 'Ergänzen', false, 'Dann passen die Stufen besser zu dir')]) : ''}
          ${fold('k-all', 'Alle Muskeln', known.length + ' von ' + li.length, menu([...order(known), ...li.filter(m => !map[m])].map(item)))}
          ${friends().length ? c.sharesMuscles() ? fr.length ? '' : '<p class="small mute" style="margin:10px 2px">Von deinen Freunden teilt noch niemand die Muskelränge.</p>' : menu([row('sshare', '', 'Mit Freunden vergleichen', 'Freigeben', false, 'Freunde sehen deine Ränge erst, wenn du sie freigibst')]) : ''}
          ${fold('k-how', 'So wird gerechnet', '', how())}</div>`}`;
    }
    const how = () => { const p = state().profile, a = ageOf(state(), today()); return `<div class="small stack"><p>Aus deinem besten Satz der letzten ${DAYS} Tage schätzt Gymmie deine Maximalkraft. Die wird mit deinem Körpergewicht${p.sex || p.born ? ', deinem Geschlecht und deinem Alter' : ''} verglichen. Pro Muskel zählt deine beste Übung.</p>
      <p><b>Geschätzt</b> steht bei Maschinen und Kabeln, bei älteren Werten, Startwerten und mehr als 12 Wiederholungen. Auch, wenn der Muskel bei einer Übung nur mithilft.</p>
      <p><span class="ev study">Studienlage</span> Gymmie entspricht beim Bankdrücken, bei der Kniebeuge und beim Kreuzheben etwa den besten 10 % aus über 800.000 Wettkampf-Ergebnissen.</p>
      <p><span class="ev rule_">Faustregel</span> Die Stufen darunter, alle anderen Übungen und die Anpassung bei Jugendlichen hat Gymmie festgelegt. Der Rang ist ein Spiel, keine Messung deiner Muskeln.</p>
      <p class="mute">Gerechnet mit: ${nf(L.bwAt(state(), today()))} kg, ${p.sex === 'm' ? 'Mann' : p.sex === 'w' ? 'Frau' : 'Mitte aus Mann und Frau'}, ${a != null ? 'etwa ' + a + ' Jahre' : 'ohne Alter'}.</p>
      <p class="mute">Figur: BodyParts3D, © The Database Center for Life Science, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, für Gymmie verändert.</p></div>
      <div class="btns" style="margin-top:12px"><button class="btn" data-a="kme">Angaben ändern</button><button class="btn" data-a="tab" data-v="wissen">Quellen</button></div>`; };

    function musSheet(m) {
      const r = mine()[m], st = state(), t = today();
      const lib = D.LIB.filter(l => l.muscles.includes(m) && refOf({ ...l, std: l.std || null })).slice(0, 5);
      const tips = lib.length ? `<p>${r ? 'Genauer wird es mit' : 'Trag einen Satz ein bei'}: ${lib.map(l => esc(l.name)).join(', ')}.</p>` : '<p>Für diesen Muskel gibt es keine eigene Übung mit Vergleichswerten.</p>';
      if (!r) return openSheet(head(MUSCLES[m]) + `<p class="mute" style="margin-bottom:10px">Noch keine Daten für einen Rang.</p>${tips}`);
      const x = r.by, go = target(x), why = r.only ? 'Geschätzt, weil der Muskel bei ' + esc(x.ex.name) + ' nur mithilft.' : x.old ? 'Geschätzt, dein letzter Satz ist vom ' + c.dlong(x.date) + '.' : x.prov ? 'Geschätzt aus deinen Startwerten.' : x.rough ? 'Geschätzt aus einem Satz mit vielen Wiederholungen.' : x.mach ? 'Geschätzt, weil Maschinen und Kabel je nach Studio anders schwer sind.' : '';
      const fr = sharing().map(f => [f, fromShare(f.data.muscles)[m]]).filter(q => q[1]);
      const asks = r.main.filter(q => q.ask);
      openSheet(head(MUSCLES[m]) + `<div class="row"><img src="${rankImg(r.i)}" alt="" width="84" height="84"><div class="grow"><h3 style="font-size:28px">${RANKS[r.i].name}</h3><div class="bar"><i style="width:${Math.round((r.s - r.i) * 100)}%"></i></div><p class="small mute">${r.i < 6 ? 'Nächste Stufe: ' + RANKS[r.i + 1].name : 'Höchste Stufe'}</p></div></div>
        ${why ? `<p class="small mute" style="margin-top:10px">${why}</p>` : ''}
        ${go && !r.only ? `<div class="card" style="margin-top:14px"><p class="small mute">Für ${RANKS[r.i + 1].name} zum Beispiel</p><p><b>${esc(x.ex.name)}, ${go}</b></p></div>` : r.only ? `<div style="margin-top:12px">${tips}</div>` : ''}
        ${r.main.length ? `<h3 class="sec">Übungen</h3>${r.main.map(q => `<div class="setrow"><span>${esc(q.ex.name)}${q === x ? ' <span class="small mute">zählt</span>' : ''}</span><b>${q.name}</b></div>`).join('')}` : ''}
        ${asks.map(q => `<label class="f"><span>${esc(q.ex.name)}: Du trägst ein</span><select data-kper="${esc(q.ex.id)}|${m}"><option value="one" ${q.one ? 'selected' : ''}>Gewicht einer Kurzhantel</option><option value="both" ${q.one ? '' : 'selected'}>Gesamtgewicht, Stange oder Maschine</option></select></label>`).join('')}
        ${fr.length ? `<h3 class="sec">Freunde</h3>${fr.map(([f, q]) => `<div class="setrow"><span>${esc(f.name)}</span><b>${rankTxt(q)}</b></div>`).join('')}` : ''}`);
    }
    const meSheet = () => { const p = state().profile; openSheet(head('Für faire Stufen') + `<p class="mute">Bleibt auf deinem Gerät und in deiner Sicherung. Freunde sehen es nicht.</p><label class="f"><span>Geschlecht</span><select id="k-sex">${[['', 'Keine Angabe'], ['w', 'Frau'], ['m', 'Mann']].map(([v, n]) => `<option value="${v}" ${(p.sex || '') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="f"><span>Geburtsjahr</span><input id="k-born" inputmode="numeric" maxlength="4" value="${p.born || ''}"></label><p class="small mute" style="margin-top:8px">Ohne Angabe rechnet Gymmie mit der Mitte aus Mann und Frau und ohne Alter.</p><p class="err" id="k-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="kmesave">Speichern</button>`); };

    document.addEventListener('change', e => { const v = e.target.dataset && e.target.dataset.kper; if (!v) return; const [id, m] = v.split('|'), x = ex(id); if (!x) return; x.per = e.target.value; if (save()) { render(); musSheet(m); } });
    const actions = {
      kmus: musSheet, kme: meSheet, kside: v => { side = Number(v); render(); }, kwho: v => { who = v || null; render(); }, kfriend: v => { who = v; closeSheet(); c.open(); },
      kmesave: () => {
        const b = $('#k-born').value.trim(), y = Number(today().slice(0, 4)), n = b === '' ? null : Number(b);
        if (n != null && !(Number.isInteger(n) && n >= y - 100 && n <= y - 10)) { const e = $('#k-err'); e.textContent = 'Trag das Geburtsjahr mit 4 Ziffern ein, zum Beispiel ' + (y - 20) + '.'; e.hidden = false; return; }
        const p = state().profile; p.sex = $('#k-sex').value || null; p.born = n; if (!save()) return; closeSheet(); render(); toast('Gespeichert');
      }
    };
    return { card, view, actions };
  }
  const K = { REF, LEGS, scale, score, exRank, target, muscles, balance, share, fromShare, figure, create };
  root.Koerper = K;
  if (typeof module !== 'undefined' && module.exports) module.exports = K;
})(typeof window !== 'undefined' ? window : globalThis);
