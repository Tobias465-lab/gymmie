/* Übungsbibliothek, Regeln und Quellen */
(function (root) {
  'use strict';
  // std = eigene Stufen für den Übungsrang (Silber … Gymmie). Spielwertung, keine Studie.
  const LIB = [
    { lib: 'pullup', name: 'Klimmzüge', goal: 'strength', muscles: ['lats'], secondary: ['biceps', 'upback'], bwPct: 100, step: 1.25, std: [1, 1.15, 1.35, 1.55, 1.75, 2], why: 'Grundübung für den Zug nach unten.' },
    { lib: 'dip', name: 'Dips', goal: 'strength', muscles: ['chest'], secondary: ['triceps', 'fdelt'], bwPct: 100, step: 2.5, std: [1, 1.25, 1.5, 1.75, 2, 2.3], why: 'Grundübung für den Druck nach unten.' },
    { lib: 'row', name: 'Rudern (Kabel oder Maschine)', goal: 'hyper', muscles: ['upback'], secondary: ['lats', 'biceps', 'rdelt'], bwPct: 0, step: 2.5, why: 'Waagrechtes Ziehen fehlt neben Klimmzügen und Dips meistens.' },
    { lib: 'ohp', name: 'Schulterdrücken', goal: 'hyper', muscles: ['fdelt'], secondary: ['triceps', 'sdelt'], bwPct: 0, step: 2.5, std: [0.35, 0.5, 0.65, 0.8, 0.95, 1.1], why: 'Kraft über Kopf, auch für Block und Angriff.' },
    { lib: 'bench', name: 'Bankdrücken', goal: 'hyper', muscles: ['chest'], secondary: ['triceps', 'fdelt'], bwPct: 0, step: 2.5, std: [0.5, 0.8, 1.1, 1.4, 1.7, 2], why: 'Grundübung für Brust und Trizeps.' },
    { lib: 'pulldown', name: 'Latzug', goal: 'hyper', muscles: ['lats'], secondary: ['biceps', 'upback'], bwPct: 0, step: 2.5, why: 'Mehr Rückensätze, wenn Klimmzüge zu schwer für das Zielvolumen sind.' },
    { lib: 'latraise', name: 'Seitheben', goal: 'hyper', muscles: ['sdelt'], secondary: [], bwPct: 0, step: 1, why: 'Die seitliche Schulter bekommt bei Klimmzügen und Dips kaum Arbeit.' },
    { lib: 'facepull', name: 'Face Pulls', goal: 'hyper', muscles: ['rdelt'], secondary: ['upback'], bwPct: 0, step: 2.5, why: 'Hintere Schulter als Gegengewicht zum Drücken.' },
    { lib: 'curl', name: 'Bizeps-Curls', goal: 'hyper', muscles: ['biceps'], secondary: [], bwPct: 0, step: 1, why: 'Hilft beim Beugen der Arme im Klimmzug.' },
    { lib: 'triext', name: 'Trizepsdrücken am Kabel', goal: 'hyper', muscles: ['triceps'], secondary: [], bwPct: 0, step: 2.5, why: 'Hilft beim Strecken der Arme in den Dips.' },
    { lib: 'squat', name: 'Kniebeuge', goal: 'strength', muscles: ['quads', 'glutes'], secondary: ['core'], bwPct: 0, step: 2.5, vb: true, std: [0.75, 1.1, 1.5, 1.9, 2.25, 2.7], why: 'Kraftbasis für Beine und Sprünge.' },
    { lib: 'bss', name: 'Bulgarische Kniebeuge', goal: 'hyper', muscles: ['quads', 'glutes'], secondary: [], bwPct: 0, step: 2, why: 'Einbeinig, gut gegen Seitenunterschiede. Wiederholungen pro Bein eintragen.' },
    { lib: 'rdl', name: 'Rumänisches Kreuzheben', goal: 'hyper', muscles: ['hams', 'glutes'], secondary: ['upback'], bwPct: 0, step: 2.5, vb: true, std: [0.75, 1.1, 1.5, 1.9, 2.3, 2.7], why: 'Rückseite der Beine für Absprung und Landung.' },
    { lib: 'legcurl', name: 'Beinbeuger liegend', goal: 'hyper', muscles: ['hams'], secondary: [], bwPct: 0, step: 2.5, why: 'Direkte Arbeit für den hinteren Oberschenkel.' },
    { lib: 'calf', name: 'Wadenheben stehend', goal: 'hyper', muscles: ['calves'], secondary: [], bwPct: 0, step: 2.5, vb: true, why: 'Waden für Absprung und Landung.' },
    { lib: 'legraise', name: 'Hängendes Beinheben', goal: 'hyper', muscles: ['core'], secondary: [], bwPct: 0, step: 1, why: 'Rumpf stabil halten, auch bei Zusatzgewicht am Gürtel. Ohne Zusatzgewicht 0 kg eintragen.' },
    { lib: 'pushup', name: 'Liegestütze', goal: 'endurance', muscles: ['chest'], secondary: ['triceps', 'fdelt', 'core'], bwPct: 65, step: 2.5, why: 'Einfach überall machbar. Etwa 65 % vom Körpergewicht sind grob geschätzt.' },
    { lib: 'extrot', name: 'Außenrotation am Kabel', goal: 'endurance', muscles: ['rdelt'], secondary: [], bwPct: 0, step: 1, vb: true, why: 'Kräftigt die Schulter-Außenrotatoren, die beim Schlagen abbremsen.' },
    { lib: 'cmj', name: 'Sprung aus dem Stand', goal: 'jump', muscles: ['quads', 'glutes'], secondary: ['calves'], bwPct: 0, step: 2.5, vb: true, std: [30, 40, 50, 60, 70, 80], why: 'Kurz in die Knie, mit Armschwung maximal hoch. Auch dein Sprungtest: Höhe in cm eintragen.' },
    { lib: 'boxjump', name: 'Box Jumps', goal: 'jump', muscles: ['quads', 'glutes'], secondary: ['calves'], bwPct: 0, step: 2.5, why: 'Maximal abspringen, weich auf der Box landen, heruntersteigen statt springen.' },
    { lib: 'approach', name: 'Angriffssprung mit Anlauf', goal: 'jump', muscles: ['quads', 'glutes'], secondary: ['calves'], bwPct: 0, step: 2.5, vb: true, why: 'Stemmschritt wie im Spiel, volle Höhe, beidbeinig landen.' },
    { lib: 'block', name: 'Blocksprung mit Seitschritt', goal: 'jump', muscles: ['quads', 'glutes'], secondary: ['calves'], bwPct: 0, step: 2.5, vb: true, why: 'Seitschritt, sofort hoch, Hände über das Netz.' },
    { lib: 'pogo', name: 'Pogo-Sprünge', goal: 'jump', muscles: ['calves'], secondary: [], bwPct: 0, step: 2.5, why: 'Kurze, federnde Sprünge aus dem Sprunggelenk.' },
    { lib: 'mbslam', name: 'Medizinball-Überkopfwurf', goal: 'jump', muscles: ['core'], secondary: ['lats'], bwPct: 0, step: 1, why: 'Schnell und kräftig werfen, ähnlich der Schlagbewegung. Zählt in der App wie Sprünge.' },
    { lib: 'butterfly', name: 'Butterfly', goal: 'hyper', muscles: ['chest'], secondary: ['fdelt'], bwPct: 0, step: 2.5, why: 'Brust direkt, ohne dass der Trizeps begrenzt.' },
    { lib: 'tri1', name: 'Trizepsdrücken einarmig (Kabel)', goal: 'hyper', muscles: ['triceps'], secondary: [], bwPct: 0, step: 1.25, why: 'Trizeps einzeln. Wiederholungen pro Arm eintragen.' },
    { lib: 'kbshoulder', name: 'Schulter mit Kettlebells', goal: 'hyper', muscles: ['fdelt'], secondary: ['sdelt', 'triceps'], bwPct: 0, step: 2, why: 'Gewicht einer Kettlebell eintragen.' },
    { lib: 'widerow', name: 'Breites Rudern', goal: 'hyper', muscles: ['upback'], secondary: ['rdelt', 'lats', 'biceps'], bwPct: 0, step: 2.5, why: 'Oberer Rücken und hintere Schulter.' },
    { lib: 'preacher', name: 'Preacher Curls', goal: 'hyper', muscles: ['biceps'], secondary: [], bwPct: 0, step: 1.25, why: 'Bizeps ohne Schwung.' },
    { lib: 'hammer', name: 'Hammer Curls am Kabel', goal: 'hyper', muscles: ['biceps'], secondary: ['forearms'], bwPct: 0, step: 1.25, why: 'Bizeps und Unterarm.' },
    { lib: 'revcurl', name: 'Reverse Curls', goal: 'hyper', muscles: ['forearms'], secondary: ['biceps'], bwPct: 0, step: 1.25, why: 'Unterarm-Oberseite und Griff.' },
    { lib: 'wrist', name: 'Unterarm am Kabel', goal: 'hyper', muscles: ['forearms'], secondary: [], bwPct: 0, step: 1.25, why: 'Unterarme direkt.' },
    { lib: 'hack', name: 'Hacksquat', goal: 'strength', muscles: ['quads'], secondary: ['glutes'], bwPct: 0, step: 5, why: 'Schwere Beinarbeit mit geführter Bewegung. Nur die Scheiben eintragen, immer gleich.' },
    { lib: 'hangclean', name: 'Hang Clean', goal: 'power', muscles: ['glutes', 'hams'], secondary: ['quads', 'upback'], bwPct: 0, step: 2.5, vb: true, why: 'Schnellkraft aus Hüfte und Beinen. Beim Lernen leicht bleiben und die Technik ansehen lassen.' },
    { lib: 'plyo', name: 'Plyos (freie Wahl)', goal: 'jump', muscles: ['quads', 'glutes'], secondary: ['calves'], bwPct: 0, step: 2.5, why: 'Sprünge deiner Wahl. Am besten vor den schweren Übungen.' },
    { lib: 'jumpsquat', name: 'Kniebeugensprung mit Gewicht', goal: 'power', muscles: ['quads', 'glutes'], secondary: ['calves'], bwPct: 0, step: 2.5, why: 'Leichtes Gewicht, maximal schnell. Startwert: dein schwerer Kniebeugensatz.' },
    { lib: 'pushpress', name: 'Schwungdrücken', goal: 'power', muscles: ['fdelt'], secondary: ['triceps', 'quads'], bwPct: 0, step: 2.5, why: 'Kraft aus den Beinen schnell nach oben bringen.' },
    { lib: 'incline', name: 'Schrägbankdrücken (Kurzhanteln)', goal: 'hyper', muscles: ['chest'], secondary: ['fdelt', 'triceps'], bwPct: 0, step: 2, why: 'Drücken schräg nach oben. Gewicht einer Hantel eintragen.' },
    { lib: 'landmine', name: 'Landmine Press einarmig', goal: 'hyper', muscles: ['fdelt'], secondary: ['chest', 'triceps', 'core'], bwPct: 0, step: 1.25, why: 'Schräg nach oben drücken, das Schulterblatt darf mitgehen. Nur die Scheiben eintragen, Wiederholungen pro Arm.' },
    { lib: 'ytw', name: 'Y-T-W auf der Schrägbank', goal: 'endurance', muscles: ['rdelt'], secondary: ['upback'], bwPct: 0, step: 0.5, sets: 2, why: 'Hintere Schulter und Schulterblatt. Ganz leichte Hanteln, langsam.' },
    { lib: 'trapbar', name: 'Trap-Bar-Kreuzheben', goal: 'strength', muscles: ['glutes', 'quads'], secondary: ['hams', 'upback'], bwPct: 0, step: 5, why: 'Schwer aus Hüfte und Beinen heben, leichter zu lernen als mit der geraden Stange.' },
    { lib: 'hipthrust', name: 'Hip Thrust', goal: 'hyper', muscles: ['glutes'], secondary: ['hams'], bwPct: 0, step: 5, why: 'Hüftstreckung für Sprint und Absprung.' },
    { lib: 'nordic', name: 'Nordic Hamstring', goal: 'hyper', muscles: ['hams'], secondary: [], bwPct: 0, step: 2.5, rep: [5, 8], sets: 3, why: 'Füße fixieren, Oberkörper so langsam wie möglich nach vorne ablassen, mit den Händen abfangen und hochdrücken. Beginn mit wenigen, der Muskelkater ist anfangs stark.' },
    { lib: 'copen', name: 'Copenhagen Adduktion', goal: 'hyper', muscles: ['adds'], secondary: ['core'], bwPct: 0, step: 1, rep: [5, 12], sets: 2, why: 'Seitstütz, das obere Bein liegt auf der Bank. Leichter mit dem Knie auf der Bank. Wiederholungen pro Seite.' },
    { lib: 'soleus', name: 'Wadenheben sitzend', goal: 'hyper', muscles: ['calves'], secondary: [], bwPct: 0, step: 2.5, why: 'Trainiert mit gebeugtem Knie vor allem den tiefen Wadenmuskel.' },
    { lib: 'stepup', name: 'Step-ups mit Kurzhanteln', goal: 'hyper', muscles: ['quads', 'glutes'], secondary: ['calves'], bwPct: 0, step: 2, why: 'Einbeinig auf eine Box steigen. Gewicht einer Hantel eintragen, Wiederholungen pro Bein.' },
    { lib: 'pallof', name: 'Pallof Press', goal: 'hyper', muscles: ['core'], secondary: [], bwPct: 0, step: 1.25, rep: [8, 12], sets: 3, why: 'Der Rumpf hält gegen die Drehung am Kabel. Wiederholungen pro Seite.' },
    { lib: 'neckflex', name: 'Nacken nach vorne und hinten', goal: 'endurance', muscles: ['neck'], secondary: [], bwPct: 0, step: 1, sets: 2, why: 'Mit Band oder kleiner Scheibe, langsam und ohne Ruck. Bei Nacken- oder Kopfschmerzen weglassen.' },
    { lib: 'mbchest', name: 'Medizinball-Stoß von der Brust', goal: 'jump', muscles: ['chest'], secondary: ['triceps', 'fdelt'], bwPct: 0, step: 1, why: 'So schnell wie möglich gegen die Wand stoßen. Zählt in der App wie Sprünge.' },
    { lib: 'mbrot', name: 'Medizinball-Rotationswurf', goal: 'jump', muscles: ['core'], secondary: ['glutes'], bwPct: 0, step: 1, why: 'Seitlich zur Wand, Kraft aus der Hüfte. Wiederholungen auf beide Seiten aufteilen. Zählt in der App wie Sprünge.' },
    { lib: 'broad', name: 'Standweitsprung', goal: 'jump', muscles: ['glutes', 'quads'], secondary: ['calves'], bwPct: 0, step: 2.5, why: 'Maximal weit, weich und stabil landen.' },
    { lib: 'slj', name: 'Einbeiniger Sprung mit Anlauf', goal: 'jump', muscles: ['quads', 'glutes'], secondary: ['calves'], bwPct: 0, step: 2.5, why: 'Wie beim Korbleger: ein paar Schritte, einbeinig hoch. Beide Beine abwechseln.' },
    { lib: 'skater', name: 'Seitsprünge von Bein zu Bein', goal: 'jump', muscles: ['glutes', 'quads'], secondary: ['adds'], bwPct: 0, step: 2.5, why: 'Weit zur Seite, Landung kurz halten. Für Richtungswechsel.' }
  ];

  /* Vorlagen für einen Trainingstag: passende Hauptmuskeln oder Sprungübungen */
  const TPL = [
    { k: 'push', name: 'Push', m: ['chest', 'fdelt', 'sdelt', 'triceps'], lib: ['dip', 'ohp', 'latraise', 'triext'] },
    { k: 'pull', name: 'Pull', m: ['lats', 'upback', 'rdelt', 'biceps', 'forearms'], lib: ['pullup', 'row', 'facepull', 'curl'] },
    { k: 'beine', name: 'Beine', m: ['quads', 'hams', 'glutes', 'calves'], lib: ['squat', 'rdl', 'calf'] },
    { k: 'ober', name: 'Oberkörper', m: ['chest', 'fdelt', 'sdelt', 'triceps', 'lats', 'upback', 'rdelt', 'biceps'], lib: ['dip', 'pullup', 'row', 'ohp'] },
    { k: 'ganz', name: 'Ganzkörper', m: null, lib: ['squat', 'dip', 'pullup', 'rdl'] },
    { k: 'sprung', name: 'Sprungkraft', jump: true, lib: ['cmj', 'approach', 'block'] }
  ];

  /* Trainings pro Sportart. t[k] passt zu TPL[k]. Die Zusammenstellung ist eine Festlegung der App (Faustregel),
     s nennt die Quellen, an denen sie sich orientiert. */
  const SPORTS = {
    volleyball: { d: 'Springen, schlagen, Schulter stabil halten', s: ['zhang', 'baena', 'friedrich'], t: {
      push: { lib: ['mbchest', 'bench', 'landmine', 'pushup', 'extrot'], why: 'Erst schnell stoßen, dann drücken. Wer beim Bankdrückwurf mehr Kraft hatte, schlug bei 22 Profis auch härter. Außenrotation für das Abbremsen beim Schlag.' },
      pull: { lib: ['mbslam', 'pullup', 'row', 'facepull', 'ytw'], why: 'Überkopfwurf ähnlich der Schlagbewegung, danach Rücken und hintere Schulter.' },
      beine: { lib: ['hangclean', 'squat', 'rdl', 'bss', 'calf'], why: 'Schnell zuerst, dann schwer. Kniebeugen, Split-Kniebeugen und Hang Cleans macht auch das Uni-Team von Stanford.' },
      ober: { lib: ['mbslam', 'pullup', 'bench', 'row', 'landmine', 'extrot'], why: 'Schlagkraft und Rücken an einem Tag, die Schulter-Außenrotation zum Schluss.' },
      ganz: { lib: ['cmj', 'trapbar', 'bench', 'row', 'bss', 'extrot'], why: 'Wenn neben dem Teamtraining nur 1–2 Krafttage Platz haben.' },
      sprung: { lib: ['approach', 'block', 'cmj'], why: 'Die Sprünge aus dem Spiel, ausgeruht und maximal hoch.' } } },
    fussball: { d: 'Sprinten, schießen, Oberschenkel und Leiste schützen', s: ['beere', 'vandyk', 'haroy', 'lindblom'], t: {
      push: { lib: ['mbchest', 'bench', 'ohp', 'pushup', 'pallof'], why: 'Kraft für Zweikämpfe und Einwurf, dazu ein stabiler Rumpf.' },
      pull: { lib: ['pullup', 'row', 'facepull', 'legraise'], why: 'Rücken und Rumpf für Zweikämpfe und aufrechtes Sprinten.' },
      beine: { lib: ['broad', 'trapbar', 'bss', 'rdl', 'nordic', 'copen'], why: 'Trap-Bar-Kreuzheben und RDL nennen Trainer im Profifußball am häufigsten. Nordics für den hinteren Oberschenkel, Copenhagen für die Leiste.' },
      ober: { lib: ['pullup', 'bench', 'row', 'ohp', 'pallof'], why: 'Kompletter Oberkörper, die Beine bleiben frisch für das Spiel.' },
      ganz: { lib: ['boxjump', 'trapbar', 'bench', 'row', 'nordic', 'copen'], why: 'Kurzes Training für die Saison. Profiteams machen in Wochen mit zwei Spielen meist 2 Einheiten zu 30–45 Minuten.' },
      sprung: { lib: ['broad', 'skater', 'cmj', 'pogo'], why: 'Nach vorne, zur Seite und nach oben, für Antritt und Richtungswechsel.' } } },
    basketball: { d: 'Springen, antreten, Richtung wechseln', s: ['ramirezbb', 'simenz'], t: {
      push: { lib: ['mbchest', 'bench', 'ohp', 'pushup', 'extrot'], why: 'Schneller Stoß wie beim Brustpass, dann Kraft für das Spiel unter dem Korb.' },
      pull: { lib: ['pullup', 'row', 'facepull', 'ytw'], why: 'Rücken und hintere Schulter für Rebounds und Kontakt.' },
      beine: { lib: ['hangclean', 'squat', 'rdl', 'bss', 'calf'], why: 'NBA-Trainer nannten die Kniebeuge am häufigsten als wichtigste Übung, fast alle nutzen auch schnelle Hebeübungen wie den Hang Clean.' },
      ober: { lib: ['mbchest', 'pullup', 'bench', 'row', 'ohp', 'extrot'], why: 'Kompletter Oberkörper, die Beine bleiben frisch für das Spiel.' },
      ganz: { lib: ['cmj', 'squat', 'bench', 'pullup', 'rdl', 'pallof'], why: 'Für die Saison: In der NBA waren 2 Krafttage pro Woche am häufigsten.' },
      sprung: { lib: ['cmj', 'slj', 'boxjump', 'skater'], why: 'Beidbeinig, einbeinig und zur Seite, weil im Spiel alles vorkommt.' } } },
    laufen: { d: 'Sparsamer laufen, kräftige Waden', s: ['llanos1', 'llanos2', 'blagrove'], t: {
      push: { lib: ['pushup', 'ohp', 'pallof'], why: 'Kurz gehalten. Für das Laufen sind Beine und Rumpf wichtiger, ein kräftiger Oberkörper schadet aber nicht.' },
      pull: { lib: ['row', 'pulldown', 'facepull', 'legraise'], why: 'Aufrechte Haltung und Rumpf. Direkte Belege für schnelleres Laufen gibt es dafür hier keine.' },
      beine: { lib: ['squat', 'rdl', 'stepup', 'calf', 'soleus'], why: 'Schwere Beinarbeit verbessert die Laufökonomie. Nicht direkt vor harte Läufe legen.' },
      ober: { lib: ['pushup', 'row', 'ohp', 'pallof'], why: 'Kurzer Oberkörpertag, die Beine bleiben frisch.' },
      ganz: { lib: ['pogo', 'squat', 'rdl', 'row', 'calf', 'pallof'], why: 'Federnde Sprünge und schwere Beinübungen zusammen wirkten in den Studien am besten. 1–2× pro Woche reicht vielen Läufern.' },
      sprung: { lib: ['pogo', 'cmj', 'slj'], why: 'Federnde, kurze Sprünge für die Laufökonomie. Fang mit wenigen an.' } } },
    kampf: { d: 'Schlagen, werfen, klammern, Nacken', s: ['cid', 'dunn'], t: {
      push: { lib: ['mbchest', 'bench', 'pushpress', 'pushup', 'neckflex'], why: 'Schnell stoßen, dann schwer drücken. Schwungdrücken holt die Kraft aus den Beinen, so wie ein Schlag.' },
      pull: { lib: ['pullup', 'row', 'facepull', 'wrist', 'neckflex'], why: 'Zugkraft und Griff für Klammern, Clinch und Bodenkampf.' },
      beine: { lib: ['jumpsquat', 'trapbar', 'bss', 'rdl', 'calf'], why: 'Bei 28 Boxern hing die Schlagkraft mit der Kraft der Beine zusammen, nicht mit der des Oberkörpers.' },
      ober: { lib: ['mbrot', 'pullup', 'bench', 'row', 'pallof', 'neckflex'], why: 'Drehkraft zuerst, dann Drücken und Ziehen, zum Schluss Rumpf und Nacken.' },
      ganz: { lib: ['mbrot', 'trapbar', 'bench', 'pullup', 'pallof', 'neckflex'], why: 'Alles in einem Training, wenn daneben viel Techniktraining läuft.' },
      sprung: { lib: ['cmj', 'broad', 'mbrot', 'mbchest'], why: 'Explosive Kraft aus den Beinen bis in die Arme.' } } }
  };

  /* Fertige Wochen. Ziel null: jede Übung behält ihr eigenes Ziel. Montag = 0 */
  const legs = { name: 'Beine', goal: null, lib: ['plyo', 'hangclean', 'hack', 'legcurl', 'calf'], opt: ['plyo'] };
  const WEEKS = [
    { k: 'ppl', name: 'Push, Pull, Beine und EMOM', d: 'So Push, Mo Pull, Di und Sa Beine, Do Oberkörper als EMOM. Mi und Fr frei, zum Beispiel für deine Sportart', days: {
      0: { name: 'Pull', goal: null, lib: ['pullup', 'widerow', 'preacher', 'hammer', 'revcurl', 'wrist'] },
      1: legs,
      3: { name: 'Oberkörper EMOM', goal: null, lib: ['dip', 'pullup', 'kbshoulder'], emom: 5 },
      4: { vb: true }, // nur für alte Profile mit Volleyball-Haken
      5: legs,
      6: { name: 'Push', goal: null, lib: ['dip', 'butterfly', 'tri1', 'latraise', 'kbshoulder'], opt: ['kbshoulder'] } } }
  ];

  const EV = { study: 'Studienlage', mixed: 'Teils belegt', rule: 'Faustregel' };
  const RULES = [
    { t: 'Maximalkraft', items: [
      { ev: 'study', h: 'Mind. 80 % vom 1RM', d: 'Schwerere Lasten bringen mehr Maximalkraft. Die App plant nie unter 80 %, außer beim Wiedereinstieg nach langer Pause.', s: ['acsm'] },
      { ev: 'study', h: '2–3 Sätze, mind. 2× pro Woche', d: 'So empfiehlt es die ACSM 2026. Eine Obergrenze für die Häufigkeit nennt sie nicht.', s: ['acsm', 'pelland'] },
      { ev: 'mixed', h: '3–5 Minuten Pause', d: 'Dein Wunschwert, voreingestellt sind 4 Minuten. Die ACSM 2026 fand für Kraft keinen klaren Unterschied zwischen unter und über 1 Minute. Eine frühere Übersicht rät Trainierten zu mehr als 2 Minuten; Untrainierten reichen dort 1–2 Minuten.', s: ['acsm', 'grgic'] },
      { ev: 'study', h: 'Nicht bis zum Versagen', d: 'Training bis zum Versagen verbessert die Maximalkraft nicht zusätzlich.', s: ['acsm', 'robinson'] },
      { ev: 'study', h: 'Wichtigste Übung zuerst', d: 'Übungen am Anfang der Einheit profitieren bei der Kraft am meisten. Danach sortiert die App.', s: ['acsm'] },
      { ev: 'rule', h: '3–6 Wiederholungen mit 2 in Reserve', d: 'Folgt rechnerisch aus der 80-%-Grenze, ist aber kein eigener Studienwert.', s: [] } ] },
    { t: 'Muskelaufbau', items: [
      { ev: 'study', h: 'Mind. 10 Sätze pro Muskel und Woche', d: 'Mehr Sätze bringen mehr, aber mit abnehmendem Zusatznutzen.', s: ['acsm', 'pelland'] },
      { ev: 'mixed', h: 'Mitarbeitende Muskeln zählen halb', d: 'Klimmzüge zählen für den Bizeps als halber Satz. In einer großen Auswertung passte diese Zählweise am besten zu den Daten. Die ACSM-Zahl selbst ist nicht so definiert.', s: ['pelland'] },
      { ev: 'mixed', h: '1–3 Wiederholungen Reserve', d: 'Versagen ist nicht nötig, 2–3 in Reserve gelten laut ACSM als ausreichend. Eine andere Auswertung sieht etwas mehr Wachstum näher am Versagen. Ein exakter Zielwert ist nicht belegt.', s: ['acsm', 'robinson'] },
      { ev: 'mixed', h: 'Pause etwa 2 Minuten', d: 'Über 60 Sekunden zeigt sich ein kleiner Vorteil, über 90 Sekunden kein klarer weiterer Nutzen.', s: ['singer'] },
      { ev: 'rule', h: '6–12 Wiederholungen', d: 'Praktischer Bereich. Muskeln wachsen über eine große Spanne an Gewichten ähnlich gut.', s: ['acsm', 'schoenfeld'] } ] },
    { t: 'Kraftausdauer', items: [
      { ev: 'rule', h: 'Ab 15 Wiederholungen', d: 'Die ACSM 2026 hat zu wenig Daten für eine Empfehlung zu Last oder Umfang. Ein Vorteil leichter Lasten zeigt sich, wenn überhaupt, erst ab etwa 15 Wiederholungen.', s: ['acsm', 'schoenfeld'] },
      { ev: 'rule', h: '3 Sätze, 75 Sekunden Pause, 2× pro Woche', d: 'Übliche Praxis, nicht durch die Quellen belegt.', s: [] } ] },
    { t: 'Schnellkraft', items: [
      { ev: 'study', h: '30–70 % vom 1RM, schnell nach oben', d: 'Mittlere Lasten und die Absicht, so schnell wie möglich zu bewegen, verbessern die Schnellkraft.', s: ['acsm'] },
      { ev: 'study', h: 'Höchstens 24 Wiederholungen', d: 'Sätze mal Wiederholungen pro Übung und Einheit. Die App begrenzt das automatisch.', s: ['acsm'] },
      { ev: 'rule', h: '2,5 Minuten Pause, Schluss bei Tempoverlust', d: 'Praxisregel, damit jede Wiederholung schnell bleibt.', s: [] } ] },
    { t: 'EMOM', items: [
      { ev: 'rule', h: 'Jede Minute ein Satz', d: 'Die App schlägt etwa die Hälfte der Wiederholungen vor, die du am Stück schaffst, und steigert um 1, wenn alle Runden klappen. Das ist Praxis, keine Studienempfehlung. EMOM-Sätze zählen nicht zu den 10 Wochensätzen und ersetzen keine Einheit Maximalkraft, weil sie weit weg vom Limit sind.', s: [] } ] },
    { t: 'Volleyball', k: 'volleyball', items: [
      { ev: 'study', h: 'Mehrere Wege zu mehr Sprunghöhe', d: 'Auswertung von 2026 mit 32 Studien und 1.147 Spielern: Alle geprüften Arten von Sprungtraining halfen, am besten schnitten Kombinationen mit Krafttraining ab. Dass eine Art klar besser ist, wurde nicht belegt.', s: ['zhang'] },
      { ev: 'mixed', h: 'Schlaggeschwindigkeit: Beine und Brust', d: 'Bei 22 Spielern der ersten spanischen Liga schlugen jene härter, die im Sprung mit Gewicht (Zusammenhang 0,81) und beim Bankdrückwurf (0,55) mehr Kraft hatten. Das ist ein Zusammenhang, kein Beweis, dass das Training den Schlag schneller macht.', s: ['baena'] },
      { ev: 'mixed', h: 'Schulterübungen', d: 'Bei 660 Handballprofis hatten Teams mit Schulterprogramm (3× pro Woche) weniger Schulterprobleme: 17 statt 23 %. Bei schweren Problemen war der Unterschied nicht gesichert. Für Volleyball ist das übertragen.', s: ['andersson'] },
      { ev: 'rule', h: 'So trainiert ein Spitzenteam', d: 'Stanford (US-Uni-Liga, Frauen) hebt in der Saison 2× pro Woche: Kniebeugen, Kreuzheben, Hang Cleans, Split-Kniebeugen, Rudern, Drücken und Übungen für die Rotatoren der Schulter. Ein Beispiel aus der Praxis, kein Beleg.', s: ['friedrich'] },
      { ev: 'study', h: 'Sprungtraining wirkt', d: '14 kontrollierte Studien mit Volleyballern: mittlerer bis großer Zuwachs bei der Sprunghöhe (Effekt 0,82).', s: ['ramirez'] },
      { ev: 'mixed', h: '2× pro Woche, wenige Sprünge', d: 'Die meisten Programme liefen 2× pro Woche. Mehr Einheiten oder rund 160 statt 40 Sprünge pro Einheit brachten keinen klaren Vorteil.', s: ['ramirez'] },
      { ev: 'mixed', h: 'Sprünge plus Krafttraining', d: 'Beides kombiniert verbessert den Sprung ähnlich wie Sprünge allein und zusätzlich deutlich die Maximalkraft.', s: ['wang'] },
      { ev: 'rule', h: 'Höchstens 60, 80 oder 100 Sprünge pro Einheit', d: 'Je nach Trainingsalter (unter 1, unter 2, ab 2 Jahre). Volleyball am selben oder am Vortag zählt als Sprungbelastung.', s: [] },
      { ev: 'rule', h: 'Schulter, Waden und Landung', d: 'Sinnvolle Ergänzung für Volleyballer. Dass solche Übungen Verletzungen verhindern, ist nicht gut belegt: Eine Übersicht von 2026 fand außer bei Rückenschmerzen keinen klaren Schutz.', s: ['correa'] } ] },
    { t: 'Fußball', k: 'fussball', items: [
      { ev: 'study', h: 'Nordics schützen den hinteren Oberschenkel', d: '15 Studien mit 8.459 Sportlern: Mit Nordic Hamstring gab es rund halb so viele Verletzungen am hinteren Oberschenkel.', s: ['vandyk'] },
      { ev: 'mixed', h: 'Copenhagen für die Leiste', d: 'In 35 Teams waren Leistenprobleme mit der Übung seltener (13,5 statt 21,3 %). Eine spätere Studie fand keinen Schutz, dort wurde das Programm aber oft nicht durchgezogen.', s: ['haroy', 'lindblom'] },
      { ev: 'rule', h: 'So trainieren Profiteams', d: 'Umfrage unter 51 Trainern im Männer-Profifußball: am häufigsten Trap-Bar-Kreuzheben (51 %), Rumänisches Kreuzheben (43 %) und Kniebeugen (41 %). Alle nutzen Sprünge. Das zeigt, was gemacht wird, nicht was am besten wirkt.', s: ['beere'] } ] },
    { t: 'Basketball', k: 'basketball', items: [
      { ev: 'study', h: 'Sprungtraining hilft bei Sprung und Antritt', d: '32 Studien mit 818 Spielern: großer Zuwachs beim Sprung mit Armschwung, beim Sprint bis 10 Meter und mittlerer bis großer beim Richtungswechsel. Die Studien waren meist klein.', s: ['ramirezbb'] },
      { ev: 'rule', h: 'So trainieren NBA-Teams', d: 'Umfrage unter 20 NBA-Trainern: Die Kniebeuge wurde am häufigsten als wichtigste Übung genannt, 95 % nutzen Gewichtheber-Übungen. In der Saison waren 2 Krafttage am häufigsten. Die Umfrage ist von 2005.', s: ['simenz'] } ] },
    { t: 'Laufen', k: 'laufen', items: [
      { ev: 'study', h: 'Schweres Krafttraining verbessert die Laufökonomie', d: 'Du brauchst bei gleichem Tempo etwas weniger Energie. Am besten wirkten schwere Gewichte und Sprünge zusammen, leichtes Krafttraining brachte nichts Messbares.', s: ['llanos1'] },
      { ev: 'mixed', h: 'Auch die Laufleistung steigt', d: '38 Studien mit 894 Teilnehmern: Schweres Training und Kombinationen halfen, Sprünge allein nicht sicher.', s: ['llanos2'] },
      { ev: 'rule', h: 'So machen es Läufer', d: 'Umfrage unter 667 Wettkampfläufern: 62,5 % machen Krafttraining, meist 1–2× pro Woche. Unter internationalen Läufern ist es häufiger.', s: ['blagrove'] } ] },
    { t: 'Kampfsport', k: 'kampf', items: [
      { ev: 'mixed', h: 'Krafttraining wirkt auch hier', d: '20 Studien mit 504 Sportlern aus Judo, Karate, Boxen, Ringen und Fechten: mehr Kraft und Schnellkraft, meist mit 70–90 % vom 1RM. Die Qualität der Studien war niedrig.', s: ['cid'] },
      { ev: 'mixed', h: 'Schlagkraft kommt aus den Beinen', d: 'Bei 28 Boxern hing sie mit Beinkraft und Körpergewicht zusammen, nicht mit der Kraft im Oberkörper. Das ist ein Zusammenhang, kein Trainingsversuch.', s: ['dunn'] },
      { ev: 'rule', h: 'Nacken und Griff', d: 'Im Kampfsport üblich. Dafür ist hier keine Studie hinterlegt.', s: [] } ] },
    { t: 'Trainings pro Sportart', k: 'sportarten', items: [
      { ev: 'rule', h: 'Die Zusammenstellung', d: 'Welche Übungen in einem Vorschlag stehen, hat Gymmie aus den Studien und Trainerumfragen oben zusammengestellt. Genau diese Trainings wurden nicht als Ganzes untersucht.', s: [] },
      { ev: 'rule', h: 'Krafttag und Sporttag trennen', d: 'Schwere Beine am besten nicht am Tag vor einem Spiel, Wettkampf oder harten Lauf. Bei wenig Zeit lieber 2 gute Krafttage als 4 halbe.', s: [] } ] },
    { t: 'Tagesziele', items: [
      { ev: 'mixed', h: 'Protein: 1,6 g pro kg Körpergewicht', d: 'Ab etwa 1,6 g pro kg und Tag brachte mehr Protein im Schnitt keinen klaren weiteren Muskelzuwachs. Der Wert ist unsicher (Bereich 1,0 bis 2,2), du kannst ihn im Profil ändern. Das Training selbst bewirkt deutlich mehr als zusätzliches Protein. Bei Nierenerkrankungen vorher ärztlich abklären.', s: ['morton', 'nunes'] },
      { ev: 'mixed', h: 'Schlaf: 8 Stunden', d: 'Empfohlen sind für Erwachsene mind. 7 Stunden und für Jugendliche 8–10. Voreingestellt sind 8, du kannst das im Profil ändern. Der persönliche Bedarf ist verschieden.', s: ['watson', 'walsh'] },
      { ev: 'rule', h: 'Tagesserie und Joker', d: 'Reine Motivation. Ruhetage zählen als erfüllt, weil Erholung zum Training gehört. Alle 7 Tage gibt es einen Joker für einen verpassten Tag, höchstens 2.', s: [] } ] },
    { t: 'So rechnet die App', items: [
      { ev: 'rule', h: 'Eigenes Ziel pro Trainingstag', d: 'Dieselbe Übung kann montags Maximalkraft und donnerstags Kraftausdauer sein. Gesteigert wird getrennt nach Ziel, das 1RM wird aus allen schweren Sätzen geschätzt.', s: [] },
      { ev: 'rule', h: 'Geschätztes 1RM', d: 'Formel nach Brzycki bis 10 Wiederholungen, darüber nach Epley. Reserve wird zu den Wiederholungen addiert. Wie viele Wiederholungen jemand bei 80 % schafft, schwankt stark je nach Person und Übung. Über 12 Wiederholungen ist der Wert nur grob.', s: ['nuzzo'] },
      { ev: 'mixed', h: 'Reserve ist geschätzt', d: 'Im Schnitt unterschätzen Leute um etwa eine Wiederholung, wie viele noch gehen.', s: ['halperin'] },
      { ev: 'rule', h: 'Körpergewicht zählt voll', d: 'Bei Klimmzügen und Dips rechnet die App mit 100 % Körpergewicht plus Zusatz. Genau genommen bewegen sich Hände und Unterarme kaum mit, das fällt wenig ins Gewicht.', s: [] },
      { ev: 'mixed', h: 'Erst Wiederholungen, dann Gewicht', d: 'Beides sind brauchbare Wege, sich zu steigern (8-Wochen-Studie, Beinübungen). Die genaue Schwelle in der App ist eine Faustregel. Ab 2 Jahren Trainingsalter musst du sie zweimal bestätigen.', s: ['plotkin'] },
      { ev: 'rule', h: 'Ein Tag Abstand pro Muskel', d: 'Praktische Verteilung. Du kannst eine Übung jederzeit trotzdem antippen und trainieren.', s: [] },
      { ev: 'rule', h: 'Ränge und Wochenpunkte', d: 'Reine Motivation. Punkte und Stufen hat Gymmie festgelegt, sie stammen aus keiner Studie und unterscheiden nicht nach Alter oder Geschlecht.', s: [] } ] }
  ];
  const SOURCES = {
    acsm: { a: 'Currier BS, D’Souza AC, Fiatarone Singh MA et al.', y: 2026, t: 'ACSM Position Stand: Resistance Training Prescription for Muscle Function, Hypertrophy, and Physical Performance in Healthy Adults: An Overview of Reviews', j: 'Med Sci Sports Exerc 58(4):851–872', u: 'https://doi.org/10.1249/MSS.0000000000003897', r: 'Volltext in Auszügen' },
    pelland: { a: 'Pelland JC, Remmert JF, Robinson ZP, Hinson SR, Zourdos MC', y: 2025, t: 'The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains', j: 'Sports Med', u: 'https://doi.org/10.1007/s40279-025-02344-w', r: 'Zusammenfassung der Vorabversion' },
    robinson: { a: 'Robinson ZP, Pelland JC, Remmert JF et al.', y: 2024, t: 'Exploring the Dose–Response Relationship Between Estimated Resistance Training Proximity to Failure, Strength Gain, and Muscle Hypertrophy', j: 'Sports Med 54(9):2209–2231', u: 'https://rke.abertay.ac.uk/en/publications/exploring-the-dose-response-relationship-between-estimated-resist/', r: 'Zusammenfassung' },
    singer: { a: 'Singer A, Wolf M, Generoso L et al.', y: 2024, t: 'Give it a rest: a systematic review with Bayesian meta-analysis on the effect of inter-set rest interval duration on muscle hypertrophy', j: 'Front Sports Act Living 6:1429789', u: 'https://doi.org/10.3389/fspor.2024.1429789', r: 'Volltext in Auszügen' },
    grgic: { a: 'Grgic J, Schoenfeld BJ et al.', y: 2018, t: 'Effects of Rest Interval Duration in Resistance Training on Measures of Muscular Strength: A Systematic Review', j: 'Sports Med 48(1):137–151', u: 'https://doi.org/10.1007/s40279-017-0788-x', r: 'Zusammenfassung' },
    schoenfeld: { a: 'Schoenfeld BJ, Grgic J, Van Every DW, Plotkin DL', y: 2021, t: 'Loading Recommendations for Muscle Strength, Hypertrophy, and Local Endurance: A Re-Examination of the Repetition Continuum', j: 'Sports 9(2):32', u: 'https://doi.org/10.3390/sports9020032', r: 'Volltext in Auszügen' },
    plotkin: { a: 'Plotkin D, Coleman M, Van Every D et al.', y: 2022, t: 'Progressive overload without progressing load? The effects of load or repetition progression on muscular adaptations', j: 'PeerJ 10:e14142', u: 'https://doi.org/10.7717/peerj.14142', r: 'Volltext in Auszügen' },
    halperin: { a: 'Halperin I, Malleron T, Har-Nir I et al.', y: 2021, t: 'Accuracy in Predicting Repetitions to Task Failure in Resistance Exercise: A Scoping Review and Exploratory Meta-analysis', j: 'Sports Med 52:377–390', u: 'https://pure.solent.ac.uk/en/publications/accuracy-in-predicting-repetitions-to-task-failure-in-resistance-/', r: 'Zusammenfassung der Vorabversion' },
    nuzzo: { a: 'Nuzzo JL, Pinto MD, Nosaka K, Steele J', y: 2023, t: 'Maximal Number of Repetitions at Percentages of the One Repetition Maximum: A Meta-Regression and Moderator Analysis', j: 'Sports Med 54(2):303–321', u: 'https://doi.org/10.1007/s40279-023-01937-7', r: 'Volltext in Auszügen' },
    ramirez: { a: 'Ramirez-Campillo R, Andrade DC, Nikolaidis PT et al.', y: 2020, t: 'Effects of Plyometric Jump Training on Vertical Jump Height of Volleyball Players: A Systematic Review with Meta-Analysis of Randomized-Controlled Trial', j: 'J Sports Sci Med 19(3):489–499', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7429440', r: 'Volltext in Auszügen' },
    wang: { a: 'Wang X, Lv C, Qin X, Ji S, Dong D', y: 2023, t: 'Effectiveness of plyometric training vs. complex training on the explosive power of lower limbs: A Systematic review', j: 'Front Physiol 13:1061110', u: 'https://doi.org/10.3389/fphys.2022.1061110', r: 'Volltext in Auszügen' },
    correa: { a: 'Corrêa FG, Figueiredo RCC, Xavier DM et al.', y: 2026, t: 'Prevention of musculoskeletal injuries in volleyball athletes: a systematic review of randomized controlled trials', j: 'Fisioter Pesqui 33:e24001426', u: 'https://revistas.usp.br/fpusp/en/article/view/251673', r: 'Zusammenfassung' },
    zhang: { a: 'Zhang YZ et al.', y: 2026, t: 'Effects of different plyometric training modalities on vertical jump performance in volleyball players: a systematic review and network meta-analysis', j: 'Front Sports Act Living 8:1941392', u: 'https://doi.org/10.3389/fspor.2026.1941392', r: 'Volltext in Auszügen' },
    baena: { a: 'Baena-Raya A et al.', y: 2021, t: 'The force-velocity profile as determinant of spike and serve ball speed in top-level male volleyball players', j: 'PLoS ONE 16(4):e0249612', u: 'https://doi.org/10.1371/journal.pone.0249612', r: 'Volltext in Auszügen' },
    andersson: { a: 'Andersson SH et al.', y: 2017, t: 'Preventing overuse shoulder injuries among throwing athletes: a cluster-randomised controlled trial in 660 elite handball players', j: 'Br J Sports Med 51(14):1073', u: 'https://doi.org/10.1136/bjsports-2016-096226', r: 'Zusammenfassung' },
    friedrich: { a: 'Friedrich', y: 2018, t: 'Above and beyond', j: 'Training & Conditioning, Trainerbericht', u: 'https://training-conditioning.com/article/above-and-beyond/', r: 'Artikel' },
    vandyk: { a: 'van Dyk N et al.', y: 2019, t: 'Including the Nordic hamstring exercise in injury prevention programmes halves the rate of hamstring injuries: a systematic review and meta-analysis of 8459 athletes', j: 'Br J Sports Med 53(21):1362', u: 'https://doi.org/10.1136/bjsports-2018-100045', r: 'Zusammenfassung' },
    haroy: { a: 'Harøy J et al.', y: 2019, t: 'The Adductor Strengthening Programme prevents groin problems among male football players', j: 'Br J Sports Med 53(3):145–152', u: 'https://doi.org/10.1136/bjsports-2017-098937', r: 'Zusammenfassung' },
    lindblom: { a: 'Lindblom H, Sonesson S, Torvaldsson K, Waldén M, Hägglund M', y: 2023, t: 'Extended Knee Control programme lowers weekly hamstring, knee and ankle injury prevalence', j: 'Br J Sports Med 57(2):83–90, Titel gekürzt', u: 'https://doi.org/10.1136/bjsports-2022-105890', r: 'Volltext in Auszügen' },
    beere: { a: 'Beere M, Jeffreys I, Lewis N', y: 2020, t: 'Strength and conditioning provision and practices in elite male football', j: 'Professional Strength & Conditioning 58', u: 'https://cdn.uksca.org.uk/assets/pdfs/UkscaIqPdfs/strength-and-conditioning-provision-and-practices-in-elite-male-football-637374833599803487.pdf', r: 'Volltext in Auszügen' },
    ramirezbb: { a: 'Ramirez-Campillo R, García-Hermoso A, Moran J et al.', y: 2022, t: 'The effects of plyometric jump training on physical fitness attributes in basketball players: A meta-analysis', j: 'J Sport Health Sci 11(6):656–670', u: 'https://doi.org/10.1016/j.jshs.2020.12.005', r: 'Volltext in Auszügen' },
    simenz: { a: 'Simenz CJ et al.', y: 2005, t: 'Strength and Conditioning Practices of National Basketball Association Strength and Conditioning Coaches', j: 'J Strength Cond Res 19(3):495–504', u: 'https://paulogentil.com/pdf/Strength%20and%20Conditioning%20Practices%20of%20National%20Basketball%20Association%20Strength%20and%20Conditioning%20Coaches.pdf', r: 'Volltext in Auszügen' },
    llanos1: { a: 'Llanos-Lagos C et al.', y: 2024, t: 'Effect of Strength Training Programs in Middle- and Long-Distance Runners’ Economy at Different Running Speeds: A Systematic Review with Meta-analysis', j: 'Sports Med 54(4):895–932', u: 'https://doi.org/10.1007/s40279-023-01978-y', r: 'Zusammenfassung' },
    llanos2: { a: 'Llanos-Lagos C et al.', y: 2024, t: 'The Effect of Strength Training Methods on Middle-Distance and Long-Distance Runners’ Athletic Performance: A Systematic Review with Meta-analysis', j: 'Sports Med 54(7):1801–1833', u: 'https://doi.org/10.1007/s40279-024-02018-z', r: 'Zusammenfassung' },
    blagrove: { a: 'Blagrove RC et al.', y: 2020, t: 'Strength and Conditioning Habits of Competitive Distance Runners', j: 'J Strength Cond Res', u: 'https://research.stmarys.ac.uk/id/eprint/1757/', r: 'Zusammenfassung' },
    cid: { a: 'Cid-Calfucura I et al.', y: 2023, t: 'Effects of Strength Training on Physical Fitness of Olympic Combat Sports Athletes: A Systematic Review', j: 'Int J Environ Res Public Health 20(4):3516', u: 'https://doi.org/10.3390/ijerph20043516', r: 'Volltext in Auszügen' },
    dunn: { a: 'Dunn EC et al.', y: 2022, t: 'The role of strength on punch impact force in boxing', j: 'J Strength Cond Res 36(4):1019–1025', u: 'https://doi.org/10.1519/JSC.0000000000003585', r: 'Zusammenfassung' },
    morton: { a: 'Morton RW, Murphy KT, McKellar SR et al.', y: 2018, t: 'A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults', j: 'Br J Sports Med 52(6):376–384', u: 'https://doi.org/10.1136/bjsports-2017-097608', r: 'Volltext in Auszügen' },
    nunes: { a: 'Nunes EA, Colenso-Semple L, McKellar SR et al.', y: 2022, t: 'Systematic review and meta-analysis of protein intake to support muscle mass and function in healthy adults', j: 'J Cachexia Sarcopenia Muscle 13(2):795–810', u: 'https://doi.org/10.1002/jcsm.12922', r: 'Volltext in Auszügen' },
    watson: { a: 'Watson NF, Badr MS, Belenky G et al.', y: 2015, t: 'Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the American Academy of Sleep Medicine and Sleep Research Society', j: 'Sleep 38(6):843–844', u: 'https://doi.org/10.5665/sleep.4716', r: 'Volltext' },
    walsh: { a: 'Walsh NP et al.', y: 2021, t: 'Sleep and the athlete: narrative review and 2021 expert consensus recommendations', j: 'Br J Sports Med', u: 'https://bjsm.bmj.com/node/121079', r: 'Volltext in Auszügen' }
  };
  root.D = { LIB, SPORTS, TPL, WEEKS, RULES, SOURCES, EV, CHECKED: '22.12.2026' };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.D;
})(typeof window !== 'undefined' ? window : globalThis);
