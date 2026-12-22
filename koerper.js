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

  /* ---------- Zeichnung ----------
     Eigene Figur, eine Hälfte in Punkten (x ab der Mitte, y), die andere wird gespiegelt. Haare gehen über beide Seiten. */
  const SKIN = [
    '-4,12 12,14 18,26 17.5,40 14,51 7,60 -4,61',
    '-4,50 10,50 11,66 22,76 42,82 58,88 64,100 62,118 56,136 48,154 40,174 33,192 32,204 36,220 38,232 -4,240',
    '42,82 58,82 71,90 78,106 78,124 80,138 83,154 83,166 89,180 93,196 92,212 91,226 82,229 77,222 71,204 65,186 61,168 55,148 51,130 44,108',
    '80,223 91,222 97,232 98,245 91,254 82,253 76,243 77,231',
    '-2,226 18,208 36,208 45,228 48,254 45,282 40,304 37,320 39,334 44,352 42,374 35,396 32,414 41,428 39,434 15,434 15,420 17,398 12,374 11,354 13,336 12,318 9,294 4,266 -2,246'
  ];
  const FOREARM = ['64,167 71,163 77,177 81,194 82,212 78,216 72,198', '74,161 82,161 88,178 91,196 90,215 85,217 83,194'];
  const FRONT = {
    neck: ['2,64 8,57 10,67 6,77 2,81', '12,67 22,77 38,82 22,83.5 11,80.5 9,75'],
    chest: ['1.5,86 14,84.5 32,86 46,93 52,103 36,105 16,101 1.5,98', '1.5,100 16,103.5 36,107.5 52,105.5 50,118 40,127 24,128 8,122 1.5,117'],
    fdelt: ['37,83.5 50,84 59,92 62,106 57,118 53,108 47,94'],
    sdelt: ['53,83.5 65,87 75,99 77,116 70,127 65,122 64.5,106 60,92'],
    biceps: ['55,122 62,112 67,126 70,142 71,156 66,161 60,147', '68.5,129 76,123 78,138 81,152 75,160 71.5,146'],
    forearms: FOREARM,
    core: ['1.5,122 9,125 17,131 16,142 1.5,143', '1.5,145.5 16.5,144.5 17,158 1.5,159.5', '1.5,162 17,160.5 17,174 1.5,176', '1.5,178.5 17,176.5 17,194 12,210 5,221 1.5,222'],
    obliq: ['19,132 36,130 50,122 47,133 34,138 20,142', '19.5,144 35,140.5 46,136 42,148 33,152 20,156', '19.5,158 33,154.5 41,151 37,164 31,168 20,172', '19.5,174.5 31,170.5 36,167 32,186 31,198 26,208 17,213 19.5,194'],
    quads: ['37,214 43,230 46,254 43,280 37,300 34,282 37,252', '24,214 35,210 36.5,230 35,258 32,288 26,298 21,272 18,244', '16,252 20,276 26,300 26,314 19,317 14,302 11,276'],
    adds: ['3,234 20,216 16,236 14,262 10,276 5,258'],
    calves: ['14,340 19,336 22,354 21,376 17,386 13,366', '37,338 42,354 40,372 34,388 32,366 34,350']
  };
  const BACK = {
    neck: ['1.5,60 8,58 11,69 22,78 42,83 28,88 12,89 1.5,86'],
    upback: ['1.5,89 12,91.5 29,90.5 27,102 17,124 8,144 1.5,154'],
    rdelt: ['36,87 52,84 61,95 60,109 48,106 33,94'],
    sdelt: ['55,83.5 66,87.5 75,100 77,116 71,127 64,118 63.5,98'],
    cuff: ['30,96 46,107.5 57,112 52,122 37,124 21,119 27,106'],
    lats: ['19,122 36,127 55,124 53,138 46,156 37,174 26,186 14,166 10,146'],
    lowback: ['1.5,158 8,148 13,170 25,190 24,202 11,208 1.5,211'],
    triceps: ['55,122 62,116 67,132 69,148 64,157 58,143', '65,121 75,125 79,140 81,153 73,158 70.5,144'],
    forearms: FOREARM,
    glutes: ['1.5,214 12,210 25,204 36,208 44,226 43,242 33,252 15,253 1.5,245'],
    adds: ['3,250 12,257 13,273 9,277 5,266'],
    hams: ['14,256 26,255 27,278 26,302 21,312 14,294', '29,255 43,245 45,264 42,288 36,310 30,308 28.5,282'],
    calves: ['13,332 25,324 26.5,346 24,370 19,377 12,358', '28,324 38,332 43,352 39,372 31,380 28.5,354']
  };
  // Dünne dunkle Striche für die Muskelfasern, wie mit Tusche gezogen
  const INK = [
    ['5,90 24,90 45,97', '5,95 24,96 46,101', '5,105 26,110 47,110', '6,111 25,117 45,117', '10,118 24,123 38,123', '44,87 54,97 58,111', '58,87 67,99 71,120', '64,89 72,102 74,117', '62,120 66,138 67,154', '74,130 76,142 77,153', '69,168 76,188 79,209', '80,166 87,188 88,209', '24,134 36,133 45,128', '24,146 35,144 42,140', '24,160 33,158 38,155', '23,180 28,186 24,204', '29,217 28,248 28,286', '34,216 33,248 31,276', '41,230 42,256 39,286', '16,264 20,286 23,309', '6,240 14,232 17,224', '39,346 39,362 36,378'],
    ['5,68 10,79 32,84', '5,76 12,83 24,86', '4,97 13,98 23,96', '4,109 12,109 20,108', '4,122 9,122 14,120', '40,90 50,95 57,104', '64,90 71,103 73,119', '28,110 38,115 50,116', '23,128 20,148 25,176', '34,131 30,154 29,174', '46,129 41,150 35,168', '4,168 9,184 18,199', '61,121 64,136 65,151', '72,128 75,140 76,151', '69,168 76,188 79,209', '80,166 87,188 88,209', '6,221 20,226 38,240', '6,231 18,238 30,248', '19,260 21,282 20,304', '38,254 39,276 34,300', '19,333 20,350 18,368', '34,334 37,352 34,370']
  ];
  const HAIR = ['-19,39 -23,31 -19,30 -26,19 -19,19 -21,7 -12,10 -8,-1 -1,7 8,-1 10,8 20,4 18,14 27,15 21,23 25,32 19,31 18,40 15,28 11,33 8,22 3,31 -2,21 -7,32 -11,23 -15,32', '-19,31 -26,19 -19,19 -21,7 -12,10 -8,-1 -1,7 8,-1 10,8 20,4 18,14 27,15 21,23 25,32 19,32 21,44 15,42 15,54 9,50 6,60 0,53 -6,60 -9,50 -15,54 -15,42 -21,44 -19,32 -25,32'];
  const nr = v => +v.toFixed(1);
  // Weiche geschlossene Linie durch die Punkte (Catmull-Rom). side: 1 rechts, -1 gespiegelt
  const path = (txt, cx, side, t = .16) => { const p = txt.split(' ').map(s => { const [x, y] = s.split(',').map(Number); return [cx + side * x, y]; }), n = p.length; let d = `M${nr(p[0][0])} ${nr(p[0][1])}`; for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], e = p[(i + 2) % n]; d += `C${nr(b[0] + (c[0] - a[0]) * t)} ${nr(b[1] + (c[1] - a[1]) * t)} ${nr(c[0] - (e[0] - b[0]) * t)} ${nr(c[1] - (e[1] - b[1]) * t)} ${nr(c[0])} ${nr(c[1])}`; } return d + 'Z'; };
  const both = l => l.map(s => path(s, 0, 1, .12) + path(s, 0, -1, .12)).join('');
  const line = (s, side) => { const [a, b, c] = s.split(' ').map(q => { const [x, y] = q.split(',').map(Number); return [side * x, y]; }), m = [2 * b[0] - (a[0] + c[0]) / 2, 2 * b[1] - (a[1] + c[1]) / 2]; return `M${a}Q${m.map(nr)} ${c}`; };
  const SHAPES = [FRONT, BACK].map((set, i) => ({
    skin: SKIN.flatMap(s => [path(s, 0, 1), path(s, 0, -1)]).map(d => `<path d="${d}"/>`).join('') + '<ellipse cx="-18.5" cy="39" rx="3" ry="6"/><ellipse cx="18.5" cy="39" rx="3" ry="6"/>',
    hair: `<path class="hair" d="${path(HAIR[i], 0, 1, .03)}"/>`, ink: `<path class="ink" d="${INK[i].map(l => line(l, 1) + line(l, -1)).join('')}"/>`, parts: Object.entries(set).map(([m, l]) => [m, both(l)])
  }));

  let no = 0;
  /* map: { Muskel: { i, about } }. sides: 0 vorne, 1 hinten. act: Muskeln antippbar */
  function figure(map, sides, act, esc) {
    const id = 'kf' + ++no, tone = m => { const x = map[m]; return !x ? 'var(--kf0)' : `url(#${id}${x.about ? 's' : 'g'}${x.i})`; }, W = act ? 320 : 212;
    // Geschätzte Ränge sind gestreift.
    const defs = [...new Set(Object.values(map).map(x => x.i))].map(i => `<linearGradient id="${id}g${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb,var(--r${i}) 84%,#fff)"/><stop offset="1" style="stop-color:color-mix(in srgb,var(--r${i}) 82%,#000)"/></linearGradient><pattern id="${id}s${i}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="var(--kf0)"/><rect width="3" height="5" fill="var(--r${i})"/></pattern>`).join('');
    return `<svg class="kf" viewBox="0 -4 ${W * sides.length} 440" ${act ? `role="group" aria-label="Körper von ${sides[0] ? 'hinten' : 'vorne'}"` : 'aria-hidden="true"'}><defs>${defs}</defs>${sides.map((k, n) => { const f = SHAPES[k]; return `<g transform="translate(${W * (n + .5)} 0)"><g class="skin">${f.skin}</g>${f.parts.map(([m, d]) => `<path class="mu" d="${d}" style="fill:${tone(m)}" ${act ? `data-a="kmus" data-v="${m}"` : ''}><title>${esc(MUSCLES[m])}${map[m] ? ', ' + RANKS[map[m].i].name : ''}</title></path>`).join('')}${f.ink}${f.hair}</g>`; }).join('')}</svg>`;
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
      const l = Object.keys([FRONT, BACK][side]).filter(m => map[m] && !map[m].only && !L.HELP.has(m)).sort((a, b) => map[b].s - map[a].s), n = l.length, pick = n > 3 ? [l[0], l[1], l[n - 1], l[n - 2]] : l;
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
      <p class="mute">Gerechnet mit: ${nf(L.bwAt(state(), today()))} kg, ${p.sex === 'm' ? 'Mann' : p.sex === 'w' ? 'Frau' : 'Mitte aus Mann und Frau'}, ${a != null ? 'etwa ' + a + ' Jahre' : 'ohne Alter'}.</p></div>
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
