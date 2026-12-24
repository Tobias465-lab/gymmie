/* Automatische Sicherung im Konto. Freiwillig: Erst nach „Einschalten“ geht eine Kopie der Daten an den Server. */
(function () {
  'use strict';
  const KEY = 'gymmie.v1.wolke', QUIET = 15000, GAP = 300000, FEW = 10;

  async function pack(text) {
    const raw = new Blob([text]);
    const b = new Uint8Array(await (window.CompressionStream ? new Response(raw.stream().pipeThrough(new CompressionStream('gzip'))) : raw).arrayBuffer());
    let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return btoa(s);
  }
  async function unpack(data) {
    const b = Uint8Array.from(atob(data), x => x.charCodeAt(0));
    if (b[0] !== 0x1f || b[1] !== 0x8b) return new TextDecoder().decode(b);
    if (!window.DecompressionStream) throw new Error('Dein Browser ist dafür zu alt. Aktualisiere zuerst dein Handy.');
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  const hash = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');

  function create(c) {
    const { $, esc, head, menu, row, openSheet, closeSheet, toast, state, api, me, setMe } = c;
    /* Stand dieses Geräts, getrennt vom Konto gespeichert und immer frisch gelesen, damit zwei offene Fenster sich nicht stören.
       on: ein, aus oder noch nicht entschieden. rev: Fassung am Server, auf der dieses Gerät aufbaut. sig und n: was dort liegt.
       tried: zuletzt abgeschickt, vielleicht ohne Antwort. ask: warum die Sicherung wartet, bis jemand entscheidet. */
    const read = () => { const m = me(); if (!m) return {}; try { const b = JSON.parse(localStorage.getItem(KEY)); if (b && b.user === m.id) return b; } catch (e) {} return { user: m.id }; };
    const write = p => { const b = { ...read(), ...p }; if (b.user) try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) {} return b; };
    const ready = () => state().profile.weights.length > 0;
    const when = at => new Date(at).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const sets = n => n + (n === 1 ? ' Satz' : ' Sätze');
    let timer = null, job = null, last = 0, busy = false;

    function run(force) {
      clearTimeout(timer); timer = null;
      if (job) return force ? job.then(() => run(true)) : job;
      return job = send(force).finally(() => { job = null; });
    }
    async function send(force, again) {
      const b = read(), id = b.user; if (!id || !b.on || (b.ask && !force) || !ready()) return;
      const text = JSON.stringify(state()), n = state().sets.length, sig = await hash(text);
      if (sig === b.sig && b.rev) { if (b.err) write({ err: null }); return; }
      // Plötzlich viel weniger Sätze, etwa nach einem Speicherfehler: Die gute Sicherung bleibt, bis jemand entscheidet.
      if (!force && b.n >= FEW && n < b.n / 2) { write({ ask: 'less' }); return c.redraw(); }
      try {
        const data = await pack(text); if (read().user !== id) return;
        write({ tried: sig }); last = Date.now();
        const r = await api('backup', { base: b.rev || 0, n, sig, data }); if (read().user !== id) return;
        write({ rev: r.at, sig, n, tried: null, err: null, ask: null });
        const m = me(); if (m) setMe({ ...m, backup: { at: r.at, n, sig } });
        if (b.ask || b.err) c.redraw();
      } catch (e) {
        if (read().user !== id) return;
        if (e.status === 409) {
          let m; try { m = await api('me'); } catch (x) { return; }
          if (read().user !== id) return; setMe(m);
          // Die eigene letzte Sicherung kam an, nur die Antwort nicht: einfach darauf aufbauen.
          if (!again && m.backup && (m.backup.sig === b.tried || m.backup.sig === b.sig)) { write({ rev: m.backup.at, sig: m.backup.sig, n: m.backup.n }); return send(force, true); }
          write({ ask: 'other', tried: null }); c.redraw();
        } else if (e.status === 410) { write({ on: undefined, rev: 0, sig: null, n: 0, tried: null, ask: null }); const m = me(); if (m) setMe({ ...m, backup: null }); c.redraw(); }
        // Ohne Netz kein Fehler: Beim nächsten Öffnen oder Speichern geht es weiter.
        else if (e.status) write({ err: e.message });
        if (force) throw e;
      }
    }
    const changed = () => { if (!read().on) return; clearTimeout(timer); timer = setTimeout(run, Math.max(QUIET, last + GAP - Date.now())); };
    document.addEventListener('visibilitychange', () => { if (document.hidden && timer) run(); });

    /* ---------- Ansichten ---------- */
    const err = '<p class="err" id="bk-err" role="alert" hidden></p>';
    const fail = m => { const e = $('#bk-err'); if (e && $('#sheet').open) { e.textContent = m; e.hidden = false; } else toast(m); };
    async function withBusy(fn) { if (busy) return; busy = true; try { await fn(); } catch (e) { fail(e.message); } busy = false; }
    const INFO = `<p>Gymmie legt eine Kopie von allem, was du einträgst, in dein Konto: Plan, Übungen, Sätze, Notizen, Körperdaten, Schlaf und Essen. Am neuen Handy meldest du dich an und holst alles zurück.</p>
      <p class="small mute" style="margin-top:12px">Freunde sehen die Sicherung nicht. Sie ist aber nicht extra verschlüsselt: Wer Gymmie betreibt, könnte sie am Server lesen.</p>
      <p class="small mute" style="margin-top:8px">Merk dir dein Passwort oder heb den Notfallcode auf. Ohne eins von beiden kommst du nicht mehr an die Sicherung.</p>`;
    const count = b => 'Die Sicherung ist vom ' + when(b.at) + ' und enthält ' + sets(b.n) + '.';
    function sheet() {
      const m = me(), b = read(), top = head('Training sichern');
      if (!c.on()) return openSheet(top + INFO + '<button class="btn pri" style="margin-top:16px" data-a="sform" data-v="new">Konto anlegen</button><button class="btn" style="margin-top:10px" data-a="sform" data-v="in">Anmelden</button>');
      if (!m) return openSheet(top + '<p>Dein Konto ist noch nicht geladen. Dafür brauchst du Internet.</p>');
      const saved = m.backup, here = ready();
      if (saved && (!b.on || b.ask)) {
        const why = b.ask === 'less' ? 'Auf diesem Handy sind nur noch ' + sets(state().sets.length) + '. Deshalb habe ich die Sicherung nicht überschrieben.' : b.ask ? 'Ein anderes Gerät hat zuletzt gesichert. Damit nichts verloren geht, wartet dieses Handy.' : 'In deinem Konto liegt eine Sicherung.';
        return openSheet(top + `<p>${why} ${count(saved)}</p>${err}<button class="btn pri" style="margin-top:16px" data-a="bkget">Zurückholen</button>${here ? '<p class="small mute" style="margin-top:6px">Du kannst sie danach mit diesem Handy zusammenführen.</p><button class="btn" style="margin-top:14px" data-a="bkover">Stand von diesem Handy sichern</button><p class="small mute" style="margin-top:6px">Ersetzt die Sicherung im Konto. Das geht nicht rückgängig.</p>' : ''}<button class="txt bad" data-a="bkoff">Sicherung löschen</button>`);
      }
      if (b.on) return openSheet(top + `<p><b>${b.rev ? 'Zuletzt gesichert: ' + when(b.rev) : 'Noch nicht gesichert'}</b></p><p class="mute" style="margin-top:6px">${b.rev ? sets(b.n) + ' im Konto. ' : ''}Neues sichert Gymmie von selbst, sobald du Internet hast.</p>${b.err ? `<p class="err">${esc(b.err)}</p>` : ''}${err}<button class="btn pri" style="margin-top:16px" data-a="bknow">Jetzt sichern</button><div class="gap"></div>${menu([row('bkoff', '', 'Ausschalten und löschen', '', true)])}<p class="small mute" style="margin-top:12px">Freunde sehen die Sicherung nicht. Wer Gymmie betreibt, könnte sie am Server lesen.</p>`);
      openSheet(top + INFO + err + (here ? '<button class="btn pri" style="margin-top:16px" data-a="bkon">Einschalten</button>' : ''));
    }
    const box = (t, p, no) => `<div class="card" style="margin-top:20px"><h3>${t}</h3><p class="mute" style="margin-top:4px">${p}</p><div class="btns" style="margin-top:12px">${no ? '<button class="btn" data-a="bkno">Nein danke</button>' : ''}<button class="btn" style="background:var(--acc);color:var(--onacc)" data-a="bk">Ansehen</button></div></div>`;
    // Karte unter „Heute“, nur solange etwas zu entscheiden ist
    function card() {
      const m = me(), b = read(); if (!m) return '';
      if (b.ask) return box('Sicherung wartet auf dich', b.ask === 'less' ? 'Hier sind viel weniger Sätze als in der Sicherung.' : 'Ein anderes Gerät hat auch gesichert.');
      if (b.on !== undefined) return '';
      return m.backup ? box('Sicherung gefunden', 'In deinem Konto liegt eine Sicherung deines Trainings.', true) : box('Training automatisch sichern?', 'Dann ist nichts weg, wenn du dein Handy verlierst.', true);
    }
    // Ganz am Anfang, bevor ein Profil angelegt ist
    const start = () => { const m = me(); return m && m.backup ? '<button class="btn pri" style="margin-bottom:12px" data-a="bk">Sicherung aus dem Konto zurückholen</button>' : c.on() ? '' : '<button class="btn" style="margin-top:12px" data-a="sform" data-v="in">Sicherung aus dem Konto holen</button>'; };
    const label = () => { const b = read(); return !c.on() ? 'mit Konto' : b.ask ? 'Wartet' : !b.on ? 'Aus' : b.err ? 'Fehler' : b.rev ? 'An' : 'Noch offen'; };

    const now = async force => { await run(force); const b = read(); if (b.err) throw new Error(b.err); return !b.ask && !!b.rev; };
    const actions = {
      bk: sheet,
      bkno: () => { write({ on: false }); c.redraw(); toast('Einschalten geht jederzeit im Profil'); },
      bkon: () => withBusy(async () => {
        write({ on: true, rev: 0, sig: null, n: 0, tried: null, ask: null, err: null });
        try { await now(true); } catch (e) { if (read().ask) return sheet(); if (e.status) { write({ on: undefined }); throw e; } closeSheet(); c.redraw(); return toast('Eingeschaltet. Gesichert wird, sobald du Internet hast.'); }
        closeSheet(); c.redraw(); toast('Dein Training ist gesichert');
      }),
      bknow: () => withBusy(async () => { const b0 = read(); try { await now(true); } catch (e) { if (read().ask || !read().on) return sheet(); throw e; } sheet(); toast(read().rev === b0.rev ? 'Alles ist schon gesichert' : 'Gesichert'); }),
      bkget: () => withBusy(async () => {
        const id = me().id, r = await api('backupget'); let raw;
        try { raw = JSON.parse(await unpack(r.data)); } catch (e) { throw e instanceof SyntaxError || e instanceof TypeError ? new Error('Die Sicherung ist nicht lesbar.') : e; }
        c.restore(raw, () => { if (!me() || me().id !== id) return; write({ on: true, rev: r.at, sig: r.sig, n: r.n, tried: null, ask: null, err: null }); run(true).catch(() => {}); });
      }),
      bkover: () => withBusy(async () => {
        const m = await api('me'); setMe(m);
        write({ on: true, rev: m.backup ? m.backup.at : 0, sig: null, n: 0, tried: null, ask: null, err: null });
        try { await now(true); } catch (e) { if (read().ask) return sheet(); throw e; }
        closeSheet(); c.redraw(); toast('Dein Training ist gesichert');
      }),
      bkoff: () => c.confirm('Sicherung löschen?', 'Die Kopie in deinem Konto wird gelöscht und Gymmie sichert nicht mehr von selbst. In den Sicherungen des Anbieters liegt sie noch bis zu 7 Tage. Dein Training auf diesem Handy bleibt.', 'Löschen', 'bkoff2'),
      bkoff2: () => withBusy(async () => {
        const b = read(); write({ on: false }); clearTimeout(timer); timer = null; if (job) await job.catch(() => {});
        try { setMe(await api('backupdel')); } catch (e) { write({ on: b.on }); throw e; }
        write({ on: false, rev: 0, sig: null, n: 0, tried: null, ask: null, err: null }); closeSheet(); c.redraw(); toast('Sicherung gelöscht');
      })
    };
    return {
      actions, card, start, label, changed, sheet,
      // Nach dem Laden des Kontos: nachholen, was offen ist
      synced: () => { if (!timer) run(); },
      // Nach dem Anmelden: gleich zeigen, wenn es etwas zurückzuholen gibt
      signedIn: () => { const m = me(), b = read(); if (m && m.backup && (b.on === undefined || !ready())) { sheet(); return true; } if (!ready()) { toast('Angemeldet. In diesem Konto liegt keine Sicherung.'); return true; } return false; },
      // Vor dem Abmelden noch schnell sichern, aber nicht lange warten
      leaving: () => Promise.race([Promise.resolve(run()).catch(() => {}), new Promise(r => setTimeout(r, 4000))]),
      fresh: () => { const b = read(); return !!b.on && !b.ask && b.rev > Date.now() - 14 * 864e5; }
    };
  }
  window.Sicherung = { create, pack, unpack };
})();
