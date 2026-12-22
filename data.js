/* Übungsbibliothek, Regeln und Quellen */
(function (root) {
  'use strict';
  // std = eigene Stufen für den Übungsrang (Silber … Gymmie). Spielwertung, keine Studie.
  const LIB = [
    { lib: 'pullup', name: 'Klimmzüge', goal: 'strength', muscles: ['lats'], secondary: ['biceps', 'upback'], bwPct: 100, step: 1.25, std: [1, 1.15, 1.35, 1.55, 1.75, 2], why: 'Grundübung für den Zug nach unten.' },
    { lib: 'dip', name: 'Dips', goal: 'strength', muscles: ['chest'], secondary: ['triceps', 'fdelt'], bwPct: 100, step: 2.5, std: [1, 1.25, 1.5, 1.75, 2, 2.3], why: 'Grundübung für den Druck nach unten.' },
    { lib: 'row', name: 'Rudern (Kabel oder Maschine)', goal: 'hyper', muscles: ['upback'], secondary: ['lats', 'biceps', 'rdelt'], bwPct: 0, step: 2.5, why: 'Waagrechtes Ziehen fehlt neben Klimmzügen und Dips meistens.' },
    { lib: 'ohp', name: 'Schulterdrücken', goal: 'hyper', muscles: ['fdelt'], secondary: ['triceps', 'sdelt'], bwPct: 0, step: 2.5, std: [0.35, 0.5, 0.65, 0.8, 0.95, 1.1], why: 'Kraft über Kopf, auch für Block und Angriff.' },
    { lib: 'bench', name: 'Bankdrücken', goal: 'hyper', muscles: ['chest'], secondary: ['triceps', 'fdelt'], bwPct: 0, step: 2.5, std: [0.5, 0.8, 1.1, 1.4, 1.7, 2], why: 'Mehr Brustsätze, ohne die Dips weiter zu belasten.' },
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
    { lib: 'pushpress', name: 'Schwungdrücken', goal: 'power', muscles: ['fdelt'], secondary: ['triceps', 'quads'], bwPct: 0, step: 2.5, why: 'Kraft aus den Beinen schnell nach oben bringen.' }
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

  /* Fertige Wochen. Ziel null: jede Übung behält ihr eigenes Ziel. Montag = 0 */
  const legs = { name: 'Beine', goal: null, lib: ['plyo', 'hangclean', 'hack', 'legcurl', 'calf'], opt: ['plyo'] };
  const WEEKS = [
    { k: 'ppl', name: 'Push, Pull, Beine und EMOM', d: 'So Push, Mo Pull, Di und Sa Beine, Do Oberkörper als EMOM. Fr Volleyball, wenn du spielst', days: {
      0: { name: 'Pull', goal: null, lib: ['pullup', 'widerow', 'preacher', 'hammer', 'revcurl', 'wrist'] },
      1: legs,
      3: { name: 'Oberkörper EMOM', goal: null, lib: ['dip', 'pullup', 'kbshoulder'], emom: 5 },
      4: { vb: true }, // nur, wenn im Profil Volleyball angehakt ist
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
    { t: 'Sprungkraft und Volleyball', items: [
      { ev: 'study', h: 'Sprungtraining wirkt', d: '14 kontrollierte Studien mit Volleyballern: mittlerer bis großer Zuwachs bei der Sprunghöhe (Effekt 0,82).', s: ['ramirez'] },
      { ev: 'mixed', h: '2× pro Woche, wenige Sprünge', d: 'Die meisten Programme liefen 2× pro Woche. Mehr Einheiten oder rund 160 statt 40 Sprünge pro Einheit brachten keinen klaren Vorteil.', s: ['ramirez'] },
      { ev: 'mixed', h: 'Sprünge plus Krafttraining', d: 'Beides kombiniert verbessert den Sprung ähnlich wie Sprünge allein und zusätzlich deutlich die Maximalkraft.', s: ['wang'] },
      { ev: 'rule', h: 'Höchstens 60, 80 oder 100 Sprünge pro Einheit', d: 'Je nach Trainingsalter (unter 1, unter 2, ab 2 Jahre). Volleyball am selben oder am Vortag zählt als Sprungbelastung.', s: [] },
      { ev: 'rule', h: 'Schulter, Waden und Landung', d: 'Sinnvolle Ergänzung für Volleyballer. Dass solche Übungen Verletzungen verhindern, ist nicht gut belegt: Eine Übersicht von 2026 fand außer bei Rückenschmerzen keinen klaren Schutz.', s: ['correa'] } ] },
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
      { ev: 'rule', h: 'Ränge', d: 'Reine Motivation. Punkte und Stufen hat Gymmie festgelegt, sie stammen aus keiner Studie und unterscheiden nicht nach Alter oder Geschlecht.', s: [] } ] }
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
    morton: { a: 'Morton RW, Murphy KT, McKellar SR et al.', y: 2018, t: 'A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults', j: 'Br J Sports Med 52(6):376–384', u: 'https://doi.org/10.1136/bjsports-2017-097608', r: 'Volltext in Auszügen' },
    nunes: { a: 'Nunes EA, Colenso-Semple L, McKellar SR et al.', y: 2022, t: 'Systematic review and meta-analysis of protein intake to support muscle mass and function in healthy adults', j: 'J Cachexia Sarcopenia Muscle 13(2):795–810', u: 'https://doi.org/10.1002/jcsm.12922', r: 'Volltext in Auszügen' },
    watson: { a: 'Watson NF, Badr MS, Belenky G et al.', y: 2015, t: 'Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the American Academy of Sleep Medicine and Sleep Research Society', j: 'Sleep 38(6):843–844', u: 'https://doi.org/10.5665/sleep.4716', r: 'Volltext' },
    walsh: { a: 'Walsh NP et al.', y: 2021, t: 'Sleep and the athlete: narrative review and 2021 expert consensus recommendations', j: 'Br J Sports Med', u: 'https://bjsm.bmj.com/node/121079', r: 'Volltext in Auszügen' }
  };
  root.D = { LIB, TPL, WEEKS, RULES, SOURCES, EV, CHECKED: '22.12.2026' };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.D;
})(typeof window !== 'undefined' ? window : globalThis);
