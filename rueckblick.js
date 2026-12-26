/* Rückblick: Zusammenfassung nach dem Training, ein Monat auf einer Seite und beides als Bild zum Teilen.
   Alles wird aus den eingetragenen Sätzen gerechnet, gespeichert wird hier nichts. */
(function (root) {
  'use strict';
  const L = root.L || (typeof require !== 'undefined' ? require('./logic.js') : null), K = root.Koerper || (typeof require !== 'undefined' ? require('./koerper.js') : null);
  const PB = 1.005; // Ab 0,5 % mehr zählt ein Wert als neuer Bestwert, so wie bei den Punkten
  const real = s => !s.warm && s.old !== 2; // Notizen ohne Datum gehören zu keinem bestimmten Tag
  const move = (ex, s) => ex.goal === 'jump' ? 0 : Math.max(0, L.setLoad(ex, s)) * s.reps;
  const metric = ex => ex.goal === 'jump' ? 'height' : 'e1';
  const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
  /* Bester Satz: höchste geschätzte Maximalkraft, bei Sprüngen die Höhe, sonst mehr Last und dann mehr Wiederholungen */
  const top = (ex, sets) => sets.reduce((a, b) => { const v = s => ex.goal === 'jump' ? [s.height || 0, s.reps] : [Math.max(0, L.setLoad(ex, s)) * L.factor(Math.min(30, s.reps + (s.rir || 0))), s.reps], x = v(a), y = v(b); return y[0] > x[0] || (y[0] === x[0] && y[1] > x[1]) ? b : a; });
  const maxV = l => l.length ? Math.max(...l.map(p => p.v)) : null;

  /* Ein Training: Dauer vom ersten bis zum letzten Satz, Sätze, bewegtes Gewicht und jede Übung im Vergleich zum letzten Mal */
  function session(st, date) {
    const by = Object.fromEntries(st.exercises.map(e => [e.id, e])), all = st.sets.filter(s => s.date === date && !s.old && by[s.exId]).sort((a, b) => a.ts - b.ts), sets = all.filter(s => !s.warm);
    if (!sets.length) return null;
    const ids = [...new Set(sets.map(s => s.exId))], min = Math.round((all[all.length - 1].ts - all[0].ts) / 6e4);
    const list = ids.map(id => {
      const ex = by[id], now = sets.filter(s => s.exId === id), before = L.sessionsOf(st, id, date).pop() || null, ser = L.series(st, ex, metric(ex)), old = maxV(ser.filter(p => p.date < date)), v = maxV(ser.filter(p => p.date === date));
      return { ex, n: now.length, top: top(ex, now), last: before && top(ex, before.sets), kg: sum(now, s => move(ex, s)), kgLast: before ? sum(before.sets, s => move(ex, s)) : null, best: old != null && v != null && v > old * PB };
    });
    const kg = sum(list, x => x.kg), same = list.every(x => x.kgLast != null);
    return { date, min: min >= 5 && min <= 360 ? min : null, sets: L.countSets(sets), kg, diff: same && kg ? kg - sum(list, x => x.kgLast) : null, best: list.filter(x => x.best).length, list };
  }

  /* Ein Monat, ym wie 2026-12. today begrenzt den laufenden Monat. */
  function month(st, ym, today) {
    const inM = d => d.slice(0, 7) === ym && d <= today, by = Object.fromEntries(st.exercises.map(e => [e.id, e]));
    const sets = st.sets.filter(s => real(s) && inM(s.date) && by[s.exId]), days = new Set([...sets.map(s => s.date), ...(st.games || []).filter(g => inM(g.date)).map(g => g.date)]);
    const recs = Object.keys(st.days).filter(inM).map(d => st.days[d]), sleep = recs.map(r => r.sleep).filter(v => v != null);
    let best = 0; const up = [], mus = {};
    for (const ex of st.exercises) {
      const ser = L.series(st, ex, metric(ex)).filter(p => p.old !== 2 || !inM(p.date)); let b = null, start = null, end = null;
      for (const p of ser) {
        if (inM(p.date)) { if (start == null) start = b == null ? p.v : b; if (b != null && p.v > b * PB && !p.old) best++; end = Math.max(end || 0, p.v); }
        if (p.date.slice(0, 7) <= ym) b = b == null ? p.v : Math.max(b, p.v);
      }
      if (start > 0 && end > start * PB) up.push({ ex, from: start, to: end, pct: (end / start - 1) * 100 });
    }
    for (const s of sets) { const m = by[s.exId].muscles[0]; if (m) mus[m] = (mus[m] || 0) + 1; }
    const most = Object.entries(mus).sort((a, b) => b[1] - a[1])[0] || null, y = +ym.slice(0, 4), m = +ym.slice(5), last = L.addDays((m === 12 ? y + 1 : y) + '-' + String(m === 12 ? 1 : m + 1).padStart(2, '0') + '-01', -1), end = last < today ? last : today;
    const map = K.muscles({ ...st, sets: st.sets.filter(s => s.date <= end) }, end), strong = Object.entries(map).filter(x => !x[1].only).sort((a, b) => b[1].s - a[1].s)[0];
    return { ym, days: days.size, sets: L.countSets(sets), kg: sum(sets, s => move(by[s.exId], s)), best, up: up.sort((a, b) => b.pct - a.pct).slice(0, 3), most: most && { m: most[0], n: most[1] }, strong: strong && sets.length ? { m: strong[0], i: strong[1].i } : null,
      sleep: sleep.length ? sum(sleep, x => x) / sleep.length : null, goals: recs.filter(r => L.full(r.ok)).length, food: recs.filter(r => r.ok && r.ok[2]).length, stretch: Object.keys(st.days).filter(d => inM(d) && L.stretchDay(st, d, today).ok).length };
  }
  const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number), i = y * 12 + m - 1 + n; return Math.floor(i / 12) + '-' + String(i % 12 + 1).padStart(2, '0'); };
  const first = st => { const l = [...st.sets.filter(real), ...(st.games || [])].map(x => x.date).sort(); return l.length ? l[0].slice(0, 7) : null; };

  /* Ersatz für heute: Übungen mit demselben Hauptmuskel, eigene zuerst. skip: was heute schon dran ist */
  function swaps(ex, own, lib, skip) {
    const m = ex.muscles[0], jump = ex.goal === 'jump', score = e => (e.muscles[0] === m ? 4 : e.muscles.includes(m) ? 2 : -9) + ex.muscles.filter(x => e.muscles.includes(x)).length + (ex.secondary || []).filter(x => (e.secondary || []).includes(x)).length * .5 + (L.isQuality(e.goal) === L.isQuality(ex.goal) ? 1 : -1);
    const pick = (l, n) => l.filter(e => (e.goal === 'jump') === jump).map(e => [score(e), e]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
    const act = own.filter(e => !e.archived), have = new Set(act.map(e => e.lib).filter(Boolean)), names = new Set([ex, ...act].map(e => e.name.trim().toLowerCase()));
    return { own: pick(act.filter(e => e.id !== ex.id && !skip.includes(e.id)), 5), lib: pick(lib.filter(l => l.lib !== ex.lib && !have.has(l.lib) && !names.has(l.name.toLowerCase())), 5) };
  }

  function create(c) {
    const { $, esc, nf, head, openSheet, toast, today, state, setText, dayName, MUSCLES, RANKS } = c;
    const big = kg => kg >= 10000 ? [nf(Math.round(kg / 100) / 10), 't'] : [nf(Math.round(kg)), 'kg'], time = m => m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' h' : m + ' min';
    const mName = ym => L.pdate(ym + '-01').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), sign = v => (v < 0 ? '−' : '+') + nf(Math.abs(Math.round(v)));
    const tiles = l => `<div class="stats ${l.length === 3 ? '' : 'two'}">${l.map(([v, n]) => `<div><b>${esc(v)}</b><span>${esc(n)}</span></div>`).join('')}</div>`;
    let card = null, ym = null;

    function day() {
      const st = state(), t = today(), x = session(st, t); if (!x) return toast('Heute ist noch kein Satz eingetragen.');
      const d = L.dayPlan(st, t), name = d && d.items.length ? dayName(d) : 'Training', kg = big(x.kg);
      const l = [...(x.min ? [[time(x.min), 'Dauer']] : []), [String(x.sets), x.sets === 1 ? 'Satz' : 'Sätze'], ...(x.kg ? [[kg[0], kg[1] + ' bewegt']] : []), ...(x.best ? [[String(x.best), x.best === 1 ? 'Bestwert' : 'Bestwerte']] : [])];
      card = { file: 'gymmie-training-' + t, title: name === 'Training' ? 'Training geschafft' : name, sub: L.pdate(t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), tiles: l, rows: x.list.map(e => [e.ex.name, setText(e.ex, e.top), e.best]), more: 'Weitere Übungen' };
      openSheet(head(name === 'Training' ? 'Dein Training' : name) + tiles(l) + (x.diff >= 1 ? `<p class="mute" style="margin-top:12px">${sign(x.diff)} kg bewegt gegenüber dem letzten Mal bei diesen Übungen.</p>` : '') +
        `<h3 class="sec">Bester Satz</h3><div class="menu">${x.list.map(e => `<div class="mrow"><span class="grow">${esc(e.ex.name)}<span class="small mute" style="display:block">${e.last ? 'Letztes Mal ' + esc(setText(e.ex, e.last)) : 'Zum ersten Mal'}</span></span><b class="rv">${esc(setText(e.ex, e.top))}${e.best ? '<span class="rb">Bestwert</span>' : ''}</b></div>`).join('')}</div>
        <div class="btns" style="margin-top:16px"><button class="btn" data-a="rshare">Bild teilen</button><button class="btn pri" data-a="close">Fertig</button></div>`);
    }

    function monthly(v) {
      const st = state(), t = today(), now = t.slice(0, 7), lo = first(st) || now; ym = v && v >= lo && v <= now ? v : now;
      const x = month(st, ym, t), p = ym > lo ? month(st, shift(ym, -1), t) : null, kg = big(x.kg), w = n => n + (n === 1 ? ' Training' : ' Trainings');
      const l = [[String(x.days), x.days === 1 ? 'Training' : 'Trainings'], [String(x.sets), x.sets === 1 ? 'Satz' : 'Sätze'], [kg[0], kg[1] + ' bewegt'], [String(x.best), x.best === 1 ? 'Bestwert' : 'Bestwerte']];
      const facts = [x.most && ['Am meisten trainiert', MUSCLES[x.most.m], x.most.n + (x.most.n === 1 ? ' Satz' : ' Sätze')], x.strong && ['Stärkster Muskel', MUSCLES[x.strong.m], RANKS[x.strong.i].name], x.goals && ['Alle 3 Tagesziele', x.goals + (x.goals === 1 ? ' Tag' : ' Tage')], x.food && ['Protein geschafft', x.food + (x.food === 1 ? ' Tag' : ' Tage')], x.stretch && ['Dehnziel geschafft', x.stretch + (x.stretch === 1 ? ' Tag' : ' Tage')], x.sleep != null && ['Schlaf im Schnitt', nf(Math.round(x.sleep * 10) / 10) + ' h']].filter(Boolean);
      const ups = x.up.map(u => [u.ex.name, '+' + nf(Math.round(u.pct)) + ' %']).filter(u => u[1] !== '+0 %');
      card = { file: 'gymmie-' + ym, title: mName(ym), sub: 'Mein Monat', tiles: l, rows: [...ups.map(u => [u[0], u[1] + ' stärker', true]), ...facts.slice(0, 3).map(f => [f[0], f[1], false])] };
      openSheet(head('Monatsrückblick') + `<div class="calh"><button data-a="rmonth" data-v="${shift(ym, -1)}" ${ym <= lo ? 'disabled' : ''} aria-label="Monat davor">‹</button><h3>${esc(mName(ym))}</h3><button data-a="rmonth" data-v="${shift(ym, 1)}" ${ym >= now ? 'disabled' : ''} aria-label="Monat danach">›</button></div>` +
        (!x.days && !facts.length ? '<p class="mute">In diesem Monat ist nichts eingetragen.</p>' : tiles(l) + (p && p.days ? `<p class="mute" style="margin-top:12px">Im Monat davor: ${w(p.days)}, ${p.best} ${p.best === 1 ? 'Bestwert' : 'Bestwerte'}.</p>` : '') +
          (ups.length ? `<h3 class="sec">Am stärksten verbessert</h3><div class="menu">${ups.map(u => `<div class="mrow"><span class="grow">${esc(u[0])}</span><b class="rup">${esc(u[1])}</b></div>`).join('')}</div>` : '') +
          (facts.length ? `<h3 class="sec">Dein Monat</h3><div class="menu">${facts.map(f => `<div class="mrow"><span class="grow">${esc(f[0])}</span><b class="rv">${esc(f[1])}${f[2] ? `<span class="small mute" style="display:block">${esc(f[2])}</span>` : ''}</b></div>`).join('')}</div>` : '') +
          `<button class="btn" style="margin-top:16px" data-a="rshare">Bild teilen</button>${ups.length ? '<p class="small mute" style="margin-top:12px">Verbessert heißt: höhere geschätzte Maximalkraft als davor, bei Sprüngen mehr Höhe.</p>' : ''}`));
    }

    /* Hochformat für Story und Chat */
    function draw(d) {
      const W = 1080, H = 1350, P = 84, cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W; cv.height = H;
      const g = x.createLinearGradient(0, 0, W * .5, H); g.addColorStop(0, '#1b3f91'); g.addColorStop(.6, '#152451'); g.addColorStop(1, '#0b1020'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      const font = (px, w = 700) => { x.font = `${w} ${px}px Barlow, "Arial Narrow", sans-serif`; }, fit = (t, px, max, w) => { font(px, w); while (x.measureText(t).width > max && px > 24) font(px -= 2, w); }, cut = (t, max) => { if (x.measureText(t).width <= max) return t; while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1); return t.trim() + '…'; };
      x.textBaseline = 'alphabetic'; x.fillStyle = '#c3d0ee'; fit(d.sub, 42, W - 2 * P, 600); x.fillText(d.sub, P, 138); x.fillStyle = '#fff'; fit(d.title, 104, W - 2 * P); x.fillText(d.title, P, 244);
      const cols = 2, bw = (W - 2 * P - 24) / cols, bh = 176, y0 = 304;
      d.tiles.slice(0, 4).forEach(([v, n], i, a) => { const wide = a.length % 2 && i === a.length - 1, w = wide ? W - 2 * P : bw, X = P + i % cols * (bw + 24), Y = y0 + Math.floor(i / cols) * (bh + 24); x.fillStyle = 'rgba(255,255,255,.1)'; x.beginPath(); x.roundRect ? x.roundRect(X, Y, w, bh, 30) : x.rect(X, Y, w, bh); x.fill(); x.fillStyle = '#ffd21f'; fit(v, 84, w - 60); x.fillText(v, X + 30, Y + 94); x.fillStyle = '#c3d0ee'; fit(n, 38, w - 60, 600); x.fillText(n, X + 30, Y + 146); });
      let y = y0 + Math.ceil(Math.min(4, d.tiles.length) / 2) * (bh + 24) + 66; const room = Math.floor((H - 130 - y) / 78) + 1, all = d.rows, show = all.length > room ? all.slice(0, room - 1) : all;
      for (const [n, v, hot] of show) { font(44); const vw = Math.min(x.measureText(v).width, 520); x.textAlign = 'right'; x.fillStyle = hot ? '#ffd21f' : '#fff'; x.fillText(cut(v, 520), W - P, y); x.textAlign = 'left'; font(42, 600); x.fillStyle = '#fff'; x.fillText(cut(n, W - 2 * P - vw - 36), P, y); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(P, y + 24, W - 2 * P, 2); y += 78; }
      if (show.length < all.length) { font(38, 600); x.fillStyle = '#c3d0ee'; x.fillText('und ' + (all.length - show.length) + ' weitere', P, y); }
      font(46); x.fillStyle = '#ffd21f'; x.fillText('Gymmie', P, H - 62); return cv;
    }
    async function share() {
      if (!card) return; const d = card; try { await document.fonts.load('700 40px Barlow'); await document.fonts.load('600 40px Barlow'); } catch (e) {}
      const blob = await new Promise(ok => draw(d).toBlob(ok, 'image/png')); if (!blob) return toast('Das Bild ließ sich nicht erstellen.');
      const file = new File([blob], d.file + '.png', { type: 'image/png' });
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      const a = document.createElement('a'), u = URL.createObjectURL(file); a.href = u; a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); toast('Bild gespeichert');
    }
    return { day, actions: { rday: day, rmonth: monthly, rshare: share } };
  }
  root.Rueckblick = { create, session, month, swaps, shift, first };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Rueckblick;
})(typeof window !== 'undefined' ? window : globalThis);
