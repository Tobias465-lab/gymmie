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
     Eigene Figur, eine Hälfte in Punkten (x ab der Mitte, y), die andere wird gespiegelt. */
  const SKIN = [
    '-4,20 10,20 14.2,25 11,37 5,44 -4,46',
    '-4,38 8.5,38 9.5,49 13.5,56 28,62 40,67 47,77 50,92 50.5,108 54,124 58.5,142 59.5,160 59,176 62,188 61,203 56,209 51.5,204 51,190 51,177 46.5,160 41.5,142 39,124 37,108 35,118 31.5,138 30,154 33.5,170 38,188 39.5,210 37,234 31.5,256 30.5,270 33,288 31,308 25,328 23.5,340 29,349 27,354 13,354 12,342 13.5,328 11.5,308 11,288 12.5,270 11,252 7,228 3,204 1,193 -4,186'
  ];
  const FRONT = {
    neck: ['7,53 10,55 14,58.5 25,62.3 15,63.5 6,63'],
    chest: ['1.5,68 11,65.5 23,67 31,74 34,84 31.5,93 22,98.5 11,97.5 1.5,93'],
    fdelt: ['26,65 34,65.5 40,71 42,82 40.5,95 37,92 36.5,82 32.5,72'],
    sdelt: ['39,67 45,73 48.5,83 48.5,95 45,102 42.5,97 44,84 42.5,74'],
    biceps: ['39,99 43,103 47,102 49,112 50,124 46.5,131 42,125 39.5,112'],
    forearms: ['43,133 47,135 50,129 54,133 57,148 57.5,164 55,173 53,161 49,146', '43.5,140 47.5,148 51.5,162 53,174 51.5,174 47,159'],
    core: ['1.5,99 9,101 11,107 10,113 1.5,113', '1.5,115.5 10.5,115.5 11,127 1.5,128', '1.5,130.5 11,129.5 11,142.5 1.5,143.5', '1.5,147.5 11,146.5 12,158 9,172 4,183 1.5,185'],
    obliq: ['15,104 24,102.5 32.5,97.5 32.5,108 24,111 15,115', '14,119 23,115 32,112 30,125 22,128 14,133', '14,137 22,132 29.5,129 28,144 28,153 21,161 15,167 14.5,152'],
    quads: ['17,182 25,182 28.5,200 28,222 24,244 19.5,244 16,222 15,200', '31,179 36,192 37.5,212 35,234 30,253 26.5,252 28,240 31,222 31.5,200', '13.5,214 17,232 20.5,247 20,257 15,258 12.5,248 11,232'],
    adds: ['3,193 13,184 14,196 13.5,210 10.5,226 7,214'],
    calves: ['12,284 15,280 17,294 17,310 15,322 13,308', '31,280 31.5,292 29.5,308 25.5,322 26,304 28,290']
  };
  const BACK = {
    neck: ['1,40 8,42 9.5,51 15,58 29,63 18,68 8,69 1,67'],
    rdelt: ['31,65 40,68 43,76 42,86 36,84 27,77 25,70'],
    sdelt: ['42.5,70 47.5,79 49,94 45,102 43.5,92 45,80'],
    cuff: ['23,79 34,85.5 38,90 34,97 25,96 18.5,89'],
    upback: ['1,70 10,71.5 21,70 22,76 16,88 11,102 5,114 1,120'],
    lats: ['17,92 24,98.5 34,99.5 36,108 33,124 28,138 20,146 11,136 7,120 12,106'],
    lowback: ['1,124 5,120 9,136 17,148 16,158 8,164 1,168'],
    triceps: ['39,99 44,105 45,120 43.5,130 40.5,122 38,109', '46,104 49.5,100 50.5,112 52.5,126 50,133 46,130 47.5,117'],
    forearms: ['42.5,137 48,136 51,146 53.5,160 54,174 52,174 47.5,160', '50.5,136 54,131 57.5,146 58,162 57,174 55.5,162 53.5,148'],
    glutes: ['1.5,172 9,167 19,161 29,163 35,176 36,192 28,203 13,204 1.5,198'],
    adds: ['3,206 9,208 11.5,222 11,236 7,224'],
    hams: ['12,208 20,207 22,222 21,240 17.5,258 14,256 13.5,238', '23,207 34,201 37,212 35,232 29.5,254 24,260 23,244 25,224'],
    calves: ['13,274 20,270 21,284 20.5,302 16.5,312 12.5,300 11.5,286', '22.5,270 29.5,274 32,288 30,304 25,313 22.5,302']
  };
  const nr = v => +v.toFixed(1);
  // Weiche geschlossene Linie durch die Punkte (Catmull-Rom). side: 1 rechts, -1 gespiegelt
  const path = (txt, cx, side, t = .16) => { const p = txt.split(' ').map(s => { const [x, y] = s.split(',').map(Number); return [cx + side * x, y]; }), n = p.length; let d = `M${nr(p[0][0])} ${nr(p[0][1])}`; for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], e = p[(i + 2) % n]; d += `C${nr(b[0] + (c[0] - a[0]) * t)} ${nr(b[1] + (c[1] - a[1]) * t)} ${nr(c[0] - (e[0] - b[0]) * t)} ${nr(c[1] - (e[1] - b[1]) * t)} ${nr(c[0])} ${nr(c[1])}`; } return d + 'Z'; };
  const both = (l, cx, t) => l.map(s => path(s, cx, 1, t) + path(s, cx, -1, t)).join('');
  const SHAPES = [[70, FRONT], [210, BACK]].map(([cx, set]) => ({ cx, skin: `<ellipse class="skin" cx="${cx}" cy="22.5" rx="14.6" ry="19.5"/>` + SKIN.flatMap(s => [path(s, cx, 1), path(s, cx, -1)]).map(d => `<path class="skin" d="${d}"/>`).join(''), parts: Object.entries(set).map(([m, l]) => [m, both(l, cx)]) }));

  let no = 0;
  /* map: { Muskel: { i, about } }. act: Muskeln antippbar */
  function figure(map, act, esc) {
    const id = 'kf' + ++no, tone = m => { const x = map[m]; return !x ? 'var(--kf0)' : x.about ? `url(#${id}s${x.i})` : `var(--r${x.i})`; };
    // Geschätzte Ränge sind gestreift.
    const defs = [...new Set(Object.values(map).filter(x => x.about).map(x => x.i))].map(i => `<pattern id="${id}s${i}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="var(--kf0)"/><rect width="2.2" height="4" fill="var(--r${i})"/></pattern>`).join('');
    return `<svg class="kf" viewBox="0 0 280 358" ${act ? 'role="group" aria-label="Körper von vorne und hinten"' : 'aria-hidden="true"'}><defs>${defs}</defs>${SHAPES.map(f => `${f.skin}${f.parts.map(([m, d]) => `<path class="mu" d="${d}" style="fill:${tone(m)}" ${act ? `data-a="kmus" data-v="${m}"` : ''}><title>${esc(MUSCLES[m])}${map[m] ? ', ' + RANKS[map[m].i].name : ''}</title></path>`).join('')}`).join('')}</svg>`;
  }

  /* ---------- Ansichten ---------- */
  function create(c) {
    const { esc, nf, head, row, menu, fold, openSheet, closeSheet, rankImg, today, state, save, render, toast, $, ex } = c;
    let who = null;
    const mine = () => muscles(state(), today());
    const friends = () => c.friends(), sharing = () => friends().filter(f => f.data && f.data.muscles);
    const names = l => l.map(m => MUSCLES[m]).join(', ');
    const rankTxt = r => r ? (r.about ? 'etwa ' : '') + RANKS[r.i].name : 'Keine Daten';
    const needsMe = () => { const p = state().profile; return !p.sex || !p.born; };

    const card = () => { const m = mine(), n = Object.keys(m).length, b = balance(m); return `<button class="card kcard" data-a="tab" data-v="koerper"><span class="grow"><b>Dein Körper</b><span class="small mute">${!n ? 'Dein Rang für jeden Muskel. Es fehlen noch Sätze.' : b && b.up.length ? 'Am stärksten: ' + MUSCLES[b.up[0]] + (b.down.length ? '<br>Am schwächsten: ' + MUSCLES[b.down[0]] : '') : 'Dein Rang für jeden Muskel'}</span></span>${figure(m, false, esc)}</button>`; };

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
        <div class="card">${figure(map, !f, esc)}<div class="kleg">${legend}</div></div>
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
      kmus: musSheet, kme: meSheet, kwho: v => { who = v || null; render(); }, kfriend: v => { who = v; closeSheet(); c.open(); },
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
