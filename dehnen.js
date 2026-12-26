/* Dehnen: eigenes Tagesziel in Minuten, Vorschläge für Sitzen, PC, Handy und Hände, geführter Ablauf mit Uhr.
   Zählt extra und ändert nichts an Tagesserie, Joker und Punkten. Gespeichert werden nur die gedehnten Sekunden pro Tag. */
(function (root) {
  'use strict';
  const L = root.L || (typeof require !== 'undefined' ? require('./logic.js') : null);
  const B = root.Dehnbilder || (typeof require !== 'undefined' ? require('./dehnbilder.js') : null);
  const HOLD = 30, READY = 6, MINS = [3, 5, 10, 15];
  const AREAS = { nacken: 'Nacken', schulter: 'Schultern, Brust und Rücken', huefte: 'Hüfte und Beine', handgelenk: 'Handgelenke und Unterarme', finger: 'Finger und Daumen' };
  /* side: beide Seiten nacheinander. mob: ruhig bewegen statt halten. Alles ohne Geräte. */
  const EX = {
    nackseit: { n: 'Nacken seitlich', a: 'nacken', side: true, d: 'Setz dich aufrecht hin. Neig das Ohr zur Schulter und lass die andere Schulter locker unten. Nicht mit der Hand ziehen.', f: 'seitlich am Hals' },
    nackschraeg: { n: 'Nacken schräg', a: 'nacken', side: true, d: 'Dreh den Kopf halb zur Seite und schau hinunter Richtung Achsel. Die andere Schulter bleibt unten.', f: 'hinten seitlich am Nacken' },
    kinn: { n: 'Kinn zurück', a: 'nacken', mob: true, d: 'Schau geradeaus und schieb das Kinn waagrecht nach hinten, wie bei einem Doppelkinn. 3 Sekunden halten, lösen, wiederholen.', f: 'oben am Nacken' },
    tuer: { n: 'Brust im Türrahmen', a: 'schulter', d: 'Leg beide Unterarme links und rechts an den Türrahmen, Ellbogen etwa auf Schulterhöhe. Mach einen kleinen Schritt nach vorne.', f: 'vorne an Brust und Schultern' },
    schulterquer: { n: 'Arm quer vor der Brust', a: 'schulter', side: true, d: 'Führ einen Arm gestreckt vor der Brust zur anderen Seite. Zieh ihn mit der anderen Hand am Oberarm sanft heran. Die Schulter bleibt unten.', f: 'hinten an der Schulter' },
    rund: { n: 'Oberer Rücken rund', a: 'schulter', d: 'Verschränk die Finger vor dir und schieb die Handflächen weit nach vorne. Mach den oberen Rücken rund und lass den Kopf locker.', f: 'zwischen den Schulterblättern' },
    bws: { n: 'Oberen Rücken strecken', a: 'schulter', mob: true, d: 'Setz dich auf einen stabilen Stuhl ohne Rollen. Hände hinter den Kopf, dann langsam über die Lehne nach hinten strecken und wieder zurück.', f: 'am oberen Rücken und an der Brust' },
    dreh: { n: 'Drehung im Sitzen', a: 'schulter', side: true, d: 'Sitz aufrecht, beide Füße am Boden. Dreh den Oberkörper langsam zur Seite und halt dich leicht an der Lehne fest.', f: 'am Rücken und seitlich am Rumpf' },
    lat: { n: 'Seite lang machen', a: 'schulter', side: true, d: 'Streck einen Arm nach oben und neig dich zur anderen Seite. Beide Pobacken oder Füße bleiben fest am Boden.', f: 'seitlich vom Arm bis zur Hüfte' },
    hueftb: { n: 'Hüftbeuger', a: 'huefte', side: true, d: 'Knie dich mit einem Bein auf den Boden, das andere steht vorne. Spann das Gesäß an und schieb die Hüfte nach vorne, ohne ins Hohlkreuz zu gehen.', f: 'vorne an der Hüfte des hinteren Beins' },
    gesaess: { n: 'Gesäß im Sitzen', a: 'huefte', side: true, d: 'Leg im Sitzen einen Knöchel auf das andere Knie. Neig dich mit geradem Rücken nach vorne.', f: 'am Gesäß' },
    beinrueck: { n: 'Beinrückseite', a: 'huefte', side: true, d: 'Stell im Stehen eine Ferse vor dich, das Bein fast gestreckt. Beug das andere Knie und neig dich mit geradem Rücken nach vorne.', f: 'hinten am Oberschenkel' },
    quad: { n: 'Oberschenkel vorne', a: 'huefte', side: true, d: 'Halt dich an einer Wand fest und zieh eine Ferse zum Gesäß. Die Knie bleiben nebeneinander.', f: 'vorne am Oberschenkel' },
    wade: { n: 'Wade an der Wand', a: 'huefte', side: true, d: 'Stütz dich an der Wand ab und stell ein Bein gestreckt nach hinten. Die hintere Ferse bleibt am Boden.', f: 'an der hinteren Wade' },
    schmetter: { n: 'Schmetterling', a: 'huefte', d: 'Setz dich auf den Boden und leg die Fußsohlen aneinander. Lass die Knie locker nach außen sinken, ohne zu drücken.', f: 'innen an den Oberschenkeln' },
    handinnen: { n: 'Unterarm innen', a: 'handgelenk', side: true, d: 'Streck einen Arm nach vorne, Handfläche nach vorne und Finger nach oben. Zieh die Finger mit der anderen Hand sanft zu dir.', f: 'innen am Unterarm' },
    handaussen: { n: 'Unterarm außen', a: 'handgelenk', side: true, d: 'Streck einen Arm nach vorne und lass die Hand hängen. Zieh den Handrücken mit der anderen Hand sanft zu dir.', f: 'außen am Unterarm' },
    gebet: { n: 'Handflächen zusammen', a: 'handgelenk', d: 'Leg die Handflächen vor der Brust aneinander. Senk die Hände langsam, bis du ein leichtes Ziehen spürst. Die Handballen bleiben zusammen.', f: 'an Handgelenken und Unterarmen' },
    kreis: { n: 'Handgelenke kreisen', a: 'handgelenk', mob: true, d: 'Mach lockere Fäuste und kreis langsam mit beiden Handgelenken. Nach der Hälfte die Richtung wechseln.', f: 'locker in den Handgelenken' },
    faecher: { n: 'Finger spreizen', a: 'finger', mob: true, d: 'Spreiz alle Finger so weit, wie es angenehm geht. 3 Sekunden halten, dann eine lockere Faust machen und wiederholen.', f: 'in der Handfläche und zwischen den Fingern' },
    sehnen: { n: 'Finger strecken und einrollen', a: 'finger', mob: true, d: 'Streck die Finger gerade. Roll nur die oberen Gelenke zum Haken ein, mach dann eine Faust und streck sie wieder. Langsam wiederholen.', f: 'locker in den Fingern' },
    fingerlang: { n: 'Einzelne Finger dehnen', a: 'finger', side: true, d: 'Streck die Hand aus. Zieh mit der anderen Hand jeden Finger nacheinander ein paar Sekunden sanft nach hinten.', f: 'an der Unterseite der Finger' },
    daumen: { n: 'Daumen dehnen', a: 'finger', side: true, d: 'Öffne die Hand. Zieh den Daumen mit der anderen Hand unten am Ballen sanft vom Zeigefinger weg.', f: 'am Daumenballen' },
    wandern: { n: 'Daumen zu jedem Finger', a: 'finger', mob: true, d: 'Tipp mit dem Daumen nacheinander auf jede Fingerspitze und streck die Hand dazwischen ganz auf. Mit beiden Händen gleichzeitig.', f: 'locker in Daumen und Fingern' }
  };
  const TOPICS = {
    sitzen: { n: 'Viel sitzen', d: 'Hüfte, Gesäß, Rücken und Brust', l: ['hueftb', 'bws', 'gesaess', 'tuer', 'beinrueck', 'dreh', 'nackseit'] },
    pc: { n: 'Viel am PC', d: 'Nacken, Schultern, Handgelenke und Finger', l: ['handinnen', 'nackseit', 'faecher', 'tuer', 'handaussen', 'kinn', 'bws', 'sehnen', 'schulterquer', 'gebet'] },
    handy: { n: 'Viel am Handy', d: 'Daumen, Finger, Handgelenke und Nacken', l: ['daumen', 'kinn', 'handinnen', 'rund', 'wandern', 'nackschraeg', 'faecher', 'handaussen'] },
    hand: { n: 'Finger und Handgelenke', d: 'Nur Hände, geht überall', l: ['faecher', 'handinnen', 'sehnen', 'handaussen', 'daumen', 'gebet', 'fingerlang', 'wandern', 'kreis'] },
    ganz: { n: 'Ganzer Körper', d: 'Von Nacken bis Wade', l: ['nackseit', 'tuer', 'hueftb', 'beinrueck', 'lat', 'handinnen', 'quad', 'faecher', 'wade', 'schmetter'] }
  };
  const steps = ids => ids.flatMap(id => EX[id].side ? [[id, 1], [id, 2]] : [[id, 0]]);
  /* Übungen der gewählten Themen abwechselnd, jeden Tag ab einer anderen Stelle, bis die Zeit voll ist. Reicht die Liste nicht, kommt eine zweite Runde. */
  function routine(topics, min, date) {
    const ls = (topics.length ? topics : ['ganz']).map(t => TOPICS[t].l), pool = [];
    for (let i = 0; i < Math.max(...ls.map(l => l.length)); i++) for (const l of ls) if (l[i] && !pool.includes(l[i])) pool.push(l[i]);
    const need = Math.ceil(min * 60 / HOLD), out = [], n = Math.max(1, Math.round(need / 1.6)), from = date ? L.diffDays('2026-01-01', date) * n % pool.length : 0;
    for (let i = 0; out.length < need; i++) out.push(...steps([pool[((from + i) % pool.length + pool.length) % pool.length]]));
    return out;
  }

  function create(c) {
    const { esc, head, row, menu, fold, openSheet, closeSheet, toast, today, state, setDay } = c;
    let run = null, last = '', lock = null; // run: { steps, i, ready, end (Uhrzeit), left (nur in der Pause), sum }
    const cfg = () => state().settings.stretch, on = () => !!(cfg() && cfg().on), topics = () => (cfg() && cfg().topics) || [];
    const goal = () => (cfg() && cfg().min) || 5, mt = s => s < 60 ? s + ' s' : Math.floor(s / 60) + (s % 60 ? ':' + String(s % 60).padStart(2, '0') : '') + ' min';
    const dayTxt = n => n + (n === 1 ? ' Tag' : ' Tage'), of = l => mt(l.length * HOLD);
    const prog = () => { const x = L.stretchDay(state(), today(), today()); return { ...x, frac: Math.min(1, x.v / (x.goal * 60)) }; };
    const bar = x => `<div class="bar"><i style="width:${x.frac * 100}%"></i></div>`;

    /* Karte auf der Startseite. Wer das Ziel nicht will, sieht sie nach „Nein danke“ nie wieder. */
    function card() {
      if (on()) { const x = prog(); return `<button class="card dcard ${x.ok ? 'ok' : ''}" data-a="deh"><span class="row"><b class="grow">Dehnen</b><span class="mute">${x.ok ? 'Geschafft ✓' : (x.v ? mt(x.v) : '0') + ' von ' + x.goal + ' min'}</span><span class="mute" aria-hidden="true">›</span></span>${bar(x)}</button>`; }
      return cfg() ? '' : `<section class="card dcard"><b>Neu: Dehnen als Tagesziel</b><p class="mute" style="margin-top:4px">Mit Übungen für Leute, die viel sitzen oder viel am PC und Handy sind, auch für Finger und Handgelenke.</p><div class="btns" style="margin-top:12px"><button class="btn" data-a="dehno">Nein danke</button><button class="btn" data-a="deh">Ansehen</button></div></section>`;
    }

    function view() {
      if (run) return run.done ? doneView() : player();
      const x = prog(), S = L.stretchStreak(state(), today()), l = routine(topics(), goal(), today());
      return `<div class="top"><button class="x" data-a="tab" data-v="heute" aria-label="Zurück zu Heute">‹</button><h1 class="grow">Dehnen</h1></div>
        <section class="hero"><p class="mute">${on() ? 'Heute' : 'Vorschlag'}</p><p class="aim" style="margin-top:4px">${x.ok && on() ? 'Ziel geschafft ✓' : on() ? (x.v ? mt(x.v) : '0') + ' von ' + x.goal + ' min' : goal() + ' Minuten'}</p>${on() ? bar(x) + `<p style="margin-top:8px">${S ? dayTxt(S) + ' in Folge gedehnt' : 'Jeden Tag ein bisschen reicht.'}</p>` : ''}
          <p class="mute" style="margin-top:8px">${esc((topics().length ? topics() : ['ganz']).map(t => TOPICS[t].n).join(', '))}: ${[...new Set(l.map(s => s[0]))].length} Übungen, ${of(l)}</p>
          <button class="btn pri" data-a="dehgo" data-v="">${x.ok && on() ? 'Noch eine Runde' : 'Dehnen starten'}</button></section>
        <button class="btn" style="margin-top:10px" data-a="dehset">${on() ? 'Ziel ändern' : 'Als Tagesziel einschalten'}</button>
        <h2>Wofür willst du dehnen?</h2>${menu(Object.entries(TOPICS).map(([k, t]) => row('dehtop', k, t.n, of(steps(t.l)), false, t.d)))}
        <h2>Alle Übungen</h2>${Object.entries(AREAS).map(([k, n]) => { const ids = Object.keys(EX).filter(i => EX[i].a === k); return fold('deh-' + k, n, String(ids.length), menu(ids.map(i => prow(i)))); }).join('')}
        <h2>Mehr</h2>${menu([row('dehadd', '', 'Selbst gedehnt? Zeit eintragen'), row('dehcal', '', 'Kalender')])}
        <p class="small mute" style="margin-top:14px">Es soll leicht ziehen, aber nicht wehtun. Bei Schmerzen, Kribbeln oder Taubheit hör auf und frag ärztlich nach, wenn es nicht weggeht.</p>`;
    }
    /* Zeile mit Standbild; live: bewegt, flip: gespiegelt für die andere Seite */
    const prow = (id, val) => `<button class="mrow" data-a="dehex" data-v="${id}">${B.svg(id, { c: 'mini' })}<span class="grow">${esc(EX[id].n)}</span><span class="mv">${val || ''}</span><span class="mute" aria-hidden="true">›</span></button>`;
    const pic = (id, flip) => B.svg(id, { live: true, flip, label: 'So geht die Übung ' + esc(EX[id].n) });
    const about = id => `<p>${esc(EX[id].d)}</p><p class="mute" style="margin-top:8px">Du spürst es ${esc(EX[id].f)}.</p>`;
    const topicSheet = k => openSheet(head(TOPICS[k].n) + `<p class="mute" style="margin-bottom:12px">${steps(TOPICS[k].l).length} × ${HOLD} Sekunden. Du kannst jederzeit aufhören, die Zeit bis dahin zählt.</p>` + menu(TOPICS[k].l.map(i => prow(i, EX[i].side ? 'beide Seiten' : ''))) + `<button class="btn pri" style="margin-top:16px" data-a="dehgo" data-v="t:${k}">Starten</button>`);
    const exSheet = id => openSheet(head(EX[id].n) + pic(id) + '<div style="margin-top:14px">' + about(id) + '</div>' + `<button class="btn pri" style="margin-top:16px" data-a="dehgo" data-v="e:${id}">${EX[id].side ? '2 × ' : ''}${HOLD} Sekunden starten</button><a class="btn" style="margin-top:10px;color:inherit;text-decoration:none" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/results?search_query=${encodeURIComponent('Dehnen ' + EX[id].n + ' Übung')}">Videos auf YouTube suchen</a>`);
    function setSheet() {
      const chip = (type, name, v, n, ck) => `<label><input type="${type}" name="${name}" value="${v}" ${ck ? 'checked' : ''}>${n}</label>`;
      openSheet(head('Dehnen als Tagesziel') + `<span class="lab">Wie lange pro Tag?</span><div class="chips eq">${MINS.map(m => chip('radio', 'dehm', m, m + ' min', m === goal())).join('')}</div>
        <span class="lab" style="margin-top:16px">Was passt zu dir?</span><div class="chips">${Object.entries(TOPICS).map(([k, t]) => chip('checkbox', 'deht', k, t.n, topics().includes(k))).join('')}</div>
        <p class="small mute" style="margin-top:12px">Daraus stellt Gymmie jeden Tag deine Übungen zusammen. Dehnen zählt extra. Deine Tagesserie und deine Punkte ändern sich dadurch nicht.</p>
        <button class="btn pri" style="margin-top:16px" data-a="dehsave">${on() ? 'Speichern' : 'Einschalten'}</button>${on() ? '<button class="btn" style="margin-top:10px" data-a="dehoff">Tagesziel ausschalten</button>' : ''}`);
    }
    const put = (x, msg) => { state().settings.stretch = { on: false, min: goal(), topics: topics(), ...x }; if (!c.save()) return; closeSheet(); c.render(); if (msg) toast(msg); };
    /* Sekunden gutschreiben. Das Ziel von heute steht mit dabei, damit alte Tage nach einer Änderung gleich bleiben. */
    const add = s => { const was = prog().ok; setDay(today(), r => { r.dehn = Math.max(0, Math.min(14400, (r.dehn || 0) + s)); if (!r.dehn) delete r.dehn; }); return !was && prog().ok; };

    /* ---------- Geführter Ablauf ---------- */
    const awake = () => { try { navigator.wakeLock && navigator.wakeLock.request('screen').then(l => { if (run && !run.done) { if (lock) lock.release(); lock = l; } else l.release(); }).catch(() => {}); } catch (e) {} };
    const sleep = () => { if (lock) { lock.release().catch(() => {}); lock = null; } };
    const begin = (list) => { c.unlock(); closeSheet(); run = { steps: list, i: 0, ready: true, end: Date.now() + READY * 1000, left: null, sum: 0, hit: false }; last = ''; awake(); c.open(); };
    const next = () => { run.i++; run.ready = true; run.end = Date.now() + READY * 1000; run.left = null; if (run.i >= run.steps.length) { run.done = true; sleep(); } c.render(true); };
    const pause = () => { if (!run || run.done || run.left != null) return; run.left = Math.max(0, run.end - Date.now()); sleep(); };
    const secs = () => Math.max(0, Math.ceil((run.left != null ? run.left : run.end - Date.now()) / 1000));
    function player() {
      const [id, side] = run.steps[run.i], e = EX[id], nx = run.steps[run.i + 1], s = secs();
      return `<div class="top"><button class="x" data-a="dehstop" aria-label="Beenden">×</button><b class="grow">${run.i + 1} von ${run.steps.length}</b></div>
        <section class="hero dplay"><p class="mute">${esc(AREAS[e.a])}</p><h1>${esc(e.n)}</h1>${side ? `<p class="aim" style="margin-bottom:0">${side === 1 ? 'Erste Seite' : 'Andere Seite'}</p>` : ''}
          <div class="dfig">${pic(id, side === 2)}</div><p class="clock" id="deh-t" role="timer">${s}</p><p id="deh-p"><b>${run.left != null ? 'Pausiert' : run.ready ? 'Mach dich bereit' : e.mob ? 'Ruhig bewegen' : 'Halten und ruhig atmen'}</b></p><div class="bar"><i id="deh-b" style="width:${run.ready ? 0 : (HOLD - s) / HOLD * 100}%"></i></div>
          <div class="dtxt">${about(id)}</div></section>
        <div class="btns" style="margin-top:10px"><button class="btn" data-a="dehpause">${run.left != null ? 'Weiter' : 'Pause'}</button><button class="btn" data-a="dehskip">Überspringen</button></div>
        <p class="small mute" style="margin-top:14px">${nx ? 'Danach: ' + esc(EX[nx[0]].n) + (nx[1] === 2 ? ', andere Seite' : '') : 'Das ist die letzte Übung.'}</p>`;
    }
    function doneView() {
      const x = prog();
      return `<div class="party" style="padding-top:40px"><h1>${run.hit ? 'Dehnziel geschafft' : run.sum ? 'Gut gemacht' : 'Beendet'}</h1><p class="mute" style="margin:8px 0 18px">${run.sum ? mt(run.sum) + ' gedehnt.' : 'Es wurde nichts eingetragen.'}${on() ? x.ok ? ' ' + dayTxt(L.stretchStreak(state(), today())) + ' in Folge.' : ' Heute sind es ' + (x.v ? mt(x.v) : '0') + ' von ' + x.goal + ' min.' : ''}</p><button class="btn pri" data-a="dehend">Fertig</button>${on() ? '' : '<button class="btn" style="margin-top:10px" data-a="dehset">Als Tagesziel einschalten</button>'}</div>`;
    }
    function tick() {
      if (!run || run.done || run.left != null) return;
      if (!c.visible()) return pause(); // andere Seite geöffnet
      const s = secs(), t = document.getElementById('deh-t'), key = run.i + '|' + run.ready + '|' + s;
      if (key === last) return; last = key;
      if (s > 0) { if (t) { t.textContent = s; if (!run.ready) document.getElementById('deh-b').style.width = (HOLD - s) / HOLD * 100 + '%'; } return; }
      if (run.ready) { run.ready = false; run.end = Date.now() + HOLD * 1000; c.tone(880, .15); return c.render(); }
      c.beep(); run.sum += HOLD; const i = run.i; if (add(HOLD)) run.hit = true; if (run && run.i === i) next();
    }
    // Im Hintergrund läuft die Uhr nicht verlässlich. Darum hält sie an, statt Zeit gutzuschreiben, in der niemand gedehnt hat.
    document.addEventListener('visibilitychange', () => { if (document.hidden && run && !run.done && run.left == null) { pause(); if (c.visible()) c.render(); } });

    const actions = {
      deh: () => { closeSheet(); if (run && run.done) run = null; c.open(); }, dehno: () => put({ on: false }, 'Du findest Dehnen jederzeit im Profil'),
      dehset: () => { if (run && run.done) run = null; setSheet(); }, dehoff: () => put({ on: false }, 'Tagesziel ausgeschaltet'),
      dehsave: () => { const m = document.querySelector('[name=dehm]:checked'); const was = on(); put({ on: true, min: m ? +m.value : 5, topics: [...document.querySelectorAll('[name=deht]:checked')].map(x => x.value) }, was ? 'Dehnziel gespeichert' : 'Dehnen ist jetzt ein Tagesziel'); },
      dehtop: topicSheet, dehex: exSheet,
      dehgo: v => begin(v.startsWith('t:') ? steps(TOPICS[v.slice(2)].l) : v.startsWith('e:') ? steps([v.slice(2)]) : routine(topics(), goal(), today())),
      dehpause: () => { if (!run || run.done) return; if (run.left != null) { c.unlock(); run.end = Date.now() + run.left; run.left = null; awake(); } else pause(); c.render(); },
      dehskip: () => { if (run && !run.done) next(); },
      dehstop: () => { if (!run) return; if (run.sum) { run.done = true; sleep(); } else { run = null; sleep(); } c.render(true); },
      dehend: () => { run = null; c.home(); },
      dehadd: () => openSheet(head('Zeit eintragen') + `<p class="mute" style="margin-bottom:12px">Wie lange hast du heute ohne Gymmie gedehnt?</p><div class="chips eq">${MINS.map(m => `<button data-a="dehman" data-v="${m}">${m} min</button>`).join('')}</div>`),
      dehman: v => { const old = prog().v, s = +v * 60; closeSheet(); add(s); const got = prog().v - old; toast(v + ' Minuten eingetragen', 'Rückgängig', () => add(-got)); },
      dehcal: () => cal(today().slice(0, 7)), dehmon: m => cal(m), dehday: d => { const x = L.stretchDay(state(), d, today()); toast(c.dlong(d) + ': ' + (x.any ? mt(x.v) + ' gedehnt' : 'nichts eingetragen')); }, dehback: () => closeSheet()
    };
    function cal(month) {
      const M = L.stretchMonth(state(), month, today());
      c.calendar({ back: 'dehback', month, days: M.days, mon: 'dehmon', day: 'dehday', cell: x => [x.ok ? 'done' : x.any ? 'part' : '', x.any ? (x.v < 60 ? x.v + ' s' : Math.floor(x.v / 60) + ' min') : '', mt(x.v) + (x.ok ? ', Ziel geschafft' : '')],
        sum: M.any && `<p><b>An ${M.any} ${M.any === 1 ? 'Tag' : 'Tagen'} gedehnt</b></p><p class="small mute" style="margin-top:4px">Ziel ${M.ok}-mal geschafft.</p>`, hint: 'Grün heißt Dehnziel geschafft, hellgrün ein Teil davon.' });
    }
    return { view, card, tick, actions, label: () => on() ? goal() + ' min am Tag' : 'Aus' };
  }
  root.Dehnen = { create, routine, steps, EX, TOPICS, AREAS, HOLD };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Dehnen;
})(typeof window !== 'undefined' ? window : globalThis);
