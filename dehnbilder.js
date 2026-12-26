/* Bewegte Zeichnungen zu den Dehnübungen. Jede Übung hat Haltungen (Schlüsselbilder), dazwischen wird gerechnet.
   Arme und Beine: Man gibt an, wo Hand und Fuß sind, Ellbogen und Knie ergeben sich aus festen Längen. Maße in Einheiten der viewBox, y zeigt nach unten. */
(function (root) {
  'use strict';
  const UA = 25, FA = 24, TH = 35, SH = 35, TORSO = 46, rad = a => a * Math.PI / 180;
  const f1 = v => Math.round(v * 10) / 10, P = p => f1(p[0]) + ' ' + f1(p[1]);
  const mix = (a, b, t) => typeof a === 'number' ? a + (b - a) * t : Array.isArray(a) ? a.map((x, i) => mix(x, b[i], t)) : a && typeof a === 'object' ? Object.fromEntries(Object.keys(a).map(k => [k, k in b ? mix(a[k], b[k], t) : a[k]])) : a;
  const line = (pts, w, c) => `<path d="M${pts.map(P).join('L')}" class="${c}" stroke-width="${w}"/>`;
  const dot = (p, r, c) => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r}" class="${c}"/>`;
  const at = (p, a, l) => [p[0] + Math.sin(rad(a)) * l, p[1] - Math.cos(rad(a)) * l]; // Winkel: 0 oben, 90 rechts
  const seg = (a, b, s, e) => [mix(a, b, s), mix(a, b, e)];
  /* Mittleres Gelenk zwischen a und b, s: auf welcher Seite es knickt */
  const joint = (a, b, l1, l2, s) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.max(1, Math.min(l1 + l2 - .01, Math.hypot(dx, dy))), h = Math.hypot(dx, dy) || 1, x = (d * d + l1 * l1 - l2 * l2) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)) * s, u = [dx / h, dy / h]; return [[a[0] + u[0] * x - u[1] * y, a[1] + u[1] * x + u[0] * y], [a[0] + u[0] * d, a[1] + u[1] * d]]; };

  /* Mensch. hip, lean (Neigung des Rumpfs), arch (Rücken rund), head (Neigung), hs (Kopf verschoben), look (Blick), tl (Rumpflänge)
     a1/a2: [x, y, Knick] der Hände, b1/b2: Füße [x, y, Knick] oder [x, y, 9, Knie x, Knie y]. 1 ist vorne im Bild, 2 dahinter. hot: gedehnte Stelle */
  function body(o, p) {
    const front = o.front, tl = p.tl || TORSO, sh = at(p.hip, p.lean || 0, tl), sw = front ? (p.sw == null ? 15 : p.sw) : 0, hw = front ? 8 : 0, n = rad(p.lean || 0);
    const S = i => [sh[0] + Math.cos(n) * sw * i, sh[1] + Math.sin(n) * sw * i + (front ? 3 : 2)], H = i => [p.hip[0] + hw * i, p.hip[1]];
    const arm = (a, i) => { if (!a) return null; const s = S(i), [e, h] = joint(s, a, a[3] || UA, a[4] || FA, a[2]); return [s, e, h]; };
    const leg = (b, i) => { if (!b) return null; const s = H(i); if (b[2] === 9) return [s, [b[3], b[4]], [b[0], b[1]]]; const [k, f] = joint(s, b, TH, SH, b[2]); return [s, k, f]; };
    const A1 = arm(p.a1, 1), A2 = arm(p.a2, -1), B1 = leg(p.b1, 1), B2 = leg(p.b2, -1);
    const hb = at(sh, p.head || 0, 19), hc = [hb[0] + (p.hs || 0), hb[1]], mid = [(p.hip[0] + sh[0]) / 2 + Math.cos(n) * (p.arch || 0), (p.hip[1] + sh[1]) / 2 + Math.sin(n) * (p.arch || 0)];
    const drawArm = (a, c) => a ? line(a, 9, 'l ' + c) + dot(a[2], 5.4, 'f ' + c) : '';
    const foot = (b, c, ft) => { if (!b) return ''; const d = ft == null ? 90 : ft; return line(b, 12, 'l ' + c + 'p') + (front && ft == null ? dot(b[2], 6, 'f sh') : line([b[2], at(b[2], d, 9)], 8, 'l sh')); };
    const g = { S, H, A1, A2, B1, B2, sh, hc, mid, hip: p.hip };
    const torso = front ? `<path d="M${P(S(-1))}L${P(S(1))}Q${P([mid[0] + 11 + (p.arch || 0) * .4, mid[1]])} ${P(H(1))}L${P(H(-1))}Q${P([mid[0] - 11 + (p.arch || 0) * .4, mid[1]])} ${P(S(-1))}Z" class="tz" stroke-width="10"/>` : `<path d="M${P(p.hip)}Q${P([mid[0] * 2 - (p.hip[0] + sh[0]) / 2, mid[1] * 2 - (p.hip[1] + sh[1]) / 2])} ${P(sh)}" class="l t" stroke-width="20"/>`;
    const ha = (p.head || 0) + (p.ht || 0), lk = p.look || [0, 0], face = `<g transform="rotate(${f1(ha)} ${P(hc)})">` + (front
      ? dot([hc[0] - 10.5, hc[1]], 2.6, 'f a') + dot([hc[0] + 10.5, hc[1]], 2.6, 'f a') + `<ellipse cx="${f1(hc[0])}" cy="${f1(hc[1])}" rx="10.5" ry="12" class="f a"/><path d="M${P([hc[0] - 10.5, hc[1] - 1])}a10.5 12 0 0 1 21 0q-10.5 -8 -21 0z" class="hr"/>` + dot([hc[0] - 4 + lk[0], hc[1] + 2 + lk[1]], 1.3, 'ey') + dot([hc[0] + 4 + lk[0], hc[1] + 2 + lk[1]], 1.3, 'ey')
      : `<path d="M${P([hc[0] + 9, hc[1] - 1])}l4.500 4l-4.500 2z" class="f a"/><ellipse cx="${f1(hc[0])}" cy="${f1(hc[1])}" rx="10.500" ry="12" class="f a"/><path d="M${P([hc[0] + 8, hc[1] - 8])}a10.500 12 0 0 0 -18 10q2 3 5 2q1 -8 13 -12z" class="hr"/>` + dot([hc[0] + 5.5, hc[1]], 1.3, 'ey')) + '</g>';
    const neck = line([[sh[0], sh[1] + 1], mix(sh, hc, .75)], 9, 'l a');
    const hot = o.hot ? o.hot(g).map(h => line(h[0], h[1] || 5, 'l hot')).join('') : '';
    const b2 = foot(B2, 'b', p.t2), b1 = foot(B1, 'a', p.t1);
    const parts = { a2: drawArm(A2, front ? 'a' : 'b'), b2: front ? b2.replace('bp', 'ap') : b2, neck, torso, b1, face, a1: drawArm(A1, 'a'), hot };
    return (o.order || ['a2', 'b2', 'neck', 'torso', 'b1', 'face', 'hot', 'a1']).map(k => parts[k]).join('');
  }
  /* Hand von der Handfläche aus gesehen, Finger nach oben. fan: Spreizung, c: Beugung je Finger 0 bis 1, th: Daumen [Winkel, Länge, Winkel oben] */
  function palm(o, p) {
    const B = [[79, 86], [92, 80], [105, 81], [117, 88]], A = [-1.3, -.35, .45, 1.35], LN = [36, 42, 39, 29], [ta, tl, tb] = p.th, t0 = [76, 112], t1 = at(t0, ta, tl), t2 = at(t1, tb, tl * .8);
    const fing = B.map((b, i) => { const l = LN[i] * (1 - .72 * p.c[i]), e = at(b, A[i] * p.fan, l); return line([b, e], 11.500, 'l a') + (p.c[i] > .5 ? dot(e, 6.4, 'f k') : ''); }).join('');
    const thumb = line([t0, t1, t2], 12.500, 'l a'), hot = o.hot ? o.hot({ t0, t1, t2, B }).map(h => line(h[0], h[1] || 5, 'l hot')).join('') : '';
    return line([[98, 172], [98, 132]], 27, 'l a') + `<path d="M80 92L116 92L112 126L84 126Z" class="pm"/>` + fing + thumb + hot + (p.o ? other(p.o) : '');
  }
  /* Hand von der Seite. w: Winkel der Hand (90: gerade weiter), c: Beugung der drei Fingergelenke, idx: Zeigefinger extra */
  function side(o, p) {
    const wr = p.wr || [84, 90], k = at(wr, p.w, 27), F = (c, l) => { let a = p.w, q = k; return [k, ...c.map((x, i) => q = at(q, a += x, l[i]))]; };
    const fi = F(p.c, [15, 11, 9]), ix = p.idx ? F(p.idx, [15, 11, 9]) : null, tb = [at(wr, p.w + (p.tu || 28), 13), at(wr, p.w + (p.tv || 32), 30)];
    const hot = o.hot ? o.hot({ wr, k, fi, ix }).map(h => line(h[0], h[1] || 5, 'l hot')).join('') : '';
    return line([p.el || [-90, 90], wr], 23, 'l a') + line([wr, k], 19, 'l a') + (ix ? line(fi, 11, 'l b') + line(ix, 10.500, 'l a') : line(fi, 11.500, 'l a')) + (o.nothumb ? '' : line(tb, 9, 'l k2')) + hot + (p.o ? other(p.o) : '');
  }
  /* Die andere Hand, die zieht: [x, y der Fingerspitzen, x, y des Handgelenks] */
  const other = o => { const t = [o[0], o[1]], w = [o[2], o[3]], m = mix(t, w, .5), e = [w[0] + (w[0] - t[0]) * .9, w[1] + (w[1] - t[1]) * .9], d = Math.hypot(w[0] - t[0], w[1] - t[1]) || 1, u = [-(w[1] - t[1]) / d, (w[0] - t[0]) / d], q = s => [t[0] + u[0] * s, t[1] + u[1] * s]; return line([e, w], 18, 'l b') + line([w, m], 20, 'l b') + line([m, q(5)], 9, 'l b') + line([m, q(-5)], 9, 'l b'); };
  const floor = '<path d="M-60 166H260" class="pr"/>', wall = x => `<path d="M${x} -40V166" class="pr"/>`;
  const chair = (x, back) => `<path d="M${x - 16} 122H${x + 22}M${x - 13} 122V166M${x + 19} 122V166${back ? `M${x - 16} 122L${x - 20} ${back}` : ''}" class="pr"/>`, stool = '<path d="M74 124H126M79 124V166M121 124V166" class="pr"/>';
  const arrow = (d, tip) => `<path d="${d}" class="ar"/><path d="M${tip[0]} ${tip[1]}l-7 -4.500v9z" transform="rotate(${tip[2]} ${tip[0]} ${tip[1]})" class="at"/>`;
  const sitF = { hip: [100, 116], b1: [112, 160, 9, 113, 126], b2: [88, 160, 9, 87, 126] }, sitS = { hip: [84, 112], b1: [120, 162, -1], b2: [114, 162, -1] };

  const PIC = {
    nackseit: { v: [50, 18, 100, 76], front: 1, bg: stool, k: [{ ...sitF, head: 0, a1: [118, 116, -1], a2: [82, 116, 1] }, { head: 30, ht: 4 }], hot: g => [[seg([g.sh[0] - 6, g.sh[1] + 1], [g.hc[0] - 10, g.hc[1] + 5], -.1, .9)]], fg: arrow('M112 24Q128 28 133 40', [134, 43, 72]) },
    nackschraeg: { v: [50, 18, 100, 76], front: 1, bg: stool, k: [{ ...sitF, head: 0, look: [0, 0], a1: [118, 116, -1], a2: [82, 116, 1] }, { head: 24, ht: 14, look: [4, 5] }], hot: g => [[seg([g.sh[0] - 9, g.sh[1]], [g.hc[0] - 9, g.hc[1] + 7], -.1, .9)]], fg: arrow('M116 26Q132 34 132 50', [132, 54, 92]) },
    kinn: { v: [40, 20, 100, 76], bg: chair(84, 74), k: [{ ...sitS, head: 8, hs: 9, a1: [112, 108, -1], a2: [108, 108, -1] }, { head: 0, hs: -2 }], hot: g => [[seg([g.sh[0] - 4, g.sh[1]], [g.hc[0] - 9, g.hc[1] + 4], .1, .9)]], fg: arrow('M128 46H112', [109, 46, 180]) },
    tuer: { v: [20, 6, 170, 166], bg: floor + '<path d="M82 -10V166M90 -10V166" class="pr"/>', k: [{ hip: [92, 94], lean: 0, a1: [86, 27, -1], a2: [86, 27, -1], b1: [108, 162, -1], b2: [84, 162, -1] }, { hip: [106, 96], lean: 4, b1: [124, 162, -1] }], hot: g => [[seg(g.sh, g.A1[1], -.15, .45), 6]], fg: arrow('M130 74H148', [152, 74, 0]) },
    schulterquer: { v: [40, 22, 120, 92], front: 1, bg: '', k: [{ hip: [100, 118], a1: [70, 78, 1], a2: [98, 92, 1] }, { a1: [54, 70, 1], a2: [98, 74, 1] }], order: ['neck', 'torso', 'face', 'a1', 'hot', 'a2'], hot: g => [[seg(g.S(1), g.A1[1], -.05, .4)]], fg: arrow('M72 54H58', [54, 54, 180]) },
    rund: { v: [20, 14, 160, 156], bg: floor + chair(84), k: [{ ...sitS, lean: 2, arch: 0, head: 0, a1: [126, 74, -1], a2: [126, 74, -1] }, { lean: 6, arch: -9, head: 38, ht: 12, a1: [138, 72, -1], a2: [138, 72, -1] }], hot: g => [[[[g.mid[0] - 11, g.mid[1] - 4], [g.sh[0] - 8, g.sh[1] + 4]], 6]], fg: arrow('M150 72H164', [168, 72, 0]) },
    bws: { v: [10, 10, 160, 160], bg: floor + chair(84, 78), k: [{ ...sitS, lean: 0, arch: 0, head: 0, a1: [80, 48, -1], a2: [80, 48, -1] }, { lean: -20, arch: 7, head: -30, ht: -6, a1: [48, 58, -1], a2: [48, 58, -1] }], hot: g => [[[[g.mid[0] + 6, g.mid[1] - 6], [g.sh[0] + 6, g.sh[1] + 5]], 6]], fg: arrow('M86 26Q66 22 52 32', [49, 35, 135]) },
    dreh: { v: [20, 14, 160, 156], front: 1, bg: floor + stool + '<path d="M74 124V84H126V124" class="pr"/>', k: [{ ...sitF, look: [0, 0], sw: 15, head: 0, a1: [112, 120, -1], a2: [88, 120, 1] }, { look: [7, 0], sw: 9, a1: [127, 90, -1], a2: [112, 122, 1] }], hot: g => [[[[g.mid[0] - 9, g.mid[1] - 8], [g.mid[0] - 8, g.mid[1] + 12]], 6]], fg: arrow('M78 36Q100 24 126 36', [129, 38, 35]) },
    lat: { v: [10, -4, 180, 174], front: 1, bg: floor, k: [{ hip: [96, 94], lean: 0, head: 0, arch: 0, a1: [122, 92, -1], a2: [84, 2, 1], b1: [111, 160, 9, 109, 128], b2: [81, 160, 9, 83, 128] }, { hip: [92, 94], lean: 22, head: 30, arch: -4, a1: [130, 96, -1], a2: [130, 8, 1] }], hot: g => [[seg([g.H(-1)[0] - 5, g.H(-1)[1]], g.S(-1), .15, .95), 6]], fg: arrow('M128 -2Q146 4 154 18', [156, 22, 68]) },
    hueftb: { v: [10, 14, 170, 156], bg: floor, k: [{ hip: [84, 124], lean: 0, a1: [112, 112, -1], a2: [108, 112, -1], b1: [116, 160, -1], b2: [42, 160, 9, 74, 158] }, { hip: [100, 130], lean: -3, a1: [124, 118, -1], a2: [120, 118, -1] }], t2: 270, hot: g => [[seg(g.hip, g.B2[1], -.05, .6), 6]], fg: arrow('M122 92H138', [142, 92, 0]) },
    gesaess: { v: [20, 14, 160, 156], front: 1, bg: floor + stool, k: [{ hip: [100, 116], tl: 46, head: 0, look: [0, 0], a1: [122, 122, -1], a2: [84, 118, 1], b2: [86, 160, 9, 85, 126], b1: [83, 119, 9, 134, 126] }, { tl: 31, look: [0, 4], a1: [124, 122, -1], a2: [82, 116, 1] }], order: ['b2', 'neck', 'torso', 'hot', 'b1', 'face', 'a1', 'a2'], ft1: 200, hot: g => [[[[110, 122], [122, 125]], 8]], fg: arrow('M146 52V72', [146, 76, 90]) },
    beinrueck: { v: [10, 4, 180, 166], bg: floor, k: [{ hip: [92, 98], lean: 4, a1: [104, 104, -1], a2: [100, 104, -1], b1: [126, 160, -1], b2: [92, 162, -1] }, { hip: [80, 108], lean: 48, head: 44, a1: [108, 122, -1], a2: [92, 128, -1], b2: [92, 162, -1] }], t1: 35, hot: g => [[seg([g.hip[0], g.hip[1] + 4], [g.B1[1][0] - 2, g.B1[1][1] + 4], .15, 1), 5]], fg: arrow('M130 40Q148 52 150 70', [150, 74, 92]) },
    quad: { v: [10, 4, 170, 166], bg: floor + wall(140), k: [{ hip: [88, 94], lean: 0, a2: [136, 72, -1], a1: [82, 104, 1], b1: [66, 146, 9, 90, 128], b2: [90, 162, -1] }, { a1: [70, 106, 1], b1: [69, 104, 9, 88, 129] }], t1: 300, t2: 90, hot: g => [[seg([g.hip[0] + 5, g.hip[1]], [g.B1[1][0] + 5, g.B1[1][1]], .15, .9), 5]], fg: arrow('M46 138V116', [46, 112, 270]) },
    wade: { v: [0, 4, 170, 166], bg: floor + wall(146), k: [{ hip: [88, 97], lean: 8, a1: [142, 66, 1], a2: [142, 66, 1], b1: [58, 160, -1], b2: [104, 162, -1] }, { hip: [98, 104], lean: 16, b1: [57, 160, -1], b2: [116, 162, -1] }], t1: 90, hot: g => [[seg([g.B1[1][0] - 3, g.B1[1][1] - 1], [g.B1[2][0] - 3, g.B1[2][1] - 1], .1, .75), 6]], fg: arrow('M58 78L74 88', [77, 90, 32]) },
    schmetter: { v: [20, 34, 160, 138], front: 1, bg: floor, k: [{ hip: [100, 146], head: 0, a1: [108, 156, -1], a2: [92, 156, 1], b1: [105, 160, 9, 132, 128], b2: [95, 160, 9, 68, 128] }, { b1: [105, 160, 9, 142, 150], b2: [95, 160, 9, 58, 150] }], order: ['neck', 'torso', 'b2', 'b1', 'hot', 'face', 'a2', 'a1'], hot: g => [[seg([g.H(1)[0], g.H(1)[1] + 3], g.B1[1], .25, .85), 5], [seg([g.H(-1)[0], g.H(-1)[1] + 3], g.B2[1], .25, .85), 5]], fg: arrow('M160 118V136', [160, 140, 90]) + arrow('M40 118V136', [40, 140, 90]) },
    handinnen: { t: side, nothumb: 1, v: [0, 0, 170, 150], k: [{ w: 14, c: [0, 0, 0], o: [94, 44, 54, 24] }, { w: -10, c: [-12, -8, -4], o: [68, 44, 30, 26] }], hot: g => [[[[30, 97], [g.wr[0] - 2, 98]], 6]], fg: arrow('M112 28Q100 12 84 10', [80, 10, 180]) },
    handaussen: { t: side, nothumb: 1, v: [0, 30, 170, 130], k: [{ wr: [84, 70], el: [-90, 70], w: 150, c: [0, 0, 0], o: [106, 116, 140, 132] }, { w: 192, c: [4, 4, 2], o: [84, 112, 122, 128] }], hot: g => [[[[30, 62], [g.wr[0] - 2, 62]], 6]], fg: arrow('M112 142Q96 154 78 150', [74, 149, 192]) },
    gebet: { v: [40, 26, 120, 92], front: 1, bg: '', k: [{ hip: [100, 124], a1: [104, 90, -1], a2: [96, 90, 1] }, { a1: [104, 104, -1], a2: [96, 104, 1] }], order: ['neck', 'torso', 'face', 'a1', 'a2', 'hot'], up: 1, hot: g => [[seg(g.A1[2], g.A1[1], .15, .6), 4], [seg(g.A2[2], g.A2[1], .15, .6), 4]], fg: arrow('M144 62V78', [144, 82, 90]) },
    kreis: { t: fists, v: [10, 10, 180, 150], loop: 1, k: [0, 90, 180, 270, 360].map(a => ({ r: a })) },
    faecher: { t: palm, v: [20, 20, 160, 150], k: [{ fan: 3, c: [.95, .95, .95, .95], th: [20, 15, 50] }, { fan: 17, c: [0, 0, 0, 0], th: [-52, 24, -40] }] },
    sehnen: { t: side, v: [46, 46, 112, 84], hold: 700, k: [{ w: 90, c: [0, 0, 0] }, { c: [0, 95, 75] }, { c: [85, 95, 60] }, { c: [0, 0, 0] }] },
    fingerlang: { t: side, v: [44, 26, 126, 96], k: [{ w: 90, c: [8, 8, 4], idx: [-4, 0, 0], o: [138, 84, 158, 50] }, { idx: [-48, -10, -4], o: [124, 52, 128, 16] }], hot: g => [[seg(g.k, g.ix[1], -.2, 1).map(p => [p[0] + 1, p[1] + 4]), 4]] },
    daumen: { t: palm, v: [0, 20, 170, 150], k: [{ fan: 5, c: [0, 0, 0, 0], th: [-26, 24, -12], o: [58, 82, 26, 78] }, { th: [-66, 24, -56], o: [46, 100, 14, 104] }], hot: g => [[seg([g.t0[0] + 8, g.t0[1] + 6], g.t1, 0, .8), 6]] },
    wandern: { t: palm, v: [20, 20, 160, 150], hold: 350, k: [0, 1, 2, 3, 9].map(i => ({ fan: i === 9 ? 13 : 5, c: [0, 1, 2, 3].map(j => j === i ? .62 : 0), th: i === 9 ? [-52, 24, -40] : [[-14, 21, 24], [14, 25, 24], [32, 28, 34], [48, 31, 44]][i] })) }
  };
  function fists(o, p) {
    const one = (x, s) => { const c = [x + Math.sin(rad(p.r)) * 12 * s, 62 - Math.cos(rad(p.r)) * 9]; return line([[x, 168], [x, 96]], 23, 'l a') + line([[x, 96], c], 20, 'l a') + `<rect x="${f1(c[0] - 17)}" y="${f1(c[1] - 17)}" width="34" height="32" rx="12" class="f a"/>` + [-10.5, -3.5, 3.5, 10.5].map(d => line([[c[0] + d, c[1] - 13], [c[0] + d, c[1] - 4]], 1.6, 'l k')).join('') + line([[c[0] - 11 * s, c[1] + 6], [c[0] + 5 * s, c[1] + 4]], 8, 'l k2'); };
    return one(62, 1) + one(138, -1) + arrow('M38 38Q62 16 86 38', [88, 41, 55]) + arrow('M162 38Q138 16 114 38', [112, 41, 125]);
  }

  /* Haltung zum Zeitpunkt t (ms). Gehalten wird am Ende länger als am Anfang. */
  const full = o => o.all || (o.all = o.k.reduce((l, k) => [...l, { ...(l[l.length - 1] || {}), ...k }], []));
  const ease = t => t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t), MOVE = 1100;
  function pose(o, t) {
    const k = full(o), n = k.length;
    if (o.loop) { const s = t / 700 % (n - 1), i = Math.floor(s); return mix(k[i], k[i + 1], s - i); }
    const wait = i => n > 2 ? o.hold || 700 : i ? 2400 : 700, sum = k.reduce((a, _, i) => a + wait(i) + MOVE, 0); let r = t % sum;
    for (let i = 0; i < n; i++) { if (r < wait(i)) return k[i]; r -= wait(i); if (r < MOVE) return mix(k[i], k[(i + 1) % n], ease(r / MOVE)); r -= MOVE; }
    return k[0];
  }
  /* Standbild: die gedehnte Haltung */
  const still = o => { const k = full(o); return o.loop ? k[0] : k.length > 2 ? k[1] : k[1]; };
  function inner(id, t) {
    const o = PIC[id], p = { ...(t == null ? still(o) : pose(o, t)) }; if (o.t1) p.t1 = o.t1; if (o.ft1) p.t1 = o.ft1; if (o.t2) p.t2 = o.t2;
    let s = (o.bg || '') + (o.t || body)(o, p) + (o.fg || '');
    if (o.up) s += [[-1, p.a2], [1, p.a1]].map(([i, a]) => line([[a[0] - i * .5, a[1]], [100 + i * 3, a[1] - 17]], 6.5, 'l ' + (i < 0 ? 'k2' : 'a'))).join('');
    return s;
  }
  const svg = (id, o = {}) => { const v = PIC[id].v; return `<svg class="dpic ${o.c || ''}" viewBox="${v.join(' ')}" ${o.live ? `data-pic="${id}"` : ''} ${o.label ? `role="img" aria-label="${o.label}"` : 'aria-hidden="true"'}><g ${o.flip ? `transform="translate(${v[0] * 2 + v[2]} 0) scale(-1 1)"` : ''}>${inner(id)}</g></svg>`; };
  if (typeof document !== 'undefined') {
    const calm = matchMedia('(prefers-reduced-motion:reduce)'); let prev = 0;
    const loop = now => { if (now - prev > 32 && !document.hidden && !calm.matches) { prev = now; document.querySelectorAll('svg[data-pic]').forEach(e => { const id = e.dataset.pic; if (e.t0 == null) e.t0 = root.Dehnbilder.t0[id] || (root.Dehnbilder.t0 = { [id]: now })[id]; e.firstElementChild.innerHTML = inner(id, now - e.t0); }); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  root.Dehnbilder = { svg, inner, PIC, t0: {} };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Dehnbilder;
})(typeof window !== 'undefined' ? window : globalThis);
