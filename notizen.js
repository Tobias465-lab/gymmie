/* Notizen übernehmen: Eingefügter Text geht zum Auswerten an die KI bei Cloudflare (server/worker.js, notes). Sie sagt nur,
   was in welcher Zeile steht. Gerechnet, geprüft und gespeichert wird hier am Gerät, und erst nach der Vorschau. */
(function (root) {
  'use strict';
  const CHARS = 3500, LINES = 60, PARTS = 6;
  const norm = s => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const pad = n => String(n).padStart(2, '0');
  const nums = s => (String(s).match(/\d+(?:[.,]\d+)?/g) || []).map(x => Number(x.replace(',', '.')));
  const lines = t => String(t).replace(/\r\n?/g, '\n').split('\n');

  /* Lange Notizen in Teile schneiden, am liebsten an einer leeren Zeile. at: wie viele Zeilen davor stehen. */
  const parts = t => {
    const all = lines(t).map(l => l.slice(0, 1000)), out = [];
    for (let i = 0; i < all.length;) {
      let n = 0, c = 0;
      while (i + n < all.length && n < LINES && c + all[i + n].length + 1 <= CHARS) c += all[i + n++].length + 1;
      if (i + n < all.length) for (let k = n; k > n / 2; k--) if (!all[i + k - 1].trim()) { n = k; break; }
      if (all.slice(i, i + n).some(l => l.trim())) out.push({ at: i, text: all.slice(i, i + n).join('\n') });
      i += n;
    }
    return out;
  };

  /* Ein Satz: { w, r } mit null, wo etwas fehlt, oder eine Veränderung { dr } / { dw } / { same }. */
  const token = s => {
    let m;
    if (s === '=') return [{ same: true }];
    if ((m = /^([+-]\d{1,2})$/.exec(s))) return [{ dr: Number(m[1]) }];
    if ((m = /^([+-]\d{1,3}(?:\.\d{1,2})?) ?kg$/i.exec(s))) return [{ dw: Number(m[1]) }];
    if ((m = /^(?:(\d{1,2}) ?\* ?)?(\?|[+-]?\d{1,3}(?:\.\d{1,2})?) ?(?:kg)? ?x ?(\?|\d{1,3})$/i.exec(s))) {
      const x = { w: m[2] === '?' ? null : Number(m[2]), r: m[3] === '?' ? null : Number(m[3]) }, n = m[1] ? Number(m[1]) : 1;
      if (n < 1 || n > 15 || (x.r != null && (x.r < 1 || x.r > 500))) return null;
      return Array.from({ length: n }, () => ({ ...x, ...(m[1] ? { n } : {}) }));
    }
    // 120x10x3 schreiben viele für drei gleiche Sätze
    if ((m = /^(\d{1,3}(?:\.\d{1,2})?) ?(?:kg)? ?x ?(\d{1,3}) ?x ?(\d{1,2})$/i.exec(s))) return token(m[3] + '*' + m[1] + 'x' + m[2]);
    return null;
  };
  // „12,5x8, 40x8“: Komma mit Ziffern links und rechts vor einem x ist ein Dezimalkomma, wenn ein Mensch tippt.
  const tokens = s => { const l = String(s).trim().split(/\s*[,;]\s*/).filter(Boolean).map(token); return l.length && l.every(Boolean) ? l.flat() : null; };
  const typed = s => tokens(String(s).replace(/×/g, 'x').replace(/−/g, '-').replace(/(\d),(\d+)(?=\s*(?:kg)?\s*x)(?!\d*\s*x\s*\d+\s*x)/gi, (m, a, b) => b === '5' || b === '25' || b === '75' ? a + '.' + b : m));

  /* Datum in einer Notizzeile: „3.11.“, „03.11.24“, „Mo 3.11“, „3. November“ oder „2024-11-03“. Ohne Jahr gilt der letzte solche Tag bis heute.
     „8/7/6“ und „12.5“ sind in Notizen meistens Wiederholungen und Gewicht, also kein Datum. */
  const MON = { jan: 1, feb: 2, mar: 3, maer: 3, apr: 4, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dez: 12 };
  const date = (s, today) => {
    let m, y = null, mo, d;
    if ((m = /\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/.exec(s))) [y, mo, d] = m.slice(1).map(Number);
    else if ((m = /(?:^|[^\d.,])(\d{1,2})\. ?(\d{1,2})\.(?: ?(20\d\d)\b|([12]\d)(?![\d,.]| ?(?:x|kg|kilo)))?/i.exec(s)) || (m = /\b(?:mo|di|mi|do|fr|sa|so)[a-z]*\.?,? (\d{1,2})\.(\d{1,2})(?!\d)/i.exec(s))) { d = +m[1]; mo = +m[2]; y = m[3] || m[4] ? +(m[3] || m[4]) : null; }
    else if ((m = /(?:^| )(\d{1,2}) (jan|feb|maer|mar|apr|mai|jun|jul|aug|sep|okt|nov|dez)(?:|t|uar|ruar|z|il|i|ust|tember|ober|ember)(?: (20\d\d))?(?: |$)/.exec(norm(s).replace(/jaen/, 'jan')))) { d = +m[1]; mo = MON[m[2]]; y = m[3] ? +m[3] : null; }
    else return null;
    if (y != null && y < 100) y += 2000;
    const make = y => { const x = y + '-' + pad(mo) + '-' + pad(d), t = new Date(x + 'T12:00:00Z'); return !isNaN(t) && t.getUTCMonth() + 1 === mo && t.getUTCDate() === d ? x : null; };
    if (y == null) { const n = +today.slice(0, 4); for (const k of [n, n - 1]) { const x = make(k); if (x && x <= today) return x; } return null; }
    const x = make(y); return x && x <= today ? x : null;
  };

  /* Antwort der KI lesen: „Nummer | Übung = üblicher Name | Sätze“. Steht eine Übung mehrmals in den Notizen, etwa an jedem Tag,
     kommen ihre Trainings zusammen. Das Datum liest die App selbst: In einer Zeile mit Sätzen gilt es nur für diese, sonst für alle darunter. */
  const read = (answers, text, today) => {
    const src = lines(text), groups = [], by = {}, hits = [], used = new Set();
    let g = null;
    for (const a of answers) for (const l of a.lines) {
      const p = typeof l === 'string' ? l.split('|').map(x => x.trim()) : []; if (p.length !== 3) continue;
      const i = a.at + Number(p[0]) - 1; if (!/^\d+$/.test(p[0]) || i < a.at || src[i] == null || !src[i].trim()) continue;
      if (p[1] && !/^[-–?]$/.test(p[1])) {
        const [name, std] = p[1].split('=').map(x => x.trim().slice(0, 60)), k = norm(std || name);
        if (!k && !norm(name)) continue;
        g = by[k] || by[norm(name)]; if (!g) { g = { name: name || std, std: std || name, raw: [] }; groups.push(g); }
        by[k] = by[norm(name)] = g;
      } else if (p[1]) continue;
      for (const s of p[2].split(';')) { const t = tokens(s); if (t && g) { hits.push({ g, line: i, tok: t }); used.add(i); } }
    }
    const head = []; let cur = null;
    src.forEach((l, i) => { const d = date(l, today); if (d && !used.has(i)) cur = d; head[i] = d || cur; });
    for (const h of hits) {
      const same = h.g.raw[h.g.raw.length - 1], d = head[h.line], step = h.tok.some(t => t.dr != null || t.dw != null || t.same);
      // Mehrere „+1“ unter demselben Datum können nicht am selben Tag gewesen sein.
      const clash = d && step && same && same.date === d;
      h.g.raw.push({ line: h.line, tok: h.tok, date: clash ? null : d, odd: check(src, h.line, h.tok) || !!clash });
    }
    const left = src.map((l, i) => [i, l.trim()]).filter(([i, l]) => /\d/.test(l) && !used.has(i) && !date(l, today)).map(x => x[1]);
    return { groups: groups.filter(g => g.raw.length), left };
  };
  /* Jede Zahl der KI muss in der Zeile stehen, sonst wird das Training zum Prüfen markiert. */
  const check = (src, i, t) => {
    const here = nums(src[i]), has = v => here.some(x => Math.abs(x - Math.abs(v)) < .001);
    return t.some(s => s.dr != null ? !has(s.dr) : s.dw != null ? !has(s.dw) : s.same ? false : (s.r != null && !has(s.r)) || !!s.w && !has(s.w) || s.n > 1 && !has(s.n) && here.length < s.n);
  };
  const fixed = x => x.tok.every(t => t.dr == null && t.dw == null && !t.same);
  /* Zeilen mit Gewicht untereinander: am selben Datum immer ein Training, ohne Datum nur, wenn man es so ankreuzt. */
  const group = (raw, join) => raw.reduce((o, x) => {
    const p = o[o.length - 1];
    if (p && fixed(p) && fixed(x) && x.line !== p.last && (x.date ? x.date === p.date : join && !p.date && x.line - p.last === 1)) o[o.length - 1] = { ...p, tok: [...p.tok, ...x.tok], odd: p.odd || x.odd, last: x.line };
    else o.push({ ...x, last: x.line });
    return o;
  }, []);
  const askJoin = raw => raw.some((x, i) => i && !x.date && !raw[i - 1].date && x.line - raw[i - 1].line === 1 && fixed(x) && fixed(raw[i - 1]));

  /* Rechnet „+1“ und Ähnliches aus: Die Veränderung gilt für alle Sätze vom letzten Mal. */
  const solve = ses => {
    let prev = null;
    return ses.map(x => {
      const ch = x.tok.filter(t => t.dr != null || t.dw != null || t.same), calc = ch.length > 0;
      let sets;
      if (calc && ch.length === x.tok.length) {
        if (!prev) return { ...x, sets: [], calc, bad: true };
        const many = ch.length > 1 && ch.length === prev.length && ch.every(t => t.dr != null || t.same), dr = ch.reduce((a, t) => a + (t.dr || 0), 0), dw = ch.reduce((a, t) => a + (t.dw || 0), 0);
        sets = prev.map((s, i) => ({ w: s.w == null ? null : Math.round((s.w + dw) * 100) / 100, r: s.r == null ? null : s.r + (many ? ch[i].dr || 0 : dr) }));
      } else if (calc) sets = [];
      else sets = x.tok.map(t => ({ w: t.w == null && prev && t.r != null ? prev[prev.length - 1].w : t.w, r: t.r, from: t.w == null }));
      const bad = !sets.length || sets.some(s => s.w == null || s.w < -300 || s.w > 1000 || !(Number.isInteger(s.r) && s.r >= 1 && s.r <= 500));
      if (sets.length) prev = sets;
      return { ...x, sets, calc: calc || sets.some(s => s.from), bad };
    });
  };
  const nf = n => String(n).replace('.', ',').replace('-', '−');
  const show = sets => sets.map(s => (s.w == null ? '?' : nf(s.w)) + '×' + (s.r == null ? '?' : s.r)).join('  ');
  const edit = sets => sets.map(s => (s.w == null ? '?' : s.w) + 'x' + (s.r == null ? '?' : s.r)).join(', ');

  /* Passende Übung: eigene vor Vorlagen, gleicher Name vor ähnlichem. */
  const ALIAS = { 'klimmis': 'klimmzuege', 'klimmzug': 'klimmzuege', 'pull ups': 'klimmzuege', 'bench press': 'bankdruecken', 'flachbankdruecken': 'bankdruecken', 'bench': 'bankdruecken', 'bizepscurls': 'bizeps curls', 'curls': 'bizeps curls', 'bicep curls': 'bizeps curls', 'latziehen': 'latzug', 'lat pulldown': 'latzug', 'squats': 'kniebeuge', 'squat': 'kniebeuge', 'kniebeugen': 'kniebeuge', 'deadlift': 'kreuzheben', 'leg press': 'beinpresse', 'seitheben kurzhantel': 'seitheben', 'lateral raises': 'seitheben', 'butterflys': 'butterfly', 'push ups': 'liegestuetze', 'beincurls': 'beinbeuger liegend', 'beinbeuger': 'beinbeuger liegend', 'schraegbankdruecken': 'schraegbankdruecken kurzhanteln', 'rudern': 'rudern kabel oder maschine', 'hammercurls': 'hammer curls am kabel', 'hammer curls': 'hammer curls am kabel', 'trizepsdruecken': 'trizepsdruecken am kabel', 'wadenheben': 'wadenheben stehend', 'dip': 'dips' };
  const match = (g, own, lib) => {
    const keys = [...new Set([g.name, g.std].flatMap(n => { const k = norm(n); return ALIAS[k] ? [k, ALIAS[k]] : [k]; }).filter(Boolean))];
    const act = own.filter(e => !e.archived && e.goal !== 'jump'), l = lib.filter(e => e.goal !== 'jump');
    for (const k of keys) { const e = act.find(e => norm(e.name) === k); if (e) return 'e:' + e.id; }
    for (const k of keys) { const x = l.find(e => norm(e.name) === k); if (x) { const e = act.find(e => e.lib === x.lib); return e ? 'e:' + e.id : 'l:' + x.lib; } }
    return 'new';
  };

  /* Datum für Trainings ohne Datum: Reihenfolge bleibt, drei Tage Abstand, alles vor dem ersten in der App eingetragenen Satz. */
  const place = (ses, first, today, addDays) => {
    const has = ses.filter(s => s.date), d = has.length > 1 && has[0].date > has[has.length - 1].date ? ses.slice().reverse() : ses.slice();
    const out = [], lim = addDays(today, -6); let next = first && first < lim ? first : lim;
    for (let i = d.length - 1; i >= 0; i--) {
      const s = d[i]; let day = s.date;
      if (!day) { day = addDays(next, -3); const p = d.slice(0, i).reverse().find(x => x.date); if (p && day <= p.date) { day = addDays(p.date, 1); if (day >= next) day = addDays(next, -1); } }
      out.unshift({ ...s, day, old: s.date ? 1 : 2 }); next = day < next || s.date ? day : next;
    }
    return out;
  };

  function create(c) {
    const { $, esc, head, openSheet, closeSheet, toast, state, today, sheet, LIB, MUSCLES, api, on, addDays, dlong, fold, apply } = c;
    let text = '', run = 0, got = null;
    const err = m => { const e = $('#n-err'); if (e) { e.textContent = m; e.hidden = false; } };
    const start = () => {
      run++; got = null;
      if (!on()) return openSheet(head('Notizen übernehmen') + '<p>Füg deine alten Trainingsnotizen ein, und eine KI trägt sie in deine Übungen ein. Du siehst vorher alles und kannst es ausbessern.</p><p style="margin-top:10px">Dafür brauchst du ein Konto, weil die KI nur ein begrenztes Gratis-Kontingent für alle hat.</p><button class="btn pri" style="margin-top:16px" data-a="ntab">Konto anlegen oder anmelden</button>');
      openSheet(head('Notizen übernehmen') + `<p>Kopier deine Trainingsnotizen hier hinein, so wie du sie geschrieben hast. Auch „+1“ versteht die KI.</p>
        <label class="f"><span>Deine Notizen</span><textarea id="n-text" rows="9" maxlength="${CHARS * PARTS}" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Bankdrücken 40 Kilo 8 Wiederholungen&#10;+1&#10;+1&#10;45 8">${esc(text)}</textarea></label>
        <p class="small mute" style="margin-top:10px">Der Text geht zum Auswerten kurz an eine KI bei Cloudflare und wird von Gymmie dort nicht gespeichert. Füg nur ein, was mit deinem Training zu tun hat.</p>
        <p class="err" id="n-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="nsend">Auswerten</button>`);
    };
    async function send() {
      const b = $('[data-a="nsend"]'), my = ++run; text = $('#n-text').value;
      if (!text.trim()) return err('Füg zuerst deine Notizen ein.');
      if (!/\d/.test(text)) return err('In diesem Text stehen keine Zahlen.');
      const p = parts(text); if (p.length > PARTS) return err('Das ist zu viel auf einmal. Nimm zuerst die Hälfte.');
      const answers = []; let stop = ''; b.disabled = true; $('#n-err').hidden = true;
      for (let i = 0; i < p.length; i++) {
        b.textContent = p.length > 1 ? 'Teil ' + (i + 1) + ' von ' + p.length + ' …' : 'KI liest mit …';
        try { const r = await api('notes', { text: p[i].text }); if (my !== run) return; answers.push({ at: p[i].at, lines: Array.isArray(r.lines) ? r.lines : [] }); if (r.cut) stop = 'Die Antwort war zu lang. Ein Teil fehlt vielleicht.'; }
        catch (e) { if (my !== run) return; stop = e.message; if (!/keine Sätze/.test(e.message)) break; }
      }
      if (!$('#n-text')) return;
      const r = read(answers, text, today());
      if (!r.groups.length) { b.disabled = false; b.textContent = 'Auswerten'; return err(stop || 'Die KI hat keine Sätze gefunden.'); }
      const own = state().exercises;
      got = { ...r, stop, groups: r.groups.map(g => ({ ...g, on: true, to: match(g, own, LIB), mus: '', join: false, ses: group(g.raw, false) })) };
      preview();
    }
    const groupHtml = (g, i) => {
      const s = solve(g.ses), own = state().exercises.filter(e => !e.archived && e.goal !== 'jump'), have = new Set(own.map(e => e.lib)), libs = LIB.filter(l => l.goal !== 'jump' && !have.has(l.lib));
      const opt = (v, n) => `<option value="${esc(v)}" ${g.to === v ? 'selected' : ''}>${esc(n)}</option>`, src = lines(text), n = s.filter(x => x.bad || x.odd).length;
      const seen = g.to.startsWith('e:') && state().sets.some(x => x.old && x.exId === g.to.slice(2));
      return `<div class="card nx" style="margin-top:12px"><label class="check" style="margin-top:0"><input type="checkbox" data-c="non" data-i="${i}" ${g.on ? 'checked' : ''}><b class="grow">${esc(g.name)}</b></label>
        ${g.on ? `<label class="f"><span>Gehört zu</span><select data-c="nto" data-i="${i}">${opt('new', 'Neue Übung: ' + g.name)}${own.length ? `<optgroup label="Deine Übungen">${own.map(e => opt('e:' + e.id, e.name)).join('')}</optgroup>` : ''}<optgroup label="Vorlagen">${libs.map(l => opt('l:' + l.lib, l.name)).join('')}</optgroup></select></label>
        ${g.to === 'new' ? `<label class="f"><span>Welcher Muskel?</span><select data-c="nmus" data-i="${i}"><option value="">Bitte wählen</option>${Object.entries(MUSCLES).map(([k, m]) => `<option value="${k}" ${g.mus === k ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>` : ''}
        ${askJoin(g.raw) ? `<label class="check"><input type="checkbox" data-c="njoin" data-i="${i}" ${g.join ? 'checked' : ''}><span>Zeilen untereinander sind Sätze vom selben Training</span></label>` : ''}
        ${seen ? '<p class="small mute" style="margin-top:8px">Für diese Übung hast du schon einmal Notizen übernommen. Pass auf, dass nichts doppelt ist.</p>' : ''}
        ${fold('n-' + i, s.length + (s.length === 1 ? ' Training' : ' Trainings'), n ? n + ' prüfen' : '', `<p class="small mute">Gewicht × Wiederholungen. Zum Ausbessern antippen.</p>${s.map((x, k) => `<div class="nl ${x.bad ? 'no' : x.odd ? 'odd' : ''}"><label class="f"><span>${x.date ? dlong(x.date) : 'Ohne Datum'}${x.bad ? ', unvollständig' : x.odd ? ', bitte prüfen' : x.calc ? ', ausgerechnet' : ''}</span><input data-c="ned" data-i="${i}" data-k="${k}" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(show(x.sets) || '')}"></label><p class="small mute">Notiz: ${esc([x.line, ...(x.last > x.line ? [x.last] : [])].map(j => src[j].trim().slice(0, 80)).join(' … '))}</p><button class="txt" data-a="ndel" data-v="${i}-${k}">Weglassen</button></div>`).join('')}`)}` : ''}</div>`;
    };
    function preview(keep) {
      const y = keep ? sheet.scrollTop : 0, sel = got.groups.filter(g => g.on), n = sel.reduce((a, g) => a + g.ses.length, 0), bad = sel.reduce((a, g) => a + solve(g.ses).filter(x => x.bad).length, 0);
      openSheet(head('Stimmt das so?', ['notes']) + `<p>Noch ist nichts gespeichert. Die KI kann sich irren, also schau kurz drüber.</p>
        ${got.stop ? `<p class="err" role="alert">${esc(got.stop)} ${got.groups.length ? 'Unten steht, was schon ausgewertet ist.' : ''}</p>` : ''}${got.groups.map(groupHtml).join('')}
        ${got.left.length ? '<div style="margin-top:12px">' + fold('n-left', 'Nicht übernommene Zeilen', got.left.length, `<p>${got.left.map(esc).join('<br>')}</p>`) + '</div>' : ''}
        <p class="small mute" style="margin-top:14px">Trainings ohne Datum behalten ihre Reihenfolge. Übernommene Sätze zählen nicht für Serie und Punkte, aber für „Letztes Mal“ und deinen Fortschritt.</p>
        ${bad ? `<p class="small mute" style="margin-top:8px">${bad === 1 ? 'Ein Training ist' : bad + ' Trainings sind'} unvollständig und ${bad === 1 ? 'wird' : 'werden'} ausgelassen, wenn du nichts ergänzt.</p>` : ''}
        <p class="err" id="n-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="ntake" ${n ? '' : 'disabled'}>Übernehmen</button>`);
      sheet.scrollTop = y;
    }
    document.addEventListener('change', e => {
      const t = e.target, k = t.dataset && t.dataset.c, g = got && got.groups[t.dataset.i]; if (!g || !/^n/.test(k || '')) return;
      if (k === 'non') g.on = t.checked; else if (k === 'njoin') { g.join = t.checked; g.ses = group(g.raw, g.join); } else if (k === 'nto') g.to = t.value; else if (k === 'nmus') { g.mus = t.value; return; }
      else if (k === 'ned') {
        const v = typed(t.value.trim().replace(/(\d)\s{2,}(?=[-−?\d])/g, '$1, ')), s = g.ses[t.dataset.k];
        if (!v || v.some(x => x.dr == null && x.dw == null && !x.same && x.r == null)) { toast('Schreib es zum Beispiel so: 40x8, 40x7'); return preview(true); }
        s.tok = v; s.odd = false;
      }
      preview(true);
    });
    const take = () => {
      const st = state(), sel = got.groups.filter(g => g.on);
      const miss = sel.find(g => g.to === 'new' && !g.mus && solve(g.ses).some(x => !x.bad)); if (miss) return err('Wähl bei „' + miss.name + '“ einen Muskel oder eine passende Übung.');
      const plan = sel.map(g => {
        const all = st.sets.filter(s => s.exId === g.to.slice(2)), own = all.filter(s => !s.old).map(s => s.date).sort(), days = new Set(all.filter(s => s.old !== 2).map(s => s.date));
        const list = place(solve(g.ses).filter(x => !x.bad), own[0], today(), addDays), fresh = list.filter(s => s.old === 2 || !days.has(s.day));
        return { to: g.to, name: g.name, mus: g.mus, list: fresh, skip: list.length - fresh.length };
      }).filter(g => g.list.length);
      if (!plan.length) return err('Es ist nichts Neues zum Übernehmen dabei.');
      if (apply(plan)) { text = ''; got = null; }
    };
    return { actions: {
      notes: start, nsend: send, ntake: take, ntab: () => { closeSheet(); c.account(); },
      ndel: v => { const [i, k] = v.split('-').map(Number); got.groups[i].ses.splice(k, 1); if (!got.groups[i].ses.length) got.groups.splice(i, 1); if (got.groups.length) preview(true); else start(); }
    } };
  }
  root.Notizen = { create, parts, tokens, typed, date, read, group, askJoin, solve, match, place, show, edit, norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Notizen;
})(typeof window !== 'undefined' ? window : globalThis);
