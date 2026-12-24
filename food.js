/* Essen: Tagesansicht, Mahlzeiten, Lebensmittel suchen und Barcodes lesen. Produktdaten: Open Food Facts (ODbL), direkt vom Handy abgefragt.
   Gesendet wird nur das Suchwort oder die Nummer. „Gekochtes schätzen“ schickt Foto und Text an die KI bei Cloudflare (server/worker.js, meal). Einfache Lebensmittel stehen in data.js und lebensmittel.js, rund 15.000 Marken in marken.js. Die gehen auch offline. */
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
  const AT = [['palatschinke', 'pfannkuchen'], ['semmel', 'broetchen'], ['weckerl', 'broetchen'], ['topfen', 'quark'], ['erdaepfel', 'kartoffel'], ['paradeiser', 'tomate'], ['faschierte', 'hackfleisch'], ['marille', 'aprikose'], ['zwetschke', 'pflaume'], ['kren', 'meerrettich'], ['schlagobers', 'schlagsahne'], ['obers', 'sahne'], ['karfiol', 'blumenkohl'], ['fisole', 'gruene bohne'], ['melanzani', 'aubergine'], ['kukuruz', 'mais'], ['ribisel', 'johannisbeere'], ['vogerlsalat', 'feldsalat'], ['eierschwammerl', 'pfifferling'], ['schwammerl', 'pilz'], ['hendl', 'haehnchen'], ['huhn', 'haehnchen'], ['huehner', 'haehnchen'], ['nockerl', 'spaetzle'], ['rotkraut', 'rotkohl'], ['weisskraut', 'weisskohl'], ['eierspeise', 'ruehrei'], ['laibchen', 'frikadelle'], ['stelze', 'haxe'], ['blunzn', 'blutwurst'], ['ribiselmarmelade', 'konfituere'], ['marmelade', 'konfituere'], ['brokkoli', 'broccoli'], ['jogurt', 'joghurt'], ['kebap', 'kebab'], ['gspritzt', 'schorle'], ['gespritzt', 'schorle'], ['haxerl', 'keule'], ['germ', 'hefe'], ['biskotte', 'loeffelbiskuit'], ['schweins', 'schweine'], ['kipferl', 'hoernchen'], ['rote ruebe', 'rote bete'], ['aepfel', 'apfel'], ['nuesse', 'nuss'], ['wuerste', 'wurst']];
  const forms = (w, loose) => { const l = [w]; if (/(en|eln|ern)$/.test(w) && w.length > 5) l.push(w.slice(0, -1)); for (const [a, b] of AT) for (const x of l.slice()) if (x.includes(a)) l.push(x.replace(a, b)); if (loose) for (const x of l.slice()) { const y = x.replace(/(en|er|e|n|s|l)$/, ''); if (y !== x && y.length > 4) l.push(y); } return l; };
  const entry = f => ({ name: f[0], brand: '', p: f[1], k: f[2], c: f[6], f: f[7], b: f[8], veg: !!f[9], al: f[5] || '', serv: f[3] || null, unit: f[4] || '', pack: null, basic: true });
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
  /* ---------- Marken ----------
     marken.js: Auszug aus Open Food Facts, häufig gescannte Produkte zuerst. */
  const brandTable = (text, shops) => text.split('\n').map((l, i) => { const x = l.split('|'), n = j => x[j] ? +x[j] : null;
    return { name: x[0], brand: x[1] || '', p: n(2) || 0, k: n(3) || 0, c: n(4) || 0, f: n(5) || 0, b: n(6), serv: n(7), unit: x[8] || '', pack: n(9), veg: x[10] === '1', shops: [...(x[11] || '')].map(c => shops[parseInt(c, 16)]).filter(Boolean), code: x[12] || '', i, t: ' ' + words(x[1] + ' ' + x[0] + ' ' + (x[13] || '')).join(' ') + ' ', n0: words(x[0]).join(' ') }; }).map(e => { const b = words(e.brand).join(' '); return b && e.code && e.n0.startsWith(b + ' ') ? { ...e, n0: e.n0.slice(b.length + 1) } : e; });
  // Klingt gleich, wird gleich: „Aktimel“ findet Actimel, „Snikers“ findet Snickers
  const sound = s => plain(s).replace(/ck|c/g, 'k').replace(/ph/g, 'f').replace(/y/g, 'i');
  const brands = (list, q, shop) => {
    const ws = words(q); if (!list || (!ws.length && !shop) || ws.join('').length < 2 && !shop) return [];
    const from = shop ? list.filter(e => e.shops.includes(shop)) : list; if (!ws.length) return from.slice(0, 60);
    const all = ws.join(' ');
    for (const loose of [false, true]) {
      const qs = ws.map(w => loose ? sound(w) : w), out = [];
      for (const e of from) {
        const t = loose ? e.t2 || (e.t2 = sound(e.t)) : e.t; let s = 0, squash = null;
        for (const w of qs) {
          const j = t.indexOf(' ' + w); let m = 0;
          if (j >= 0) m = t.includes(' ' + w + ' ') ? 30 : 20;
          else if (w.length > 3) { if (t.includes(w)) m = 8; else { if (squash == null) squash = t.replace(/ /g, ''); if (squash.includes(w)) m = 22; } } // „pickup“ findet „Pick Up“
          if (!m) { s = 0; break; } s += m;
        }
        if (s) out.push([s + (e.n0 === all ? 14 : e.n0.startsWith(all) ? 7 : 0) + (e.code ? 0 : 12) - Math.log2(1 + e.i) - e.n0.length / 14, e]);
      }
      if (out.length) { const named = new Set(out.filter(x => !x[1].code).map(x => x[1].n0)); return out.sort((a, b) => b[0] - a[0]).map(x => x[1]).filter(e => !e.code || !named.has(e.n0)).slice(0, 60); } // von Hand benannte ersetzen gleichnamige
    }
    return [];
  };
  /* Marken zuerst, wenn kein einfaches Lebensmittel mit genau diesen Wörtern anfängt */
  const brandFirst = (q, base, brand) => { if (!brand.length) return false; if (!base.length) return true; const ws = words(q), hit = f => { const t = ' ' + words(f.name + ' ' + (f.al || '')).join(' ') + ' '; return ws.every(w => forms(w).some(x => t.includes(' ' + x) || t.includes(x + ' '))); }; return !base.slice(0, 6).some(hit) && ws.every(w => brand[0].t.includes(' ' + w) || w.length > 3); };
  /* Name im Tagebuch: „Schoko-Banane“ wird zu „Corny Schoko-Banane“. Steht die Marke schon im Namen, bleibt er. */
  const label = f => { const b = f.brand && f.code !== undefined ? f.brand : '', t = words(f.name); return b && !words(b).some(w => t.includes(w)) && f.code ? b + ' ' + f.name : f.name; };

  /* ---------- Freitext ----------
     „2 Semmeln, 1 Actimel und 200 g Skyr“ wird zu einzelnen Einträgen mit Menge. */
  const NUM = { ein: 1, eine: 1, einen: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5, sechs: 6, halb: .5, halbe: .5, halber: .5, halbes: .5, halben: .5, '½': .5, '¼': .25, '¾': .75, anderthalb: 1.5, eineinhalb: 1.5 };
  const GRAM = { g: 1, gr: 1, gramm: 1, ml: 1, kg: 1000, l: 1000, liter: 1000, cl: 10, dl: 100, dag: 10, deka: 10 };
  const MEASURE = { el: 15, essloeffel: 15, tl: 5, teeloeffel: 5, glas: 250, glaeser: 250, tasse: 200, tassen: 200, haeferl: 250, schuessel: 300, schale: 200, teller: 350, handvoll: 30 };
  const COUNT = /^(x|mal|stueck|stk|riegel|becher|flasche|flaschen|flaeschchen|dose|dosen|scheibe|scheiben|portion|portionen|packung|packungen|kugel|kugeln|beutel|blatt|paar)$/;
  // „1/2“, „1 1/2“ und „1½“ werden zu Kommazahlen
  const fractions = t => t.replace(/(\d)\s*([½¼¾])/g, (m, a, b) => a + ' ' + { '½': '1/2', '¼': '1/4', '¾': '3/4' }[b]).replace(/(?:(\d+)\s+)?\b([1-3])\/([2-4])(?![\d/])/g, (m, a, b, c) => +b < +c ? String(Math.round((+(a || 0) + b / c) * 100) / 100) : m);
  const amount = part => {
    let ws = fractions(part).trim().replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s*[x×]\s+/gi, '$1 ').replace(/(\d)([a-zäöü]+)\b/gi, '$1 $2').split(/\s+/).filter(Boolean), n = null, g = null, many = null, box = false;
    const val = w => /^\d+(\.\d+)?$/.test(w) ? +w : NUM[w === '½' || w === '¼' || w === '¾' ? w : norm(w)] || null;
    const take = i => { const v = val(ws[i]); if (v == null) return false; const u = ws[i + 1] ? norm(ws[i + 1]).replace(/\.$/, '') : ''; let len = 1;
      if (GRAM[u]) { g = v * GRAM[u]; len = 2; } else if (MEASURE[u] && ws.length > 2) { many = [v, MEASURE[u]]; len = 2; } else if (COUNT.test(u) && ws.length > 2) { n = v; len = 2; box = !/^(x|mal|stueck|stk)$/.test(u); } else n = v;
      ws.splice(i, len); return true; };
    if (ws.length > 1 && !take(0)) { if (ws.length > 2 && GRAM[norm(ws[ws.length - 1])]) take(ws.length - 2); else if (/^\d/.test(ws[ws.length - 1])) take(ws.length - 1); }
    // „ein halber Apfel“: zweite Zahl dahinter
    if (n === 1 && ws.length > 1 && val(ws[0]) != null && val(ws[0]) < 1) { n = val(ws[0]); ws.shift(); }
    return { q: ws.join(' ').replace(/^(von|vom|mit)\s+/i, ''), n, g, many, box };
  };
  // „10 Erdbeeren“ sind 10 Stück und nicht 10 Handvoll. Gramm pro Stück, Faustregeln.
  const PIECE = [['erdbeer', 15], ['himbeer', 4], ['heidelbeer', 1.5], ['kirsche', 8], ['traube', 6], ['olive', 4], ['mandel', 1.2], ['walnuss', 4], ['walnuesse', 4], ['haselnuss', 1], ['haselnuesse', 1], ['cashew', 1.5], ['gummibaer', 2.5]];
  const piece = (a, f) => { if (a.n == null || a.box || (f.unit && f.unit !== 'Handvoll' && f.unit !== 'Portion')) return null; const w = words(f.name)[0] || '', x = PIECE.find(([k]) => w.startsWith(k) || w.endsWith(k) || w.endsWith(k + 'n')); return x ? a.n * x[1] : null; };
  const grams = (a, f) => { const g = a.g != null ? a.g : piece(a, f) != null ? piece(a, f) : a.many && !(f.unit && a.many[1] >= 200 && f.serv) ? a.many[0] * a.many[1] : (a.many ? a.many[0] : (a.n || 1) * (a.n && f.unit === 'Hälfte' ? 2 : 1)) * (f.serv || 100); return Math.min(5000, Math.max(1, Math.round(g * 10) / 10)); };
  /* Für Freitext zählt das ganze Wort: „Milch“ ist Vollmilch und nicht Milchreis. */
  const stem = w => w.length > 3 ? w.replace(/(en|er|e|n|s)$/, '') : w;
  const fit = (f, q) => { const n = norm(f.name).split(/[^a-z0-9-]+/).filter(Boolean), cut = n.findIndex(z => /^(mit|und|in|auf|aus|von)$/.test(z)), al = words((f.brand || '') + ' ' + (f.al || '')); let low = 9, sum = 0; const ws = words(q);
    for (const w of ws) { let m = 0; for (const x of forms(w)) { const y = stem(x); m = Math.max(m, ws.length > 1 && n.some(z => stem(z) === y) || stem(n[0] || '') === y ? 4 : n.some((z, i) => stem(z) === y && (cut < 0 || i < cut)) ? 3.7 : f.al && stem(words(f.al)[0]) === y && !n.some(z => z !== x && z.startsWith(x)) ? 3.9 : al.some(z => stem(z) === y) ? (n.some(z => z !== x && z.startsWith(x)) ? 3 : 3.5) : x.length > 3 && n.some(z => stem(z).endsWith(y)) ? 3 : n.some(z => z.startsWith(x)) ? 1 : 0); } low = Math.min(low, m); sum += m; }
    return { low, s: sum / (ws.length || 1) - n.length * .2 - (cut >= 0 && !f.al && !/(^| )(mit|und|in|auf|aus|von)( |$)/.test(ws.join(' ')) ? .5 : 0) - (/\b(pulver|getrocknet|konserve|instantpulver)\b/i.test(f.name) && !/pulver|getrocknet|konserve/i.test(q) ? .6 : 0) + (f.own ? .5 : f.code === '' ? -.8 : f.code ? -1.7 : 0), n: n.length - ws.length }; };
  const closest = (l, q) => l.map((f, i) => [fit(f, q).s - i * .01, f]).sort((a, b) => b[0] - a[0]).slice(0, 8).map(x => x[1]);
  /* find(q) liefert passende Lebensmittel, das beste zuerst. Mit „und“ und „mit“ wird nur getrennt, wenn es das Ganze nicht gibt. */
  const readMeal = (text, find) => {
    const out = [], full = (f, q) => { const x = fit(f, q.replace(/\s(und|mit|plus)\s/gi, ' ')); return x.low >= 3 && x.n <= 3; };
    const add = (part, deep) => { const a = amount(part); if (words(a.q).join('').length < 2) return; let c = find(a.q);
      // Eigenes ohne bekannte Gramm passt nur zu ganzen Portionen, nicht zu „200 g“
      if (a.g != null || a.many) { const k = c.filter(f => !f.own || f.own.g); if (k.length) c = k; }
      const l = closest(c, a.q); if (deep && /\s(und|mit|plus)\s/i.test(part) && !(l.length && full(l[0], a.q))) return part.split(/\s(?:und|mit|plus)\s/i).forEach(p => add(p, false));
      out.push({ text: a.q, list: l.slice(0, 8), pick: 0, a, g: l.length ? grams(a, l[0]) : null }); };
    text.replace(/(\d),(\d)/g, '$1.$2').split(/[\n,;+]+/).forEach(p => add(' ' + p.trim() + ' ', true)); return out.slice(0, 20);
  };

  /* ---------- Schätzung der KI ----------
     Zeilen „Speise | Gramm | kcal | Protein | Kohlenhydrate | Fett | Ballaststoffe | x“, Werte je 100 g. Steht die Speise in der Nährwerttabelle und passen die Werte
     ungefähr zusammen, zählt die Tabelle. Sonst bleibt der Wert der KI vorne, und die Tabelle steht zur Auswahl. */
  const readKi = (lines, find) => {
    const L = (Array.isArray(lines) ? lines : []).filter(l => typeof l === 'string'), head = L.find(l => l[0] === '#');
    const parts = L.filter(l => l[0] !== '#').slice(0, 8).map(l => {
      const x = l.split('|').map(s => s.trim()), name = text(x[0], 45), [g, k, p, c, f, b] = x.slice(1, 7).map(s => num(s.replace(',', '.'), 0, 5000));
      if (!name || !g || [k, p, c, f, b].some(v => v == null)) return null;
      // Der Server hat die Portion auf 100 g umgerechnet. Hat die KI doch schon je 100 g geschrieben, kommt Unmögliches oder viel zu wenig heraus und erst das Zurückgerechnete passt zur Tabelle.
      const own = z => z && !z.list[0].brand, a = one(name, g, [k, p, c, f, b], x[7], find), z = own(a) ? null : one(name, g, [k, p, c, f, b].map(v => v * g / 100), x[7], find);
      return !a || (g > 130 && own(z)) ? z : a;
    }).filter(Boolean);
    return { title: head ? text(head.slice(1), 45) : '', parts };
  };
  const one = (name, g, [k, p, c, f, b], veg, find) => {
    if (p + c + f > 105 || k > 910) return null;
    // Kalorien müssen zu den Nährstoffen passen. Alkohol hat eigene Kalorien.
    const sum = p * 4 + c * 4 + f * 9, kc = /wein|bier|sekt|schnaps|likör|spritz|radler|cocktail/i.test(name) || Math.abs(k - sum) <= Math.max(30, sum * .25) ? k : Math.round(sum);
    const ki = { name, brand: 'KI-Schätzung', p: Math.round(p * 10) / 10, k: Math.round(kc), c: Math.round(c * 10) / 10, f: Math.round(f * 10) / 10, b: Math.round(b * 10) / 10, veg: /x/i.test(veg || ''), serv: null, unit: '', pack: null, shops: [] };
    const near = closest(find(name), name).filter(t => t.k != null && (/roh|getrocknet|pulver/i.test(name) || !/\b(roh|getrocknet)\b|pulver/i.test(t.name)));
    const hit = near.find(t => { const m = fit(t, name); return m.low >= 3 && m.n <= 2 && Math.abs(t.k - kc) <= Math.max(30, kc * .25) && Math.abs(t.p - p) <= Math.max(4, p * .3); });
    const g1 = Math.min(5000, Math.round(g)); if (!g1) return null;
    return { text: name, list: hit ? [hit, ki, ...near.filter(t => t !== hit).slice(0, 5)] : [ki, ...near.slice(0, 6)], pick: 0, a: { g: g1 }, g: g1, ki: true };
  };

  /* ---------- Woche ----------
     Nur Tage mit Einträgen zählen. Der heutige Tag ist meist noch nicht fertig und zählt nicht im Schnitt, außer es gibt sonst keinen. */
  const baseName = n => n.replace(/, [\d.,]+ g$/, '');
  const week = (days, dates, today) => {
    const L = dates.map(d => { const l = (days[d] && days[d].food) || []; return { date: d, list: l, t: total(l) }; }), done = L.filter(x => x.list.length && x.date !== today), use = done.length ? done : L.filter(x => x.list.length), avg = {}, by = {};
    for (const k of KEYS) avg[k] = use.length ? use.reduce((a, x) => a + x.t[k], 0) / use.length : 0;
    for (const x of L) for (const f of x.list) { const o = by[baseName(f.name)] || (by[baseName(f.name)] = { name: baseName(f.name), n: 0, p: 0, k: 0 }); o.n++; o.p += f.p; o.k += f.k || 0; }
    const top = k => { const l = Object.values(by), sum = l.reduce((a, x) => a + x[k], 0); return l.filter(x => x[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 5).map(x => ({ ...x, share: x[k] / sum })); };
    return { L, n: use.length, use, avg, onlyToday: !done.length, topP: top('p'), topK: top('k') };
  };
  /* Produkte ordnen: passender Name, vollständige Werte, in Österreich verkauft und oft gescannt zuerst. Fast gleiche Einträge nur einmal. */
  const rank = (hits, q, shop) => {
    const w = norm(q).trim(), seen = new Set();
    return hits.filter(Boolean).map(h => { const f = product(h); if (!f || !f.name || f.p == null) return null; f.code = String(h.code || ''); const n = norm(f.name).trim(), at = inAT(h);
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
        <p class="tipp">${tip(list, v, g)}</p>${fits(v, g, t.k, kg)}
        ${menu(Object.entries(SLOT).map(([k, n]) => { const l = list.filter(f => slotOf(f) === k); return row('fmeal', k, n, l.length ? nf(total(l).p) + ' g Protein' : 'Eintragen', false, l.map(f => f.name).join(' · ')); }))}
        <div class="menu" style="margin-top:8px">${row('fweek', '', 'Deine Woche', '', false, 'Schnitt und was am meisten beiträgt')}</div>
        <div style="margin-top:12px">${list.length ? fold('f-det', 'Genaue Werte', '', `<table>${line('Energie', t.k, 'kcal', 'k')}${line('Protein', t.p, 'g', 'p', t.p * 4)}${line('Kohlenhydrate', t.c, 'g', 'c', t.c * 4)}${line('Fett', t.f, 'g', 'f', t.f * 9)}${line('Ballaststoffe', t.b, 'g', 'b')}${line('Obst und Gemüse', t.v, 'g', 'v')}</table><p class="small mute" style="margin-top:8px">${KEYS.some(k => k !== 'v' && t.miss[k]) ? '* Bei manchen Einträgen fehlt dieser Wert, in Wirklichkeit ist es also mehr. ' : ''}${t.miss.c || t.miss.f ? '' : 'Prozent zeigen den Anteil an der Energie aus Protein, Kohlenhydraten und Fett. '}Kalorien sind die Menge mal dem Wert je 100 g, alles zusammengezählt.</p>`) : ''}</div>
        <div style="margin-top:10px"><details class="fold" data-fold="f-quick" ${v > t.p || !list.length ? 'open' : ''}><summary><span class="grow">Nur Protein eintragen</span></summary><div class="in_">${quick}</div></details></div>
        <button class="btn pri" style="margin-top:14px" data-a="close">Fertig</button>`);
      sheet.scrollTop = pos;
    }

    /* Bis zu zwei eigene Lebensmittel, die viel Protein bringen und ins Kalorienziel passen */
    let sugg = [];
    function fits(v, g, k, kg) {
      sugg = []; if (v >= g || !eaten().length) return '';
      const left = kg ? kg - k : Infinity, have = new Set(eaten().map(f => baseName(f.name)));
      sugg = history().filter(f => f.p >= 8 && !have.has(baseName(f.name)) && (f.k == null ? left === Infinity : f.k <= left)).sort((a, b) => b.p / Math.max(80, b.k || 250) - a.p / Math.max(80, a.k || 250)).slice(0, 2);
      return sugg.length ? `<div class="fits"><p class="small mute">Noch ${nf(r1(g - v))} g Protein offen. Das isst du öfter:</p><div class="menu">${sugg.map((f, i) => plusRow('fsug', i, f)).join('')}</div></div>` : '';
    }
    const plusRow = (a, v, f, edit) => `<div class="mrow"><button class="grow ren" data-a="${a}" data-v="${esc(v)}" aria-label="${esc(f.name)} eintragen"><b class="plus" aria-hidden="true">+</b><span>${esc(f.name)}<span class="small mute" style="display:block">${vals(f)}</span></span></button>${edit ? `<button class="ic_" data-a="fedit" data-v="${esc(v)}" aria-label="${esc(f.name)} ändern">✎</button>` : ''}</div>`;
    /* Was in den letzten 60 Tagen gegessen wurde, das Häufigste zuerst. Bei dieser Mahlzeit Gegessenes zählt doppelt, Neueres mehr. */
    function history(m) {
      const days = app.state().days, by = new Map(), t = app.today();
      for (const d of Object.keys(days).filter(d => d <= t).sort().reverse().slice(0, 60)) { const w = 1 / (1 + app.L.diffDays(d, t) / 14); for (const f of (days[d].food || []).slice().reverse()) { const n = baseName(f.name), o = by.get(n) || { f, s: 0 }; o.s += w * (m && slotOf(f) === m ? 2 : 1); by.set(n, o); } }
      return [...by.values()].sort((a, b) => b.s - a.s).map(x => x.f);
    }

    /* ---------- Woche ---------- */
    let wkey = 'p', wday = null;
    function weekSheet() {
      run++; const t = app.today(), dates = Array.from({ length: 7 }, (_, i) => app.L.addDays(t, i - 6)), W = week(app.state().days, dates, t), kg = app.state().settings.kcalGoal, pg = app.goal(t);
      const K = { p: ['Protein', 'g', pg], k: ['Kalorien', 'kcal', kg], b: ['Ballaststoffe', 'g', FIBER], v: ['Obst, Gemüse', 'g', VEG * PORTION] }, pos = sheet.open && $('#fweek') ? sheet.scrollTop : 0;
      if (!W.n) return openSheet(head('Deine Woche', ['fday']) + '<div class="card"><p>In den letzten 7 Tagen ist noch nichts eingetragen. Ab dem ersten Tag siehst du hier deinen Schnitt.</p></div>');
      const [n, unit, goal] = K[wkey], val = x => x.t[wkey], max = Math.max(goal || 0, ...W.L.map(val)) * 1.08 || 1, sel = W.L.find(x => x.date === wday) || null, day = d => app.L.pdate(d).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
      const low = k => W.use.filter(x => x.t[k] < K[k][2] * .8).length, days = x => W.n === 1 ? 'an diesem Tag' : x === W.n ? 'an allen ' + W.n + ' Tagen' : 'an ' + x + ' von ' + W.n + ' Tagen', cand = [['p', 'das Protein. Topfen, Skyr, Eier, Linsen oder Fleisch helfen'], ['v', 'Obst und Gemüse. Eine Faust voll zu jeder Mahlzeit reicht schon fast'], ['b', 'Ballaststoffe. Vollkorn, Haferflocken, Bohnen und Beeren helfen']].filter(([k]) => !W.use.some(x => x.t.miss[k])).map(([k, x]) => [low(k), x]).filter(x => x[0]).sort((a, b) => b[0] - a[0])[0];
      const share = (l, k, u) => l.length ? `<div class="card share">${l.map(x => `<div><p><span class="grow">${esc(x.name)}</span><b>${nf(Math.round(x[k]))} ${u}</b></p><div class="bar"><i style="width:${Math.max(2, x.share * 100)}%"></i></div></div>`).join('')}</div>` : '';
      openSheet(head('Deine Woche', ['fday']) + `<div id="fweek"><div class="chips quad">${Object.entries(K).map(([k, x]) => `<button data-a="fwk" data-v="${k}" aria-pressed="${k === wkey}">${x[0]}</button>`).join('')}</div>
        <div class="card eat" style="margin-top:12px"><p class="big">${nf(Math.round(W.avg[wkey]))} <small>${unit} im Schnitt</small></p>${goal ? `<p class="small mute">Ziel: ${nf(goal)} ${unit} am Tag</p>` : ''}
        <div class="wk">${goal ? `<i class="goal" style="bottom:${goal / max * 100}%"></i>` : ''}${W.L.map(x => `<button data-a="fwd" data-v="${x.date}" aria-pressed="${x === sel}" aria-label="${day(x.date)}: ${x.list.length ? nf(Math.round(val(x))) + ' ' + unit : 'nichts eingetragen'}"><i style="height:${x.list.length ? Math.max(1, val(x) / max * 100) : 0}%"></i></button>`).join('')}</div>
        <div class="wkn" aria-hidden="true">${W.L.map(x => `<span class="${x.date === t ? 'now' : ''}">${app.L.pdate(x.date).toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2)}<b>${x.list.length ? nf(Math.round(val(x))) : '–'}</b></span>`).join('')}</div>
        <p class="small mute" style="margin-top:10px">${sel ? `<b style="color:var(--ink)">${day(sel.date)}:</b> ${sel.list.length ? nf(Math.round(sel.t.p)) + ' g Protein, ' + nf(Math.round(sel.t.k)) + ' kcal, ' + nf(Math.round(sel.t.b)) + ' g Ballaststoffe, ' + nf(Math.round(sel.t.v)) + ' g Obst und Gemüse.' : 'nichts eingetragen.'} <button class="txt" style="min-height:0" data-a="cday" data-v="${sel.date}">Tag öffnen</button>` : (goal ? 'Die Linie ist dein Ziel. ' : '') + (W.onlyToday ? 'Bisher zählt nur heute.' : 'Der Schnitt zählt Tage mit Einträgen, ohne heute.') + ' Tippe auf einen Tag.'}</p></div>
        <p class="tipp">${W.n < 3 ? 'Ab 3 eingetragenen Tagen siehst du hier, was dir am öftesten fehlt.' : cand ? `Am ehesten fehlt dir ${days(cand[0])} ${cand[1]}.` : 'Protein, Obst, Gemüse und Ballaststoffe passen. Stark!'}</p>
        ${W.topP.length ? '<h3 class="sec">Daher kommt dein Protein</h3>' + share(W.topP, 'p', 'g') : ''}${W.topK.length ? '<h3 class="sec">Daher kommen deine Kalorien</h3>' + share(W.topK, 'k', 'kcal') : ''}
        <p class="small mute" style="margin-top:12px">Letzte 7 Tage, nur was du als Lebensmittel eingetragen hast. „Nur Protein“ zählt hier nicht mit.</p></div>`);
      sheet.scrollTop = pos;
    }

    /* ---------- Kalender ---------- */
    function calSheet(m) {
      run++; const L = app.L, M = L.proteinMonth(app.state(), m, app.today());
      app.calendar({ back: 'fday', month: m, days: M.days, mon: 'cmon', day: 'cday', cell: x => [x.ok ? 'done' : x.any ? 'part' : '', x.ok ? '✓' : x.any ? Math.round(x.v / x.goal * 100) + ' %' : '', x.ok ? 'Ziel erreicht, ' + nf(x.v) + ' g' : nf(x.v) + ' von ' + x.goal + ' g'],
        sum: M.any && `<p><b>${M.ok} von ${M.of} ${M.of === 1 ? 'Tag' : 'Tagen'} geschafft</b></p><p class="small mute" style="margin-top:4px">An ${M.any} ${M.any === 1 ? 'Tag' : 'Tagen'} eingetragen, im Schnitt ${nf(M.avg)} g Protein.</p>`,
        hint: 'Grün heißt, du hast mindestens 90 % von deinem Protein-Ziel erreicht. Tippe auf einen Tag, um ihn anzusehen oder etwas nachzutragen.' });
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
      const have = new Set([...st.foods.map(f => baseName(f.name)), ...l.map(f => baseName(f.name))]), yest = (st.days[app.L.addDays(gdate(), -1)] || {}).food || [], again = l.length ? [] : yest.filter(f => slotOf(f) === slot);
      recent = history(slot).filter(f => !have.has(baseName(f.name))).slice(0, 8);
      openSheet(head(SLOT[slot], ['fday']) + `<div id="meal">${l.length ? `<div class="menu">${list.map(({ f, i }) => `<div class="mrow"><button class="grow ren" data-a="fent" data-v="${i}" aria-label="${esc(f.name)}: Menge ändern">${esc(f.name)}<span class="small mute" style="display:block">${vals(f)}</span></button><button class="ic_" data-a="fdel" data-v="${i}" aria-label="${esc(f.name)} entfernen">×</button></div>`).join('')}</div>
          <p class="sum"><b>Zusammen</b> ${vals(t)}</p>${slot === 's' ? '' : `<div class="checks">${checks(l)}</div>`}` : `<p class="mute">${slot === 's' ? 'Obst, Nüsse oder Topfen sind gute Snacks.' : 'Der Teller: eine Hälfte Gemüse oder Obst, ein Viertel Beilage, am besten Vollkorn oder Erdäpfel, ein Viertel Eiweiß.'}</p>`}</div>
        <div class="btns" style="margin-top:14px"><button class="btn" data-a="fopen">Suchen</button><button class="btn" data-a="fscan">Barcode scannen</button></div>
        <div class="btns" style="margin-top:10px"><button class="btn" data-a="ftext">Mehreres eintippen</button><button class="btn" data-a="fnew">Selbst eintragen</button></div>
        ${app.ai ? '<button class="btn again" style="margin-top:10px" data-a="fai"><span>Gekochtes schätzen<span class="small mute" style="display:block">Mit KI, aus einem Foto oder kurzen Text</span></span></button>' : ''}
        ${again.length ? `<button class="btn again" style="margin-top:10px" data-a="fagain"><span>Wie am Tag davor<span class="small mute" style="display:block">${esc(again.map(f => baseName(f.name)).join(', '))}</span></span></button>` : ''}
        ${st.foods.length ? `<h3 class="sec">Deine Mahlzeiten</h3><div class="menu">${st.foods.map(f => plusRow('fadd', f.id, f, true)).join('')}</div>` : ''}
        ${recent.length ? `<h3 class="sec">Isst du öfter</h3><div class="menu">${recent.map((f, i) => plusRow('frec', i, f)).join('')}</div>` : ''}
        ${l.length > 1 ? '<button class="txt" style="margin-top:12px" data-a="fmerge">Alles zusammen als eigene Mahlzeit merken</button>' : ''}
        <button class="btn pri" style="margin-top:14px" data-a="fday">Fertig</button>`);
      sheet.scrollTop = pos;
    }
    const strip = f => { const o = { name: f.name, p: f.p, k: f.k == null ? null : f.k }; for (const k of ['c', 'f', 'b', 'v', 'g']) if (f[k] != null) o[k] = f[k]; return o; };
    /* Trägt eine Portion ein. Ist damit das Tagesziel geschafft, bleibt die Feier offen. */
    const eat = f => { const m = slot || 's'; setDay(gdate(), r => { const had = r.protein || 0; r.food = [...(r.food || []), { ...strip(f), m }].slice(0, 60); r.protein = Math.min(1000, r1(had + f.p)); }); if (!sheet.querySelector('.party')) back(); };
    /* Mehrere auf einmal: ein Speichern, eine Feier */
    const eatAll = l => { const m = slot || 's', old = eaten().length, fit = l.slice(0, 60 - old); if (!fit.length) return toast('Mehr als 60 Einträge pro Tag gehen nicht.'); setDay(gdate(), r => { const had = r.protein || 0; r.food = [...(r.food || []), ...fit.map(f => ({ ...strip(f), m }))]; r.protein = Math.min(1000, r1(had + fit.reduce((a, f) => a + f.p, 0))); }); if (!sheet.querySelector('.party')) back(); };
    const keep = f => app.state().foods.push({ id: uid(), ...strip(f), ...(f.code ? { code: f.code } : {}) });

    /* ---------- Eintrag ändern: Menge und Mahlzeit ---------- */
    let ent = null;
    const scaled = x => { const f = ent.f, o = { ...f, p: r1(f.p * x), k: f.k == null ? null : Math.round(f.k * x) }; for (const k of ['c', 'f', 'b', 'v', 'g']) if (f[k] != null) o[k] = r1(f[k] * x); if (f.g) o.name = baseName(f.name).slice(0, 48) + ', ' + nf(o.g) + ' g'; o.m = ent.m; return o; };
    const entX = () => { if (!ent.f.g) return ent.x; const g = readG('#fe-g'); return g ? g / ent.f.g : null; };
    const entShow = () => { const x = entX(), o = $('#fe-sum'); if (!o) return; o.textContent = x ? vals(scaled(x)) : 'Trag eine Menge bis 5.000 ein.'; document.querySelectorAll('[data-a=fentx]').forEach(b => b.setAttribute('aria-pressed', !!x && Math.abs(+b.dataset.v - x) < .001)); document.querySelectorAll('[data-a=fentm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === ent.m)); };
    function entSheet(i) {
      const f = eaten()[i]; if (!f) return; run++; ent = { i, f, x: 1, m: slotOf(f) };
      openSheet(head(baseName(f.name), ['fback']) + (f.g ? `<label class="f" style="margin-top:0"><span>Menge in g oder ml</span><input id="fe-g" inputmode="decimal" autocomplete="off" value="${nf(f.g)}"></label>` : '<p class="mute">Wie viel davon hast du gegessen?</p>') + `<div class="chips eq" style="margin-top:10px">${[[.5, '½'], [1, '1×'], [1.5, '1½'], [2, '2×'], [3, '3×']].map(([v, n]) => `<button data-a="fentx" data-v="${v}">${n}</button>`).join('')}</div>
        <p id="fe-sum" style="margin-top:14px;font-weight:600" aria-live="polite"></p><h3 class="sec">Mahlzeit</h3><div class="chips quad">${Object.entries(SLOT).map(([k, n]) => `<button data-a="fentm" data-v="${k}">${n}</button>`).join('')}</div>
        <p class="err" id="fe-err" role="alert" hidden></p><button class="btn pri" style="margin-top:16px" data-a="fentok">Speichern</button><button class="btn bad" style="margin-top:10px" data-a="fdel" data-v="${i}">Entfernen</button>`);
      entShow();
    }
    function entSave() {
      const x = entX(), o = x && scaled(x), bad = t => { $('#fe-err').textContent = t; $('#fe-err').hidden = false; }; if (!o) return bad('Trag eine Menge bis 5.000 ein.');
      if (o.p > 300 || o.k > 5000) return bad('Das ist sehr viel auf einmal. Trag eine kleinere Menge ein.');
      const { i, f } = ent; setDay(gdate(), r => { if (!(r.food || [])[i]) return; r.food = r.food.map((y, j) => j === i ? { ...strip(o), m: o.m } : y); r.protein = Math.min(1000, Math.max(0, r1((r.protein || 0) - f.p + o.p))); }); if (!sheet.querySelector('.party')) back();
    }

    /* ---------- Mehreres auf einmal eintippen ---------- */
    let draft = '', parts = [];
    const found = x => { const b = basics(app.basics, x, big), m = brands(marks, x), own = ownHits(x).map(f => ({ ...per100(f), own: f })); return [...own, ...(brandFirst(x, b, m) ? [...m.slice(0, 12), ...b.slice(0, 20)] : [...b.slice(0, 40), ...m.slice(0, 8)])]; };
    const portionOf = (f, g) => f.own && !f.own.g ? { ...strip(f.own), p: r1(f.own.p * g / 100), k: f.own.k == null ? null : Math.round(f.own.k * g / 100) } : named(f, g);
    function textSheet() {
      run++; loadBig(); parts = []; from = 'ftext';
      openSheet(head('Mehreres eintippen', ['fback']) + `<label class="f" style="margin-top:0"><span>Was hast du gegessen?</span><textarea id="ft-t" rows="4" maxlength="600" placeholder="2 Semmeln, 40 g Schinken, 1 Actimel und ein Apfel">${esc(draft)}</textarea></label><p class="small mute" style="margin-top:8px">Trenn mit Beistrich oder neuer Zeile. Ohne Menge nimmt Gymmie eine übliche Portion.</p><p class="err" id="ft-err" role="alert" hidden></p><button class="btn pri" style="margin-top:12px" data-a="ftread">Weiter</button>`);
    }
    async function textRead() {
      const i = $('#ft-t'); if (!i) return; draft = i.value; const me = ++run; await loadBig(); if (me !== run || !sheet.open || !$('#ft-t')) return;
      parts = readMeal(draft, found); if (!parts.length) { $('#ft-err').textContent = 'Schreib zuerst, was du gegessen hast.'; $('#ft-err').hidden = false; return; }
      textCheck();
    }
    const good = () => parts.filter(x => x.list.length && x.g);
    const textSum = () => { const l = good().map(x => portionOf(x.list[x.pick], x.g)), o = $('#ft-sum'); if (o) o.innerHTML = l.length ? '<b>Zusammen</b> ' + vals(total(l)) : ''; parts.forEach((x, i) => { const e = $('#ft-v' + i); if (e) e.textContent = x.g ? vals(portionOf(x.list[x.pick], x.g)) : 'Menge fehlt'; }); };
    function textCheck() {
      const pos = $('#ft-sum') ? sheet.scrollTop : 0;
      openSheet(head('Passt das so?', ['ftext']) + partCards() +
        `<p class="sum" id="ft-sum"></p><p class="err" id="ft-err" role="alert" hidden></p><button class="btn pri" style="margin-top:12px" data-a="ftok">Alles eintragen</button>`);
      textSum(); sheet.scrollTop = pos;
    }
    const partCards = () => parts.map((x, i) => `<div class="card tx"><div class="txh"><b class="grow">${esc(x.text)}</b><button class="ic_" data-a="ftdel" data-v="${i}" aria-label="${esc(x.text)} weglassen">×</button></div>${x.list.length ? `<div class="txr"><select class="in" id="ft-s${i}" data-ft="${i}" aria-label="Lebensmittel für ${esc(x.text)}">${x.list.map((f, j) => `<option value="${j}" ${j === x.pick ? 'selected' : ''}>${esc(label(f) + (f.brand && !words(label(f)).some(w => words(f.brand).includes(w)) ? ' · ' + f.brand : ''))}</option>`).join('')}</select><label><input class="in" id="ft-g${i}" data-fg="${i}" inputmode="decimal" autocomplete="off" value="${nf(x.g)}" aria-label="Menge in g"><span>g</span></label></div><p class="small mute" id="ft-v${i}" style="margin-top:6px"></p>` : '<p class="small mute">Dazu ist nichts gespeichert. Such danach im Internet oder trag es selbst ein.</p><button class="txt" data-a="ftseek" data-v="' + i + '">Suchen</button>'}</div>`).join('');

    /* ---------- Gekochtes mit KI schätzen ---------- */
    let ai = { text: '', img: null, title: '', keep: true };
    const aiErr = t => { const e = $('#ai-err'); if (e) { e.textContent = t; e.hidden = false; } };
    function aiSheet() {
      run++; parts = []; from = 'fai';
      if (!app.ai.on()) return openSheet(head('Gekochtes schätzen', ['fback']) + '<p>Mach ein Foto vom Teller oder schreib kurz, was es war. Eine KI schlägt Speisen und Mengen vor, und du besserst aus, was nicht stimmt.</p><p style="margin-top:10px">Dafür brauchst du ein Konto, weil die KI nur ein begrenztes Gratis-Kontingent für alle hat.</p><button class="btn pri" style="margin-top:16px" data-a="faitab">Konto anlegen oder anmelden</button>');
      loadBig();
      openSheet(head('Gekochtes schätzen', ['fback']) + `${ai.img ? `<img class="photo" src="data:image/jpeg;base64,${ai.img}" alt="Dein Foto vom Essen">` : ''}
        <div class="btns" ${ai.img ? 'style="margin-top:10px"' : ''}><label class="btn filebtn">${ai.img ? 'Anderes Foto' : 'Foto vom Teller'}<input type="file" id="ai-f" accept="image/*"></label>${ai.img ? '<button class="btn" data-a="fainoimg">Foto weglassen</button>' : ''}</div>
        <label class="f"><span>${ai.img ? 'Was ist es? (hilft der KI)' : 'Oder kurz beschreiben'}</span><textarea id="ai-t" rows="3" maxlength="300" placeholder="Mamas Gulasch mit 2 Semmelknödeln, großer Teller">${esc(ai.text)}</textarea></label>
        <p class="small mute" style="margin-top:8px">Am besten beides. Schreib dazu, was man nicht sieht, zum Beispiel viel Butter oder Nachschlag.</p>
        <p class="err" id="ai-err" role="alert" hidden></p><button class="btn pri" style="margin-top:12px" data-a="faigo">Schätzen</button>
        <p class="small mute" style="margin-top:12px">Foto und Text gehen zum Auswerten kurz an eine KI bei Cloudflare. Gymmie speichert sie dort nicht, und deine Freunde sehen sie nicht.</p>`);
    }
    /* Neu gezeichnet: kleiner und ohne Standortdaten */
    async function aiPhoto(file) {
      const me = ++run, url = URL.createObjectURL(file);
      try {
        const i = new Image(); i.src = url; await i.decode(); if (me !== run || !$('#ai-t')) return;
        const k = Math.min(1, 1024 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
        let q = .8, d = c.toDataURL('image/jpeg', q); while (d.length > 290000 && q > .25) d = c.toDataURL('image/jpeg', q -= .1);
        ai.img = d.split(',')[1]; aiSheet();
      } catch (e) { if (me === run) aiErr('Dieses Bild lässt sich nicht öffnen. Nimm ein anderes.'); }
      finally { URL.revokeObjectURL(url); }
    }
    async function aiGo() {
      const b = $('[data-a=faigo]'); if (!b || b.disabled) return; ai.text = $('#ai-t').value;
      if (!ai.img && ai.text.trim().length < 3) return aiErr('Mach ein Foto oder schreib, was du gegessen hast.');
      const me = ++run; b.disabled = true; b.textContent = 'KI schätzt …'; $('#ai-err').hidden = true;
      try {
        const [r] = await Promise.all([app.ai.api('meal', { text: ai.text, ...(ai.img ? { img: ai.img } : {}) }), loadBig()]); if (me !== run || !$('#ai-t')) return;
        const x = readKi(r.lines, n => basics(app.basics, n, big)); if (!x.parts.length) throw new Error('Damit kann die KI nichts anfangen. Beschreib das Essen etwas genauer.');
        parts = x.parts; ai.title = x.title || parts[0].text; ai.keep = true; aiCheck();
      } catch (e) { if (me === run && $('#ai-t')) { b.disabled = false; b.textContent = 'Schätzen'; aiErr(e.message); } }
    }
    function aiCheck() {
      const pos = $('#ft-sum') ? sheet.scrollTop : 0;
      openSheet(head('Passt das so?', ['fai']) + `<p class="small mute" style="margin-bottom:10px">Das ist eine Schätzung. Prüf vor allem die Gramm, da liegt die KI am öftesten daneben.</p>` + partCards() +
        `<div class="btns" style="margin-top:10px"><button class="btn" data-a="faix" data-v="0.8">Alles etwas weniger</button><button class="btn" data-a="faix" data-v="1.25">Alles etwas mehr</button></div>
        <p class="sum" id="ft-sum"></p><label class="f"><span>Name</span><input id="ai-n" maxlength="45" autocomplete="off" value="${esc(ai.title)}"></label><label class="check"><input type="checkbox" id="ai-k" ${ai.keep ? 'checked' : ''}>In „Deine Mahlzeiten“ merken, fürs nächste Mal</label>
        <p class="err" id="ft-err" role="alert" hidden></p><button class="btn pri" style="margin-top:12px" data-a="faiok">Eintragen</button>`);
      textSum(); sheet.scrollTop = pos;
    }
    /* Ein Gericht, ein Eintrag: So lässt sich später die Menge für das Ganze ändern. */
    function aiSave() {
      const bad = t => { $('#ft-err').textContent = t; $('#ft-err').hidden = false; }; if (parts.some(x => !x.g)) return bad('Bei einem Eintrag fehlt die Menge.');
      const title = ai.title.trim(), t = total(parts.map(x => portionOf(x.list[x.pick], x.g))), g = r1(parts.reduce((a, x) => a + x.g, 0)); if (!title) return bad('Gib dem Gericht einen Namen.');
      if (t.p > 300 || t.k > 5000 || g > 5000) return bad('Das ist sehr viel auf einmal. Prüf die Gramm.');
      const o = { name: title + ', ' + nf(g) + ' g', g, p: t.p, k: Math.round(t.k), v: t.v }; for (const k of ['c', 'f', 'b']) if (!t.miss[k]) o[k] = t[k];
      if (ai.keep) keep(o); ai = { text: '', img: null, title: '', keep: true }; parts = []; run++; eat(o);
    }
    const HINT = per => per ? 'Gymmie rechnet die Werte auf deine Menge um.' + (fd && fd.code ? ' Mit „merken“ kennt der Scanner das Produkt beim nächsten Mal.' : '') : 'Die Werte gelten für die ganze Portion, nicht je 100 g.';
    /* only: nur merken, nicht noch einmal eintragen */
    function foodSheet(f, only) {
      run++; fd = { ...(f || { name: '', p: null, k: null }), only: !!only };
      const inp = (id, label, v, mode) => `<label class="f"><span>${label}</span><input id="${id}" inputmode="${mode || 'decimal'}" autocomplete="off" value="${v == null ? '' : nf(v)}"></label>`;
      openSheet(head(fd.id ? 'Mahlzeit ändern' : only ? 'Mahlzeit merken' : 'Selbst eintragen', ['fback']) + `<label class="f" style="margin-top:0"><span>Name</span><input id="f-name" maxlength="60" autocomplete="off" placeholder="zum Beispiel Skyr mit Müsli" value="${esc(fd.name)}"></label>
        ${fd.id || only ? '' : `<label class="check"><input type="checkbox" id="f-per" ${fd.code ? 'checked' : ''}>Werte stehen je 100 g auf der Packung</label><div id="f-gw" ${fd.code ? '' : 'hidden'}>${inp('f-g', 'So viel hast du gegessen, in g', null)}</div>`}
        <div class="two">${inp('f-p', 'Protein in g', fd.p)}${inp('f-k', 'Kalorien (optional)', fd.k, 'numeric')}</div>
        <label class="check"><input type="checkbox" id="f-veg" ${fd.v > 0 ? 'checked' : ''}>Mit Obst oder Gemüse</label>
        <details ${['c', 'f', 'b'].some(k => fd[k] != null) || fd.v > 0 ? 'open' : ''}><summary>Mehr Werte (optional)</summary><div class="two">${inp('f-c', 'Kohlenhydrate in g', fd.c)}${inp('f-f', 'Fett in g', fd.f)}</div><div class="two">${inp('f-b', 'Ballaststoffe in g', fd.b)}${inp('f-v', 'Obst, Gemüse in g', fd.v > 0 ? fd.v : null)}</div></details>
        ${fd.id || only ? '' : '<label class="check"><input type="checkbox" id="f-keep" checked>In „Deine Mahlzeiten“ merken</label>'}
        <p class="err" id="fd-err" role="alert" hidden></p><button class="btn pri" style="margin-top:14px" data-a="fsave">${fd.id || only ? 'Speichern' : 'Eintragen'}</button>${fd.id ? '<button class="btn bad" style="margin-top:10px" data-a="fkill">Mahlzeit löschen</button><p class="small mute" style="margin-top:12px">Was du schon eingetragen hast, bleibt, wie es war.</p>' : `<p class="small mute" style="margin-top:12px" id="f-hint">${HINT(!!fd.code)}</p>`}`);
    }
    function saveFood() {
      const fail = m => { $('#fd-err').textContent = m; $('#fd-err').hidden = false; }, name = $('#f-name').value.trim(), read = id => { const t = $(id).value.trim(); return t ? parse(t.replace(/\.(?=\d{3}$)/, '')) : null; };
      const f = { name, p: parse($('#f-p').value), k: read('#f-k'), c: read('#f-c'), f: read('#f-f'), b: read('#f-b'), v: read('#f-v') };
      const per = $('#f-per') && $('#f-per').checked, g = per ? readG('#f-g') : null;
      if (!name) return fail('Gib der Mahlzeit einen Namen.');
      if (per && !g) return fail('Trag ein, wie viel Gramm du gegessen hast.');
      if (per && (f.p > 100 || f.c > 100 || f.f > 100 || f.k > 950)) return fail('Das passt nicht zu 100 g. Prüf die Werte auf der Packung.');
      if (per) { for (const k of ['p', 'k', 'c', 'f', 'b']) if (f[k] != null) f[k] = f[k] * g / 100; f.g = g; f.name = name.slice(0, 48) + ', ' + nf(g) + ' g'; }
      if (!(f.p >= 0 && f.p <= 300)) return fail('Trag das Protein in Gramm ein, zum Beispiel 25.');
      for (const [k, m, n] of [['k', 5000, 'Kalorien'], ['c', 1000, 'Kohlenhydrate'], ['f', 500, 'Fett'], ['b', 200, 'Ballaststoffe'], ['v', 5000, 'Obst und Gemüse']]) if (f[k] != null && !(f[k] >= 0 && f[k] <= m)) return fail(n + ': Trag eine Zahl bis ' + nf(m) + ' ein oder lass das Feld leer.');
      f.p = r1(f.p); if (f.k != null) f.k = Math.round(f.k); for (const k of ['c', 'f', 'b', 'v']) if (f[k] != null) f[k] = r1(f[k]);
      f.v = $('#f-veg').checked ? f.v || (per ? g : PORTION) : 0; // ohne Menge zählt eine Portion
      if (fd.g && !per) f.g = fd.g; if (fd.code) f.code = fd.code;
      const l = app.state().foods, i = l.findIndex(x => x.id === fd.id);
      if (fd.id && i >= 0) { l[i] = { id: fd.id, ...strip(f), ...(f.code ? { code: f.code } : {}) }; save(); back(); }
      else if (fd.only) { keep(f); save(); back(); }
      else { if ($('#f-keep').checked) keep(f); eat(f); }
    }
    let more = false, q = '', hits = null, msg = '', note = '', busy = false, run = 0, cur = null, from = 'fsearch';
    const get = async url => {
      if (navigator.onLine === false) throw new Error('Dafür brauchst du Internet. Was in Gymmie gespeichert ist, findest du auch offline.');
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
    const line = (f, i) => `<button class="mrow" data-a="fpick" data-v="${i}"><span class="grow">${esc(f.name)}<span class="small mute" style="display:block">${esc(f.brand ? f.brand + ' · ' : '')}${f.unit && f.serv ? esc('1 ' + f.unit + ': ') + vals({ p: r1(f.p * f.serv / 100), k: f.k == null ? null : Math.round(f.k * f.serv / 100) }) : per(f)}</span></span>${shopTag(f)}<span class="mute" aria-hidden="true">›</span></button>`;
    let shown = [], big = null, marks = null, bigLoad = null;
    const readG = id => { const e = $(id), g = e ? parse(e.value.trim().replace(/\.(?=\d{3}$)/, '')) : null; return g > 0 && g <= 5000 ? g : null; };
    /* Eigenes je 100 g, damit man die Menge neu wählen kann. Ohne bekannte Menge steht 100 für eine Portion. */
    const per100 = f => { const g = f.g || 100, o = { name: baseName(f.name), brand: '', serv: g, unit: '', pack: null, shops: [], veg: f.v > 0, k: f.k == null ? null : f.k * 100 / g }; for (const k of ['p', 'c', 'f', 'b']) o[k] = f[k] == null ? null : f[k] * 100 / g; return o; };
    const ownHits = x => { const ws = words(x); if (!ws.length || ws.join('').length < 2) return []; const seen = new Set(); return [...app.state().foods, ...history(slot)].filter(f => { const t = ' ' + words(f.name).join(' '), n = baseName(f.name); return !seen.has(n) && ws.every(w => t.includes(' ' + w)) && seen.add(n); }).slice(0, 3); };
    /* Nährwerttabelle und Marken erst laden, wenn jemand sucht. Klappt es nicht, bleibt die eigene Liste. */
    const addScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(); }; document.head.append(s); });
    const loadBig = () => bigLoad || (bigLoad = Promise.all([
      (window.D.BLS ? Promise.resolve() : addScript('lebensmittel.js')).then(() => { big = big || table(window.D.BLS); }),
      (window.D.MARKEN ? Promise.resolve() : addScript('marken.js')).then(() => { marks = marks || brandTable(window.D.MARKEN, window.D.SHOPS); })
    ].map(p => p.catch(() => { bigLoad = null; }))).then(() => { if (from === 'fsearch' && q && $('#fs-out')) results(); }));
    let moreM = false, ownL = [];
    function results() {
      const box = $('#fs-out'); if (!box) return;
      const { shop, rest } = splitShop(q), all = basics(app.basics, rest, big), mall = marks ? brands(marks, rest, shop) : [], first = shop ? mall.length > 0 : brandFirst(rest, all, mall);
      ownL = ownHits(rest); const own = more ? all : all.slice(0, first ? 3 : 6), mk = moreM ? mall : mall.slice(0, first ? 10 : 6), codes = new Set(mall.map(f => f.code).filter(Boolean)), net = hits && hits.filter(f => !codes.has(f.code)); shown = [...own, ...mk, ...(net || [])];
      const part = (title, l, at, rest, a) => l.length ? `<h3 class="sec">${title}</h3><div class="menu">${l.map((f, i) => line(f, at + i)).join('')}</div>${rest > 0 ? `<button class="txt" data-a="${a}">${rest} weitere anzeigen</button>` : ''}` : '';
      const A = part('Lebensmittel und Gerichte', own, 0, all.length - own.length, 'fmore'), B = part('Marken', mk, own.length, mall.length - mk.length, 'fmorem'), ask = q.trim().length > 1 && !busy && !hits;
      box.innerHTML = (ownL.length ? `<h3 class="sec">Deine</h3><div class="menu">${ownL.map((f, i) => plusRow('fown1', i, f)).join('')}</div>` : '') + (first ? B + A : A + B) +
        (ask && marks && !A && !B && !ownL.length ? '<p class="mute" style="margin-top:16px">In Gymmie ist dazu nichts gespeichert. Im Internet gibt es noch viel mehr Produkte.</p>' : '') +
        (busy ? '<p class="mute" style="margin-top:16px">Suche läuft …</p>' : msg ? `<p class="err" role="alert">${esc(msg)}</p>` : hits ? `<h3 class="sec">Aus dem Internet</h3>${note ? `<p class="small mute" style="margin-bottom:8px">${esc(note)}</p>` : ''}${net.length ? `<div class="menu">${net.map((f, i) => line(f, own.length + mk.length + i)).join('')}</div>` : `<p class="mute">${hits.length ? 'Sonst nichts gefunden.' : 'Nichts gefunden. Probier ein anderes Wort.'}</p>`}` : '') +
        (ask ? `<button class="btn ${A || B ? '' : 'pri'}" style="margin-top:14px" data-a="fnet">${A || B ? 'Nicht dabei? ' : ''}Im Internet suchen</button>` : '') +
        `<button class="btn" style="margin-top:${ask ? 10 : 14}px" data-a="fnew">Selbst eintragen</button><p class="small mute" style="margin-top:12px">Lebensmittel und Gerichte: Durchschnittswerte, überwiegend aus dem Bundeslebensmittelschlüssel 4.0 (Max Rubner-Institut, CC BY 4.0, gekürzt und gerundet). Portionen sind Faustregeln. Marken und Produkte kommen von Open Food Facts, einer freien Datenbank (ODbL). Jeder kann dort eintragen, vergleich im Zweifel mit der Packung. Das Geschäft steht nur dort, wo es eingetragen oder über die Eigenmarke bekannt ist.</p>`;
    }
    function searchSheet() {
      run++; busy = false; from = 'fsearch'; loadBig();
      openSheet(head('Lebensmittel suchen', ['fback']) + `<form id="fs-form"><label class="f" style="margin-top:0"><span>Name oder Barcode-Nummer</span><input id="fs-q" type="text" enterkeyhint="search" maxlength="60" autocomplete="off" placeholder="zum Beispiel Actimel oder Hofer Skyr" value="${esc(q)}"></label></form><div id="fs-out"></div>`);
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
        let found = lists.flat();
        // „Leibniz Pick Up“: Die Suche dort findet Marke und Name nicht zusammen. Dann mit weniger Wörtern fragen und selbst aussieben.
        const ws = words(word || text); if (!found.length && ws.length > 1) { const near = (await Promise.all([ws.slice(1).join(' '), ws.slice(0, -1).join(' ')].map(x => ask(x).catch(() => [])))).flat(); if (me !== run) return; found = near.filter(h => { const t = words([h.product_name, h.product_name_de, h.brands].flat().join(' ')).join(''); return ws.every(w => t.includes(w)); }); }
        hits = rank(found, word || text, shop);
        if (shop) { const l = hits.filter(f => f.shops.includes(shop)); if (l.length) { if (!word) hits = l; } else if (!word) hits = []; else note = 'Mit ' + shop + ' ist hier nichts eingetragen. Das sind die übrigen Treffer.'; }
      } catch (e) { if (me !== run) return; msg = e.message; }
      busy = false; results();
    }
    async function lookup(code, prev) {
      const me = ++run; from = prev;
      const note = (t, html) => openSheet(head('Barcode', [prev]) + `<p>${esc(t)}</p>${html}`);
      const other = `<button class="btn pri" style="margin-top:14px" data-a="fnew">Selbst eintragen</button><button class="btn" style="margin-top:10px" data-a="${prev}">${prev === 'fscan' ? 'Noch einmal scannen' : 'Zurück zur Suche'}</button>`;
      if (!isCode(code)) return note('Diese Nummer stimmt nicht. Prüf die Ziffern unter dem Strichcode.', other);
      const mine = app.state().foods.find(f => f.code === code); if (mine) return portion(per100(mine));
      if (!marks) { note('Produkt wird gesucht …', ''); await loadBig(); if (me !== run || !$('#sheet').open) return; }
      const c0 = code.replace(/^0+/, ''), known = marks && marks.find(f => f.code && f.code.replace(/^0+/, '') === c0); if (known) return portion(known);
      note('Produkt ' + code + ' wird gesucht …', '');
      try {
        const r = await get(API + code + '.json?fields=' + NEED); if (me !== run || !$('#sheet').open) return;
        const f = r && r.status !== 0 ? product(r.product) : null;
        if (!f) return note('Dieses Produkt kennt Open Food Facts noch nicht. Trag die Werte einmal von der Packung ein, dann merkt sich Gymmie das Produkt.', other.replace('data-a="fnew"', `data-a="fcode" data-v="${code}"`));
        f.code = code; if (f.p == null) { cur = f; return note((f.name || 'Das Produkt') + ': Hier fehlen die Nährwerte. Trag sie von der Packung ein.', other.replace('data-a="fnew"', 'data-a="fown"')); }
        if (!f.name) f.name = 'Produkt ' + code;
        portion(f);
      } catch (e) { if (me === run && $('#sheet').open) note(e.message, other); }
    }
    const plural = u => ({ Dose: 'Dosen', Flasche: 'Flaschen', Scheibe: 'Scheiben', Kugel: 'Kugeln', Packung: 'Packungen', Doppelpackung: 'Doppelpackungen', Keks: 'Kekse', Glas: 'Gläser', Ei: 'Eier', Rippe: 'Rippen', Portion: 'Portionen', Semmel: 'Semmeln' }[u] || u);
    /* Fertiger Eintrag für g Gramm eines Lebensmittels */
    const named = (f, g) => { const amount = ', ' + nf(g) + ' g', o = { g, p: r1(f.p * g / 100), k: f.k == null ? null : Math.round(f.k * g / 100), v: f.veg ? r1(g) : 0, name: label(f).slice(0, 60 - amount.length) + amount }; for (const k of ['c', 'f', 'b']) if (f[k] != null) o[k] = r1(f[k] * g / 100); return o; };
    /* Menge wählen, Werte rechnen sich mit */
    const calc = () => { const g = readG('#fp-g'); if (!g) return null; const o = { g, p: r1(cur.p * g / 100), k: cur.k == null ? null : Math.round(cur.k * g / 100), v: $('#fp-veg').checked ? r1(g) : 0 }; for (const k of ['c', 'f', 'b']) if (cur[k] != null) o[k] = r1(cur[k] * g / 100); return o; };
    const show = () => { const c = calc(), o = $('#fp-sum'); if (!o) return; o.innerHTML = c ? `${nf(c.p)} <small style="color:inherit">g Protein${c.k == null ? '' : ', ' + nf(c.k) + ' kcal'}</small><span class="small mute" style="display:block;font:14px/1.4 system-ui,sans-serif;margin-top:6px">${[['c', 'Kohlenhydrate'], ['f', 'Fett'], ['b', 'Ballaststoffe']].filter(([k]) => c[k] != null).map(([k, n]) => n + ' ' + nf(c[k]) + ' g').join(', ')}</span>` : '–'; document.querySelectorAll('[data-a=fgram]').forEach(b => b.setAttribute('aria-pressed', !!c && +b.dataset.v === c.g)); };
    function portion(f) {
      cur = f; const last = history().find(x => x.g && baseName(x.name) === baseName(named(f, 100).name)), u = f.unit, small = f.serv && u && f.serv <= 60;
      const opt = [[f.serv, u ? '1 ' + u : 'Portion'], ...(f.serv && u ? [[r1(f.serv * 2), '2 ' + plural(u)]] : []), ...(small ? [[r1(f.serv * 3), '3 ' + plural(u)]] : []), [last && last.g, 'Letztes Mal'], [100, ''], [f.pack, 'Packung']].filter(([g], i, a) => g && a.findIndex(x => x[0] === g) === i);
      openSheet(head(f.name, [from]) + `<p class="small mute">${esc([f.brand, (f.shops || []).join(', ')].filter((x, i, a) => x && a.indexOf(x) === i).map(x => x + ' · ').join(''))}${per(f)}</p><label class="f"><span>Menge in g oder ml</span><input id="fp-g" inputmode="decimal" autocomplete="off" value="${nf((last && last.g) || f.serv || 100)}"></label>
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
    document.addEventListener('input', e => { if (e.target.id === 'fs-q') { q = e.target.value; more = moreM = false; run++; busy = false; hits = null; msg = ''; results(); } if (e.target.id === 'fe-g') entShow(); if (e.target.id === 'ft-t') draft = e.target.value; if (e.target.id === 'ai-t') ai.text = e.target.value; if (e.target.id === 'ai-n') ai.title = e.target.value; if (e.target.dataset.fg) { const x = parts[+e.target.dataset.fg]; x.g = readG('#' + e.target.id); if (x.ki && x.g) x.a.g = x.g; textSum(); } if (e.target.id === 'fp-g') show(); if (/^kc-[aspdh]$/.test(e.target.id)) estimate(); });
    document.addEventListener('change', e => { if (e.target.id === 'ai-f' && e.target.files[0]) aiPhoto(e.target.files[0]); if (e.target.id === 'ai-k') ai.keep = e.target.checked; if (e.target.dataset.ft) { const x = parts[+e.target.dataset.ft]; x.pick = +e.target.value; x.g = grams(x.a, x.list[x.pick]); $('#ft-g' + e.target.dataset.ft).value = nf(x.g); textSum(); } if (e.target.id === 'f-per') { $('#f-gw').hidden = !e.target.checked; $('#f-hint').textContent = HINT(e.target.checked); } });
    return { day: daySheet, actions: {
      fweek: () => { wday = null; weekSheet(); }, fwk: v => { wkey = v; weekSheet(); }, fwd: v => { wday = wday === v ? null : v; weekSheet(); },
      fsug: v => { const f = sugg[+v]; if (!f) return; const h = new Date().getHours(); slot = h >= 6 && h < 10 ? 'f' : h >= 11 && h < 14 ? 'm' : h >= 17 && h < 21 ? 'a' : 's'; const n = SLOT[slot]; eatAll([f]); if (!sheet.querySelector('.party')) toast('Bei ' + n + ' eingetragen'); },
      fent: v => entSheet(+v), fentx: v => { ent.x = +v; if (ent.f.g) $('#fe-g').value = nf(r1(ent.f.g * v)); entShow(); }, fentm: v => { ent.m = v; entShow(); }, fentok: entSave,
      fagain: () => { const l = ((app.state().days[app.L.addDays(gdate(), -1)] || {}).food || []).filter(f => slotOf(f) === slot); if (l.length) eatAll(l); },
      ftext: textSheet, ftread: textRead, ftdel: v => { const ki = parts[+v].ki; parts.splice(+v, 1); ki ? (parts.length ? aiCheck() : aiSheet()) : parts.length ? textCheck() : textSheet(); }, ftseek: v => { q = parts[+v].text; hits = null; msg = note = ''; more = moreM = false; searchSheet(); search(); },
      ftok: () => { const l = good().map(x => portionOf(x.list[x.pick], x.g)), bad = t => { $('#ft-err').textContent = t; $('#ft-err').hidden = false; }; if (!l.length) return bad('Hier ist noch nichts zum Eintragen.'); if (parts.some(x => x.list.length && !x.g)) return bad('Bei einem Eintrag fehlt die Menge.'); if (l.some(f => f.p > 300 || f.k > 5000)) return bad('Eine Menge ist sehr groß. Prüf die Gramm.'); draft = ''; parts = []; run++; eatAll(l); },
      fai: aiSheet, faigo: aiGo, faiok: aiSave, faitab: () => { closeSheet(); app.ai.account(); }, fainoimg: () => { ai.img = null; aiSheet(); }, faix: v => { for (const x of parts) if (x.g) x.a.g = x.g = Math.min(5000, Math.max(1, Math.round(x.g * v))); aiCheck(); },
      fown1: v => { const f = ownL[+v]; if (f) { run++; eat(f); } }, fnet: () => search(), fcode: v => foodSheet({ name: '', p: null, k: null, code: v }),
      fmorem: () => { const y = sheet.scrollTop; moreM = true; results(); sheet.scrollTop = y; },
      kcal: v => { fromProfile = v === 'profil'; kcalSheet(); }, kback: () => kcalBack(), ksave: kcalSave, koff: () => { Object.assign(set(), { kcalGoal: null, kcalAt: null, kcalLow: null }); save(); kcalBack(); }, kuse: () => { if (plan && plan.kcal) store(plan.kcal, plan.low, protFor(plan.p)); },
      kaims: aimSheet, kaim: planSheet, kview: kcalView, kweigh: weigh, kadapt: v => { Object.assign(set(), { kcalGoal: +v, kcalAt: app.today() }); save(); kcalView(); toast('Ziel geändert'); },
      fcal: () => calSheet(gdate().slice(0, 7)), cmon: calSheet, cday: app.go,
      fday: () => protSheet(), fmeal: v => { slot = v; mealSheet(); }, fback: back, fnew: () => foodSheet(), fsave: saveFood,
      fadd: v => { const f = app.state().foods.find(x => x.id === v); if (f) eat(f); }, frec: v => { if (recent[+v]) eat(recent[+v]); }, fedit: v => { const f = app.state().foods.find(x => x.id === v); if (f) foodSheet(f); },
      fdel: v => { setDay(gdate(), r => { const f = (r.food || [])[+v]; if (!f) return; r.food = r.food.filter((_, i) => i !== +v); r.protein = Math.max(0, r1((r.protein || 0) - f.p)); }); if (!sheet.querySelector('.party')) back(); },
      fmerge: () => { const l = eaten().filter(f => slotOf(f) === slot), t = total(l), o = { name: 'Mein ' + SLOT[slot].replace('Snacks', 'Snack'), p: t.p, k: t.miss.k ? null : t.k, v: t.v }; for (const k of ['c', 'f', 'b']) if (!t.miss[k]) o[k] = t[k]; foodSheet(o, true); },
      fkill: () => { const l = app.state().foods, i = l.findIndex(x => x.id === fd.id), f = l[i]; if (!f) return; l.splice(i, 1); save(); closeSheet(); toast(f.name + ' gelöscht', 'Rückgängig', () => { app.state().foods.splice(i, 0, f); save(); back(); }); },
      fsearch: searchSheet, fscan: scanSheet, fpick: v => { const f = shown[+v]; if (f) { from = 'fsearch'; run++; portion(f); } },
      fmore: () => { const y = sheet.scrollTop; more = true; results(); sheet.scrollTop = y; }, fopen: () => { more = moreM = false; q = ''; hits = null; msg = note = ''; searchSheet(); }, fown: () => foodSheet({ name: cur ? cur.name : '', p: null, k: null, code: (cur && cur.code) || undefined }),
      fgram: v => { $('#fp-g').value = nf(+v); show(); },
      feat: () => {
        const c = calc(), bad = t => { $('#fp-err').textContent = t; $('#fp-err').hidden = false; };
        if (!c) return bad('Trag eine Menge bis 5000 ein.');
        if (c.p > 300 || c.k > 5000) return bad('Das ist sehr viel auf einmal. Trag eine kleinere Menge ein.');
        const f = { ...c, name: named(cur, c.g).name }; if (cur.code) f.code = cur.code;
        if ($('#fp-keep').checked) keep(f); run++; eat(f);
      }
    } };
  }
  window.Food = { create, product, shopsOf, splitShop, shopQuery, basics, table, brandTable, brands, brandFirst, label, amount, readMeal, readKi, week, rank, isCode, total, plate, tip };
})();
