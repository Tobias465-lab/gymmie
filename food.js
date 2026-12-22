/* Essen: Tagesansicht, Mahlzeiten, Lebensmittel suchen und Barcodes lesen. Produktdaten: Open Food Facts (ODbL), direkt vom Handy abgefragt.
   Gesendet wird nur das Suchwort oder die Nummer. Einfache Lebensmittel stehen in data.js und gehen auch offline. */
(function () {
  'use strict';
  const API = 'https://world.openfoodfacts.org/api/v2/product/', SEARCH = 'https://search.openfoodfacts.org/search';
  const NEED = 'code,product_name,product_name_de,brands,nutriments,serving_quantity,product_quantity,stores,countries', NEEDS = NEED + ',unique_scans_n';
  const norm = s => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const num = (v, a, b) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && isFinite(n) && n >= a && n <= b ? n : null; };
  const text = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
  /* ---------- Geschäfte ----------
     Zuerst zählt die Eigenmarke, denn die gibt es nur bei einem Händler. Sonst gilt das Feld „stores“ von Open Food Facts. Ohne sichere Angabe bleibt es leer.
     Belege: hofer (austria-forum.org Hofer KG, leadersnet.at 99193, ages.at, codecheck.info Milfina, news.at Marken hinter Eigenmarken), lidl (lidl.de Eigenmarken Food, corporate.lidl.at Wertschöpfung 2026, ages.at, kaufda.de),
     spar (spar.at/eigenmarken/lebensmittel), billa (shop.billa.at/marken; clever und Ja! Natürlich auch Adeg und Sutterlüty: presse.rewe-group.at, janatuerlich.at), penny (rewe-group.at). Stand Dezember 2026.
     Marken mit * gibt es in anderen Ländern bei anderen Händlern, sie zählen nur bei Produkten, die in Österreich verkauft werden. */
  const OWN = {
    'Hofer': 'Zurück zum Ursprung|Natur aktiv*|FairHOF*|Sonnhof*|Genuss 100% aus Österreich|Milfina*|Milsani*|Choceur*|Martello*|Gourmet Finest Cuisine*|Flying Power*|Vitaquelle*|Sweet Land*',
    'Lidl': 'Milbona|Alesto|Vemondo|Freeway*|Solevita|Saskia*|Kong Strong|Dulano|Metzgerfrisch|Bon Gelati|Chef Select|Alpengut*|Wiesentaler*|Ein gutes Stück Heimat|Maribel|Mister Choc|Mr Choc|Kania|Baresa|Snack Day|Culinea|Harvest Basket|Trattoria Alfredo|Grillmeister|Lord Nelson|Golden Sun|Combino|Crownfield|Belbake|Freshona|Nixe|Sondey|J.D. Gross|Fin Carré',
    'Spar': 'S-Budget*|Despar*|Tann*|Spar Natur*pur*|Spar Vital*|Spar Veggie*|Spar Premium*|Spar High Protein*|Spar enjoy*|Spar free from*',
    'Billa': 'Billa Bio*|Billa immer gut*|Billa Genusswelt*|Simply Good*|Da komm\' ich her!*|Franz Leopold*|Fullspeed*|Hofstädter*|Larsini*|Omis Schmankerl*|Vegavita*|Wegenstein*',
    'Billa,Adeg,Sutterlüty': 'Clever*|Ja! Natürlich*',
    'Penny': 'Ich bin Österreich'
  };
  const words = s => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
  const BRAND = new Map(Object.entries(OWN).flatMap(([shop, l]) => l.split('|').map(b => { const at = b.endsWith('*'), name = at ? b.slice(0, -1) : b; const o = { name, shops: shop.split(','), at }; return [[words(name).join(' '), o], [words(name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')).join(' '), o]]; }).flat()));
  // Schreibweisen im Suchwort und im Feld „stores“. Interspar und Eurospar gehören zu Spar, Billa Plus und Merkur zu Billa.
  const SHOP = { hofer: 'Hofer', lidl: 'Lidl', spar: 'Spar', eurospar: 'Spar', interspar: 'Spar', billa: 'Billa', merkur: 'Billa', penny: 'Penny', adeg: 'Adeg', sutterluety: 'Sutterlüty', mpreis: 'MPreis', unimarkt: 'Unimarkt', dm: 'dm', bipa: 'Bipa' };
  const list = v => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).filter(x => typeof x === 'string').map(x => words(x.replace(/^\s*[a-z]{2}:/, '')).join(' ')).filter(Boolean);
  const inAT = d => list(d.countries).some(x => /^(austria|oesterreich|autriche|at)$/.test(x));
  const shopsOf = d => {
    const at = inAT(d);
    for (const b of list(d.brands)) {
      const o = BRAND.get(b); if (o) { if (at || !o.at) return o.shops; continue; }
      const s = SHOP[b.split(' ')[0]]; if (s && (at || s === 'Lidl')) return [s]; // Marke heißt wie das Geschäft, zum Beispiel „Spar Vital“
    }
    return [...new Set(list(d.stores).map(x => SHOP[x.split(' ')[0]]).filter(x => x && (at || x === 'Hofer')))].slice(0, 3);
  };
  /* „Hofer Skyr“ wird zu Geschäft Hofer und Suchwort Skyr */
  const splitShop = q => { let shop = ''; const rest = q.trim().replace(/\bbilla\s+plus\b/i, 'Billa').split(/\s+/).filter(w => { const s = SHOP[words(w).join('')]; if (s && !shop) { shop = s; return false; } return true; }); return { shop, rest: rest.join(' ') }; };
  /* Zusatz zur Abfrage: Produkte dieses Geschäfts und seine Eigenmarken. Open Food Facts unterscheidet hier Groß und Klein, deshalb alle üblichen Schreibweisen. */
  const spell = x => { const slug = x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); return [...new Set([x, x.toUpperCase(), x.toLowerCase(), slug])]; };
  const oneOf = (field, l) => field + ':(' + [...new Set(l)].map(x => `"${x}"`).join(' OR ') + ')';
  const shopQuery = shop => [
    oneOf('stores', Object.keys(SHOP).filter(k => SHOP[k] === shop).flatMap(k => spell(k === 'sutterluety' ? 'Sutterlüty' : k === 'mpreis' ? 'MPreis' : k[0].toUpperCase() + k.slice(1))).concat(shop === 'Billa' ? spell('Billa Plus') : [])),
    oneOf('brands', [shop, ...[...BRAND.values()].filter(o => o.shops.includes(shop)).map(o => o.name)].flatMap(spell).map(x => 'xx:' + x))];
  /* Fremde Daten: nur übernehmen, was plausibel ist. p und k gelten je 100 g oder 100 ml. */
  const product = d => {
    if (!d || typeof d !== 'object') return null;
    const sh = shopsOf(d), n = d.nutriments && typeof d.nutriments === 'object' ? d.nutriments : {}, kj = num(n['energy-kj_100g'], 0, 4000), kc = num(n['energy-kcal_100g'], 0, 950);
    const b = Array.isArray(d.brands) ? d.brands[0] : typeof d.brands === 'string' ? d.brands.split(',')[0] : '';
    return { shops: sh, name: text(d.product_name_de, 60) || text(d.product_name, 60), brand: text(b, 40).replace(/^[a-z]{2}:/, '').replace(/(^|[\s-])(\p{Ll})/gu, (_, a, x) => a + x.toUpperCase()), p: num(n.proteins_100g, 0, 100), k: kc != null ? kc : kj != null ? kj / 4.184 : null, c: num(n.carbohydrates_100g, 0, 100), f: num(n.fat_100g, 0, 100), b: num(n.fiber_100g, 0, 100), veg: num(n['fruits-vegetables-legumes-estimate-from-ingredients_100g'], 50, 100) != null, serv: num(d.serving_quantity, 1, 2000), pack: num(d.product_quantity, 1, 5000) };
  };
  /* ---------- Suche in den eingebauten Listen ----------
     Österreichische Wörter finden auch die deutschen Einträge der Nährwerttabelle, Mehrzahl und kleine Endungen stören nicht. */
  const AT = [['palatschinke', 'pfannkuchen'], ['semmel', 'broetchen'], ['weckerl', 'broetchen'], ['topfen', 'quark'], ['erdaepfel', 'kartoffel'], ['paradeiser', 'tomate'], ['faschierte', 'hackfleisch'], ['marille', 'aprikose'], ['zwetschke', 'pflaume'], ['kren', 'meerrettich'], ['schlagobers', 'schlagsahne'], ['obers', 'sahne'], ['karfiol', 'blumenkohl'], ['fisole', 'gruene bohne'], ['melanzani', 'aubergine'], ['kukuruz', 'mais'], ['ribisel', 'johannisbeere'], ['vogerlsalat', 'feldsalat'], ['eierschwammerl', 'pfifferling'], ['schwammerl', 'pilz'], ['hendl', 'haehnchen'], ['huhn', 'haehnchen'], ['huehner', 'haehnchen'], ['nockerl', 'spaetzle'], ['rotkraut', 'rotkohl'], ['weisskraut', 'weisskohl'], ['eierspeise', 'ruehrei'], ['laibchen', 'frikadelle'], ['stelze', 'haxe'], ['blunzn', 'blutwurst'], ['ribiselmarmelade', 'konfituere'], ['marmelade', 'konfituere'], ['brokkoli', 'broccoli'], ['jogurt', 'joghurt'], ['kebap', 'kebab'], ['gspritzt', 'schorle'], ['gespritzt', 'schorle'], ['haxerl', 'keule'], ['germ', 'hefe'], ['biskotte', 'loeffelbiskuit'], ['schweins', 'schweine'], ['kipferl', 'hoernchen'], ['rote ruebe', 'rote bete']];
  const forms = (w, loose) => { const l = [w]; for (const [a, b] of AT) if (w.includes(a)) l.push(w.replace(a, b)); if (loose) for (const x of l.slice()) { const y = x.replace(/(en|er|e|n|s|l)$/, ''); if (y !== x && y.length > 4) l.push(y); } return l; };
  const entry = f => ({ name: f[0], brand: '', p: f[1], k: f[2], c: f[6], f: f[7], b: f[8], veg: !!f[9], serv: f[3] || null, unit: f[4] || '', pack: null, basic: true });
  const table = text => text.split('\n').map(l => { const [name, p, k, c, f, b, v] = l.split('|'), n = x => x === '' ? null : +x; return { name, brand: '', p: n(p), k: n(k), c: n(c), f: n(f), b: n(b), veg: v === '1', serv: null, unit: '', pack: null, basic: true }; });
  /* Treffer am Wortanfang zählen mehr als mitten im Wort, die eigene Liste mehr als die große Tabelle, kurze Namen mehr als lange. */
  const score = (t, ws, own, name) => {
    let s = (own ? 14 : 0) - name.length / 12 - (/\broh$/.test(name) ? 1 : 0);
    for (const fs of ws) {
      let m = 0;
      for (const x of fs) { const p = (' ' + t + ' ').indexOf(' ' + x), whole = (' ' + t + ' ').includes(' ' + x + ' ');
        m = Math.max(m, p === 0 ? (whole ? 38 : 30) : p > 0 ? (whole ? 30 : 20) : x.length > 3 && (t + ' ').includes(x + ' ') ? 18 : x.length > 3 && t.includes(x) ? 6 : 0); }
      if (!m) return 0; s += m;
    }
    return s;
  };
  // Für Tippfehler: Doppelbuchstaben und stummes h weg, „ie“ wie „i“
  const plain = s => s.replace(/([a-z])\1/g, '$1').replace(/([gtr])h/g, '$1').replace(/ie/g, 'i');
  const cache = new WeakMap(), keyed = (l, f) => { let c = cache.get(l); if (!c) cache.set(l, c = l.map(f)); return c; };
  const same = f => [f.k, Math.round(f.p), Math.round(f.c), Math.round(f.f)].join();
  const basics = (list, q, big) => {
    const w = words(q); if (!w.length) return [];
    const own = keyed(list, x => ({ f: entry(x), t: words(x[0] + ' ' + (x[5] || '')).join(' '), own: true })), all = big ? own.concat(keyed(big, f => ({ f, t: words(f.name).join(' '), own: false }))) : own;
    for (const loose of [false, true]) {
      const ws = w.map(x => { const l = forms(x, loose); return loose ? l.map(plain) : l; }), seen = new Set();
      const hit = all.map(e => [score(loose ? plain(e.t) : e.t, ws, e.own, e.f.name), e]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
      for (const [, e] of hit) if (e.own) seen.add(same(e.f));
      if (hit.length) return hit.filter(([, e]) => e.own || !seen.has(same(e.f))).slice(0, 60).map(([, e]) => e.f); // gleiche Werte stehen schon in der eigenen Liste
    }
    return [];
  };
  /* Produkte ordnen: passender Name, vollständige Werte, in Österreich verkauft und oft gescannt zuerst. Fast gleiche Einträge nur einmal. */
  const rank = (hits, q, shop) => {
    const w = norm(q).trim(), seen = new Set();
    return hits.filter(Boolean).map(h => { const f = product(h); if (!f || !f.name || f.p == null) return null; const n = norm(f.name).trim(), at = inAT(h);
      return [(shop && f.shops.includes(shop) ? 1000 : 0) + (n === w ? 4 : n.startsWith(w) ? 2 : 0) + (at ? 3 : 0) + (f.k != null && f.c != null && f.f != null ? 2 : 0) + Math.log2(1 + (num(h.unique_scans_n, 0, 1e9) || 0)), f]; }).filter(Boolean).sort((a, b) => b[0] - a[0]).map(x => x[1])
      .filter(f => { const k = norm(f.name) + '|' + Math.round(f.p) + '|' + (f.k == null ? '' : Math.round(f.k / 10)); return !seen.has(k) && seen.add(k); }).slice(0, 24);
  };
  /* Prüfziffer von EAN-8, UPC-A und EAN-13 */
  const isCode = c => /^(\d{8}|\d{12}|\d{13})$/.test(c) && [...c].reverse().reduce((a, x, i) => a + x * (i % 2 ? 3 : 1), 0) % 10 === 0;

  /* ---------- Ausgewogen essen ----------
     Tag: 5 Portionen Obst und Gemüse (Österreichische Ernährungsempfehlungen, eine Portion ist eine Faust, hier mit 120 g gerechnet) und 30 g Ballaststoffe (DGE).
     Mahlzeit: der Teller aus Gemüse oder Obst, Beilage und Eiweiß. 0,25 g Protein pro kg nach ISSN, 30 g Kohlenhydrate sind eine Faustregel. */
  const PORTION = 120, VEG = 5, FIBER = 30, KEYS = ['p', 'k', 'c', 'f', 'b', 'v'];
  const SLOT = { f: 'Frühstück', m: 'Mittagessen', a: 'Abendessen', s: 'Snacks' }, slotOf = f => SLOT[f.m] ? f.m : 's';
  const total = list => { const t = { n: list.length, miss: {} }; for (const k of KEYS) { t[k] = Math.round(list.reduce((a, f) => a + (f[k] || 0), 0) * 10) / 10; t.miss[k] = list.filter(f => f[k] == null).length; } return t; };
  /* true: drin, false: fehlt, null: nicht genug Angaben */
  const plate = (list, kg) => { const t = total(list); return [
    ['Eiweiß', t.p >= Math.round(kg * .25)],
    ['Beilage', t.c >= 30 ? true : t.miss.c ? null : false],
    ['Obst oder Gemüse', t.v >= 100 ? true : list.some(f => f.v == null && f.c == null) ? null : false]]; };
  const tip = (list, protein, goal) => {
    if (!list.length) return 'Trag ein, was du isst. Dann siehst du, was heute noch gut dazupasst.';
    const t = total(list), v = Math.round(t.v / PORTION * 2) / 2;
    if (v < VEG) return v >= VEG - 1 ? 'Fast geschafft: Noch etwas Obst oder Gemüse, zum Beispiel ein Apfel.' : v ? 'Gut dazu passt noch Obst oder Gemüse, zum Beispiel Paprika, Karotten oder Beeren.' : 'Gut dazu passt heute noch Obst oder Gemüse. Eine Portion ist so groß wie deine Faust.';
    if (protein < goal) return 'Obst und Gemüse passen. Protein bekommst du noch aus Topfen, Eiern, Linsen, Fisch oder Fleisch.';
    if (t.b < FIBER && !t.miss.b) return 'Sehr gut. Mehr Ballaststoffe bringen Haferflocken, Vollkornbrot und Linsen.';
    return 'Das ist ausgewogen gegessen. Stark!';
  };

  function create(app) {
    const { $, esc, nf, head, row, menu, fold, openSheet, closeSheet, toast, parse, r1, sheet, gdate, setDay, protSheet, uid, save } = app;
    let slot = null, fd = null;
    const rec = () => app.state().days[gdate()] || {}, eaten = () => rec().food || [], back = () => slot ? mealSheet() : protSheet();
    const vals = f => nf(f.p) + ' g Protein' + (f.k == null ? '' : ', ' + nf(f.k) + ' kcal');
    const checks = l => plate(l, app.kg(gdate())).map(([n, ok]) => `<span class="${ok ? 'ok' : ''}">${ok ? '✓' : ok === null ? '?' : '○'} ${n}</span>`).join('');

    /* ---------- Tag ---------- */
    function daySheet() {
      slot = null; run++;
      const kg = app.state().settings.kcalGoal, list = eaten(), v = rec().protein || 0, g = app.goal(gdate()), t = total(list), veg = Math.round(t.v / PORTION * 2) / 2, pos = sheet.open && $('#food') ? sheet.scrollTop : 0;
      const tile = (val, of, name, frac) => `<div><b>${val}</b><span>${of}</span><span class="nm">${name}</span>${frac == null ? '' : `<span class="bar"><i style="width:${Math.min(100, frac * 100)}%"></i></span>`}</div>`;
      const en = t.p * 4 + t.c * 4 + t.f * 9, line = (n, val, unit, k, share) => `<tr><td>${n}${t.miss[k] ? ' *' : ''}</td><td>${nf(val)} ${unit}${share && en && !t.miss.c && !t.miss.f ? ` <span class="mute">(${Math.round(share / en * 100)} %)</span>` : ''}</td></tr>`;
      const quick = `<p class="small mute">Zählt sofort zum Tagesziel, auch ohne Mahlzeit.</p><div class="chips eq" style="margin-top:10px">${[10, 20, 30, 40].map(n => `<button data-a="padd" data-v="${n}">+${n}&nbsp;g</button>`).join('')}</div>
        <div class="btns" style="margin-top:10px"><button class="btn" data-a="padd" data-v="-10" ${v <= t.p ? 'disabled' : ''}>10 g weniger</button><button class="btn" data-a="pfull" ${v >= g ? 'disabled' : ''}>Ziel erreicht</button></div>`;
      openSheet(head('Essen') + app.dayToggle('fcal') + `<div id="food" class="card eat"><p class="big">${nf(v)} <small>von ${g} g Protein</small></p><div class="bar"><i style="width:${Math.min(100, v / g * 100)}%"></i></div>
          <div class="tiles">${tile(nf(veg), 'von ' + VEG + ' Portionen', 'Obst, Gemüse', veg / VEG)}${tile(nf(Math.round(t.b)), 'von ' + FIBER + ' g', 'Ballaststoffe', t.b / FIBER)}${tile(nf(Math.round(t.k)), kg ? 'von ' + nf(kg) + ' kcal' : 'kcal', '<button class="txt" data-a="kcal">' + (kg ? 'Kalorien ✎' : 'Ziel setzen') + '</button>', kg ? t.k / kg : null)}</div></div>
        <p class="tipp">${tip(list, v, g)}</p>
        ${menu(Object.entries(SLOT).map(([k, n]) => { const l = list.filter(f => slotOf(f) === k); return row('fmeal', k, n, l.length ? nf(total(l).p) + ' g Protein' : 'Eintragen', false, l.map(f => f.name).join(' · ')); }))}
        <div style="margin-top:12px">${list.length ? fold('f-det', 'Genaue Werte', '', `<table>${line('Energie', t.k, 'kcal', 'k')}${line('Protein', t.p, 'g', 'p', t.p * 4)}${line('Kohlenhydrate', t.c, 'g', 'c', t.c * 4)}${line('Fett', t.f, 'g', 'f', t.f * 9)}${line('Ballaststoffe', t.b, 'g', 'b')}${line('Obst und Gemüse', t.v, 'g', 'v')}</table><p class="small mute" style="margin-top:8px">${KEYS.some(k => k !== 'v' && t.miss[k]) ? '* Bei manchen Einträgen fehlt dieser Wert, in Wirklichkeit ist es also mehr. ' : ''}${t.miss.c || t.miss.f ? '' : 'Prozent zeigen den Anteil an der Energie aus Protein, Kohlenhydraten und Fett. '}Kalorien sind die Menge mal dem Wert je 100 g, alles zusammengezählt.</p>`) : ''}</div>
        <div style="margin-top:10px"><details class="fold" data-fold="f-quick" ${v > t.p || !list.length ? 'open' : ''}><summary><span class="grow">Nur Protein eintragen</span></summary><div class="in_">${quick}</div></details></div>
        <button class="btn pri" style="margin-top:14px" data-a="close">Fertig</button>`);
      sheet.scrollTop = pos;
    }

    /* ---------- Kalender ---------- */
    function calSheet(m) {
      run++; const L = app.L, M = L.proteinMonth(app.state(), m, app.today());
      app.calendar({ back: 'fday', month: m, days: M.days, mon: 'cmon', day: 'cday', cell: x => [x.ok ? 'done' : x.any ? 'part' : '', x.ok ? '✓' : x.any ? Math.round(x.v / x.goal * 100) + ' %' : '', x.ok ? 'Ziel erreicht, ' + nf(x.v) + ' g' : nf(x.v) + ' von ' + x.goal + ' g'],
        sum: M.any && `<p><b>${M.ok} von ${M.of} ${M.of === 1 ? 'Tag' : 'Tagen'} geschafft</b></p><p class="small mute" style="margin-top:4px">An ${M.any} ${M.any === 1 ? 'Tag' : 'Tagen'} eingetragen, im Schnitt ${nf(M.avg)} g Protein.</p>`,
        hint: 'Grün heißt, du hast dein Protein-Ziel erreicht. Tippe auf einen Tag, um ihn anzusehen oder etwas nachzutragen.' });
    }

    /* ---------- Kalorienziel, freiwillig: erst das Ziel, dann der Vorschlag ---------- */
    let fromProfile = false, est = null, plan = null, aim = null;
    const set = () => app.state().settings, AIMS = app.L.AIMS, sign = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + nf(Math.abs(v)), kgw = v => v ? sign(v) + ' kg pro Woche' : 'Dein Gewicht bleibt gleich';
    const kcalSheet = () => set().kcalGoal ? kcalView() : aimSheet();
    function aimSheet() {
      run++; openSheet(head('Was ist dein Ziel?', [set().kcalGoal ? 'kview' : 'kback']) + menu(Object.entries(AIMS).map(([k, a]) => row('kaim', k, a.n, set().aim === k ? '✓' : '', false, a.d))) + '<p class="small mute" style="margin-top:14px">Danach schlägt Gymmie dir Kalorien und Protein vor. Das ist freiwillig und Kalorien zählen nicht für die Serie.</p>');
    }
    function planSheet(a) {
      aim = a; run++; est = plan = null; const opt = l => l.map(([v, n]) => `<option value="${v}">${n}</option>`).join(''), h = app.state().profile.height;
      openSheet(head(AIMS[aim].n, ['kaims']) + `<div class="two"><label class="f" style="margin-top:4px"><span>Alter</span><input id="kc-a" inputmode="numeric" autocomplete="off" maxlength="3"></label><label class="f" style="margin-top:4px"><span>Geschlecht</span><select id="kc-s">${opt([['', 'Keine Angabe'], ['m', 'Männlich'], ['w', 'Weiblich']])}</select></label></div>
        <label class="f"><span>Dein Alltag ohne Sport</span><select id="kc-p">${opt([[1.4, 'Fast nur sitzen'], [1.6, 'Viel sitzen, etwas gehen'], [1.8, 'Meist gehen oder stehen'], [2, 'Schwere körperliche Arbeit']])}</select></label>
        <div class="two"><label class="f"><span>Sporttage pro Woche</span><input id="kc-d" inputmode="numeric" autocomplete="off" maxlength="1" value="${app.days()}"></label><label class="f"><span>Größe in cm</span><input id="kc-h" inputmode="numeric" autocomplete="off" maxlength="3" value="${h ? nf(h) : ''}"></label></div>
        <div id="kc-out" aria-live="polite"></div>
        <details class="fold" style="margin-top:14px"><summary><span class="grow">Eigene Zahl eintragen</span></summary><div class="in_"><label class="f" style="margin-top:4px"><span>kcal am Tag</span><input id="kc-g" inputmode="numeric" autocomplete="off" placeholder="zum Beispiel 2.600"></label><p class="err" id="kc-err" role="alert" hidden></p><button class="btn" style="margin-top:12px" data-a="ksave">Eigene Zahl speichern</button></div></details>`);
      $('#kc-p').value = '1.6'; estimate();
    }
    // Protein folgt dem Ziel. Ein selbst höher eingestellter Wert bleibt.
    const protFor = p => { const now = set().proteinPerKg; return set().aim === 'cut' && now === AIMS.cut.p && aim !== 'cut' ? p : Math.max(now, p); };
    function estimate() {
      const o = $('#kc-out'); if (!o) return; const age = parse($('#kc-a').value), days = parse($('#kc-d').value), kg = app.kg(gdate()), hi = parse($('#kc-h').value), height = hi >= 100 && hi <= 250 ? hi : null;
      est = Number.isInteger(age) && days >= 0 && days <= 7 ? app.energy({ age, sex: $('#kc-s').value, pal: Number($('#kc-p').value), days, kg }) : null;
      plan = est && app.L.kcalPlan(est, { aim, age, kg, height }); const hint = t => `<p class="small mute" style="margin-top:14px">${t}</p>`;
      if (!plan) { o.innerHTML = hint(age < 10 ? 'Für Kinder unter 10 Jahren gibt es hier keinen Vorschlag.' : 'Trag dein Alter ein, dann siehst du einen Vorschlag.'); return; }
      if (plan.ask) { o.innerHTML = hint('Trag noch deine Größe ein. Gymmie prüft damit, ob Abnehmen für dich passt.'); return; }
      const p = protFor(plan.p), no = aim === 'cut' && plan.why, w = AIMS[aim].w.map(v => nf(Math.round(Math.abs(v) * kg / 10) / 10));
      o.innerHTML = `<div class="card" style="margin-top:16px;background:var(--card2)">${no ? `<p style="margin-bottom:12px"><b>${plan.why === 'teen' ? 'Unter 18 schlägt Gymmie kein Minus vor.' : 'Dein Gewicht ist dafür schon niedrig.'}</b> ${plan.why === 'teen' ? 'Im Wachstum brauchst du genug Energie.' : 'Gymmie schlägt deshalb kein Minus vor.'} Wenn du abnehmen möchtest, besprich das bitte mit einer Ärztin oder einem Arzt.</p>` : ''}
        <p class="big" style="margin:0;color:inherit;font-size:44px">${nf(plan.kcal)} <small>kcal am Tag</small></p><p style="margin-top:8px">${nf(est.need)} Bedarf${plan.diff ? ' ' + (plan.diff > 0 ? '+ ' : '− ') + nf(Math.abs(plan.diff)) + ' für ' + (aim === 'cut' ? 'langsames Abnehmen' : aim === 'gain' ? 'mehr Gewicht' : 'Muskelaufbau') : ', kein Aufschlag'}</p>
        <p style="margin-top:4px">Protein: <b>${Math.round(kg * p / 5) * 5} g</b> am Tag (${nf(p)} g pro kg)</p>${no || aim === 'hold' ? '' : `<p style="margin-top:4px">Das passt zu etwa ${aim === 'cut' ? w[1] + ' bis ' + nf(Math.min(.5, Math.round(kg * .07) / 10)) + ' kg weniger' : w[0] + ' bis ' + w[1] + ' kg mehr'} pro Woche.</p>`}
        <button class="btn pri" style="margin-top:14px" data-a="kuse">Übernehmen</button></div>${plan.big ? hint('Bei deinem Gewicht lohnt sich Begleitung durch eine Ärztin, einen Arzt oder eine Diätologin.') : ''}${hint(`Grobe Schätzung nach der DGE. Dein echter Bedarf kann um einige Hundert kcal anders sein. Deshalb prüft Gymmie das Ziel später an deinem Gewicht. ${p !== set().proteinPerKg ? 'Dein Protein-Ziel ändert sich mit und zählt für die Serie. ' : ''}Alter und Geschlecht werden nicht gespeichert.`)}`;
    }
    // Ohne Vorschlag kennt Gymmie die Untergrenze nicht und schlägt später nie weniger vor.
    function store(g, low, p) { Object.assign(set(), { kcalGoal: g, aim, kcalAt: app.today(), kcalLow: low }); if (p) set().proteinPerKg = p; app.sync(); toast('Ziel gespeichert'); kcalBack(); }
    function kcalSave() {
      const g = parse($('#kc-g').value.trim().replace(/\.(?=\d{3}$)/, '')), min = est ? est.min : app.KCAL[0], bad = (t, calm) => { const e = $('#kc-err'); e.textContent = t; e.hidden = false; e.style.color = calm ? 'var(--ink)' : ''; };
      if (!Number.isInteger(g) || g > app.KCAL[1]) return bad('Trag eine ganze Zahl bis ' + nf(app.KCAL[1]) + ' ein.');
      if (g < min) return bad('Das ist sehr wenig für einen ganzen Tag. Gymmie nimmt Ziele ab ' + nf(min) + ' kcal. Willst du weniger essen, besprich das bitte mit einer Ärztin, einem Arzt oder einer Diätologin.', true);
      store(g, plan && plan.low ? plan.low : g);
    }
    function kcalView() {
      run++; const s = set(), c = app.L.kcalCheck(app.state(), app.today()), a = AIMS[s.aim];
      const txt = !c ? '' : { wait: () => `Trag 1 bis 2 Mal pro Woche dein Gewicht ein, am besten morgens. Gymmie sagt dir dann, ob das Ziel passt. Noch nötig: ${[c.n && c.n + (c.n === 1 ? ' Eintrag' : ' Einträge'), c.days && c.days + (c.days === 1 ? ' Tag' : ' Tage') + ' Abstand'].filter(Boolean).join(' und ')}.`,
        ok: () => `<b>${kgw(c.kg)}.</b> Das passt zu deinem Ziel. Lass alles so.`, light: () => `<b>${kgw(c.kg)}.</b> Dein Gewicht ist jetzt im niedrigen Bereich. Wähl am besten „Gewicht halten“.`,
        eat: () => `<b>${kgw(c.kg)}.</b> Du hast im Schnitt etwa ${nf(c.avg)} kcal eingetragen. Versuch zuerst, dein Ziel zu treffen.`,
        change: () => `<b>${kgw(c.kg)}.</b> Das ist ${s.aim === 'cut' ? (c.dir > 0 ? 'zu schnell' : 'weniger als geplant') : c.dir > 0 ? 'weniger als geplant' : 'mehr als geplant'}. Vorschlag: <b>${nf(c.to)} kcal</b> statt ${nf(s.kcalGoal)}.`,
        limit: () => `<b>${kgw(c.kg)}.</b> Weiter runter geht Gymmie nicht. Besprich das bitte mit einer Diätologin oder einem Arzt.` }[c.s]();
      openSheet(head('Kalorienziel', ['kback']) + `<div class="card"><p class="big" style="margin:0;color:inherit;font-size:44px">${nf(s.kcalGoal)} <small>kcal am Tag</small></p><p class="mute" style="margin-top:4px">${a ? a.n : 'Noch kein Ziel gewählt'}</p></div>
        ${a && s.kcalAt ? `<div class="card" style="margin-top:12px"><h3>Passt das Ziel noch?</h3><p style="margin-top:8px">${txt}</p>${c && c.s === 'change' ? `<button class="btn pri" style="margin-top:12px" data-a="kadapt" data-v="${c.to}">Auf ${nf(c.to)} kcal ändern</button>` : ''}
        <label class="f"><span>Gewicht heute in kg</span><input id="kw" inputmode="decimal" autocomplete="off" placeholder="${nf(app.kg(app.today()))}"></label><p class="err" id="kw-err" role="alert" hidden></p><button class="btn" style="margin-top:10px" data-a="kweigh">Gewicht speichern</button></div>` : ''}
        <button class="btn" style="margin-top:14px" data-a="kaims">${a ? 'Ziel ändern' : 'Ziel wählen'}</button><button class="btn" style="margin-top:10px" data-a="koff">Kalorienziel ausschalten</button>`);
    }
    function weigh() {
      const kg = parse($('#kw').value), w = app.state().profile.weights, t = app.today(), e = $('#kw-err');
      if (!(kg >= 20 && kg <= 400)) { e.textContent = 'Trag dein Gewicht in kg ein.'; e.hidden = false; return; }
      const i = w.findIndex(x => x.date === t); if (i >= 0) w.splice(i, 1); w.push({ date: t, kg }); app.sync(); kcalView(); toast('Gewicht gespeichert');
    }
    const kcalBack = () => { run++; fromProfile ? app.profile() : protSheet(); };

    /* ---------- Eine Mahlzeit ---------- */
    let recent = [];
    function mealSheet() {
      run++; const st = app.state(), all = eaten(), list = all.map((f, i) => ({ f, i })).filter(x => slotOf(x.f) === slot), l = list.map(x => x.f), t = total(l), pos = sheet.open && $('#meal') ? sheet.scrollTop : 0;
      const have = new Set(st.foods.map(f => f.name)); recent = [];
      for (const d of Object.keys(st.days).sort().reverse().slice(0, 30)) for (const f of (st.days[d].food || []).slice().reverse()) if (recent.length < 6 && !have.has(f.name)) { have.add(f.name); recent.push(f); }
      const add = (a, v, f, edit) => `<div class="mrow"><button class="grow ren" data-a="${a}" data-v="${esc(v)}" aria-label="${esc(f.name)} eintragen"><b class="plus" aria-hidden="true">+</b><span>${esc(f.name)}<span class="small mute" style="display:block">${vals(f)}</span></span></button>${edit ? `<button class="ic_" data-a="fedit" data-v="${esc(v)}" aria-label="${esc(f.name)} ändern">✎</button>` : ''}</div>`;
      openSheet(head(SLOT[slot], ['fday']) + `<div id="meal">${l.length ? `<div class="menu">${list.map(({ f, i }) => `<div class="mrow"><span class="grow">${esc(f.name)}<span class="small mute" style="display:block">${vals(f)}</span></span><button class="ic_" data-a="fdel" data-v="${i}" aria-label="${esc(f.name)} entfernen">×</button></div>`).join('')}</div>
          <p class="sum"><b>Zusammen</b> ${vals(t)}</p>${slot === 's' ? '' : `<div class="checks">${checks(l)}</div>`}` : `<p class="mute">${slot === 's' ? 'Obst, Nüsse oder Topfen sind gute Snacks.' : 'Der Teller: eine Hälfte Gemüse oder Obst, ein Viertel Beilage, am besten Vollkorn oder Erdäpfel, ein Viertel Eiweiß.'}</p>`}</div>
        <div class="btns" style="margin-top:14px"><button class="btn" data-a="fopen">Suchen</button><button class="btn" data-a="fscan">Barcode scannen</button></div>
        <button class="btn" style="margin-top:10px" data-a="fnew">Selbst eintragen</button>
        ${st.foods.length ? `<h3 class="sec">Deine Mahlzeiten</h3><div class="menu">${st.foods.map(f => add('fadd', f.id, f, true)).join('')}</div>` : ''}
        ${recent.length ? `<h3 class="sec">Zuletzt gegessen</h3><div class="menu">${recent.map((f, i) => add('frec', i, f)).join('')}</div>` : ''}
        ${l.length > 1 ? '<button class="txt" style="margin-top:12px" data-a="fmerge">Alles zusammen als eigene Mahlzeit merken</button>' : ''}
        <button class="btn pri" style="margin-top:14px" data-a="fday">Fertig</button>`);
      sheet.scrollTop = pos;
    }
    const strip = f => { const o = { name: f.name, p: f.p, k: f.k == null ? null : f.k }; for (const k of ['c', 'f', 'b', 'v']) if (f[k] != null) o[k] = f[k]; return o; };
    /* Trägt eine Portion ein. Ist damit das Tagesziel geschafft, bleibt die Feier offen. */
    const eat = f => { const m = slot || 's'; setDay(gdate(), r => { const had = r.protein || 0; r.food = [...(r.food || []), { ...strip(f), m }].slice(0, 60); r.protein = Math.min(1000, r1(had + f.p)); }); if (!sheet.querySelector('.party')) back(); };
    const keep = f => app.state().foods.push({ id: uid(), ...strip(f) });
    /* only: nur merken, nicht noch einmal eintragen */
    function foodSheet(f, only) {
      run++; fd = { ...(f || { name: '', p: null, k: null }), only: !!only };
      const inp = (id, label, v, mode) => `<label class="f"><span>${label}</span><input id="${id}" inputmode="${mode || 'decimal'}" autocomplete="off" value="${v == null ? '' : nf(v)}"></label>`;
      openSheet(head(fd.id ? 'Mahlzeit ändern' : only ? 'Mahlzeit merken' : 'Selbst eintragen', ['fback']) + `<label class="f" style="margin-top:0"><span>Name</span><input id="f-name" maxlength="60" autocomplete="off" placeholder="zum Beispiel Skyr mit Müsli" value="${esc(fd.name)}"></label>
        <div class="two">${inp('f-p', 'Protein in g', fd.p)}${inp('f-k', 'Kalorien (optional)', fd.k, 'numeric')}</div>
        <label class="check"><input type="checkbox" id="f-veg" ${fd.v > 0 ? 'checked' : ''}>Mit Obst oder Gemüse</label>
        <details ${['c', 'f', 'b'].some(k => fd[k] != null) || fd.v > 0 ? 'open' : ''}><summary>Mehr Werte (optional)</summary><div class="two">${inp('f-c', 'Kohlenhydrate in g', fd.c)}${inp('f-f', 'Fett in g', fd.f)}</div><div class="two">${inp('f-b', 'Ballaststoffe in g', fd.b)}${inp('f-v', 'Obst, Gemüse in g', fd.v > 0 ? fd.v : null)}</div></details>
        ${fd.id || only ? '' : '<label class="check"><input type="checkbox" id="f-keep" checked>In „Deine Mahlzeiten“ merken</label>'}
        <p class="err" id="fd-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="fsave">${fd.id || only ? 'Speichern' : 'Eintragen'}</button>${fd.id ? '<button class="btn bad" style="margin-top:10px" data-a="fkill">Mahlzeit löschen</button><p class="small mute" style="margin-top:12px">Was du schon eingetragen hast, bleibt, wie es war.</p>' : '<p class="small mute" style="margin-top:12px">Die Werte gelten für die ganze Portion, nicht je 100 g.</p>'}`);
    }
    function saveFood() {
      const fail = m => { $('#fd-err').textContent = m; $('#fd-err').hidden = false; }, name = $('#f-name').value.trim(), read = id => { const t = $(id).value.trim(); return t ? parse(t.replace(/\.(?=\d{3}$)/, '')) : null; };
      const f = { name, p: parse($('#f-p').value), k: read('#f-k'), c: read('#f-c'), f: read('#f-f'), b: read('#f-b'), v: read('#f-v') };
      if (!name) return fail('Gib der Mahlzeit einen Namen.');
      if (!(f.p >= 0 && f.p <= 300)) return fail('Trag das Protein in Gramm ein, zum Beispiel 25.');
      for (const [k, m, n] of [['k', 5000, 'Kalorien'], ['c', 1000, 'Kohlenhydrate'], ['f', 500, 'Fett'], ['b', 200, 'Ballaststoffe'], ['v', 5000, 'Obst und Gemüse']]) if (f[k] != null && !(f[k] >= 0 && f[k] <= m)) return fail(n + ': Trag eine Zahl bis ' + nf(m) + ' ein oder lass das Feld leer.');
      f.p = r1(f.p); if (f.k != null) f.k = Math.round(f.k); for (const k of ['c', 'f', 'b', 'v']) if (f[k] != null) f[k] = r1(f[k]);
      f.v = $('#f-veg').checked ? f.v || PORTION : 0; // ohne Menge zählt eine Portion
      const l = app.state().foods, i = l.findIndex(x => x.id === fd.id);
      if (fd.id && i >= 0) { l[i] = { id: fd.id, ...strip(f) }; save(); back(); }
      else if (fd.only) { keep(f); save(); back(); }
      else { if ($('#f-keep').checked) keep(f); eat(f); }
    }
    let more = false, q = '', hits = null, msg = '', note = '', busy = false, run = 0, cur = null, from = 'fsearch';
    const get = async url => {
      if (navigator.onLine === false) throw new Error('Dafür brauchst du Internet. Einfache Lebensmittel findest du auch offline.');
      const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
      try {
        const r = await fetch(url, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (r.status === 404) return null;
        if (r.status === 429) throw new Error('Das waren zu viele Anfragen. Warte eine Minute.');
        if (!r.ok) throw new Error('x');
        return await r.json();
      } catch (e) { throw new Error(/^(Das|Dafür)/.test(e.message) ? e.message : 'Open Food Facts antwortet gerade nicht. Probier es später oder trag die Werte selbst ein.'); }
      finally { clearTimeout(t); }
    };
    const per = f => nf(r1(f.p)) + ' g Protein' + (f.k == null ? '' : ', ' + nf(Math.round(f.k)) + ' kcal') + ' je 100\u00a0g';
    // Bei einer Suche nach „Hofer“ steht Hofer vorne, sonst höchstens zwei Geschäfte
    const shopTag = f => { const l = f.shops || [], s = splitShop(q).shop; return l.length ? `<span class="shop"><span class="vh">Geschäft: </span>${esc([...l].sort((a, b) => (b === s) - (a === s)).slice(0, 2).join(', '))}</span>` : ''; };
    const line = (f, i) => `<button class="mrow" data-a="fpick" data-v="${i}"><span class="grow">${esc(f.name)}<span class="small mute" style="display:block">${esc(f.brand ? f.brand + ' · ' : '')}${per(f)}</span></span>${shopTag(f)}<span class="mute" aria-hidden="true">›</span></button>`;
    let shown = [], big = null, bigLoad = null;
    /* Die große Nährwerttabelle erst laden, wenn jemand sucht. Klappt es nicht, bleibt die eigene Liste. */
    const loadBig = () => { if (!bigLoad) bigLoad = new Promise((ok, no) => { if (window.D.BLS) return ok(); const s = document.createElement('script'); s.src = 'lebensmittel.js'; s.onload = ok; s.onerror = no; document.head.append(s); }).then(() => { big = table(window.D.BLS); if (from === 'fsearch' && q) results(); }).catch(() => { bigLoad = null; }); };
    function results() {
      const box = $('#fs-out'); if (!box) return;
      const all = basics(app.basics, splitShop(q).rest, big), own = more ? all : all.slice(0, 6); shown = [...own, ...(hits || [])];
      box.innerHTML = (own.length ? `<h3 class="sec">Lebensmittel und Gerichte</h3><div class="menu">${own.map(line).join('')}</div>${all.length > own.length ? `<button class="txt" data-a="fmore">${all.length - own.length} weitere anzeigen</button>` : ''}` : '') +
        (busy ? '<p class="mute" style="margin-top:16px">Suche läuft …</p>' : msg ? `<p class="err" role="alert">${esc(msg)}</p>` : hits ? `<h3 class="sec">Produkte</h3>${note ? `<p class="small mute" style="margin-bottom:8px">${esc(note)}</p>` : ''}${hits.length ? `<div class="menu">${hits.map((f, i) => line(f, own.length + i)).join('')}</div>` : '<p class="mute">Nichts gefunden. Probier ein anderes Wort.</p>'}` : q.trim().length > 1 ? '<p class="small mute" style="margin-top:14px">Marken wie Snickers findest du mit „Suchen“.</p>' : '') +
        `<button class="btn" style="margin-top:14px" data-a="fnew">Selbst eintragen</button><p class="small mute" style="margin-top:12px">Lebensmittel und Gerichte: Durchschnittswerte, überwiegend aus dem Bundeslebensmittelschlüssel 4.0 (Max Rubner-Institut, CC BY 4.0, gekürzt und gerundet). Portionen sind Faustregeln. Produkte kommen von Open Food Facts, einer freien Datenbank. Jeder kann dort eintragen, vergleich im Zweifel mit der Packung. Das Geschäft steht nur dort, wo es eingetragen oder über die Eigenmarke bekannt ist.</p>`;
    }
    function searchSheet() {
      run++; busy = false; from = 'fsearch'; loadBig();
      openSheet(head('Lebensmittel suchen', ['fback']) + `<form id="fs-form"><label class="f" style="margin-top:0"><span>Name oder Barcode-Nummer</span><input id="fs-q" type="text" enterkeyhint="search" maxlength="60" autocomplete="off" placeholder="zum Beispiel Hofer Skyr" value="${esc(q)}"></label><button class="btn pri" style="margin-top:12px" type="submit">Suchen</button></form><div id="fs-out"></div>`);
      results();
    }
    async function search() {
      const i = $('#fs-q'); if (!i) return; q = i.value.trim(); i.blur(); const me = ++run;
      const digits = q.replace(/\s/g, ''); if (/^\d{8,13}$/.test(digits)) return lookup(digits, 'fsearch');
      const text = q.replace(/[^\p{L}\p{N}%,]+/gu, ' ').trim(); hits = null; msg = note = '';
      if (text.length < 2) { msg = 'Schreib mindestens 2 Buchstaben.'; return results(); }
      busy = true; results();
      try {
        // Mit Geschäft im Suchwort zusätzlich gezielt nach dem Feld „stores“ und den Eigenmarken fragen.
        const { shop, rest } = splitShop(text), word = rest || (shop ? '' : text);
        // Zwei Abfragen: in Österreich verkaufte Produkte und alle, jeweils die meistgescannten zuerst.
        const ask = x => get(SEARCH + '?q=' + encodeURIComponent(x) + '&langs=de&page_size=40&sort_by=-unique_scans_n&fields=' + NEEDS).then(r => r && Array.isArray(r.hits) ? r.hits : []);
        const austria = 'countries:"en:austria"', extra = shop ? shopQuery(shop).map(x => ask((word + ' ' + austria + ' ' + x).trim()).catch(() => [])) : [];
        const lists = await Promise.all([ask((word || text) + ' ' + austria).catch(() => []), ask(word || text), ...extra]); if (me !== run) return;
        hits = rank(lists.flat(), word || text, shop);
        if (shop) { const l = hits.filter(f => f.shops.includes(shop)); if (l.length) { if (!word) hits = l; } else if (!word) hits = []; else note = 'Mit ' + shop + ' ist hier nichts eingetragen. Das sind die übrigen Treffer.'; }
      } catch (e) { if (me !== run) return; msg = e.message; }
      busy = false; results();
    }
    async function lookup(code, prev) {
      const me = ++run; from = prev;
      const note = (t, html) => openSheet(head('Barcode', [prev]) + `<p>${esc(t)}</p>${html}`);
      const other = `<button class="btn pri" style="margin-top:14px" data-a="fnew">Selbst eintragen</button><button class="btn" style="margin-top:10px" data-a="${prev}">${prev === 'fscan' ? 'Noch einmal scannen' : 'Zurück zur Suche'}</button>`;
      if (!isCode(code)) return note('Diese Nummer stimmt nicht. Prüf die Ziffern unter dem Strichcode.', other);
      note('Produkt ' + code + ' wird gesucht …', '');
      try {
        const r = await get(API + code + '.json?fields=' + NEED); if (me !== run || !$('#sheet').open) return;
        const f = r && r.status !== 0 ? product(r.product) : null;
        if (!f) return note('Dieses Produkt kennt Open Food Facts noch nicht. Trag die Werte von der Packung ein.', other);
        if (f.p == null) { cur = f; return note((f.name || 'Das Produkt') + ': Hier fehlen die Nährwerte. Trag sie von der Packung ein.', other.replace('data-a="fnew"', 'data-a="fown"')); }
        if (!f.name) f.name = 'Produkt ' + code;
        portion(f);
      } catch (e) { if (me === run && $('#sheet').open) note(e.message, other); }
    }
    /* Menge wählen, Werte rechnen sich mit */
    const calc = () => { const g = parse($('#fp-g').value.trim().replace(/\.(?=\d{3}$)/, '')); if (!(g > 0 && g <= 5000)) return null; const o = { g, p: r1(cur.p * g / 100), k: cur.k == null ? null : Math.round(cur.k * g / 100), v: $('#fp-veg').checked ? r1(g) : 0 }; for (const k of ['c', 'f', 'b']) if (cur[k] != null) o[k] = r1(cur[k] * g / 100); return o; };
    const show = () => { const c = calc(), o = $('#fp-sum'); if (!o) return; o.innerHTML = c ? `${nf(c.p)} <small style="color:inherit">g Protein${c.k == null ? '' : ', ' + nf(c.k) + ' kcal'}</small><span class="small mute" style="display:block;font:14px/1.4 system-ui,sans-serif;margin-top:6px">${[['c', 'Kohlenhydrate'], ['f', 'Fett'], ['b', 'Ballaststoffe']].filter(([k]) => c[k] != null).map(([k, n]) => n + ' ' + nf(c[k]) + ' g').join(', ')}</span>` : '–'; document.querySelectorAll('[data-a=fgram]').forEach(b => b.setAttribute('aria-pressed', !!c && +b.dataset.v === c.g)); };
    function portion(f) {
      cur = f; const opt = [[f.serv, f.unit ? '1 ' + f.unit : 'Portion'], [100, ''], [f.pack, 'Packung']].filter(([g], i, a) => g && a.findIndex(x => x[0] === g) === i);
      openSheet(head(f.name, [from]) + `<p class="small mute">${esc([f.brand, (f.shops || []).join(', ')].filter((x, i, a) => x && a.indexOf(x) === i).map(x => x + ' · ').join(''))}${per(f)}</p><label class="f"><span>Menge in g oder ml</span><input id="fp-g" inputmode="decimal" autocomplete="off" value="${nf(f.serv || 100)}"></label>
        <div class="chips" style="margin-top:10px">${opt.map(([g, n]) => `<button data-a="fgram" data-v="${g}">${n ? n + ' (' + nf(g) + ')' : nf(g)}</button>`).join('')}</div>
        <p class="big" id="fp-sum" style="color:inherit;margin-top:14px"></p>
        <label class="check"><input type="checkbox" id="fp-veg" ${f.veg ? 'checked' : ''}>Ist Obst oder Gemüse</label>
        <label class="check"><input type="checkbox" id="fp-keep">In „Deine Mahlzeiten“ merken</label><p class="err" id="fp-err" role="alert" hidden></p>
        <button class="btn pri" style="margin-top:10px" data-a="feat">Eintragen</button>`);
      show();
    }

    /* ---------- Barcode ---------- */
    let reader = null;
    const load = () => reader || (reader = new Promise((ok, no) => { if (window.ZXingWASM) return ok(); const s = document.createElement('script'); s.src = 'scan/zxing.js'; s.onload = ok; s.onerror = no; document.head.append(s); }).then(() => window.ZXingWASM.prepareZXingModule({ overrides: { locateFile: (p, pre) => p.endsWith('.wasm') ? 'scan/zxing_reader.wasm' : pre + p }, fireImmediately: true })).catch(e => { reader = null; throw e; }));
    async function scanSheet() {
      const me = ++run; let cam = null; from = 'fscan';
      openSheet(head('Barcode scannen', ['fback']) + `<div class="scan"><video id="fs-v" class="photo" autoplay playsinline muted></video><i aria-hidden="true"></i></div><p class="mute" id="fs-t" role="status" style="margin-top:12px">Kamera startet …</p><button class="btn" style="margin-top:12px" data-a="fsearch">Nummer eintippen oder suchen</button>`);
      const v = $('#fs-v'), say = t => { const e = $('#fs-t'); if (e && me === run) e.textContent = t; }, alive = () => me === run && v.isConnected && $('#sheet').open && !document.hidden, off = () => { if (cam) cam.getTracks().forEach(t => t.stop()); cam = null; };
      if (navigator.onLine === false) return say('Zum Scannen brauchst du Internet.');
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('none');
        const ready = load(); ready.catch(() => {});
        cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (!alive()) return off();
        v.srcObject = cam; v.play().catch(() => {});
        try { await ready; } catch (e) { say('Der Barcode-Leser ließ sich nicht laden. Prüf dein Internet.'); return off(); }
        say('Halt den Strichcode in den Rahmen, etwa eine Handlänge entfernt.');
        const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); let last = '';
        while (alive()) {
          if (v.videoWidth) {
            // Nur der mittlere Ausschnitt, dafür in voller Schärfe
            const w = Math.round(v.videoWidth * .9), h = Math.round(v.videoHeight * .6), k = Math.min(1, 1800 / w); c.width = Math.round(w * k); c.height = Math.round(h * k); x.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, c.width, c.height);
            const r = await window.ZXingWASM.readBarcodes(x.getImageData(0, 0, c.width, c.height), { formats: ['EAN13', 'EAN8', 'UPCA'], tryHarder: true, maxNumberOfSymbols: 1 });
            const code = r[0] && r[0].text;
            if (code && isCode(code)) { if (code === last) { off(); if (alive()) { if (navigator.vibrate) navigator.vibrate(60); lookup(code, 'fscan'); } return; } last = code; } // zweimal gleich gelesen, dann stimmt es
          }
          await new Promise(r => setTimeout(r, 150));
        }
        off(); if (me === run && $('#sheet').open && v.isConnected) say('Pausiert. Öffne den Scanner neu.');
      } catch (e) { off(); say(e.name === 'NotAllowedError' ? 'Gymmie darf die Kamera nicht benutzen. Erlaub sie in den Einstellungen deines Handys oder Browsers.' : 'Die Kamera ist gerade nicht verfügbar. Du kannst die Nummer eintippen.'); }
    }
    document.addEventListener('submit', e => { if (e.target.id === 'fs-form') { e.preventDefault(); search(); } });
    document.addEventListener('input', e => { if (e.target.id === 'fs-q') { q = e.target.value; more = false; run++; busy = false; hits = null; msg = ''; results(); } if (e.target.id === 'fp-g') show(); if (/^kc-[aspdh]$/.test(e.target.id)) estimate(); });
    return { day: daySheet, actions: {
      kcal: v => { fromProfile = v === 'profil'; kcalSheet(); }, kback: () => kcalBack(), ksave: kcalSave, koff: () => { Object.assign(set(), { kcalGoal: null, kcalAt: null, kcalLow: null }); save(); kcalBack(); }, kuse: () => { if (plan && plan.kcal) store(plan.kcal, plan.low, protFor(plan.p)); },
      kaims: aimSheet, kaim: planSheet, kview: kcalView, kweigh: weigh, kadapt: v => { Object.assign(set(), { kcalGoal: +v, kcalAt: app.today() }); save(); kcalView(); toast('Ziel geändert'); },
      fcal: () => calSheet(gdate().slice(0, 7)), cmon: calSheet, cday: app.go,
      fday: () => protSheet(), fmeal: v => { slot = v; mealSheet(); }, fback: back, fnew: () => foodSheet(), fsave: saveFood,
      fadd: v => { const f = app.state().foods.find(x => x.id === v); if (f) eat(f); }, frec: v => { if (recent[+v]) eat(recent[+v]); }, fedit: v => { const f = app.state().foods.find(x => x.id === v); if (f) foodSheet(f); },
      fdel: v => { setDay(gdate(), r => { const f = (r.food || [])[+v]; if (!f) return; r.food = r.food.filter((_, i) => i !== +v); r.protein = Math.max(0, r1((r.protein || 0) - f.p)); }); if (!sheet.querySelector('.party')) back(); },
      fmerge: () => { const l = eaten().filter(f => slotOf(f) === slot), t = total(l), o = { name: 'Mein ' + SLOT[slot].replace('Snacks', 'Snack'), p: t.p, k: t.miss.k ? null : t.k, v: t.v }; for (const k of ['c', 'f', 'b']) if (!t.miss[k]) o[k] = t[k]; foodSheet(o, true); },
      fkill: () => { const l = app.state().foods, i = l.findIndex(x => x.id === fd.id), f = l[i]; if (!f) return; l.splice(i, 1); save(); closeSheet(); toast(f.name + ' gelöscht', 'Rückgängig', () => { app.state().foods.splice(i, 0, f); save(); back(); }); },
      fsearch: searchSheet, fscan: scanSheet, fpick: v => { const f = shown[+v]; if (f) { from = 'fsearch'; run++; portion(f); } },
      fmore: () => { const y = sheet.scrollTop; more = true; results(); sheet.scrollTop = y; }, fopen: () => { more = false; q = ''; hits = null; msg = note = ''; searchSheet(); }, fown: () => foodSheet({ name: cur ? cur.name : '', p: null, k: null }),
      fgram: v => { $('#fp-g').value = nf(+v); show(); },
      feat: () => {
        const c = calc(), bad = t => { $('#fp-err').textContent = t; $('#fp-err').hidden = false; };
        if (!c) return bad('Trag eine Menge bis 5000 ein.');
        if (c.p > 300 || c.k > 5000) return bad('Das ist sehr viel auf einmal. Trag eine kleinere Menge ein.');
        const amount = ', ' + nf(c.g) + ' g', f = { ...c, name: cur.name.slice(0, 60 - amount.length) + amount };
        if ($('#fp-keep').checked) keep(f); run++; eat(f);
      }
    } };
  }
  window.Food = { create, product, shopsOf, splitShop, shopQuery, basics, table, rank, isCode, total, plate, tip };
})();
